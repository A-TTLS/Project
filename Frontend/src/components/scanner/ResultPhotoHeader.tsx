import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackArrowIcon, RetakeCameraIcon } from '../CameraIcons';

export type PhotoHeaderMode = 'fit' | 'full';

export interface ResultPhotoHeaderProps {
  photoUri?: string;
  altText: string;
  badgeLabel: string;
  backAriaLabel: string;
  onBack: () => void;
  onRetake: () => void;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  resetKey?: string | number | null;
}

const FIT_VH_RATIO = 0.38;
const FULL_VH_RATIO = 0.68;
const DIRECTION_LOCK_PX = 8;
const SNAP_DISTANCE_PX = 60;
const SNAP_RATIO = 0.25;
const FLICK_VELOCITY_PX_PER_MS = 0.5;
const SPRING_STIFFNESS = 300;
const SPRING_DAMPING = 30;
const HINT_FADE_DELAY_MS = 3000;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function CheckIcon({ size = 11, color = '#FFE98A' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path
        d="M5 12.5L9.5 17L19 7.5"
        stroke={color}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function UpArrowIcon({ size = 12, color = '#1B2340' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path
        d="M12 19V5M12 5L6 11M12 5L18 11"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Interactive two-state photo header for the AI meal result screen:
 * - State 'fit' (default): full phone width, ~38vh tall, object-fit: cover, rounded bottom edge fading into cream.
 * - State 'full': ~68vh tall, whole photo visible in a rounded 32px gradient-bordered frame (object-fit: contain)
 *   over a blurred copy of the same photo.
 * - Swipe UP anywhere on the header (fit -> full) and swipe DOWN (full -> fit) with live finger tracking,
 *   velocity/distance snapping, spring physics, haptic feedback, and tappable hint pill fallback.
 */
export function ResultPhotoHeader({
  photoUri,
  altText,
  badgeLabel,
  backAriaLabel,
  onBack,
  onRetake,
  scrollContainerRef,
  resetKey,
}: ResultPhotoHeaderProps) {
  const [mode, setMode] = useState<PhotoHeaderMode>('fit');
  const [hintDimmed, setHintDimmed] = useState(false);

  const headerRef = useRef<HTMLDivElement | null>(null);
  const coverImgRef = useRef<HTMLImageElement | null>(null);
  const coverFadeRef = useRef<HTMLDivElement | null>(null);
  const blurBackdropRef = useRef<HTMLImageElement | null>(null);
  const fullFadeRef = useRef<HTMLDivElement | null>(null);
  const containWrapRef = useRef<HTMLDivElement | null>(null);
  const frameBorderRef = useRef<HTMLDivElement | null>(null);
  const frameInnerRef = useRef<HTMLDivElement | null>(null);
  const containImgRef = useRef<HTMLImageElement | null>(null);
  const arrowRef = useRef<HTMLSpanElement | null>(null);

  const modeRef = useRef<PhotoHeaderMode>('fit');
  const progressRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const suppressNextHintClickRef = useRef<boolean>(false);

  const getHeights = useCallback(() => {
    const vh = typeof window !== 'undefined' && window.innerHeight > 0 ? window.innerHeight : 844;
    const fitH = Math.round(clamp(vh * FIT_VH_RATIO, 240, 380));
    const fullH = Math.round(clamp(vh * FULL_VH_RATIO, fitH + 140, 680));
    return { fitH, fullH, travelPx: Math.max(120, fullH - fitH) };
  }, []);

  const getScrollTop = useCallback(() => {
    const containerTop = scrollContainerRef.current?.scrollTop ?? 0;
    const windowTop = typeof window !== 'undefined' ? window.scrollY || document.documentElement.scrollTop || 0 : 0;
    return Math.max(containerTop, windowTop);
  }, [scrollContainerRef]);

  const resetHintIdleTimer = useCallback(() => {
    setHintDimmed(false);
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
    }
    hintTimerRef.current = window.setTimeout(() => {
      setHintDimmed(true);
    }, HINT_FADE_DELAY_MS);
  }, []);

  /**
   * Writes interpolated visual state directly to DOM nodes for smooth 60fps finger tracking and spring motion.
   */
  const applyProgress = useCallback(
    (rawP: number) => {
      progressRef.current = rawP;
      const { fitH, travelPx } = getHeights();
      const clamped = clamp(rawP, 0, 1);

      const headerEl = headerRef.current;
      if (headerEl) {
        const nextHeight = Math.max(fitH - 20, fitH + rawP * travelPx);
        headerEl.style.height = `${nextHeight}px`;
      }

      // Crossfade: sharp cover fades out, blurred backdrop + framed contain fade in
      if (coverImgRef.current) {
        coverImgRef.current.style.opacity = String(clamp(1 - clamped * 1.15, 0, 1));
      }
      if (coverFadeRef.current) {
        coverFadeRef.current.style.opacity = String(clamp(1 - clamped * 1.1, 0, 1));
      }
      if (blurBackdropRef.current) {
        blurBackdropRef.current.style.opacity = String(clamp(clamped * 1.15, 0, 1) * 0.72);
      }
      if (fullFadeRef.current) {
        fullFadeRef.current.style.opacity = String(clamp(clamped * 1.1, 0, 1));
      }

      if (containWrapRef.current) {
        const insetX = clamped * 16;
        const insetTop = clamped * 64;
        const insetBottom = clamped * 56;
        const scale = 0.96 + clamped * 0.04;
        const containOpacity = clamp((clamped - 0.06) / 0.62, 0, 1);

        containWrapRef.current.style.paddingLeft = `${insetX}px`;
        containWrapRef.current.style.paddingRight = `${insetX}px`;
        containWrapRef.current.style.paddingTop = `calc(${insetTop}px + env(safe-area-inset-top, 0px))`;
        containWrapRef.current.style.paddingBottom = `${insetBottom}px`;
        containWrapRef.current.style.opacity = String(containOpacity);
        containWrapRef.current.style.transform = `scale(${scale})`;

        if (containImgRef.current) {
          const nextHeight = Math.max(fitH - 20, fitH + rawP * travelPx);
          const availableH = Math.max(120, nextHeight - insetTop - insetBottom - 10);
          containImgRef.current.style.maxHeight = `${availableH}px`;
        }
      }

      if (frameBorderRef.current && frameInnerRef.current) {
        const radius = clamped * 32;
        const pad = clamped * 2.5;
        frameBorderRef.current.style.borderRadius = `${radius}px`;
        frameBorderRef.current.style.padding = `${pad}px`;
        frameInnerRef.current.style.borderRadius = `${Math.max(0, radius - pad)}px`;
      }

      if (arrowRef.current) {
        arrowRef.current.style.transform = `rotate(${clamped * 180}deg)`;
      }
    },
    [getHeights]
  );

  const cancelAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  /**
   * Animates progress from its current value to target (0 for fit, 1 for full)
   * using a damped spring (stiffness 300, damping 30) or a quick fade for reduced motion.
   */
  const snapToMode = useCallback(
    (targetMode: PhotoHeaderMode, initialVelocityProgressPerSec = 0) => {
      cancelAnimation();
      const targetP = targetMode === 'full' ? 1 : 0;
      const changed = targetMode !== modeRef.current;

      modeRef.current = targetMode;
      setMode(targetMode);
      resetHintIdleTimer();

      if (changed && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(10);
        } catch {
          /* ignore haptic errors on unsupported browsers */
        }
      }

      const startP = progressRef.current;
      if (Math.abs(targetP - startP) < 0.001 && Math.abs(initialVelocityProgressPerSec) < 0.01) {
        applyProgress(targetP);
        return;
      }

      if (prefersReducedMotion()) {
        const duration = 180;
        const startTime = performance.now();
        const stepFade = (now: number) => {
          const t = clamp((now - startTime) / duration, 0, 1);
          const eased = 1 - Math.pow(1 - t, 2);
          applyProgress(startP + (targetP - startP) * eased);
          if (t < 1) {
            rafRef.current = requestAnimationFrame(stepFade);
          } else {
            rafRef.current = null;
            applyProgress(targetP);
          }
        };
        rafRef.current = requestAnimationFrame(stepFade);
        return;
      }

      let position = startP;
      let velocity = clamp(initialVelocityProgressPerSec, -8, 8);
      let lastTime = performance.now();

      const stepSpring = (now: number) => {
        const dt = Math.min(0.032, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const force = -SPRING_STIFFNESS * (position - targetP);
        const dampingForce = -SPRING_DAMPING * velocity;
        const accel = force + dampingForce;

        velocity += accel * dt;
        position += velocity * dt;

        applyProgress(position);

        if (Math.abs(position - targetP) < 0.002 && Math.abs(velocity) < 0.015) {
          applyProgress(targetP);
          rafRef.current = null;
          return;
        }

        rafRef.current = requestAnimationFrame(stepSpring);
      };

      rafRef.current = requestAnimationFrame(stepSpring);
    },
    [applyProgress, cancelAnimation, resetHintIdleTimer]
  );

  // Reset to fit mode whenever a new meal/photo loads
  useEffect(() => {
    cancelAnimation();
    modeRef.current = 'fit';
    setMode('fit');
    applyProgress(0);
    resetHintIdleTimer();
  }, [resetKey, photoUri, applyProgress, cancelAnimation, resetHintIdleTimer]);

  // Keep height proportional on viewport resize/orientation change
  useEffect(() => {
    const onResize = () => {
      applyProgress(progressRef.current);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimation();
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
    };
  }, [applyProgress, cancelAnimation]);

  // Unified Pointer Events + native { passive: false } touchmove preventDefault on the whole photo header
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;

    let activePointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let lastY = 0;
    let lastTime = 0;
    let velocityPxPerMs = 0;
    let startProgress = 0;
    let startMode: PhotoHeaderMode = 'fit';
    let lockAxis: 'x' | 'y' | null = null;

    // Touch-move fallback tracker for iOS Safari scroll/pull-to-refresh blocking
    let touchStartX: number | null = null;
    let touchStartY: number | null = null;
    let touchActiveAtTop = false;

    const isControlTarget = (target: EventTarget | null) => {
      return target instanceof Element && Boolean(target.closest('[data-photo-control="true"]'));
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isControlTarget(e.target) || e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchActiveAtTop = getScrollTop() <= 1;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchActiveAtTop || touchStartX === null || touchStartY === null || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - touchStartX;
      const dy = e.touches[0].clientY - touchStartY;
      if (Math.abs(dy) > DIRECTION_LOCK_PX && Math.abs(dy) > Math.abs(dx)) {
        e.preventDefault();
      }
    };

    const onTouchEnd = () => {
      touchStartX = null;
      touchStartY = null;
      touchActiveAtTop = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (isControlTarget(e.target)) return;
      if (getScrollTop() > 1) return;

      cancelAnimation();
      resetHintIdleTimer();

      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      lastY = e.clientY;
      lastTime = performance.now();
      velocityPxPerMs = 0;
      startProgress = progressRef.current;
      startMode = modeRef.current;
      lockAxis = null;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (activePointerId === null || e.pointerId !== activePointerId) return;

      const deltaX = e.clientX - startX;
      const deltaY = e.clientY - startY;

      if (lockAxis === null) {
        if (Math.abs(deltaX) <= DIRECTION_LOCK_PX && Math.abs(deltaY) <= DIRECTION_LOCK_PX) {
          return;
        }
        if (Math.abs(deltaY) > Math.abs(deltaX)) {
          lockAxis = 'y';
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            /* ignore capture failures on synthetic events */
          }
        } else {
          lockAxis = 'x';
          return;
        }
      }

      if (lockAxis !== 'y') return;

      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      const instantVel = (e.clientY - lastY) / dt;
      velocityPxPerMs = velocityPxPerMs * 0.45 + instantVel * 0.55;
      lastY = e.clientY;
      lastTime = now;

      const { travelPx } = getHeights();
      // Dragging downward (deltaY > 0) pulls header open (0 -> 1); dragging upward (deltaY < 0) collapses (1 -> 0)
      const unclamped = startProgress + deltaY / travelPx;
      let nextP = unclamped;
      if (unclamped < 0) {
        nextP = unclamped * 0.18;
      } else if (unclamped > 1) {
        nextP = 1 + (unclamped - 1) * 0.18;
      }

      applyProgress(nextP);
    };

    const finishGesture = (e: PointerEvent, cancelled: boolean) => {
      if (activePointerId === null || e.pointerId !== activePointerId) return;

      const wasVerticalDrag = lockAxis === 'y';
      const deltaY = e.clientY - startY;

      try {
        if (el.hasPointerCapture(e.pointerId)) {
          el.releasePointerCapture(e.pointerId);
        }
      } catch {
        /* ignore release errors */
      }

      activePointerId = null;
      lockAxis = null;

      if (!wasVerticalDrag) return;

      // Prevent the hint pill's onClick from firing right after a swipe gesture
      suppressNextHintClickRef.current = true;
      window.setTimeout(() => {
        suppressNextHintClickRef.current = false;
      }, 80);

      if (cancelled) {
        snapToMode(startMode, 0);
        return;
      }

      const { travelPx } = getHeights();
      const distanceThreshold = Math.min(SNAP_DISTANCE_PX, travelPx * SNAP_RATIO);
      const velProgressPerSec = (velocityPxPerMs * 1000) / travelPx;

      let targetMode: PhotoHeaderMode = startMode;
      if (startMode === 'fit') {
        const expandedEnough =
          deltaY >= SNAP_DISTANCE_PX ||
          deltaY >= distanceThreshold ||
          velocityPxPerMs > FLICK_VELOCITY_PX_PER_MS;
        if (deltaY > 0 && expandedEnough) {
          targetMode = 'full';
        }
      } else {
        const collapsedEnough =
          deltaY <= -SNAP_DISTANCE_PX ||
          deltaY <= -distanceThreshold ||
          -velocityPxPerMs > FLICK_VELOCITY_PX_PER_MS;
        if (deltaY < 0 && collapsedEnough) {
          targetMode = 'fit';
        }
      }

      snapToMode(targetMode, velProgressPerSec);
    };

    const onPointerUp = (e: PointerEvent) => finishGesture(e, false);
    const onPointerCancel = (e: PointerEvent) => finishGesture(e, true);

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerCancel);

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);

      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerCancel);
    };
  }, [applyProgress, cancelAnimation, getHeights, getScrollTop, resetHintIdleTimer, snapToMode]);

  const handleHintClick = () => {
    if (suppressNextHintClickRef.current) return;
    snapToMode(modeRef.current === 'fit' ? 'full' : 'fit', 0);
  };

  const { fitH } = getHeights();

  return (
    <div
      ref={headerRef}
      className="result-photo-header"
      style={{
        position: 'relative',
        width: '100%',
        height: fitH,
        borderRadius: '0 0 32px 32px',
        overflow: 'hidden',
        backgroundColor: '#262938',
        boxShadow: '0 12px 30px rgba(27, 35, 64, 0.1)',
        boxSizing: 'border-box',
      }}
    >
      {photoUri ? (
        <>
          {/* Layer 1: Blurred copy of photo as backdrop for full-photo state */}
          <img
            ref={blurBackdropRef}
            src={photoUri}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="result-photo-img"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              filter: 'blur(24px) saturate(1.12)',
              transform: 'scale(1.16)',
              opacity: 0,
              pointerEvents: 'none',
            }}
          />

          {/* Soft cream fade for full-photo state */}
          <div
            ref={fullFadeRef}
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              opacity: 0,
              background:
                'linear-gradient(180deg, rgba(27,35,64,0.18) 0%, rgba(245,243,238,0.14) 46%, rgba(245,243,238,0.88) 92%, var(--scan-bg-top) 100%)',
            }}
          />

          {/* Layer 2: Edge-to-edge cover photo (default 'fit' state) */}
          <img
            ref={coverImgRef}
            src={photoUri}
            alt={altText}
            draggable={false}
            className="result-photo-img"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
              opacity: 1,
              pointerEvents: 'none',
            }}
          />

          {/* Soft gradient fade into cream background for 'fit' state */}
          <div
            ref={coverFadeRef}
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              opacity: 1,
              background:
                'linear-gradient(180deg, rgba(27,35,64,0.22) 0%, rgba(27,35,64,0) 34%, rgba(245,243,238,0) 56%, rgba(245,243,238,0.88) 92%, var(--scan-bg-top) 100%)',
            }}
          />

          {/* Layer 3: Full uncropped contain photo inside rounded 32px gradient-border frame */}
          <div
            ref={containWrapRef}
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxSizing: 'border-box',
              opacity: 0,
              transform: 'scale(0.96)',
              pointerEvents: 'none',
              willChange: 'opacity, transform',
            }}
          >
            <div
              ref={frameBorderRef}
              style={{
                maxWidth: '100%',
                maxHeight: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background:
                  'linear-gradient(135deg, var(--scan-yellow-end) 0%, var(--scan-protein-end) 50%, var(--scan-magic-end) 100%)',
                boxShadow: '0 14px 34px rgba(27, 35, 64, 0.22)',
                boxSizing: 'border-box',
                pointerEvents: 'none',
              }}
            >
              <div
                ref={frameInnerRef}
                style={{
                  width: '100%',
                  height: '100%',
                  maxWidth: '100%',
                  maxHeight: '100%',
                  overflow: 'hidden',
                  backgroundColor: 'rgba(27, 35, 64, 0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none',
                }}
              >
                <img
                  ref={containImgRef}
                  src={photoUri}
                  alt={altText}
                  draggable={false}
                  className="result-photo-img"
                  style={{
                    display: 'block',
                    width: 'auto',
                    height: 'auto',
                    maxWidth: '100%',
                    maxHeight: `${Math.max(120, fitH - 130)}px`,
                    objectFit: 'contain',
                    pointerEvents: 'none',
                  }}
                />
              </div>
            </div>
          </div>
        </>
      ) : (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'linear-gradient(135deg, var(--scan-carbs-start), var(--scan-magic-start))',
            color: 'var(--scan-navy)',
            gap: 6,
            pointerEvents: 'none',
          }}
        >
          <span style={{ fontSize: 38 }} aria-hidden="true">
            🍽️
          </span>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--scan-muted)' }}>
            Captured photo unavailable
          </span>
        </div>
      )}

      {/* Top Floating Glass Controls */}
      <div
        style={{
          position: 'absolute',
          zIndex: 3,
          top: 'calc(14px + env(safe-area-inset-top, 0px))',
          left: 16,
          right: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          pointerEvents: 'none',
        }}
      >
        <button
          type="button"
          data-photo-control="true"
          aria-label={backAriaLabel}
          onClick={onBack}
          className="scan-glass"
          style={{
            width: 42,
            height: 42,
            borderRadius: '50%',
            border: '1px solid var(--scan-glass-border)',
            boxShadow: '0 6px 18px rgba(27, 35, 64, 0.14)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
            padding: 0,
            pointerEvents: 'auto',
          }}
        >
          <BackArrowIcon color="#1B2340" size={18} />
        </button>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '7px 14px',
            borderRadius: 999,
            background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
            boxShadow: 'var(--scan-yellow-shadow)',
            border: '1px solid rgba(255, 255, 255, 0.75)',
            color: 'var(--scan-navy)',
            fontSize: 12,
            fontWeight: 800,
            maxWidth: 'calc(100% - 108px)',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
          }}
        >
          <span
            className="result-check-pop"
            style={{
              width: 18,
              height: 18,
              borderRadius: '50%',
              backgroundColor: 'var(--scan-navy)',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <CheckIcon size={11} color="#FFE98A" />
          </span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{badgeLabel}</span>
        </div>

        <button
          type="button"
          data-photo-control="true"
          aria-label="Retake photo"
          onClick={onRetake}
          className="scan-glass"
          style={{
            width: 42,
            height: 42,
            borderRadius: '50%',
            border: '1px solid var(--scan-glass-border)',
            boxShadow: '0 6px 18px rgba(27, 35, 64, 0.14)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
            padding: 0,
            pointerEvents: 'auto',
          }}
        >
          <RetakeCameraIcon frameColor="#1B2340" arrowColor="#D97706" size={20} />
        </button>
      </div>

      {/* Bottom Gesture Hint Pill + Grabber Bar */}
      {photoUri && (
        <div
          style={{
            position: 'absolute',
            zIndex: 3,
            left: 0,
            right: 0,
            bottom: 8,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 7,
            pointerEvents: 'none',
          }}
        >
          <button
            type="button"
            onClick={handleHintClick}
            aria-label={mode === 'full' ? 'Fit photo to phone width' : 'Show full photo'}
            className="scan-glass result-photo-hint"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 12px',
              borderRadius: 999,
              border: '1px solid var(--scan-glass-border)',
              boxShadow: '0 4px 14px rgba(27, 35, 64, 0.12)',
              color: 'var(--scan-navy)',
              fontSize: 11,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              cursor: 'pointer',
              opacity: hintDimmed ? 0.6 : 1,
              pointerEvents: 'auto',
            }}
          >
            <span ref={arrowRef} className="result-photo-arrow" aria-hidden="true">
              <UpArrowIcon size={12} color="#1B2340" />
            </span>
            <span>{mode === 'full' ? 'Swipe down to fit width' : 'Swipe up for full photo'}</span>
          </button>

          {/* 36x4px grabber bar affordance */}
          <div
            aria-hidden="true"
            style={{
              width: 36,
              height: 4,
              borderRadius: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.7)',
              boxShadow: '0 1px 4px rgba(27, 35, 64, 0.22)',
              pointerEvents: 'none',
            }}
          />
        </div>
      )}
    </div>
  );
}
