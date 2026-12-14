import React, { type ReactNode } from 'react';
import { View } from 'react-native-web';

// Animated icons shared by Home tiles and the card headers on Trends / Profile.
// Every icon sits in the same 34px rounded tile. Keyframes live in index.css,
// and all of them stop when the device asks for reduced motion.

export function IconTile({ bg, border, children }: { bg: string; border: string; children: ReactNode }) {
  return (
    <View
      style={{
        width: 34,
        height: 34,
        borderRadius: 12,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: border,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {children}
    </View>
  );
}

// Weight tile icon, animated like the runner (Steps) and lifter (Workout) icons.
export function AnimatedScaleIcon({ active = true }: { active?: boolean }) {
  const dur = active ? '1.6s' : '2.4s';
  return (
    <View
      style={{
        width: 34,
        height: 34,
        borderRadius: 12,
        backgroundColor: '#F3E8FF',
        borderWidth: 1,
        borderColor: '#E9D5FF',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ overflow: 'visible' }} aria-hidden="true">
        <g className="cs-scale-body" style={{ animationDuration: dur }}>
          <rect x="3" y="4" width="18" height="16" rx="5" fill="#FFFFFF" stroke="#6B21A8" strokeWidth="1.8" />
          <path d="M7.5 11a4.5 4.5 0 0 1 9 0" stroke="#D8B4FE" strokeWidth="1.8" strokeLinecap="round" />
          <g className="cs-scale-needle" style={{ transformOrigin: '12px 11px', animationDuration: dur }}>
            <line x1="12" y1="11" x2="12" y2="7.4" stroke="#9333EA" strokeWidth="1.8" strokeLinecap="round" />
          </g>
          <circle cx="12" cy="11" r="1.3" fill="#6B21A8" />
        </g>
      </svg>
    </View>
  );
}

// Water tile icon, animated like the scale (Weight), runner (Steps) and lifter (Workout):
// a drop falls, lands and sends out a ripple. Faster once you have started drinking.
export function AnimatedDropIcon({ active = true }: { active?: boolean }) {
  const dur = active ? '1.5s' : '2.3s';
  return (
    <IconTile bg="#E0F2FE" border="#BAE6FD">
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ overflow: 'visible' }} aria-hidden="true">
      <ellipse className="cs-drop-ripple" cx="12" cy="20.5" rx="6" ry="1.6" stroke="#38BDF8" strokeWidth="1.4" style={{ animationDuration: dur }} />
      <g className="cs-drop-fall" style={{ animationDuration: dur }}>
        <path d="M12 3.2l4.4 4.9a6 6 0 1 1-8.8 0z" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M10 12.4a2.4 2.4 0 0 0 1.6 2.3" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
      </g>
    </svg>
    </IconTile>
  );
}

/**
 * Animated Vector Runner SVG
 * Smoothly animates arms, legs, bounce, and speed lines.
 */
export function AnimatedRunnerIcon({ active = true }: { active?: boolean }) {
  return (
    <View
      style={{
        width: 34,
        height: 34,
        borderRadius: 12,
        backgroundColor: '#DCFCE7',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        flexShrink: 0,
      }}
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        className="cs-runner-bob"
        style={{
          animationDuration: active ? '0.6s' : '1.15s',
          overflow: 'visible',
        }}
      >
        <line
          x1="1.5"
          y1="9.5"
          x2="6"
          y2="9.5"
          stroke="#22C55E"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray="3 3"
          className="cs-runner-trail"
        />
        <line
          x1="2.5"
          y1="13"
          x2="7"
          y2="13"
          stroke="#4ADE80"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeDasharray="3 3"
          className="cs-runner-trail"
        />
        <circle cx="14.5" cy="5.5" r="2.2" fill="#15803D" />
        <path d="M13.5 8 L12 13.5" stroke="#15803D" strokeWidth="2.3" strokeLinecap="round" />
        <g className="cs-runner-stride-b" style={{ animationDuration: active ? '0.6s' : '1.15s' }}>
          <path d="M12 13.5 L8.5 16.5 L6.5 20.5" stroke="#16A34A" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 9 L16.5 11.2 L18.2 9.5" stroke="#16A34A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <g className="cs-runner-stride-a" style={{ animationDuration: active ? '0.6s' : '1.15s' }}>
          <path d="M12 13.5 L15.5 16 L16 20.5" stroke="#15803D" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 9 L9.8 11 L8 12.8" stroke="#16A34A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>
    </View>
  );
}

// Calorie intake: three bars rise and fall one after another.
export function AnimatedChartIcon() {
  const bars = [
    { x: 4.5, h: 8, color: '#F59E0B', delay: '0s' },
    { x: 10.5, h: 14, color: '#D97706', delay: '0.18s' },
    { x: 16.5, h: 11, color: '#F59E0B', delay: '0.36s' },
  ];
  return (
    <IconTile bg="#FEF3C7" border="#FDE68A">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <line x1="3" y1="20.5" x2="21" y2="20.5" stroke="#92400E" strokeWidth="1.6" strokeLinecap="round" />
        {bars.map((b) => (
          <rect
            key={b.x}
            className="cs-chart-bar"
            x={b.x}
            y={19 - b.h}
            width="3.6"
            height={b.h}
            rx="1.4"
            fill={b.color}
            style={{ animationDelay: b.delay }}
          />
        ))}
      </svg>
    </IconTile>
  );
}

