import React, { useEffect, useState } from 'react';
import { Pressable } from 'react-native-web';
import { BackArrowIcon } from '../CameraIcons';

interface ScannerHeaderProps {
  onBack: () => void;
  flashOn: boolean;
  onToggleFlash: () => void;
  isProcessing: boolean;
  hasCapturedPhoto: boolean;
}

const FlashBoltIcon = ({ filled, color }: { filled: boolean; color: string }) => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none">
    <path
      d="m13.2 2.8-8 11h6l-.5 7.4 8.1-11h-6.1l.5-7.4Z"
      fill={filled ? '#FFD84D' : 'none'}
      stroke={color}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SparkleBadgeIcon = ({ spinning }: { spinning: boolean }) => (
  <svg
    aria-hidden="true"
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    className={spinning ? 'scan-sparkle-spin' : 'cs-sparkle-main'}
    style={{ flexShrink: 0 }}
  >
    <path
      d="M12 2.5 14.3 9.2 21 11.5 14.3 13.8 12 20.5 9.7 13.8 3 11.5 9.7 9.2 12 2.5Z"
      fill="#1B2340"
    />
    <circle cx="18.8" cy="5.2" r="1.4" fill="#6B21A8" className="cs-sparkle-mini" />
  </svg>
);

/**
 * ScannerHeader
 * Top navigation row with glassmorphism Back & Flash circles and a butter-yellow
 * gradient title pill ("Scan Your Meal" / "Analysing your meal…" / "Review your photo").
 */
export function ScannerHeader({
  onBack,
  flashOn,
  onToggleFlash,
  isProcessing,
  hasCapturedPhoto,
}: ScannerHeaderProps) {
  const [sparkKey, setSparkKey] = useState(0);

  useEffect(() => {
    if (flashOn) {
      setSparkKey((k) => k + 1);
    }
  }, [flashOn]);

  return (
    <div
      className="scan-enter flex items-center justify-between px-4 pt-2 pb-1 shrink-0"
      style={{ animationDelay: '0ms', zIndex: 5 }}
    >
      {/* Glassmorphism Back Circle */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={onBack}
        style={({ pressed }: { pressed: boolean }) => ({
          width: 42,
          height: 42,
          borderRadius: 21,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(255, 255, 255, 0.72)',
          backdropFilter: 'blur(16px)' as any,
          WebkitBackdropFilter: 'blur(16px)' as any,
          borderWidth: 1,
          borderColor: 'rgba(255, 255, 255, 0.9)',
          boxShadow: '0 4px 14px rgba(27, 35, 64, 0.08)',
          transform: [{ scale: pressed ? 0.92 : 1 }],
          cursor: 'pointer' as const,
        })}
      >
        <BackArrowIcon color="#1B2340" size={18} />
      </Pressable>

      {/* Butter-yellow gradient title pill with animated sparkle & soft glow */}
      <div
        className="flex items-center gap-2 px-4 py-2 rounded-full"
        style={{
          background: 'linear-gradient(135deg, var(--scan-yellow-start) 0%, var(--scan-yellow-end) 100%)',
          border: '1px solid rgba(255, 255, 255, 0.75)',
          boxShadow: 'var(--scan-yellow-shadow)',
          color: 'var(--scan-navy)',
          fontSize: 13,
          fontWeight: 700,
          letterSpacing: '-0.01em',
        }}
      >
        <SparkleBadgeIcon spinning={isProcessing} />
        {isProcessing ? (
          <span className="flex items-center">
            Analysing your meal
            <span className="scan-dots-pulse ml-0.5" style={{ animationDelay: '0ms' }}>.</span>
            <span className="scan-dots-pulse" style={{ animationDelay: '160ms' }}>.</span>
            <span className="scan-dots-pulse" style={{ animationDelay: '320ms' }}>.</span>
          </span>
        ) : (
          <span>{hasCapturedPhoto ? 'Review your photo' : 'Scan Your Meal'}</span>
        )}
      </div>

      {/* Glassmorphism Flash Circle with spark burst on toggle */}
      {hasCapturedPhoto ? (
        <div style={{ width: 42, height: 42 }} />
      ) : (
        <div className="relative" style={{ width: 42, height: 42 }}>
          {flashOn && sparkKey > 0 && (
            <svg
              key={sparkKey}
              aria-hidden="true"
              viewBox="0 0 48 48"
              className="scan-spark-burst pointer-events-none absolute -inset-2"
              style={{ width: 58, height: 58 }}
            >
              <g stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round">
                <line x1="24" y1="3" x2="24" y2="9" />
                <line x1="24" y1="39" x2="24" y2="45" />
                <line x1="3" y1="24" x2="9" y2="24" />
                <line x1="39" y1="24" x2="45" y2="24" />
                <line x1="9" y1="9" x2="13.5" y2="13.5" />
                <line x1="34.5" y1="34.5" x2="39" y2="39" />
                <line x1="39" y1="9" x2="34.5" y2="13.5" />
                <line x1="13.5" y1="34.5" x2="9" y2="39" />
              </g>
            </svg>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={flashOn ? 'Turn flashlight off' : 'Turn flashlight on'}
            onPress={onToggleFlash}
            style={({ pressed }: { pressed: boolean }) => ({
              width: 42,
              height: 42,
              borderRadius: 21,
              alignItems: 'center',
              justifyContent: 'center',
              background: flashOn
                ? 'linear-gradient(135deg, #FFE98A 0%, #FFD84D 100%)'
                : 'rgba(255, 255, 255, 0.72)',
              backdropFilter: 'blur(16px)' as any,
              WebkitBackdropFilter: 'blur(16px)' as any,
              borderWidth: 1,
              borderColor: flashOn ? '#F5C428' : 'rgba(255, 255, 255, 0.9)',
              boxShadow: flashOn
                ? '0 6px 18px rgba(255, 216, 77, 0.45)'
                : '0 4px 14px rgba(27, 35, 64, 0.08)',
              transform: [{ scale: pressed ? 0.92 : 1 }],
              cursor: 'pointer' as const,
            })}
          >
            <FlashBoltIcon filled={flashOn} color="#1B2340" />
          </Pressable>
        </div>
      )}
    </div>
  );
}
