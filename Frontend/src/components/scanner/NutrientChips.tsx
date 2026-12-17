import React, { useEffect, useState } from 'react';

export interface DetectedMacros {
  protein: number;
  carbs: number;
  fat: number;
}

interface NutrientChipsProps {
  macros: DetectedMacros | null;
  animationDelay?: string;
}

interface ChipConfig {
  key: keyof DetectedMacros;
  label: string;
  gradient: string;
  ink: string;
  border: string;
  dot: string;
}

const CHIPS: ChipConfig[] = [
  {
    key: 'protein',
    label: 'Protein',
    gradient: 'linear-gradient(135deg, var(--scan-protein-start) 0%, var(--scan-protein-end) 100%)',
    ink: 'var(--scan-protein-ink)',
    border: 'rgba(21, 128, 61, 0.16)',
    dot: '#16A34A',
  },
  {
    key: 'carbs',
    label: 'Carbs',
    gradient: 'linear-gradient(135deg, var(--scan-carbs-start) 0%, var(--scan-carbs-end) 100%)',
    ink: 'var(--scan-carbs-ink)',
    border: 'rgba(161, 98, 7, 0.18)',
    dot: '#CA8A04',
  },
  {
    key: 'fat',
    label: 'Fats',
    gradient: 'linear-gradient(135deg, var(--scan-fats-start) 0%, var(--scan-fats-end) 100%)',
    ink: 'var(--scan-fats-ink)',
    border: 'rgba(180, 35, 24, 0.16)',
    dot: '#DC2626',
  },
];

/**
 * NutrientChips
 * Row of 3 pastel nutrient chips (Protein / Carbs / Fats).
 * Shows pulsing "?" placeholders while waiting, then pops in one-by-one and
 * smoothly counts up from 0 to the detected gram values when a scan completes.
 */
export function NutrientChips({ macros, animationDelay = '180ms' }: NutrientChipsProps) {
  const [counts, setCounts] = useState<DetectedMacros>({ protein: 0, carbs: 0, fat: 0 });

  useEffect(() => {
    if (!macros) {
      setCounts({ protein: 0, carbs: 0, fat: 0 });
      return;
    }

    const duration = 550;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setCounts({
        protein: Math.round(macros.protein * eased),
        carbs: Math.round(macros.carbs * eased),
        fat: Math.round(macros.fat * eased),
      });
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [macros]);

  return (
    <div
      className="scan-enter flex items-center justify-center gap-2 px-4 shrink-0"
      style={{ animationDelay }}
      aria-live="polite"
    >
      {CHIPS.map((chip, idx) => {
        const hasResult = Boolean(macros);
        return (
          <div
            key={chip.key}
            className={hasResult ? 'scan-chip-pop flex items-center gap-1.5 px-3 py-1.5 rounded-full' : 'scan-chip-pulse flex items-center gap-1.5 px-3 py-1.5 rounded-full'}
            style={{
              background: chip.gradient,
              border: `1px solid ${chip.border}`,
              boxShadow: '0 3px 10px rgba(27, 35, 64, 0.05)',
              animationDelay: hasResult ? `${idx * 90}ms` : `${idx * 260}ms`,
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: 999,
                backgroundColor: chip.dot,
                flexShrink: 0,
              }}
            />
            <span style={{ fontSize: 11, fontWeight: 700, color: chip.ink }}>
              {chip.label}
            </span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 800,
                color: chip.ink,
                minWidth: 16,
                textAlign: 'right',
              }}
            >
              {hasResult ? `${counts[chip.key]}g` : '?'}
            </span>
          </div>
        );
      })}
    </div>
  );
}
