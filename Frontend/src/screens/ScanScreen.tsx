import React, { useState, useEffect, useRef } from 'react';
import { View, Pressable, ActivityIndicator } from 'react-native-web';
import { useApp, type CapturedMeal } from '../context/AppContext';
import { Txt, Icon } from '../ui';
import { FlipCameraIcon, GalleryFoodIcon, RetakeCameraIcon } from '../components/CameraIcons';
import { ScannerHeader } from '../components/scanner/ScannerHeader';
import { PlateFrame } from '../components/scanner/PlateFrame';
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

type TagCategory = 'rice' | 'sauce' | 'cookMint' | 'cookSky';

const MAX_DIMENSION = 512;
const JPEG_QUALITY = 0.75;

const TAG_ITEMS: { label: string; category: TagCategory }[] = [
  { label: 'Half rice', category: 'rice' },
  { label: 'Less rice', category: 'rice' },
  { label: 'Extra rice', category: 'rice' },
  { label: 'Less oil / gravy', category: 'sauce' },
  { label: 'Extra sambal / sauce', category: 'sauce' },
  { label: 'Deep-fried', category: 'cookMint' },
  { label: 'Steamed / Soup', category: 'cookSky' },
];

const TAG_THEME: Record<
  TagCategory,
  { gradient: string; ink: string; border: string; activeBorder: string }
> = {
  rice: {
    gradient: 'linear-gradient(135deg, var(--scan-carbs-start) 0%, var(--scan-carbs-end) 100%)',
    ink: 'var(--scan-carbs-ink)',
    border: 'rgba(161, 98, 7, 0.25)',
    activeBorder: 'var(--scan-carbs-end)',
  },
  sauce: {
    gradient: 'linear-gradient(135deg, var(--scan-fats-start) 0%, var(--scan-fats-end) 100%)',
    ink: 'var(--scan-fats-ink)',
    border: 'rgba(180, 35, 24, 0.22)',
    activeBorder: 'var(--scan-fats-end)',
  },
  cookMint: {
    gradient: 'linear-gradient(135deg, var(--scan-protein-start) 0%, var(--scan-protein-end) 100%)',
    ink: 'var(--scan-protein-ink)',
    border: 'rgba(21, 128, 61, 0.22)',
    activeBorder: 'var(--scan-protein-end)',
  },
  cookSky: {
    gradient: 'linear-gradient(135deg, var(--scan-info-start) 0%, var(--scan-info-end) 100%)',
    ink: 'var(--scan-info-ink)',
    border: 'rgba(14, 107, 154, 0.22)',
    activeBorder: 'var(--scan-info-end)',
  },
};

