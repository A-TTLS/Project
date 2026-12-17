import React, { useState, useEffect, useRef } from 'react';
import { View, Pressable, ActivityIndicator } from 'react-native-web';
import { useApp, type CapturedMeal } from '../context/AppContext';
import { Txt, Icon, c } from '../ui';
import { FlipCameraIcon, GalleryFoodIcon, RetakeCameraIcon } from '../components/CameraIcons';
import { ScannerHeader } from '../components/scanner/ScannerHeader';
import { PlateFrame } from '../components/scanner/PlateFrame';
import { NutrientChips, type DetectedMacros } from '../components/scanner/NutrientChips';
import { ShutterButton } from '../components/scanner/ShutterButton';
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

const CONFETTI_DOTS = [
  { left: '14%', top: '24%', size: 9, bg: '#C9F2D9', delay: '0ms' },
  { left: '82%', top: '20%', size: 10, bg: '#FFD84D', delay: '320ms' },
  { left: '22%', top: '72%', size: 8, bg: '#FFB4A2', delay: '640ms' },
  { left: '78%', top: '68%', size: 9, bg: '#E3CCFF', delay: '920ms' },
  { left: '50%', top: '16%', size: 7, bg: '#BDE6FF', delay: '480ms' },
  { left: '66%', top: '80%', size: 8, bg: '#FFE98A', delay: '1150ms' },
  { left: '34%', top: '32%', size: 7, bg: '#6EE7B7', delay: '800ms' },
];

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

  // Visual polish / animation states
  const [isSnapping, setIsSnapping] = useState(false);
  const [flashKey, setFlashKey] = useState(0);
  const [flipRotation, setFlipRotation] = useState(0);
  const [detectedMacros, setDetectedMacros] = useState<DetectedMacros | null>(null);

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
    setDetectedMacros(null);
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
    setDetectedMacros(null);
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

      // Animate nutrient chips pop-in & count-up briefly before navigating to Scan Result
      if (result.is_food && Array.isArray(result.items) && result.items.length > 0) {
        setDetectedMacros({
          protein: Math.round(result.items.reduce((s, it) => s + (Number(it.protein_g) || 0), 0)),
          carbs: Math.round(result.items.reduce((s, it) => s + (Number(it.carbs_g) || 0), 0)),
          fat: Math.round(result.items.reduce((s, it) => s + (Number(it.fat_g) || 0), 0)),
        });
        await new Promise((resolve) => window.setTimeout(resolve, 750));
      } else {
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      }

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
      setDetectedMacros(null);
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
      setDetectedMacros(null);

      // Auto-trigger AI scan right away for gallery uploads
      void runRecognition(dataUrl, blob, { description: '', tags: [] });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not prepare that photo.';
      setScanError(message);
      showToast(message);
    }
  };

  const handleSnap = () => {
    const video = videoRef.current;
    if (isProcessing || capturedImageUrl || isSnapping) return;
    if (!video || !cameraActive || !video.videoWidth || !video.videoHeight) {
      const message = 'The camera does not have a frame yet. Wait a moment, or upload a photo.';
      setScanError(message);
      showToast(message);
      return;
    }

    // Trigger corner snap-in + 100ms white camera flash before freezing frame
    setIsSnapping(true);
    setFlashKey((k) => k + 1);

    try {
      const dataUrl = freezeFrame(video, video.videoWidth, video.videoHeight);
      const blob = dataUrlToBlob(dataUrl);
      window.setTimeout(() => {
        if (videoRef.current) {
          try {
            videoRef.current.pause();
          } catch {}
        }
        setIsSnapping(false);
        setCapturedImageUrl(dataUrl);
        setSnapshot({ dataUrl, blob });
        setScanError(null);
        setDescription('');
        setSelectedTags([]);
        setDetectedMacros(null);
      }, 130);
    } catch (error) {
      setIsSnapping(false);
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
    setDetectedMacros(null);
    if (videoRef.current && streamRef.current) {
      void videoRef.current.play().catch(() => undefined);
    }
  };

  const handleBack = () => {
    analysisAbortRef.current?.abort();
    analysisAbortRef.current = null;
    stopStream();
    onNavigate('Home');
  };

  const handleFlipCamera = () => {
    if (isProcessing) return;
    setFlipRotation((deg) => deg + 180);
    setCameraFacing((facing) => (facing === 'environment' ? 'user' : 'environment'));
    showToast('Switched camera');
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
    borderRadius: 16,
    border: '1px solid rgba(27, 35, 64, 0.12)',
    backgroundColor: '#F5F3EE',
    color: '#1B2340',
    fontSize: 15,
    outline: 'none',
  };

  return (
    <div
      className={
        capturedImageUrl && !isProcessing
          ? 'relative min-h-[100dvh] w-full overflow-y-auto overscroll-y-contain flex flex-col justify-between pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]'
          : 'fixed inset-0 h-[100dvh] w-full overflow-hidden overscroll-none select-none flex flex-col justify-between pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]'
      }
      style={{
        background: 'linear-gradient(180deg, var(--scan-bg-top) 0%, var(--scan-bg-bottom) 100%)',
      }}
    >
      {/* Ambient blurred pastel blobs drifting slowly behind the screen */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden" style={{ zIndex: 0 }}>
        <div
          className="scan-blob scan-blob-a absolute rounded-full"
          style={{
            top: '-6%',
            left: '-14%',
            width: 240,
            height: 240,
            background: 'radial-gradient(circle, rgba(255, 233, 138, 0.42) 0%, rgba(255, 216, 77, 0) 70%)',
            filter: 'blur(34px)',
          }}
        />
        <div
          className="scan-blob scan-blob-b absolute rounded-full"
          style={{
            top: '34%',
            right: '-16%',
            width: 250,
            height: 250,
            background: 'radial-gradient(circle, rgba(201, 242, 217, 0.48) 0%, rgba(232, 251, 239, 0) 70%)',
            filter: 'blur(38px)',
          }}
        />
        <div
          className="scan-blob scan-blob-c absolute rounded-full"
          style={{
            bottom: '-8%',
            left: '14%',
            width: 260,
            height: 260,
            background: 'radial-gradient(circle, rgba(227, 204, 255, 0.42) 0%, rgba(247, 238, 255, 0) 70%)',
            filter: 'blur(40px)',
          }}
        />
      </div>

      {/* Hidden file input for Photo Library / Gallery (no capture attribute so it opens Gallery) */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleGalleryChange}
      />

      {/* Top Bar: Back, "Scan Your Meal" yellow gradient pill, Flash toggle */}
      <ScannerHeader
        onBack={handleBack}
        flashOn={flashOn}
        onToggleFlash={() => {
          setFlashOn((prev) => {
            const next = !prev;
            showToast(next ? 'Flash enabled' : 'Flash off');
            return next;
          });
        }}
        isProcessing={isProcessing}
        hasCapturedPhoto={Boolean(capturedImageUrl)}
      />

      {/* Camera Viewport wrapped in a thin slowly rotating pastel gradient border (yellow -> mint -> lavender) */}
      <div
        className="scan-enter relative self-center shrink-0"
        style={{
          animationDelay: '60ms',
          zIndex: 2,
          height: capturedImageUrl && !isProcessing ? 'min(44vh, 350px)' : undefined,
          flex: capturedImageUrl && !isProcessing ? '0 0 auto' : '1 1 0%',
          minHeight: capturedImageUrl && !isProcessing ? 210 : 180,
          width: 'calc(100% - 28px)',
          maxWidth: 460,
          marginTop: 6,
          marginBottom: 6,
          padding: 2.5,
          borderRadius: 34,
          overflow: 'hidden',
          boxShadow: '0 12px 32px rgba(27, 35, 64, 0.1)',
        }}
      >
        {/* Rotating pastel gradient ring behind viewport */}
        <div
          aria-hidden="true"
          className="scan-border-spin pointer-events-none absolute"
          style={{
            top: '50%',
            left: '50%',
            width: '180%',
            height: '180%',
            background:
              'conic-gradient(from 0deg, #FFE98A 0deg, #FFD84D 85deg, #C9F2D9 180deg, #E3CCFF 275deg, #FFE98A 360deg)',
          }}
        />

        {/* Inner rounded 32px camera surface */}
        <div
          className="touch-none relative flex h-full w-full items-center justify-center overflow-hidden"
          style={{
            borderRadius: 31.5,
            backgroundColor: !cameraActive && !capturedImageUrl ? '#ECEAE4' : '#1E1E22',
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
              backgroundColor: '#1E1E22',
              visibility: capturedImageUrl ? 'hidden' : 'visible',
            }}
          />

          {/* Captured frozen photo (shrinks subtly while analysing + shimmer overlay) */}
          {capturedImageUrl && (
            <div
              className="absolute inset-0 overflow-hidden"
              style={{
                borderRadius: isProcessing ? 26 : 0,
                transform: isProcessing ? 'scale(0.95)' : 'scale(1)',
                transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 320ms ease',
              }}
            >
              <img
                src={capturedImageUrl}
                alt="Captured meal snapshot"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              {isProcessing && (
                <div
                  aria-hidden="true"
                  className="scan-shimmer pointer-events-none absolute inset-y-0 w-1/2"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,248,225,0.42) 50%, rgba(255,255,255,0) 100%)',
                  }}
                />
              )}
            </div>
          )}

          {/* Subtle soft vignette over live camera preview */}
          {cameraActive && !capturedImageUrl && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at center, rgba(27, 35, 64, 0) 56%, rgba(27, 35, 64, 0.34) 100%)',
              }}
            />
          )}

          {/* Quick 100ms white camera shutter flash */}
          {flashKey > 0 && (
            <div
              key={flashKey}
              aria-hidden="true"
              className="scan-flash-overlay pointer-events-none absolute inset-0"
              style={{ backgroundColor: '#FFFFFF', zIndex: 18 }}
            />
          )}

          {/* Retake pill over frozen review photo */}
          {capturedImageUrl && !isProcessing && (
            <Pressable
              onPress={retake}
              accessibilityRole="button"
              accessibilityLabel="Retake photo"
              style={{
                position: 'absolute',
                left: 14,
                bottom: 14,
                zIndex: 6,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                height: 40,
                paddingHorizontal: 16,
                borderRadius: 999,
                backgroundColor: 'rgba(255, 255, 255, 0.78)',
                backdropFilter: 'blur(16px)' as any,
                WebkitBackdropFilter: 'blur(16px)' as any,
                borderWidth: 1,
                borderColor: 'rgba(255, 255, 255, 0.9)',
                boxShadow: '0 6px 18px rgba(27, 35, 64, 0.16)',
                cursor: 'pointer' as const,
              }}
            >
              <RetakeCameraIcon frameColor="#1B2340" arrowColor="#D97706" size={18} />
              <Txt s={13} w="700" color="#1B2340">Retake</Txt>
            </Pressable>
          )}

          {/* Colored breathing PlateFrame + ScanLine + Cycling glass Hint Chip */}
          <PlateFrame
            visible={cameraActive && !capturedImageUrl}
            snapping={isSnapping}
            foodDetected={Boolean(detectedMacros)}
          />

          {/* Camera off / blocked empty state */}
          {!cameraActive && !capturedImageUrl && (
            <View style={{ paddingHorizontal: 28, alignItems: 'center', width: '100%', maxWidth: 320 }}>
              <div
                className="flex items-center justify-center rounded-full mb-4"
                style={{
                  width: 72,
                  height: 72,
                  background: 'linear-gradient(135deg, var(--scan-yellow-start) 0%, var(--scan-yellow-end) 100%)',
                  boxShadow: 'var(--scan-yellow-shadow)',
                  border: '1.5px solid rgba(255, 255, 255, 0.85)',
                }}
              >
                <Icon name="camera" size={30} color="#1B2340" />
              </div>
              <Txt s={17} w="800" color="#1B2340" style={{ textAlign: 'center' }}>
                Camera is off
              </Txt>
              <Txt s={13} color="#6B7280" style={{ marginTop: 6, textAlign: 'center', lineHeight: 19 }}>
                {cameraError || 'Allow camera access in your browser, or pick a meal photo instead.'}
              </Txt>
              <Pressable
                onPress={openGallery}
                accessibilityRole="button"
                style={{
                  marginTop: 18,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  height: 44,
                  paddingHorizontal: 22,
                  borderRadius: 999,
                  background: 'linear-gradient(135deg, #FFE98A 0%, #FFD84D 100%)',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.8)',
                  boxShadow: '0 8px 24px rgba(255, 216, 77, 0.35)',
                  cursor: 'pointer' as const,
                }}
              >
                <Icon name="plus" size={16} color="#1B2340" />
                <Txt s={14} w="800" color="#1B2340">Choose a photo</Txt>
              </Pressable>
            </View>
          )}

          {/* Analysing overlay with floating nutrient confetti dots, progress bar & Cancel button */}
          {isProcessing && (
            <div
              className="absolute inset-0 flex flex-col items-center justify-center p-6"
              style={{
                backgroundColor: 'rgba(27, 35, 64, 0.68)',
                backdropFilter: 'blur(6px)',
                WebkitBackdropFilter: 'blur(6px)',
                zIndex: 14,
              }}
            >
              {/* Floating nutrient-colored confetti dots */}
              {CONFETTI_DOTS.map((dot, idx) => (
                <span
                  key={idx}
                  aria-hidden="true"
                  className="scan-confetti pointer-events-none absolute rounded-full"
                  style={{
                    left: dot.left,
                    top: dot.top,
                    width: dot.size,
                    height: dot.size,
                    backgroundColor: dot.bg,
                    animationDelay: dot.delay,
                    boxShadow: `0 0 10px ${dot.bg}`,
                  }}
                />
              ))}

              <Txt s={32} w="800" color="#FFFFFF">
                {Math.floor(progress)}%
              </Txt>
              <Txt s={14} w="700" color="#FFF8E1" style={{ marginTop: 6, textAlign: 'center' }}>
                {status}
              </Txt>
              <div
                className="w-full overflow-hidden rounded-full mt-4"
                style={{
                  maxWidth: 280,
                  height: 10,
                  backgroundColor: 'rgba(255, 255, 255, 0.24)',
                }}
              >
                <div
                  style={{
                    width: `${progress}%`,
                    height: '100%',
                    borderRadius: 999,
                    background: 'linear-gradient(90deg, #C9F2D9 0%, #FFE98A 55%, #FFD84D 100%)',
                    transition: 'width 120ms linear',
                  }}
                />
              </div>
              <ActivityIndicator color="#FFE98A" size="small" style={{ marginTop: 14 }} />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel analysis"
                onPress={handleCancelAnalysis}
                style={({ pressed }: { pressed: boolean }) => ({
                  marginTop: 20,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  height: 38,
                  paddingHorizontal: 20,
                  borderRadius: 999,
                  backgroundColor: 'rgba(255, 255, 255, 0.16)',
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.45)',
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                  cursor: 'pointer' as const,
                })}
              >
                <Icon name="close" size={13} color="#FFFFFF" />
                <Txt s={13} w="700" color="#FFFFFF">Cancel</Txt>
              </Pressable>
            </div>
          )}
        </div>
      </div>

      {/* Post-capture details sheet (when photo frozen & waiting for user to tap Analyze) */}
      {capturedImageUrl && !isProcessing && (
        <View
          style={{
            width: '100%',
            maxWidth: 460,
            alignSelf: 'center',
            paddingHorizontal: 20,
            paddingTop: 20,
            paddingBottom: 'calc(20px + env(safe-area-inset-bottom))' as any,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            backgroundColor: 'rgba(255, 255, 255, 0.88)',
            backdropFilter: 'blur(16px)' as any,
            WebkitBackdropFilter: 'blur(16px)' as any,
            borderWidth: 1,
            borderColor: 'rgba(255, 255, 255, 0.95)',
            boxShadow: '0 -8px 28px rgba(27, 35, 64, 0.06)',
            marginTop: 6,
            gap: 12,
            zIndex: 3,
          }}
        >
          <View style={{ gap: 2 }}>
            <Txt s={18} w="800" color="#1B2340">Add details</Txt>
            <Txt s={13} color="#6B7280">Optional. Helps the AI estimate portions more accurately.</Txt>
          </View>

          <input
            aria-label="Describe your meal (optional)"
            placeholder="e.g. Nasi lemak ayam goreng"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            style={inputStyle}
          />

          <View style={{ gap: 8 }}>
            <Txt s={12} w="700" color="#6B7280">Portion & cooking</Txt>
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
                      minHeight: 34,
                      paddingHorizontal: 12,
                      borderRadius: 999,
                      background: active
                        ? 'linear-gradient(135deg, #FFE98A 0%, #FFD84D 100%)'
                        : '#FFFFFF',
                      borderWidth: 1,
                      borderColor: active ? '#F5C428' : 'rgba(27, 35, 64, 0.12)',
                      cursor: 'pointer' as const,
                    }}
                  >
                    {active ? <Icon name="check" size={13} color="#1B2340" /> : null}
                    <Txt s={12} w={active ? '700' : '500'} color="#1B2340">
                      {tag}
                    </Txt>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {scanError ? (
            <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, backgroundColor: '#FDE1D8' }}>
              <Txt s={13} color="#B42318">{scanError}</Txt>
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
              height: 50,
              borderRadius: 999,
              background: 'linear-gradient(135deg, #FFE98A 0%, #FFD84D 100%)',
              boxShadow: '0 8px 24px rgba(255, 216, 77, 0.35)',
              cursor: 'pointer' as const,
            }}
          >
            <Icon name="sparkles" size={18} color="#1B2340" />
            <Txt s={15} w="800" color="#1B2340">Analyze meal</Txt>
          </Pressable>
        </View>
      )}

      {/* Headline, Nutrient Preview Chips & Bottom Controls (visible in live camera & during analysis transition) */}
      {(!capturedImageUrl || isProcessing) && (
        <div className="relative flex flex-col items-center gap-2 pb-2 shrink-0" style={{ zIndex: 3 }}>
          {/* Headline: "Good food. Great focus." with gradient "focus" */}
          <div
            className="scan-enter flex flex-col items-center px-5 text-center"
            style={{ animationDelay: '120ms' }}
          >
            <h2
              style={{
                margin: 0,
                fontSize: 21,
                fontWeight: 800,
                letterSpacing: '-0.025em',
                color: 'var(--scan-navy)',
                lineHeight: 1.2,
              }}
            >
              Good food. Great <span className="scan-focus-gradient">focus</span>.
            </h2>
            {cameraActive && !isProcessing ? (
              <p
                style={{
                  margin: '3px 0 0',
                  fontSize: 12.5,
                  color: 'var(--scan-muted)',
                  fontWeight: 500,
                }}
              >
                Tap the shutter when your plate looks good.
              </p>
            ) : null}
            {scanError && !isProcessing ? (
              <div
                className="mt-2 px-3.5 py-2 rounded-xl"
                style={{ backgroundColor: '#FDE1D8', maxWidth: 360 }}
              >
                <Txt s={12} w="600" color="#B42318" style={{ textAlign: 'center' }}>
                  {scanError}
                </Txt>
              </div>
            ) : null}
          </div>

          {/* Decorative / animated Protein · Carbs · Fats pastel chips */}
          <NutrientChips macros={detectedMacros} animationDelay="180ms" />

          {/* Bottom Controls: Flip (mint) · ShutterButton (yellow/navy) · Gallery (lavender) */}
          {!isProcessing && (
            <div
              className="scan-enter flex items-center justify-around w-full max-w-[420px] px-7 pt-1"
              style={{ animationDelay: '240ms' }}
            >
              {/* Flip Card — Mint tinted icon, rotates 180° on tap */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Flip camera"
                onPress={handleFlipCamera}
                disabled={isProcessing}
                style={({ pressed }: { pressed: boolean }) => ({
                  minWidth: 64,
                  alignItems: 'center',
                  opacity: isProcessing ? 0.55 : 1,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                  cursor: 'pointer' as const,
                })}
              >
                <div
                  className="flex items-center justify-center"
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 18,
                    backgroundColor: '#FFFFFF',
                    border: '1px solid rgba(21, 128, 61, 0.14)',
                    boxShadow: '0 6px 18px rgba(27, 35, 64, 0.08)',
                  }}
                >
                  <div
                    className="flex items-center justify-center"
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      background: 'linear-gradient(135deg, var(--scan-protein-start) 0%, var(--scan-protein-end) 100%)',
                      transform: `rotate(${flipRotation}deg)`,
                      transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    <FlipCameraIcon frameColor="#15803D" arrowColor="#0E6B9A" size={22} />
                  </div>
                </div>
                <Txt s={11} w="600" color="#6B7280" style={{ marginTop: 5 }}>
                  Flip
                </Txt>
              </Pressable>

              {/* Center Yellow Gradient ShutterButton */}
              <ShutterButton
                onPress={handleSnap}
                disabled={isProcessing}
                cameraActive={cameraActive}
              />

              {/* Gallery Card — Lavender tinted icon, lifts slightly on press */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open gallery"
                onPress={openGallery}
                disabled={isProcessing}
                style={({ pressed }: { pressed: boolean }) => ({
                  minWidth: 64,
                  alignItems: 'center',
                  opacity: isProcessing ? 0.55 : 1,
                  transform: [{ translateY: pressed ? -3 : 0 }],
                  transition: 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)',
                  cursor: 'pointer' as const,
                })}
              >
                <div
                  className="flex items-center justify-center"
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 18,
                    backgroundColor: '#FFFFFF',
                    border: '1px solid rgba(107, 33, 168, 0.14)',
                    boxShadow: '0 6px 18px rgba(27, 35, 64, 0.08)',
                  }}
                >
                  <div
                    className="flex items-center justify-center"
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      background: 'linear-gradient(135deg, var(--scan-magic-start) 0%, var(--scan-magic-end) 100%)',
                    }}
                  >
                    <GalleryFoodIcon
                      frameColor="#6B21A8"
                      accentColor="#F4BE19"
                      mountainColor="#D8B4FE"
                      size={24}
                    />
                  </div>
                </div>
                <Txt s={11} w="600" color="#6B7280" style={{ marginTop: 5 }}>
                  Gallery
                </Txt>
              </Pressable>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
