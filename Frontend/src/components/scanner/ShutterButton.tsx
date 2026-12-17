import React, { useState } from 'react';
import { Pressable } from 'react-native-web';

interface ShutterButtonProps {
  onPress: () => void;
  disabled?: boolean;
  cameraActive: boolean;
}

/**
 * ShutterButton
 * Butter-yellow gradient shutter with white inner ring, outer deep-navy ring,
 * soft pulsing idle glow, haptic tap feedback, and expanding press ripple.
 */
export function ShutterButton({ onPress, disabled = false, cameraActive }: ShutterButtonProps) {
  const [rippleKey, setRippleKey] = useState(0);

  const handleTap = () => {
    if (disabled || !cameraActive) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(15);
      } catch {
        /* ignore unsupported vibrate */
      }
    }
    setRippleKey((k) => k + 1);
    onPress();
  };

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: 88, height: 88 }}
    >
      {/* Idle slow pulsing yellow glow ring */}
      {cameraActive && !disabled && (
        <div
          aria-hidden="true"
          className="scan-shutter-glow pointer-events-none absolute inset-0 rounded-full"
          style={{
            border: '2.5px solid #FFD84D',
            boxShadow: '0 0 18px rgba(255, 216, 77, 0.55)',
          }}
        />
      )}

      {/* Expanding ripple emitted on shutter press */}
      {rippleKey > 0 && (
        <div
          key={rippleKey}
          aria-hidden="true"
          className="scan-shutter-ripple pointer-events-none absolute inset-1 rounded-full"
          style={{
            border: '3px solid #FFD84D',
            backgroundColor: 'rgba(255, 233, 138, 0.25)',
          }}
        />
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Take photo"
        onPress={handleTap}
        disabled={disabled || !cameraActive}
        style={({ pressed }: { pressed: boolean }) => ({
          opacity: cameraActive ? 1 : 0.45,
          width: 78,
          height: 78,
          borderRadius: 39,
          borderWidth: 3.5,
          borderColor: '#1B2340',
          backgroundColor: '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 8px 24px rgba(255, 216, 77, 0.4)',
          cursor: 'pointer' as const,
          transform: [{ scale: pressed ? 0.92 : 1 }],
          transition: 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)',
        })}
      >
        {/* Butter-yellow gradient inner shutter circle */}
        <div
          style={{
            width: 60,
            height: 60,
            borderRadius: 30,
            background: 'linear-gradient(135deg, var(--scan-yellow-start) 0%, var(--scan-yellow-end) 100%)',
            border: '2px solid rgba(255, 255, 255, 0.85)',
            boxShadow: 'inset 0 2px 6px rgba(255, 255, 255, 0.65)',
          }}
        />
      </Pressable>
    </div>
  );
}