const CONFETTI_DOTS = [
  { left: '14%', top: '24%', size: 9, bg: 'var(--scan-protein-end)', delay: '0ms' },
  { left: '82%', top: '20%', size: 10, bg: 'var(--scan-yellow-end)', delay: '320ms' },
  { left: '22%', top: '72%', size: 8, bg: 'var(--scan-fats-end)', delay: '640ms' },
  { left: '78%', top: '68%', size: 9, bg: 'var(--scan-magic-end)', delay: '920ms' },
  { left: '50%', top: '16%', size: 7, bg: 'var(--scan-info-end)', delay: '480ms' },
  { left: '66%', top: '80%', size: 8, bg: 'var(--scan-yellow-start)', delay: '1150ms' },
  { left: '34%', top: '32%', size: 7, bg: 'var(--scan-protein-end)', delay: '800ms' },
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
  const [retakeRotation, setRetakeRotation] = useState(0);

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

  // If navigated here from "Choose from gallery" on the No Food screen, open the picker automatically
  useEffect(() => {
    try {
      if (sessionStorage.getItem('caloriesnap_open_gallery') === '1') {
        sessionStorage.removeItem('caloriesnap_open_gallery');
        window.setTimeout(() => {
          galleryInputRef.current?.click();
        }, 120);
      }
    } catch {
      /* ignore sessionStorage restrictions */
    }
  }, []);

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
    setRetakeRotation((deg) => deg + 180);
    window.setTimeout(() => {
      setSnapshot(null);
      setCapturedImageUrl(null);
      setScanError(null);
      setProgress(0);
      setDescription('');
      setSelectedTags([]);
      if (videoRef.current && streamRef.current) {
        void videoRef.current.play().catch(() => undefined);
      }
    }, 180);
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

  const isReviewMode = Boolean(capturedImageUrl) && !isProcessing;

  return (
    <div
      className={
        isReviewMode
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

      {/* Camera / Review Photo Viewport with 32px rounded frame & soft pastel gradient border */}
      <div
        className="scan-enter relative self-center shrink-0"
        style={{
          animationDelay: '60ms',
          zIndex: 2,
          height: isReviewMode ? 'min(42dvh, 330px)' : undefined,
          flex: isReviewMode ? '0 0 auto' : '1 1 0%',
          minHeight: isReviewMode ? 210 : 180,
          width: 'calc(100% - 28px)',
          maxWidth: 390,
          marginTop: 8,
          marginBottom: 8,
          padding: 2.5,
          borderRadius: 34,
          overflow: 'hidden',
          boxShadow: '0 12px 32px rgba(27, 35, 64, 0.1)',
        }}
      >
        {/* Rotating pastel gradient border (yellow -> mint -> lavender) */}
        <div
          aria-hidden="true"
          className="scan-border-spin pointer-events-none absolute"
          style={{
            top: '50%',
            left: '50%',
            width: '180%',
            height: '180%',
            background:
              'conic-gradient(from 0deg, var(--scan-yellow-start) 0deg, var(--scan-yellow-end) 85deg, var(--scan-protein-end) 180deg, var(--scan-magic-end) 275deg, var(--scan-yellow-start) 360deg)',
          }}
        />

        {/* Inner rounded 32px viewport */}
        <div
          className="touch-none relative flex h-full w-full items-center justify-center overflow-hidden"
          style={{
            borderRadius: 31.5,
            backgroundColor: !cameraActive && !capturedImageUrl ? 'var(--scan-bg-top)' : '#1E1E22',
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

          {/* Full uncropped captured photo (object-fit: contain) over a blurred copy backdrop */}
          {capturedImageUrl && (
            <div
              className="absolute inset-0 overflow-hidden flex items-center justify-center"
              style={{
                borderRadius: isProcessing ? 26 : 0,
                transform: isProcessing ? 'scale(0.95)' : 'scale(1)',
                transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 320ms ease',
              }}
            >
              {/* Blurred backdrop fills any empty letterbox areas softly */}
              <img
                src={capturedImageUrl}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover"
                style={{ filter: 'blur(22px)', transform: 'scale(1.14)', opacity: 0.85 }}
              />
              {/* Full photo without cropping */}
              <img
                src={capturedImageUrl}
                alt="Captured meal snapshot"
                className="relative w-full h-full object-contain"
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

          {/* Glass Retake pill at bottom-left of review photo — icon rotates 180° on tap */}
          {isReviewMode && (
            <Pressable
              onPress={retake}
              accessibilityRole="button"
              accessibilityLabel="Retake photo"
              style={({ pressed }: { pressed: boolean }) => ({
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
                backgroundColor: 'rgba(255, 255, 255, 0.76)',
                backdropFilter: 'blur(16px)' as any,
                WebkitBackdropFilter: 'blur(16px)' as any,
                borderWidth: 1,
                borderColor: 'var(--scan-glass-border)',
                boxShadow: '0 6px 18px rgba(27, 35, 64, 0.16)',
                transform: [{ scale: pressed ? 0.96 : 1 }],
                cursor: 'pointer' as const,
              })}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transform: `rotate(${retakeRotation}deg)`,
                  transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <RetakeCameraIcon frameColor="#1B2340" arrowColor="#A16207" size={18} />
              </div>
              <Txt s={13} w="700" color="var(--scan-navy)">Retake</Txt>
            </Pressable>
          )}

          {/* Colored breathing PlateFrame + ScanLine + Cycling glass Hint Chip */}
          <PlateFrame
            visible={cameraActive && !capturedImageUrl}
            snapping={isSnapping}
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
                  border: '1.5px solid var(--scan-glass-border)',
                }}
              >
                <Icon name="camera" size={30} color="#1B2340" />
              </div>
              <Txt s={17} w="800" color="var(--scan-navy)" style={{ textAlign: 'center' }}>
                Camera is off
              </Txt>
              <Txt s={13} color="var(--scan-muted)" style={{ marginTop: 6, textAlign: 'center', lineHeight: 19 }}>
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
                  background: 'linear-gradient(135deg, var(--scan-yellow-start) 0%, var(--scan-yellow-end) 100%)',
                  borderWidth: 1,
                  borderColor: 'var(--scan-glass-border)',
                  boxShadow: 'var(--scan-yellow-shadow)',
                  cursor: 'pointer' as const,
                }}
              >
                <Icon name="plus" size={16} color="#1B2340" />
                <Txt s={14} w="800" color="var(--scan-navy)">Choose a photo</Txt>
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
                  }}
                />
              ))}

              <Txt s={32} w="800" color="#FFFFFF">
                {Math.floor(progress)}%
              </Txt>
              <Txt s={14} w="700" color="var(--scan-bg-bottom)" style={{ marginTop: 6, textAlign: 'center' }}>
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
                    background:
                      'linear-gradient(90deg, var(--scan-protein-end) 0%, var(--scan-yellow-start) 55%, var(--scan-yellow-end) 100%)',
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

      {/* Photo Review Bottom Sheet ("Add details") — white glass card, 32px top corners, drag handle, spring slide-up */}
      {isReviewMode && (
        <div
          className="scan-sheet-enter relative w-full self-center flex flex-col gap-3.5 px-5 pt-3"
          style={{
            maxWidth: 430,
            marginTop: 6,
            paddingBottom: 'calc(76px + env(safe-area-inset-bottom))',
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            backgroundColor: 'rgba(255, 255, 255, 0.78)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            borderTop: '1px solid var(--scan-glass-border)',
            borderLeft: '1px solid var(--scan-glass-border)',
            borderRight: '1px solid var(--scan-glass-border)',
            boxShadow: '0 -10px 30px rgba(27, 35, 64, 0.08)',
            zIndex: 3,
          }}
        >
          {/* Small centered drag handle */}
          <div
            aria-hidden="true"
            className="self-center rounded-full mb-1"
            style={{
              width: 40,
              height: 4,
              backgroundColor: 'rgba(27, 35, 64, 0.16)',
            }}
          />

          {/* Heading "Add details" in deep navy with gradient sparkle icon + subtext */}
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none">
                <defs>
                  <linearGradient id="add-details-sparkle" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FFD84D" />
                    <stop offset="50%" stopColor="#15803D" />
                    <stop offset="100%" stopColor="#6B21A8" />
                  </linearGradient>
                </defs>
                <path
                  d="M12 2.5 14.4 9.1 21 11.5 14.4 13.9 12 20.5 9.6 13.9 3 11.5 9.6 9.1 12 2.5Z"
                  fill="url(#add-details-sparkle)"
                />
              </svg>
              <Txt s={18} w="800" color="var(--scan-navy)">Add details</Txt>
            </div>
            <Txt s={13} color="var(--scan-muted)">
              Optional. Helps the AI estimate portions more accurately.
            </Txt>
          </div>

          {/* 20px cream text input with yellow glow on focus */}
          <input
            aria-label="Describe your meal (optional)"
            placeholder="e.g. Nasi lemak ayam goreng"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="scan-detail-input"
          />

          {/* Pastel category-colored "Portion & cooking" chips */}
          <div className="flex flex-col gap-2">
            <Txt s={12} w="700" color="var(--scan-muted)">Portion &amp; cooking</Txt>
            <div className="flex flex-wrap gap-2">
              {TAG_ITEMS.map(({ label, category }) => {
                const active = selectedTags.includes(label);
                const theme = TAG_THEME[category];
                return (
                  <button
                    key={label}
                    type="button"
                    role="checkbox"
                    aria-checked={active}
                    onClick={() =>
                      setSelectedTags((current) =>
                        active ? current.filter((item) => item !== label) : [...current, label]
                      )
                    }
                    className={
                      active
                        ? 'scan-tag-pop flex items-center gap-1.5 px-3.5 py-1.5 rounded-full cursor-pointer'
                        : 'flex items-center gap-1.5 px-3.5 py-1.5 rounded-full cursor-pointer'
                    }
                    style={{
                      minHeight: 34,
                      background: active ? theme.gradient : '#FFFFFF',
                      border: `1.5px solid ${active ? theme.activeBorder : theme.border}`,
                      color: active ? theme.ink : 'var(--scan-navy)',
                      fontSize: 12,
                      fontWeight: active ? 700 : 600,
                      boxShadow: active ? '0 3px 10px rgba(27, 35, 64, 0.08)' : 'none',
                    }}
                  >
                    {active ? <Icon name="check" size={13} color="currentColor" /> : null}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {scanError ? (
            <div
              className="px-3.5 py-2.5 rounded-2xl"
              style={{ backgroundColor: 'var(--scan-fats-start)' }}
            >
              <Txt s={13} w="600" color="var(--scan-fats-ink)">{scanError}</Txt>
            </div>
          ) : null}

          {/* Full-width yellow gradient "Analyze meal" button with 3s shimmer & 0.97 press scale */}
          <Pressable
            onPress={handleAnalyzeClick}
            accessibilityRole="button"
            style={({ pressed }: { pressed: boolean }) => ({
              position: 'relative',
              overflow: 'hidden',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              height: 52,
              marginTop: 4,
              borderRadius: 999,
              background: 'linear-gradient(135deg, var(--scan-yellow-start) 0%, var(--scan-yellow-end) 100%)',
              borderWidth: 1,
              borderColor: 'var(--scan-glass-border)',
              boxShadow: 'var(--scan-yellow-shadow)',
              transform: [{ scale: pressed ? 0.97 : 1 }],
              transition: 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)',
              cursor: 'pointer' as const,
            })}
          >
            <div
              aria-hidden="true"
              className="scan-btn-shimmer pointer-events-none absolute inset-y-0 w-1/3"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.65) 50%, rgba(255,255,255,0) 100%)',
              }}
            />
            <Icon name="sparkles" size={18} color="#1B2340" />
            <Txt s={15} w="800" color="var(--scan-navy)">Analyze meal</Txt>
          </Pressable>
        </div>
      )}

      {/* Headline & Bottom Controls (live camera / analyzing — nutrient chips removed) */}
      {!isReviewMode && (
        <div className="relative flex flex-col items-center gap-2.5 pb-2 shrink-0" style={{ zIndex: 3 }}>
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
                style={{ backgroundColor: 'var(--scan-fats-start)', maxWidth: 360 }}
              >
                <Txt s={12} w="600" color="var(--scan-fats-ink)" style={{ textAlign: 'center' }}>
                  {scanError}
                </Txt>
              </div>
            ) : null}
          </div>

          {/* Bottom Controls: Flip (mint) · ShutterButton (yellow/navy) · Gallery (lavender) */}
          {!isProcessing && (
            <div
              className="scan-enter flex items-center justify-around w-full max-w-[390px] px-7 pt-1"
              style={{ animationDelay: '180ms' }}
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
                <Txt s={11} w="600" color="var(--scan-muted)" style={{ marginTop: 5 }}>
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
                      accentColor="#FFD84D"
                      mountainColor="#E3CCFF"
                      size={24}
                    />
                  </div>
                </div>
                <Txt s={11} w="600" color="var(--scan-muted)" style={{ marginTop: 5 }}>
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
