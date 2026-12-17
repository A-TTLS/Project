import React, { useEffect, useState } from 'react';
import { ScanLine } from './ScanLine';

interface PlateFrameProps {
  visible: boolean;
  snapping: boolean;
  foodDetected?: boolean;
}

const HINTS = [
  'Fit the whole plate inside the frame',
  'Good lighting helps',
  'Keep the camera steady',
  'Include the whole plate',
];

/**
 * PlateFrame
 * Interactive camera framing guide with four pastel corner brackets
 * (yellow, mint, coral, lavender), subtle breathing animation, snap-in flash
 * on shutter press, sweeping ScanLine, faint center plate/fork emblem, and
 * a glassmorphism cycling hint pill.
 */
export function PlateFrame({ visible, snapping, foodDetected = false }: PlateFrameProps) {
  const [hintIdx, setHintIdx] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setInterval(() => {
      setHintIdx((prev) => (prev + 1) % HINTS.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [visible]);

  if (!visible) return null;

  const cornerColor = (pastel: string) => (snapping ? '#FFFFFF' : pastel);
  const bracketBase: React.CSSProperties = {
    position: 'absolute',
    width: 30,
    height: 30,
    transition: 'border-color 120ms ease, filter 120ms ease',
    filter: snapping ? 'drop-shadow(0 0 8px rgba(255,255,255,0.95))' : 'drop-shadow(0 2px 6px rgba(0,0,0,0.22))',
  };

  return (
    <>
      {/* Breathing colored corner brackets + faint dashed rounded outline */}
      <div
        aria-hidden="true"
        className={snapping ? 'pointer-events-none absolute' : 'scan-corner-breathe pointer-events-none absolute'}
        style={{
          top: '11%',
          bottom: '19%',
          left: '10%',
          right: '10%',
          borderRadius: 26,
          border: snapping
            ? '1.5px dashed rgba(255, 255, 255, 0.85)'
            : '1.25px dashed rgba(255, 255, 255, 0.34)',
          transform: snapping ? 'scale(0.93)' : undefined,
          transition: 'transform 130ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Top-left: Butter Yellow */}
        <div
          style={{
            ...bracketBase,
            top: -2,
            left: -2,
            borderTop: `3.5px solid ${cornerColor('#FFD84D')}`,
            borderLeft: `3.5px solid ${cornerColor('#FFD84D')}`,
            borderTopLeftRadius: 22,
          }}
        />
        {/* Top-right: Mint */}
        <div
          style={{
            ...bracketBase,
            top: -2,
            right: -2,
            borderTop: `3.5px solid ${cornerColor('#86EFAC')}`,
            borderRight: `3.5px solid ${cornerColor('#86EFAC')}`,
            borderTopRightRadius: 22,
          }}
        />
        {/* Bottom-right: Coral */}
        <div
          style={{
            ...bracketBase,
            bottom: -2,
            right: -2,
            borderBottom: `3.5px solid ${cornerColor('#FFB4A2')}`,
            borderRight: `3.5px solid ${cornerColor('#FFB4A2')}`,
            borderBottomRightRadius: 22,
          }}
        />
        {/* Bottom-left: Lavender */}
        <div
          style={{
            ...bracketBase,
            bottom: -2,
            left: -2,
            borderBottom: `3.5px solid ${cornerColor('#E3CCFF')}`,
            borderLeft: `3.5px solid ${cornerColor('#E3CCFF')}`,
            borderBottomLeftRadius: 22,
          }}
        />

        {/* Sweeping mint-to-yellow scan beam */}
        <ScanLine active={!snapping} />

        {/* Faint plate + fork/knife silhouette (15% opacity, fades out when food detected) */}
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            opacity: foodDetected ? 0 : 0.16,
            transition: 'opacity 320ms ease',
          }}
        >
          <svg aria-hidden="true" width="68" height="68" viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="21" stroke="#FFFFFF" strokeWidth="2" />
            <circle cx="32" cy="32" r="14" stroke="#FFFFFF" strokeWidth="1.4" strokeDasharray="3 3" />
            {/* Fork left */}
            <path
              d="M9 19v9c0 2 1.2 3.2 2.5 3.2S14 30 14 28v-9M11.5 19v26"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
            />
            {/* Knife right */}
            <path
              d="M54 19c-2.2 2.4-2.8 7-2.8 11.5h2.8V45"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      {/* Glassmorphism cycling hint chip */}
      <div
        className="scan-glass pointer-events-none absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full"
        style={{
          bottom: 14,
          maxWidth: 'calc(100% - 28px)',
          border: '1px solid rgba(255, 255, 255, 0.78)',
          boxShadow: '0 6px 20px rgba(27, 35, 64, 0.16)',
        }}
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
          <defs>
            <linearGradient id="hint-sparkle-grad" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#EAB308" />
              <stop offset="55%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#7C3AED" />
            </linearGradient>
          </defs>
          <path
            d="M12 2.5 14.3 9.2 21 11.5 14.3 13.8 12 20.5 9.7 13.8 3 11.5 9.7 9.2 12 2.5Z"
            fill="url(#hint-sparkle-grad)"
          />
        </svg>
        <span
          key={hintIdx}
          className="scan-hint-fade whitespace-nowrap"
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: 'var(--scan-navy)',
          }}
        >
          {HINTS[hintIdx]}
        </span>
      </div>
    </>
  );
}
