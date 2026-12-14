import React from 'react';

export function BackArrowIcon({ color = '#1F2A44', size = 20 }: { color?: string; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
      <line x1="19" y1="12" x2="5" y2="12" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="12 19 5 12 12 5" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

interface CameraFrameIconProps {
  frameColor?: string;
  arrowColor?: string;
  size?: number;
}

/**
 * Animated Reverse / Flip Camera icon:
 * Camera frame subtly flexes while the opposing arrows smoothly flip 180°.
 */
export function FlipCameraIcon({
  frameColor = '#FAF8F2',
  arrowColor = '#FDE68A',
  size = 24,
}: CameraFrameIconProps) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect
        className="cs-camera-frame-sway"
        x="2.25"
        y="2.25"
        width="19.5"
        height="19.5"
        rx="5"
        stroke={frameColor}
        strokeWidth="2"
      />
      <g className="cs-camera-flip-arrows">
        <path
          d="M7.1 10a5.2 5.2 0 0 1 8.7-2l1 1M16.8 9V6.2M16.8 9H14"
          stroke={arrowColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16.9 14a5.2 5.2 0 0 1-8.7 2l-1-1M7.2 15v2.8M7.2 15H10"
          stroke={frameColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

/**
 * Animated Retake Photo icon:
 * Clean camera outline with a smoothly turning arrow centered inside the lens area.
 */
export function RetakeCameraIcon({
  frameColor = '#FAF8F2',
  arrowColor = '#FDE68A',
  size = 24,
}: CameraFrameIconProps) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* Camera outline */}
      <path
        d="M21 18.8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9.2a2 2 0 0 1 2-2h2.6l1.5-2.1a1.2 1.2 0 0 1 1-.5h3.8a1.2 1.2 0 0 1 1 .5l1.5 2.1H19a2 2 0 0 1 2 2v9.6Z"
        stroke={frameColor}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Turning circular arrow inside the camera outline */}
      <g className="cs-retake-spin">
        <path
          d="M15.4 13.8a3.4 3.4 0 1 1-1.15-2.55"
          stroke={arrowColor}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14.5 9.6v2.1h-2.1"
          stroke={arrowColor}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

/**
 * Animated Gallery Photo Frame icon:
 * Rounded photo frame with two grey mountains and an animated shining yellow sun.
 */
export function GalleryFoodIcon({
  frameColor = '#262624',
  accentColor = '#F4BE19',
  mountainColor = '#C7C9CE',
  size = 26,
}: {
  frameColor?: string;
  accentColor?: string;
  mountainColor?: string;
  size?: number;
} = {}) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
      <defs>
        <clipPath id="cs-gallery-frame-clip">
          <rect x="2.5" y="4" width="19" height="16" rx="2.2" />
        </clipPath>
      </defs>

      {/* Clipped interior scene */}
      <g clipPath="url(#cs-gallery-frame-clip)">
        {/* Soft warm glow behind the sun */}
        <circle className="cs-sun-glow" cx="16.7" cy="8.2" r="3.2" fill={accentColor} />

        {/* Subtle twinkling sunbeams */}
        <g className="cs-sun-rays" stroke={accentColor} strokeWidth="1.25" strokeLinecap="round">
          <line x1="16.7" y1="3.9" x2="16.7" y2="4.9" />
          <line x1="16.7" y1="11.5" x2="16.7" y2="12.5" />
          <line x1="12.4" y1="8.2" x2="13.4" y2="8.2" />
          <line x1="20.0" y1="8.2" x2="21.0" y2="8.2" />
          <line x1="13.7" y1="5.2" x2="14.4" y2="5.9" />
          <line x1="19.0" y1="10.5" x2="19.7" y2="11.2" />
          <line x1="19.7" y1="5.2" x2="19.0" y2="5.9" />
          <line x1="14.4" y1="10.5" x2="13.7" y2="11.2" />
        </g>

        {/* Right smaller mountain */}
        <path
          d="M12.2 20.2L15.6 13.7a.55.55 0 0 1 .96 0L20.1 20.2Z"
          fill={mountainColor}
          stroke={frameColor}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />

        {/* Left taller mountain */}
        <path
          d="M3.7 20.2L9.2 10.6a.65.65 0 0 1 1.12 0L15.7 20.2Z"
          fill={mountainColor}
          stroke={frameColor}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />

        {/* Shining yellow sun disc */}
        <circle
          className="cs-sun-pulse"
          cx="16.7"
          cy="8.2"
          r="2.0"
          fill={accentColor}
          stroke={frameColor}
          strokeWidth="1.5"
        />
      </g>

      {/* Crisp photo frame border */}
      <rect
        x="2.5"
        y="4"
        width="19"
        height="16"
        rx="2.2"
        stroke={frameColor}
        strokeWidth="1.9"
      />
    </svg>
  );
}
