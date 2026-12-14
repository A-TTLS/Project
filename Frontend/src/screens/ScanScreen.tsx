import React, { useState, useEffect, useRef } from 'react';
import { View, Pressable, ActivityIndicator } from 'react-native-web';
import { useApp, type CapturedMeal } from '../context/AppContext';
import { Row, Txt, Pill, Icon, c } from '../ui';
import { BackArrowIcon, FlipCameraIcon, GalleryFoodIcon, RetakeCameraIcon } from '../components/CameraIcons';
import {
  analyzeFoodImage,
  stripImageDataUrl,
  type VisionRecognitionResult,
} from '../services/visionService';

interface ScanScreenProps {
  onNavigate: (screen: string) => void;
}

interface Snapshot {
  dataUrl: string;
  blob: Blob;
}

const MAX_DIMENSION = 512;
const JPEG_QUALITY = 0.75;
const TAGS = [
  'Half rice',
  'Less rice',
  'Extra rice',
  'Less oil / gravy',
  'Extra sambal / sauce',
  'Deep-fried',
  'Steamed / Soup',
];

const FlashIcon = ({ color }: { color: string }) => (
  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="m13.2 2.8-8 11h6l-.5 7.4 8.1-11h-6.1l.5-7.4Z" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);


function freezeFrame(source: CanvasImageSource, width: number, height: number): string {
  const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare the photo for analysis.');
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

function dataUrlToBlob(dataUrl: string): Blob {
  try {
    const parts = dataUrl.split(',');
    const mime = parts[0]?.match(/:(.*?);/)?.[1] || 'image/jpeg';
    const b64 = parts[1] || '';
    const binary = atob(b64);
    const array = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      array[i] = binary.charCodeAt(i);
    }
    return new Blob([array], { type: mime });
  } catch {
    return new Blob([], { type: 'image/jpeg' });
  }
}

function loadImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image file.'));
    };
    image.src = url;
  });
}

function toCapturedMeal(result: VisionRecognitionResult, dataUrl: string, blob: Blob): CapturedMeal {
  const items = result.items || [];
  return {
    name: result.meal_title || items[0]?.name || (result.is_food ? 'Detected meal' : 'Not food'),
    kcal: result.total_calories || 0,
    protein: items.reduce((sum, item) => sum + (Number(item.protein_g) || 0), 0),
    carbs: items.reduce((sum, item) => sum + (Number(item.carbs_g) || 0), 0),
    fat: items.reduce((sum, item) => sum + (Number(item.fat_g) || 0), 0),
    image: dataUrl,
    imageFile: blob,
    visionResult: result,
  };
}

