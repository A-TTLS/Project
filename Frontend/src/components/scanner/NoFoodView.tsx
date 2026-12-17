import React from 'react';
import { Pressable } from 'react-native-web';
import { Txt, Icon } from '../../ui';
import { GalleryFoodIcon } from '../CameraIcons';

interface NoFoodViewProps {
  imageUrl?: string | null;
  onRetake: () => void;
  onChooseGallery: () => void;
}

/**
 * PlateWithMagnifierIcon
 * Custom plate-with-magnifying-glass emblem with a gentle looping wobble.
 */
function PlateWithMagnifierIcon() {
  return (
    <div
      className="flex items-center justify-center rounded-2xl mb-3"
      style={{
        width: 56,
        height: 56,
        background: 'linear-gradient(135deg, var(--scan-fats-start) 0%, var(--scan-fats-end) 100%)',
        border: '1px solid rgba(180, 35, 24, 0.16)',
        boxShadow: '0 6px 18px rgba(255, 180, 162, 0.35)',
      }}
    >
      <svg
        aria-hidden="true"
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        className="scan-wobble"
      >
        {/* Plate outline */}
        <circle cx="14" cy="16" r="9.5" stroke="var(--scan-fats-ink)" strokeWidth="2" />
        <circle
          cx="14"
          cy="16"
          r="5.6"
          stroke="var(--scan-fats-ink)"
          strokeWidth="1.4"
          strokeDasharray="2.5 2.5"
        />
        {/* Magnifying glass overlapping top-right */}
        <circle
          cx="21.5"
          cy="12"
          r="4.8"
          fill="#FFF8E1"
          stroke="var(--scan-navy)"
          strokeWidth="2"
        />
        <line
          x1="25"
          y1="15.6"
          x2="28.5"
          y2="19.1"
          stroke="var(--scan-navy)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/**
 * NoFoodView
 * Centered, mobile-first screen shown when AI Vision determines a photo does not
 * contain food. Reuses all --scan-* theme tokens, glass cards, and GPU animations.
 */
export function NoFoodView({ imageUrl, onRetake, onChooseGallery }: NoFoodViewProps) {
  return (
    <div
      className="relative min-h-[100dvh] w-full overflow-x-hidden flex flex-col items-center justify-center px-5"
      style={{
        background: 'linear-gradient(180deg, var(--scan-bg-top) 0%, var(--scan-bg-bottom) 100%)',
        paddingTop: 'calc(20px + env(safe-area-inset-top))',
        paddingBottom: 'calc(84px + env(safe-area-inset-bottom))',
      }}
    >
      {/* Subtle drifting pastel blobs matching the scanner screen */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden" style={{ zIndex: 0 }}>
        <div
          className="scan-blob scan-blob-a absolute rounded-full"
          style={{
            top: '-6%',
            left: '-14%',
            width: 220,
            height: 220,
            background: 'radial-gradient(circle, rgba(255, 233, 138, 0.4) 0%, rgba(255, 216, 77, 0) 70%)',
            filter: 'blur(34px)',
          }}
        />
        <div
          className="scan-blob scan-blob-b absolute rounded-full"
          style={{
            top: '38%',
            right: '-14%',
            width: 230,
            height: 230,
            background: 'radial-gradient(circle, rgba(255, 180, 162, 0.38) 0%, rgba(253, 225, 216, 0) 70%)',
            filter: 'blur(36px)',
          }}
        />
        <div
          className="scan-blob scan-blob-c absolute rounded-full"
          style={{
            bottom: '-8%',
            left: '16%',
            width: 240,
            height: 240,
            background: 'radial-gradient(circle, rgba(227, 204, 255, 0.38) 0%, rgba(247, 238, 255, 0) 70%)',
            filter: 'blur(38px)',
          }}
        />
      </div>

      {/* Centered single-column mobile stack: photo -> message card -> buttons */}
      <div
        className="relative w-full flex flex-col items-center gap-4"
        style={{ maxWidth: 390, zIndex: 2 }}
      >
        {/* Photo with 32px rounded frame, gradient border, max height 40dvh, quick shake & floating "?" badge */}
        {imageUrl ? (
          <div
            className="scan-nofood-shake relative w-full"
            style={{
              height: 'min(38dvh, 300px)',
              maxHeight: '40dvh',
              padding: 2.5,
              borderRadius: 34,
              background:
                'linear-gradient(135deg, var(--scan-yellow-start) 0%, var(--scan-protein-end) 50%, var(--scan-magic-end) 100%)',
              boxShadow: '0 12px 28px rgba(27, 35, 64, 0.1)',
            }}
          >
            <div
              className="relative w-full h-full overflow-hidden flex items-center justify-center"
              style={{ borderRadius: 31.5, backgroundColor: '#1E1E22' }}
            >
              {/* Blurred backdrop so full photo fits cleanly without empty bars */}
              <img
                src={imageUrl}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover"
                style={{ filter: 'blur(20px)', transform: 'scale(1.12)', opacity: 0.78 }}
              />
              <img
                src={imageUrl}
                alt="Unrecognized photo"
                className="relative w-full h-full object-contain"
              />
            </div>

            {/* Floating "?" badge in top-right corner */}
            <div
              aria-hidden="true"
              className="absolute flex items-center justify-center rounded-full"
              style={{
                top: -8,
                right: -6,
                width: 36,
                height: 36,
                background: 'linear-gradient(135deg, var(--scan-fats-start) 0%, var(--scan-fats-end) 100%)',
                border: '2.5px solid #FFFFFF',
                boxShadow: '0 6px 16px rgba(180, 35, 24, 0.24)',
                color: 'var(--scan-fats-ink)',
                fontWeight: 800,
                fontSize: 18,
              }}
            >
              ?
            </div>
          </div>
        ) : null}

        {/* Glass message card with soft coral-to-cream gradient & spring slide-up */}
        <div
          className="scan-sheet-enter w-full flex flex-col items-center text-center px-6 py-5"
          style={{
            borderRadius: 28,
            background:
              'linear-gradient(145deg, rgba(253, 225, 216, 0.78) 0%, rgba(255, 248, 225, 0.82) 55%, rgba(255, 255, 255, 0.88) 100%)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            border: '1px solid var(--scan-glass-border)',
            boxShadow: '0 10px 28px rgba(27, 35, 64, 0.08)',
          }}
        >
          <PlateWithMagnifierIcon />
          <Txt s={20} w="800" color="var(--scan-navy)" style={{ textAlign: 'center' }}>
            No food spotted
          </Txt>
          <Txt
            s={13.5}
            color="var(--scan-muted)"
            style={{ marginTop: 6, textAlign: 'center', lineHeight: 20 }}
          >
            We couldn&apos;t find a meal in this photo. Try again with the whole plate in the frame.
          </Txt>
        </div>

        {/* Action Buttons: Primary yellow gradient with shimmer + Secondary white glass with lavender icon */}
        <div className="scan-enter w-full flex flex-col gap-3" style={{ animationDelay: '120ms' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retake photo"
            onPress={onRetake}
            style={({ pressed }: { pressed: boolean }) => ({
              position: 'relative',
              overflow: 'hidden',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              height: 52,
              borderRadius: 999,
              background: 'linear-gradient(135deg, var(--scan-yellow-start) 0%, var(--scan-yellow-end) 100%)',
              borderWidth: 1,
              borderColor: 'rgba(255, 255, 255, 0.8)',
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
            <Icon name="camera" size={18} color="#1B2340" />
            <Txt s={15} w="800" color="#1B2340">
              Retake photo
            </Txt>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose from gallery"
            onPress={onChooseGallery}
            style={({ pressed }: { pressed: boolean }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              height: 52,
              borderRadius: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.72)',
              backdropFilter: 'blur(16px)' as any,
              WebkitBackdropFilter: 'blur(16px)' as any,
              borderWidth: 1,
              borderColor: 'rgba(107, 33, 168, 0.16)',
              boxShadow: '0 6px 18px rgba(27, 35, 64, 0.07)',
              transform: [{ scale: pressed ? 0.97 : 1 }],
              transition: 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)',
              cursor: 'pointer' as const,
            })}
          >
            <div
              className="flex items-center justify-center rounded-xl"
              style={{
                width: 30,
                height: 30,
                background: 'linear-gradient(135deg, var(--scan-magic-start) 0%, var(--scan-magic-end) 100%)',
              }}
            >
              <GalleryFoodIcon
                frameColor="#6B21A8"
                accentColor="#FFD84D"
                mountainColor="#E3CCFF"
                size={20}
              />
            </div>
            <Txt s={14} w="700" color="#1B2340">
              Choose from gallery
            </Txt>
          </Pressable>
        </div>
      </div>
    </div>
  );
}