// AI suggestion: a big sparkle that breathes and a small one that twinkles.
export function AnimatedSparkleIcon() {
  return (
    <IconTile bg="#FEF9C3" border="#FDE68A">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ overflow: 'visible' }} aria-hidden="true">
        <path
          className="cs-sparkle-main"
          d="M11 4l1.6 4.6a2 2 0 0 0 1.2 1.2L18.4 11.4l-4.6 1.6a2 2 0 0 0-1.2 1.2L11 18.8l-1.6-4.6a2 2 0 0 0-1.2-1.2L3.6 11.4l4.6-1.6a2 2 0 0 0 1.2-1.2z"
          fill="#FDE047"
          stroke="#A16207"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path className="cs-sparkle-mini" d="M19 2.5v4M17 4.5h4" stroke="#CA8A04" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </IconTile>
  );
}

// Logging streak: a flame that flickers.
export function AnimatedFlameIcon({ active = true }: { active?: boolean }) {
  return (
    <IconTile bg="#FFEDD5" border="#FED7AA">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <g className="cs-flame" style={{ animationDuration: active ? '1.1s' : '1.8s' }}>
          <path
            d="M12 21c3.6 0 6-2.4 6-5.6 0-3.2-2.2-4.8-3-7.4-.6 1.6-1.6 2.6-2.6 3C12.6 8 11.6 5.2 9.6 3.5 9.8 7 6 9.2 6 15.4 6 18.6 8.4 21 12 21z"
            fill="#FB923C"
            stroke="#C2410C"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M12 20c1.6 0 2.6-1 2.6-2.5 0-1.5-1-2.2-1.6-3.4-.6 1.2-1.4 1.6-2.2 1.9-.6.4-1.4 1-1.4 1.8C9.4 19 10.4 20 12 20z" fill="#FDE047" />
        </g>
      </svg>
    </IconTile>
  );
}

export function AnimatedWorkoutIcon({ active = true }: { active?: boolean }) {
  const dur = active ? '0.85s' : '1.45s';
  return (
    <View
      style={{
        width: 34,
        height: 34,
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#FECDD3',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        style={{ overflow: 'visible' }}
      >
        <g className="cs-workout-spark" style={{ animationDuration: dur }}>
          <line x1="14" y1="1.8" x2="14" y2="4" stroke="#E11D48" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="10.2" y1="3.2" x2="11.5" y2="4.9" stroke="#FB7185" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="17.8" y1="3.2" x2="16.5" y2="4.9" stroke="#FB7185" strokeWidth="1.4" strokeLinecap="round" />
        </g>

        <g className="cs-workout-torso" style={{ animationDuration: dur }}>
          <circle cx="14" cy="14" r="2.3" fill="#7F1D1D" />
          <path d="M10.2 18.2 C10.2 16.5, 17.8 16.5, 17.8 18.2 L17.1 24.5 L10.9 24.5 Z" fill="#9F1239" />
          <path d="M10.4 18 L6.2 15.5" stroke="#9F1239" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M17.6 18 L21.8 15.5" stroke="#9F1239" strokeWidth="2.1" strokeLinecap="round" />
        </g>

        <g className="cs-workout-arm" style={{ transformOrigin: '6.2px 15.5px', animationDuration: dur }}>
          <line x1="6.2" y1="15.5" x2="6.2" y2="9.5" stroke="#7F1D1D" strokeWidth="2.1" strokeLinecap="round" />
        </g>
        <g className="cs-workout-arm" style={{ transformOrigin: '21.8px 15.5px', animationDuration: dur }}>
          <line x1="21.8" y1="15.5" x2="21.8" y2="9.5" stroke="#7F1D1D" strokeWidth="2.1" strokeLinecap="round" />
        </g>

        <g className="cs-workout-lift" style={{ animationDuration: dur }}>
          <line x1="2.9" y1="9.5" x2="9.5" y2="9.5" stroke="#5C362C" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="2.1" y="7.1" width="1.9" height="4.8" rx="0.8" fill="#E11D48" />
          <rect x="8.4" y="7.1" width="1.9" height="4.8" rx="0.8" fill="#E11D48" />
          <line x1="18.5" y1="9.5" x2="25.1" y2="9.5" stroke="#5C362C" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="17.7" y="7.1" width="1.9" height="4.8" rx="0.8" fill="#E11D48" />
          <rect x="24" y="7.1" width="1.9" height="4.8" rx="0.8" fill="#E11D48" />
        </g>
      </svg>
    </View>
  );
}