export default function ScanScreen({ onNavigate }: ScanScreenProps) {
  const { showToast, setCapturedMeal } = useApp();
  const [flashOn, setFlashOn] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [capturedImageUrl, setCapturedImageUrl] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const analysisAbortRef = useRef<AbortController | null>(null);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    let cancelled = false;
    const startCamera = async () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setCameraError(null);
      setCameraActive(false);

      if (!navigator?.mediaDevices?.getUserMedia) {
        setCameraError('Camera API is not supported on this browser. Use Gallery to upload a photo.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: cameraFacing },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch((error) => console.warn('Video play failed:', error));
        }
        setCameraActive(true);
      } catch (error) {
        console.error('Camera start failed:', error);
        if (cancelled) return;
        const name = error instanceof DOMException ? error.name : '';
        setCameraError(
          name === 'NotAllowedError' || name === 'PermissionDeniedError'
            ? 'Camera permission was blocked. You can still pick a meal photo.'
            : 'Could not start the camera. Use Gallery to upload a photo.'
        );
        setCameraActive(false);
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      analysisAbortRef.current?.abort();
      analysisAbortRef.current = null;
      stopStream();
      if (progressTimerRef.current !== null) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
    };
  }, [cameraFacing]);

  const publishRecognition = (result: VisionRecognitionResult, dataUrl: string, blob: Blob) => {
    setCapturedMeal(toCapturedMeal(result, dataUrl, blob));
    stopStream();
    onNavigate('Scan Result');
  };

  const handleCancelAnalysis = () => {
    analysisAbortRef.current?.abort();
    analysisAbortRef.current = null;
    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    setIsProcessing(false);
    setProgress(0);
    setScanError(null);
    showToast('Analysis cancelled');
  };

  const runRecognition = async (
    imageDataUrl: string,
    imageBlob: Blob,
    context: { description?: string; tags?: string[] } = {}
  ) => {
    const base64Data = stripImageDataUrl(imageDataUrl);
    if (!base64Data || base64Data.length <= 100) {
      const msg = 'Image capture failed or photo data is invalid. Please retake or reselect the photo.';
      setScanError(msg);
      showToast(msg);
      return;
    }

    analysisAbortRef.current?.abort();
    const controller = new AbortController();
    analysisAbortRef.current = controller;

    setScanError(null);
    setIsProcessing(true);
    setProgress(0);
    showToast('Analyzing your photo...');

    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
    }
    // Advance progress to ~95% over ~12-14 seconds
    progressTimerRef.current = window.setInterval(() => {
      setProgress((current) => Math.min(95, current + 95 / 130));
    }, 100);

    try {
      const result = await analyzeFoodImage(imageDataUrl, context, controller.signal);
      if (controller.signal.aborted) return;
      if (progressTimerRef.current !== null) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      setProgress(100);
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      if (controller.signal.aborted) return;
      analysisAbortRef.current = null;
      setIsProcessing(false);
      publishRecognition(result, imageDataUrl, imageBlob);
    } catch (error) {
      if (progressTimerRef.current !== null) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      if (controller.signal.aborted) {
        return;
      }
      analysisAbortRef.current = null;
      console.error('[Scan] Analysis failed:', error);
      const message = error instanceof Error ? error.message : 'Food recognition failed.';
      setScanError(message);
      setIsProcessing(false);
      setProgress(0);
      showToast(message);
    }
  };

  const handleAnalyzeClick = () => {
    const imageUrl = capturedImageUrl || snapshot?.dataUrl;
    if (!imageUrl || isProcessing) return;
    const blob = snapshot?.blob || dataUrlToBlob(imageUrl);
    void runRecognition(imageUrl, blob, { description, tags: selectedTags });
  };

  const openGallery = () => {
    if (isProcessing) return;
    galleryInputRef.current?.click();
  };

  const handleGalleryChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || isProcessing) return;

    try {
      const image = await loadImageFile(file);
      const dataUrl = freezeFrame(image, image.naturalWidth || image.width, image.naturalHeight || image.height);

      if (videoRef.current) {
        try {
          videoRef.current.pause();
        } catch {}
      }

      const blob = dataUrlToBlob(dataUrl);
      setCapturedImageUrl(dataUrl);
      setSnapshot({ dataUrl, blob });
      setScanError(null);
      setDescription('');
      setSelectedTags([]);

      // Keep gallery uploads in the frozen-photo review state until the user analyzes.
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not prepare that photo.';
      setScanError(message);
      showToast(message);
    }
  };

  const handleSnap = () => {
    const video = videoRef.current;
    if (isProcessing || capturedImageUrl) return;
    if (!video || !cameraActive || !video.videoWidth || !video.videoHeight) {
      const message = 'The camera does not have a frame yet. Wait a moment, or upload a photo.';
      setScanError(message);
      showToast(message);
      return;
    }
    try {
      const dataUrl = freezeFrame(video, video.videoWidth, video.videoHeight);
      if (videoRef.current) {
        try {
          videoRef.current.pause();
        } catch {}
      }
      const blob = dataUrlToBlob(dataUrl);
      setCapturedImageUrl(dataUrl);
      setSnapshot({ dataUrl, blob });
      setScanError(null);
      setDescription('');
      setSelectedTags([]);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not capture a photo.';
      setScanError(message);
      showToast(message);
    }
  };

  const retake = () => {
    if (isProcessing) return;
    setSnapshot(null);
    setCapturedImageUrl(null);
    setScanError(null);
    setProgress(0);
    setDescription('');
    setSelectedTags([]);
    if (videoRef.current && streamRef.current) {
      void videoRef.current.play().catch(() => undefined);
    }
  };

  const status =
    progress === 100
      ? 'Complete!'
      : progress <= 25
      ? 'Preparing snapshot...'
      : progress <= 60
      ? 'Scanning image for food & drinks...'
      : progress <= 85
      ? 'Estimating portions, sauces & calories...'
      : 'Finalizing AI verification...';

  const inputStyle: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    height: 48,
    padding: '0 14px',
    borderRadius: 14,
    border: '1px solid #D9D9D9',
    backgroundColor: '#F7F6F2',
    color: '#262624',
    fontSize: 16,
    outline: 'none',
  };

  return (
    <div
      className={capturedImageUrl
        ? 'min-h-[100dvh] w-full overflow-y-auto overscroll-y-contain flex flex-col justify-between pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]'
        : 'fixed inset-0 h-[100dvh] w-full overflow-hidden overscroll-none select-none flex flex-col justify-between pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]'}
      style={{ backgroundColor: '#F3F2EE' }}
    >
      {/* Hidden file input for Photo Library / Gallery (no capture attribute so it opens the gallery/picker) */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleGalleryChange}
      />

      <Row style={{ justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8, alignItems: 'center', flexShrink: 0 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => {
            analysisAbortRef.current?.abort();
            analysisAbortRef.current = null;
            stopStream();
            onNavigate('Home');
          }}
          style={({ pressed }: { pressed: boolean }) => ({
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: c.line,
            transform: [{ scale: pressed ? 0.92 : 1 }],
            cursor: 'pointer' as const,
          })}
        >
          <BackArrowIcon color={c.ink} size={18} />
        </Pressable>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Pill bg={c.yellow}>{capturedImageUrl ? 'Review your photo' : 'AI Vision Meal Scanner'}</Pill>
        </View>
        {capturedImageUrl ? (
          <View style={{ width: 44, height: 44 }} />
        ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={flashOn ? 'Turn flashlight off' : 'Turn flashlight on'}
          onPress={() => {
            setFlashOn(!flashOn);
            showToast(flashOn ? 'Flash off' : 'Flash enabled');
          }}
          style={({ pressed }: { pressed: boolean }) => ({
            width: 44,
            height: 44,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: flashOn ? c.yellow : '#FFFFFF',
            borderWidth: 1.5,
            borderColor: flashOn ? '#E5C64B' : '#DFDDD6',
            transform: [{ scale: pressed ? 0.94 : 1 }],
            cursor: 'pointer' as const,
          })}
        >
          <FlashIcon color="#262624" />
        </Pressable>
        )}
      </Row>

      <div
        className="touch-none relative flex w-full items-center justify-center overflow-hidden"
        style={{
          height: capturedImageUrl ? 'min(48vh, 380px)' : undefined,
          flex: capturedImageUrl ? '0 0 auto' : '1 1 0%',
          minHeight: capturedImageUrl ? 220 : 160,
          width: 'calc(100% - 32px)',
          maxWidth: 540,
          alignSelf: 'center',
          marginTop: 8,
          marginBottom: 8,
          borderRadius: 28,
          backgroundColor: !cameraActive && !capturedImageUrl ? '#E8E7E2' : '#2B2B29',
          border: '1.5px solid #DFDDD6',
          boxShadow: '0 6px 20px rgba(0, 0, 0, 0.06)',
          touchAction: 'none',
        }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            backgroundColor: '#2B2B29',
            visibility: capturedImageUrl ? 'hidden' : 'visible',
          }}
        />

        {capturedImageUrl && (
          <img
            src={capturedImageUrl}
            alt="Captured meal snapshot"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}

        {capturedImageUrl && !isProcessing && (
          <Pressable
            onPress={retake}
            accessibilityRole="button"
            accessibilityLabel="Retake photo"
            style={{
              position: 'absolute',
              left: 12,
              bottom: 12,
              zIndex: 5,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              height: 40,
              paddingHorizontal: 16,
              borderRadius: 999,
              backgroundColor: 'rgba(38, 38, 36, 0.74)',
              backdropFilter: 'blur(8px)' as any,
              WebkitBackdropFilter: 'blur(8px)' as any,
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.24)',
              cursor: 'pointer' as const,
            }}
          >
            <RetakeCameraIcon frameColor="#FFFFFF" arrowColor={c.yellow} size={18} />
            <Txt s={13} w="700" color="#FFFFFF">Retake</Txt>
          </Pressable>
        )}

        {/* Live camera: one soft guide frame plus a hint, instead of four hard corners. */}
        {cameraActive && !capturedImageUrl && (
          <>
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: '14%',
                bottom: '20%',
                left: '10%',
                right: '10%',
                borderRadius: 24,
                borderWidth: 1.5,
                borderStyle: 'dashed',
                borderColor: 'rgba(255, 255, 255, 0.5)',
              }}
            />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                bottom: 16,
                alignSelf: 'center',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                height: 32,
                paddingHorizontal: 14,
                borderRadius: 999,
                backgroundColor: 'rgba(38, 38, 36, 0.72)',
                backdropFilter: 'blur(8px)' as any,
              }}
            >
              <Icon name="sparkles" size={13} color={c.yellow} />
              <Txt s={12} w="600" color="#FFFFFF">Fit the whole plate inside the frame</Txt>
            </View>
          </>
        )}

        {/* No camera (blocked or unsupported): a friendly empty state that points to Gallery. */}
        {!cameraActive && !capturedImageUrl && (
          <View style={{ paddingHorizontal: 28, alignItems: 'center', width: '100%', maxWidth: 320 }}>
            <View
              style={{
                width: 72,
                height: 72,
                borderRadius: 36,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.yellow,
                borderWidth: 1.5,
                borderColor: '#E5C64B',
                marginBottom: 16,
              }}
            >
              <Icon name="camera" size={30} color="#262624" />
            </View>
            <Txt s={17} w="800" color="#262624" style={{ textAlign: 'center' }}>
              Camera is off
            </Txt>
            <Txt s={13} color="#6E6E6A" style={{ marginTop: 6, textAlign: 'center', lineHeight: 19 }}>
              {cameraError || 'Allow camera access in your browser, or pick a meal photo instead.'}
            </Txt>
            <Pressable
              onPress={openGallery}
              accessibilityRole="button"
              style={{
                marginTop: 20,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                height: 44,
                paddingHorizontal: 20,
                borderRadius: 999,
                backgroundColor: c.yellow,
                borderWidth: 1.5,
                borderColor: '#E5C64B',
                cursor: 'pointer' as const,
              }}
            >
              <Icon name="plus" size={16} color="#262624" />
              <Txt s={14} w="800" color="#262624">Choose a photo</Txt>
            </Pressable>
          </View>
        )}

        {isProcessing && (
          <View
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: 'rgba(34, 34, 32, 0.78)',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 14,
              padding: 24,
            }}
          >
            <Txt s={30} w="800" color="#fff">
              {Math.floor(progress)}%
            </Txt>
            <Txt s={14} w="700" color="#fff" style={{ marginTop: 8 }}>
              {status}
            </Txt>
            <View
              style={{
                width: '100%',
                maxWidth: 340,
                height: 12,
                marginTop: 18,
                borderRadius: 999,
                overflow: 'hidden',
                backgroundColor: 'rgba(255,255,255,0.25)',
              }}
            >
              <View
                style={{
                  width: `${progress}%`,
                  height: '100%',
                  borderRadius: 999,
                  backgroundColor: c.yellow,
                  transition: 'width 120ms linear',
                }}
              />
            </View>
            <ActivityIndicator color={c.yellow} size="small" style={{ marginTop: 14 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel analysis"
              onPress={handleCancelAnalysis}
              style={({ pressed }: { pressed: boolean }) => ({
                marginTop: 22,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                height: 40,
                paddingHorizontal: 22,
                borderRadius: 999,
                backgroundColor: 'rgba(255, 255, 255, 0.16)',
                borderWidth: 1.5,
                borderColor: 'rgba(255, 255, 255, 0.45)',
                transform: [{ scale: pressed ? 0.95 : 1 }],
                cursor: 'pointer' as const,
              })}
            >
              <Icon name="close" size={14} color="#FFFFFF" />
              <Txt s={13} w="700" color="#FFFFFF">Cancel</Txt>
            </Pressable>
          </View>
        )}
      </div>

      {capturedImageUrl && !isProcessing && (
        <View
          style={{
            width: '100%',
            maxWidth: 540,
            alignSelf: 'center',
            paddingHorizontal: 20,
            paddingTop: 22,
            paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' as any,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            backgroundColor: c.card,
            marginTop: 8,
            gap: 14,
          }}
        >
          <View style={{ gap: 2 }}>
            <Txt s={18} w="800">Add details</Txt>
            <Txt s={13} color={c.mute}>Optional. Helps the AI estimate portions more accurately.</Txt>
          </View>

          <input
            aria-label="Describe your meal (optional)"
            placeholder="e.g. Nasi lemak ayam goreng"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            style={inputStyle}
          />

          <View style={{ gap: 8 }}>
            <Txt s={12} w="700" color={c.mute}>Portion & cooking</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <Pressable
                    key={tag}
                    accessibilityRole={'checkbox' as any}
                    accessibilityState={{ checked: active }}
                    onPress={() =>
                      setSelectedTags((current) =>
                        active ? current.filter((item) => item !== tag) : [...current, tag]
                      )
                    }
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      minHeight: 36,
                      paddingHorizontal: 12,
                      borderRadius: 999,
                      backgroundColor: active ? c.yellow : c.card,
                      borderWidth: 1,
                      borderColor: active ? '#E8C84A' : c.line,
                      cursor: 'pointer' as const,
                    }}
                  >
                    {active ? <Icon name="check" size={13} color={c.ink} /> : null}
                    <Txt s={12} w={active ? '700' : '500'}>
                      {tag}
                    </Txt>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {scanError ? (
            <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: '#FDE8E8' }}>
              <Txt s={13} color="#7f1d1d">{scanError}</Txt>
            </View>
          ) : null}

          <Pressable
            onPress={handleAnalyzeClick}
            accessibilityRole="button"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              height: 52,
              borderRadius: 999,
              backgroundColor: c.yellow,
              cursor: 'pointer' as const,
            }}
          >
            <Icon name="sparkles" size={18} color={c.ink} />
            <Txt s={15} w="800">Analyze meal</Txt>
          </Pressable>
        </View>
      )}

      {!capturedImageUrl && (
      <View style={{ alignItems: 'center', paddingHorizontal: 20, minHeight: 24 }}>
        <Txt s={20} w="800" color="#262624">
          Good food. Great focus.
        </Txt>
        {cameraActive ? (
          <Txt s={13} color="#6E6E6A" style={{ marginTop: 4, textAlign: 'center' }}>
            Tap the shutter when your plate looks good.
          </Txt>
        ) : null}
        {scanError ? (
          <View
            style={{
              marginTop: 14,
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 12,
              backgroundColor: '#FDE8E8',
              maxWidth: 460,
            }}
          >
            <Txt s={13} color="#7f1d1d" style={{ textAlign: 'center' }}>
              {scanError}
            </Txt>
          </View>
        ) : null}
      </View>
      )}

      {!capturedImageUrl && (
        <Row
          style={{
            justifyContent: 'space-around',
            alignItems: 'center',
            paddingHorizontal: 36,
            marginTop: 8,
            marginBottom: 8,
            flexShrink: 0,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Flip camera"
            onPress={() => {
              if (!isProcessing) {
                setCameraFacing((facing) => (facing === 'environment' ? 'user' : 'environment'));
                showToast('Switched camera');
              }
            }}
            disabled={isProcessing}
            style={({ pressed }: { pressed: boolean }) => ({
              minWidth: 64,
              alignItems: 'center',
              opacity: isProcessing ? 0.55 : 1,
              transform: [{ scale: pressed && !isProcessing ? 0.94 : 1 }],
              cursor: 'pointer' as const,
            })}
          >
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 16,
                backgroundColor: '#FFFFFF',
                borderWidth: 1.5,
                borderColor: '#DFDDD6',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FlipCameraIcon frameColor="#262624" arrowColor="#CA8A04" />
            </View>
            <Txt s={11} w="600" color="#52524E" style={{ marginTop: 6 }}>Flip</Txt>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Take photo"
            onPress={handleSnap}
            disabled={isProcessing || !cameraActive}
            style={({ pressed }: { pressed: boolean }) => [
              {
                opacity: cameraActive ? 1 : 0.45,
                width: 82,
                height: 82,
                borderRadius: 41,
                borderWidth: 4,
                borderColor: '#3F3F3C',
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer' as const,
                transform: [{ scale: pressed ? 0.95 : 1 }],
                flexShrink: 0,
              },
            ]}
          >
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                backgroundColor: c.yellow,
                borderWidth: 1.5,
                borderColor: '#E5C64B',
              }}
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open gallery"
            onPress={openGallery}
            disabled={isProcessing}
            style={({ pressed }: { pressed: boolean }) => ({
              minWidth: 64,
              alignItems: 'center',
              opacity: isProcessing ? 0.55 : 1,
              transform: [{ scale: pressed && !isProcessing ? 0.94 : 1 }],
              cursor: 'pointer' as const,
            })}
          >
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 16,
                backgroundColor: '#FFFFFF',
                borderWidth: 1.5,
                borderColor: '#DFDDD6',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <GalleryFoodIcon frameColor="#262624" accentColor="#F4BE19" size={26} />
            </View>
            <Txt s={11} w="600" color="#52524E" style={{ marginTop: 6 }}>Gallery</Txt>
          </Pressable>
        </Row>
      )}
    </div>
  );
}
