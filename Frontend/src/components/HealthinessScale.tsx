import React from 'react';
import {
  evaluateMealHealthiness,
  type MealHealthiness,
  type MealNutritionInput,
} from '../services/healthAdviceService';

interface HealthinessScaleProps {
  healthiness?: MealHealthiness;
  meal?: MealNutritionInput;
  compact?: boolean;
}

/**
 * Returns theme-aligned pill & bar colors:
 * - 7+  : green (mint)
 * - 4-6 : amber
 * - 1-3 : coral
 */
function getTierTheme(score: number) {
  if (score >= 7) {
    return {
      pillBg: 'var(--scan-protein-start)',
      pillBorder: 'var(--scan-protein-end)',
      pillInk: 'var(--scan-protein-ink)',
      barGradient: 'linear-gradient(90deg, #4ADE80 0%, #15803D 100%)',
    };
  }
  if (score >= 4) {
    return {
      pillBg: 'var(--scan-carbs-start)',
      pillBorder: 'var(--scan-carbs-end)',
      pillInk: 'var(--scan-carbs-ink)',
      barGradient: 'linear-gradient(90deg, #FACC15 0%, #F97316 100%)',
    };
  }
  return {
    pillBg: 'var(--scan-fats-start)',
    pillBorder: 'var(--scan-fats-end)',
    pillInk: 'var(--scan-fats-ink)',
    barGradient: 'linear-gradient(90deg, #FB7185 0%, #DC2626 100%)',
  };
}

/**
 * Maps a filled segment (0..9) to a green -> yellow -> orange -> red gradient
 * tailored to the meal's overall score so low scores read warm coral/red,
 * mid scores read yellow/orange, and high scores read vibrant green.
 */
function getSegmentColor(idx: number, score: number): string {
  const highStops = [
    '#15803D',
    '#16A34A',
    '#22C55E',
    '#4ADE80',
    '#65A30D',
    '#84CC16',
    '#A3E635',
    '#22C55E',
    '#16A34A',
    '#15803D',
  ];
  const midStops = [
    '#22C55E',
    '#84CC16',
    '#EAB308',
    '#FACC15',
    '#F59E0B',
    '#F97316',
    '#EA580C',
    '#EA580C',
    '#DC2626',
    '#B42318',
  ];
  const lowStops = [
    '#F97316',
    '#EF4444',
    '#DC2626',
    '#B42318',
    '#B42318',
    '#B42318',
    '#B42318',
    '#B42318',
    '#B42318',
    '#B42318',
  ];

  if (score >= 7) return highStops[idx] ?? '#16A34A';
  if (score >= 4) return midStops[idx] ?? '#F59E0B';
  return lowStops[idx] ?? '#DC2626';
}

/**
 * Displays a visual 1–10 healthiness scale bar + label badge.
 * - compact=true: slim inline bar + truncated pill for logged meal rows (HomeScreen, MealCalendar)
 * - compact=false: animated 10-segment scale meter for ScanResultScreen AI Suggestion card
 */
export function HealthinessScale({ healthiness, meal, compact = false }: HealthinessScaleProps) {
  const result = healthiness ?? (meal ? evaluateMealHealthiness(meal) : null);
  if (!result) return null;

  const clampedScore = Math.max(1, Math.min(10, Math.round(result.score)));
  const ratio = clampedScore / 10;
  const tier = getTierTheme(clampedScore);

  if (compact) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          marginTop: 2,
          minWidth: 0,
          width: '100%',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            width: 52,
            height: 6,
            borderRadius: 999,
            backgroundColor: 'rgba(27, 35, 64, 0.08)',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          <div
            className="result-macro-bar-fill"
            style={{
              width: '100%',
              height: '100%',
              borderRadius: 999,
              background: tier.barGradient,
              transform: `scaleX(${ratio})`,
            }}
          />
        </div>
        <span
          title={`Healthiness ${clampedScore}/10 · ${result.label}`}
          style={{
            display: 'inline-block',
            minWidth: 0,
            maxWidth: '100%',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            backgroundColor: tier.pillBg,
            border: `1px solid ${tier.pillBorder}`,
            borderRadius: 999,
            padding: '2px 8px',
            fontSize: 11,
            fontWeight: 700,
            lineHeight: 1.35,
            color: tier.pillInk,
          }}
        >
          Healthiness {clampedScore}/10
        </span>
      </div>
    );
  }

  return (
    <div style={{ marginTop: 14, minWidth: 0 }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 6,
          marginBottom: 8,
        }}
      >
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: 'var(--scan-navy)',
          }}
        >
          Healthiness scale
        </span>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            backgroundColor: tier.pillBg,
            border: `1px solid ${tier.pillBorder}`,
            borderRadius: 999,
            padding: '3px 10px',
            fontSize: 11,
            fontWeight: 800,
            color: tier.pillInk,
            maxWidth: '100%',
          }}
        >
          {clampedScore}/10 · {result.label}
        </span>
      </div>

      {/* 10-segment sequential animated meter */}
      <div
        role="meter"
        aria-label={`Healthiness score ${clampedScore} out of 10, ${result.label}`}
        aria-valuemin={1}
        aria-valuemax={10}
        aria-valuenow={clampedScore}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
          gap: 4,
          width: '100%',
        }}
      >
        {Array.from({ length: 10 }, (_, idx) => {
          const filled = idx < clampedScore;
          return (
            <div
              key={`${clampedScore}-${idx}`}
              className={filled ? 'result-seg-pop' : undefined}
              style={{
                height: 9,
                borderRadius: 999,
                backgroundColor: filled ? getSegmentColor(idx, clampedScore) : 'rgba(27, 35, 64, 0.1)',
                animationDelay: filled ? `${idx * 55}ms` : undefined,
              }}
            />
          );
        })}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 5,
          fontSize: 11,
          color: 'var(--scan-muted)',
        }}
      >
        <span>Less healthy</span>
        <span>Very healthy</span>
      </div>
    </div>
  );
}
