import React from 'react';

interface ScanLineProps {
  active: boolean;
}

/**
 * ScanLine
 * Soft mint-to-yellow gradient scanning line that sweeps smoothly up and down
 * inside the plate frame every 2.5s using GPU-only translateY transforms.
 */
export function ScanLine({ active }: ScanLineProps) {
  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-3 top-3 bottom-3 overflow-hidden"
      style={{ borderRadius: 20 }}
    >
      <div className="scan-line-sweep relative w-full h-full">
        {/* Soft gradient trail behind the scanning beam */}
        <div
          style={{
            position: 'absolute',
            top: -22,
            left: 0,
            right: 0,
            height: 24,
            background:
              'linear-gradient(180deg, rgba(201, 242, 217, 0) 0%, rgba(201, 242, 217, 0.22) 60%, rgba(255, 233, 138, 0.36) 100%)',
          }}
        />
        {/* Main mint -> butter-yellow scanning line */}
        <div
          style={{
            width: '100%',
            height: 2.5,
            borderRadius: 999,
            background:
              'linear-gradient(90deg, rgba(110, 231, 183, 0.15) 0%, #6EE7B7 25%, #FFE98A 65%, #FFD84D 85%, rgba(255, 216, 77, 0.15) 100%)',
            boxShadow: '0 0 12px rgba(255, 233, 138, 0.75)',
          }}
        />
      </div>
    </div>
  );
}
