/**
 * AiTrustPanel (SCRUM-91)
 * Shows where the calorie estimate came from, how sure we are, a cross-check
 * against the food database and the macro maths, so users can trust or fix it.
 * Styled to match the scan result screen (glass cards, pastel tiles, yellow CTA).
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  buildTrustReport,
  DB_CLOSE_PCT,
  lookupDatabaseMatch,
  type ConfidenceLevel,
  type DatabaseMatch,
  type EstimateSource,
  type ItemCalc,
  type NutritionValues,
  type TrustItem,
} from '../../services/aiTrustService';

interface AiTrustPanelProps {
  source: EstimateSource;
  confidence?: number | null;
  /** Detected items behind the current choice (one item, or every item on a mixed plate). */
  items: TrustItem[];
  /** Nutrition for one portion (1x), including any edits. */
  values: NutritionValues;
  multiplier: number;
  portionLabel: string;
  portionEstimate?: string;
  cookingMethod?: string;
  sauce?: string;
  /** Replace the 1x nutrition values, e.g. with the database values. */
  onApply: (values: NutritionValues) => void;
  /** Hybrid calculation details for the items behind the current choice (same order as `items`). */
  calc?: { items: ItemCalc[]; dbShare: number; aiTotal: number } | null;
}

const LEVEL_THEME: Record<ConfidenceLevel, { label: string; bg: string; ink: string; border: string; dots: number }> = {
  high: {
    label: 'High confidence',
    bg: 'linear-gradient(135deg, var(--scan-protein-start), var(--scan-protein-end))',
    ink: 'var(--scan-protein-ink)',
    border: 'rgba(21, 128, 61, 0.2)',
    dots: 3,
  },
  medium: {
    label: 'Medium confidence',
    bg: 'linear-gradient(135deg, var(--scan-info-start), var(--scan-info-end))',
    ink: 'var(--scan-info-ink)',
    border: 'rgba(14, 107, 154, 0.2)',
    dots: 2,
  },
  low: {
    label: 'Low confidence',
    bg: 'linear-gradient(135deg, var(--scan-fats-start), var(--scan-fats-end))',
    ink: 'var(--scan-fats-ink)',
    border: 'rgba(180, 35, 24, 0.2)',
    dots: 1,
  },
};

const OK_TILE = {
  bg: 'linear-gradient(135deg, var(--scan-protein-start), var(--scan-protein-end))',
  ink: 'var(--scan-protein-ink)',
};
const WARN_TILE = {
  bg: 'linear-gradient(135deg, var(--scan-fats-start), var(--scan-fats-end))',
  ink: 'var(--scan-fats-ink)',
};
const NEUTRAL_TILE = {
  bg: 'linear-gradient(135deg, var(--scan-info-start), var(--scan-info-end))',
  ink: 'var(--scan-info-ink)',
};

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const r = (value: number) => Math.round(value);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function CheckTile({
  icon,
  title,
  value,
  status,
  theme,
}: {
  icon: string;
  title: string;
  value: string;
  status: string;
  theme: { bg: string; ink: string };
}) {
  return (
    <div
      style={{
        background: theme.bg,
        borderRadius: 22,
        padding: '12px 12px',
        border: '1px solid rgba(255, 255, 255, 0.72)',
        boxShadow: '0 6px 18px rgba(27, 35, 64, 0.05)',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
        <span aria-hidden="true" style={{ fontSize: 14, lineHeight: 1 }}>
          {icon}
        </span>
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: theme.ink,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {title}
        </span>
      </div>
      <div
        style={{
          fontSize: 19,
          fontWeight: 800,
          color: 'var(--scan-navy)',
          fontVariantNumeric: 'tabular-nums',
          lineHeight: 1.15,
        }}
      >
        {value}
      </div>
      <div style={{ fontSize: 11, fontWeight: 700, color: theme.ink, lineHeight: 1.3, overflowWrap: 'anywhere' }}>
        {status}
      </div>
    </div>
  );
}

function ActionButton({ label, hint, onClick }: { label: string; hint: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        border: '1px solid rgba(255, 216, 77, 0.6)',
        background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
        boxShadow: 'var(--scan-yellow-shadow)',
        borderRadius: 16,
        padding: '10px 14px',
        cursor: 'pointer',
        textAlign: 'left',
        color: 'var(--scan-navy)',
      }}
    >
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13, fontWeight: 800 }}>{label}</span>
        <span
          style={{
            display: 'block',
            fontSize: 11,
            fontWeight: 600,
            color: 'rgba(27, 35, 64, 0.7)',
            overflowWrap: 'anywhere',
          }}
        >
          {hint}
        </span>
      </span>
      <span aria-hidden="true" style={{ fontSize: 16, fontWeight: 800, flexShrink: 0 }}>
        →
      </span>
    </button>
  );
}

const chipBase: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '5px 10px',
  borderRadius: 999,
  fontSize: 11,
  fontWeight: 800,
};

export function AiTrustPanel({
  source,
  confidence = null,
  items,
  values,
  multiplier,
  portionLabel,
  portionEstimate,
  cookingMethod,
  sauce,
  onApply,
  calc = null,
}: AiTrustPanelProps) {
  const [db, setDb] = useState<DatabaseMatch | null>(null);
  const [dbLoaded, setDbLoaded] = useState(false);
  const [showHow, setShowHow] = useState(false);
  const [barReady, setBarReady] = useState(false);

  const itemsKey = items.map((item) => `${item.name}|${item.portion_estimate ?? ''}`).join(';');
  useEffect(() => {
    let cancelled = false;
    setDbLoaded(false);
    lookupDatabaseMatch(items).then((match) => {
      if (cancelled) return;
      setDb(match);
      setDbLoaded(true);
    });
    return () => {
      cancelled = true;
    };
    // items is rebuilt on every render; the key captures what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey]);

  useEffect(() => {
    const id = window.setTimeout(() => setBarReady(true), 120);
    return () => window.clearTimeout(id);
  }, []);

  const aiValues: NutritionValues | null = calc
    ? calc.items.reduce(
        (sum, item) => ({
          calories: sum.calories + item.ai.calories,
          protein_g: sum.protein_g + item.ai.protein_g,
          carbs_g: sum.carbs_g + item.ai.carbs_g,
          fat_g: sum.fat_g + item.ai.fat_g,
        }),
        { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
      )
    : null;
  // After "Use AI estimate instead" the logged numbers are the AI's again, so show the normal AI view.
  const switchedToAi = Boolean(
    aiValues && calc && calc.dbShare > 0 && Math.abs(values.calories - aiValues.calories) < 0.5,
  );
  const hybrid = Boolean(calc && calc.dbShare > 0 && !switchedToAi);
  const calcSummary = useMemo(
    () => (calc && hybrid ? { dbShare: calc.dbShare, aiTotal: calc.aiTotal } : null),
    [calc, hybrid],
  );
  const report = useMemo(
    () => buildTrustReport({ source, confidence, values, db, multiplier, calc: calcSummary }),
    [source, confidence, values, db, multiplier, calcSummary],
  );
  const level = LEVEL_THEME[report.level];
  const kcalNow = r(values.calories * multiplier);
  const dbKcalNow = hybrid && calc ? r(calc.aiTotal * multiplier) : db ? r(db.calories * multiplier) : null;
  const refLabel = hybrid ? 'AI photo guess' : 'Database';
  const aiDiff = report.aiDiffPct;
  const aiClose = aiDiff !== null && Math.abs(aiDiff) <= DB_CLOSE_PCT;
  const macroKcalNow = report.macro ? r(report.macro.macroKcal * multiplier) : null;
  const diff = report.dbDiffPct;
  const dbClose = diff !== null && Math.abs(diff) <= DB_CLOSE_PCT;

  // Range bar: a scale a bit wider than the likely range, with markers for AI and database.
  const { low, high } = report.range;
  const scaleMin = Math.min(low, kcalNow, dbKcalNow ?? low) * 0.85;
  const scaleMax = Math.max(high, kcalNow, dbKcalNow ?? high) * 1.1;
  const pos = (kcal: number) =>
    scaleMax > scaleMin ? clamp(((kcal - scaleMin) / (scaleMax - scaleMin)) * 100, 2, 98) : 50;

  const dbTile = hybrid
    ? aiClose
      ? { value: `${dbKcalNow} kcal`, status: `✓ AI agrees (within ${Math.abs(aiDiff ?? 0)}%)`, theme: OK_TILE }
      : {
          value: `${dbKcalNow} kcal`,
          status: `AI guessed ${Math.abs(aiDiff ?? 0)}% ${(aiDiff ?? 0) > 0 ? 'higher' : 'lower'}`,
          theme: WARN_TILE,
        }
    : !dbLoaded
    ? { value: '…', status: 'Checking database', theme: NEUTRAL_TILE }
    : !db
      ? { value: '—', status: 'No match · AI-only', theme: NEUTRAL_TILE }
      : source === 'local'
        ? { value: `${dbKcalNow} kcal`, status: '✓ Straight from database', theme: OK_TILE }
        : db.estimated
          ? { value: `${dbKcalNow} kcal`, status: 'Category average · rough guide', theme: NEUTRAL_TILE }
        : dbClose
          ? { value: `${dbKcalNow} kcal`, status: `✓ Within ${Math.abs(diff ?? 0)}% of AI`, theme: OK_TILE }
          : {
              value: `${dbKcalNow} kcal`,
              status: `AI is ${Math.abs(diff ?? 0)}% ${(diff ?? 0) > 0 ? 'higher' : 'lower'}`,
              theme: WARN_TILE,
            };

  const macroTile = !report.macro
    ? { value: '—', status: 'No macros to check', theme: NEUTRAL_TILE }
    : report.macro.consistent
      ? { value: `${macroKcalNow} kcal`, status: '✓ Matches calories', theme: OK_TILE }
      : { value: `${macroKcalNow} kcal`, status: "Doesn't match calories", theme: WARN_TILE };

  const showDbAction = Boolean(!hybrid && dbLoaded && db && !db.estimated && source !== 'local' && !dbClose);
  const showAiAction = Boolean(hybrid && calc && !aiClose);
  const dbItemCount = calc ? calc.items.filter((item) => item.method === 'database').length : 0;
  const showMacroAction = Boolean(report.macro && !report.macro.consistent);

  const hybridSteps =
    hybrid && calc
      ? [
          'Gemini identified each item on the plate and estimated its weight from your photo.',
          ...items.map((item, i) => {
            const c = calc.items[i];
            if (!c) return `${item.name}: AI estimate.`;
            if (c.method === 'database') {
              return `${item.name}: ${r((c.grams ?? 0) * multiplier)} g × ${c.kcalPer100g} kcal/100 g (${c.dbSource}: ${c.dbName}) = ${r(
                item.calories * multiplier,
              )} kcal.`;
            }
            return `${item.name}: AI estimate ${r(c.ai.calories * multiplier)} kcal (${(c.reason ?? 'not in database').toLowerCase()}).`;
          }),
          `Total ${kcalNow} kcal, ${r(report.dbShare * 100)}% of it from the database. The AI's own guess was ${dbKcalNow} kcal.`,
        ]
      : null;

  const steps = hybridSteps ?? [
    source === 'local'
      ? 'The on-device model recognised the dish and took its values from our food database.'
      : 'Gemini identified each item, its portion, cooking method and sauce from your photo.',
    `Portion seen: ${portionEstimate || '1 serving'}${cookingMethod ? ` · ${cookingMethod}` : ''}${sauce ? ` · ${sauce}` : ''}.`,
    `For your portion (${portionLabel}): protein ${r(values.protein_g * multiplier)} g × 4 + carbs ${r(
      values.carbs_g * multiplier,
    )} g × 4 + fat ${r(values.fat_g * multiplier)} g × 9 = ${macroKcalNow ?? 0} kcal.`,
    db
      ? `Compared with ${db.sourceLabel}: ${db.name} (${db.basis})${db.estimated ? ', a category average used only as a rough guide' : ''}.`
      : 'No similar dish in our database, so only the AI estimate is used.',
    `Logged as ${kcalNow} kcal. Oil, sauces and hidden ingredients make photos uncertain, hence the ±${report.range.spreadPct}% range.`,
  ];

  return (
    <div className="scan-enter" style={{ animationDelay: '175ms', minWidth: 0 }}>
      {/* Section header, same pattern as "Macro breakdown" */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--scan-navy)' }}>How sure is this?</span>
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--scan-muted)' }}>Checked on your phone</span>
      </div>

      <div
        className="scan-glass"
        aria-label="How reliable is this estimate"
        style={{
          borderRadius: 26,
          padding: '16px 16px 14px',
          background: 'rgba(255, 255, 255, 0.85)',
          border: '1px solid var(--scan-glass-border)',
          boxShadow: '0 10px 26px rgba(27, 35, 64, 0.07)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          minWidth: 0,
        }}
      >
        {/* Source chip + confidence chip */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span
            style={{
              ...chipBase,
              maxWidth: '100%',
              background:
                hybrid
                  ? 'linear-gradient(135deg, var(--scan-protein-start), var(--scan-protein-end))'
                  : source === 'local'
                    ? 'linear-gradient(135deg, var(--scan-info-start), var(--scan-info-end))'
                    : 'linear-gradient(135deg, var(--scan-magic-start), var(--scan-magic-end))',
              border: `1px solid ${
                hybrid ? 'rgba(21, 128, 61, 0.2)' : source === 'local' ? 'rgba(14, 107, 154, 0.2)' : 'rgba(107, 33, 168, 0.18)'
              }`,
              color: hybrid ? 'var(--scan-protein-ink)' : source === 'local' ? 'var(--scan-info-ink)' : 'var(--scan-magic-ink)',
            }}
          >
            <span aria-hidden="true">{hybrid ? '📚' : source === 'local' ? '📱' : '✨'}</span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {hybrid ? report.sourceLabel : source === 'local' ? report.sourceLabel : 'Gemini AI estimate'}
            </span>
          </span>
          <span
            style={{
              ...chipBase,
              background: level.bg,
              border: `1px solid ${level.border}`,
              color: level.ink,
              whiteSpace: 'nowrap',
            }}
          >
            <span aria-hidden="true" style={{ display: 'inline-flex', gap: 2 }}>
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: 999,
                    background: level.ink,
                    opacity: i < level.dots ? 1 : 0.25,
                  }}
                />
              ))}
            </span>
            {level.label}
          </span>
        </div>

        {/* Likely range with AI + database markers */}
        <div>
          <div
            style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}
          >
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--scan-muted)' }}>Likely range</span>
            <span
              style={{ fontSize: 18, fontWeight: 800, color: 'var(--scan-navy)', fontVariantNumeric: 'tabular-nums' }}
            >
              {low}–{high} <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--scan-muted)' }}>kcal</span>
            </span>
          </div>
          <div
            role="img"
            aria-label={`AI estimate ${kcalNow} kcal, likely between ${low} and ${high} kcal${
              dbKcalNow !== null ? `, database ${dbKcalNow} kcal` : ''
            }`}
            style={{ position: 'relative', height: 34, marginTop: 8 }}
          >
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: 13,
                height: 8,
                borderRadius: 999,
                background: 'rgba(27, 35, 64, 0.07)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                top: 13,
                height: 8,
                borderRadius: 999,
                left: `${barReady ? pos(low) : 50}%`,
                width: `${barReady ? pos(high) - pos(low) : 0}%`,
                background: 'linear-gradient(90deg, var(--scan-yellow-start), var(--scan-yellow-end))',
                boxShadow: '0 2px 8px rgba(255, 216, 77, 0.5)',
                transition: `left 0.6s ${EASE}, width 0.6s ${EASE}`,
              }}
            />
            {dbKcalNow !== null && (
              <div
                title={`${refLabel} ${dbKcalNow} kcal`}
                style={{
                  position: 'absolute',
                  top: 11,
                  left: `${pos(dbKcalNow)}%`,
                  width: 12,
                  height: 12,
                  marginLeft: -6,
                  transform: 'rotate(45deg)',
                  borderRadius: 3,
                  background: 'var(--scan-info-ink)',
                  border: '2px solid #fff',
                  boxShadow: '0 2px 6px rgba(14, 107, 154, 0.35)',
                  transition: `left 0.6s ${EASE}`,
                }}
              />
            )}
            <div
              title={`AI ${kcalNow} kcal`}
              style={{
                position: 'absolute',
                top: 7,
                left: `${pos(kcalNow)}%`,
                width: 20,
                height: 20,
                marginLeft: -10,
                borderRadius: 999,
                background: 'var(--scan-navy)',
                border: '3px solid #fff',
                boxShadow: '0 3px 10px rgba(27, 35, 64, 0.3)',
                transition: `left 0.6s ${EASE}`,
              }}
            />
          </div>
          <div
            style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 11, fontWeight: 600, color: 'var(--scan-muted)' }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: 999, background: 'var(--scan-navy)' }} />
              {hybrid ? 'Logged' : 'AI'} {kcalNow} kcal
            </span>
            {dbKcalNow !== null && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span
                  style={{ width: 8, height: 8, borderRadius: 2, transform: 'rotate(45deg)', background: 'var(--scan-info-ink)' }}
                />
                {refLabel} {dbKcalNow} kcal
              </span>
            )}
          </div>
        </div>

        {/* Two check tiles, same look as the macro cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
          <CheckTile
            icon={hybrid ? '✨' : '📚'}
            title={hybrid ? 'AI photo guess' : 'Food database'}
            value={dbTile.value}
            status={dbTile.status}
            theme={dbTile.theme}
          />
          <CheckTile icon="🧮" title="Macro maths" value={macroTile.value} status={macroTile.status} theme={macroTile.theme} />
        </div>

        {hybrid && calc && (
          <div style={{ fontSize: 11, color: 'var(--scan-muted)', lineHeight: 1.4, marginTop: -6, overflowWrap: 'anywhere' }}>
            <b style={{ color: 'var(--scan-navy)' }}>
              {dbItemCount} of {calc.items.length} item{calc.items.length === 1 ? '' : 's'}
            </b>{' '}
            calculated from the database (weight × nutrition per 100 g). Open the steps below for each item.
          </div>
        )}

        {!hybrid && dbLoaded && db && (
          <div style={{ fontSize: 11, color: 'var(--scan-muted)', lineHeight: 1.4, marginTop: -6, overflowWrap: 'anywhere' }}>
            Matched <b style={{ color: 'var(--scan-navy)' }}>{db.name}</b> · {db.sourceLabel}
            {db.estimated ? ' (category average, not dish-specific)' : ''}
          </div>
        )}

        {/* One-tap fixes */}
        {(showDbAction || showMacroAction || showAiAction) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {showAiAction && aiValues && (
              <ActionButton
                label={`Use AI estimate instead · ${r(aiValues.calories * multiplier)} kcal`}
                hint="If the weight looks wrong, switch back to the AI's own numbers"
                onClick={() => onApply(aiValues)}
              />
            )}
            {showDbAction && db && (
              <ActionButton
                label={`Use database value · ${dbKcalNow} kcal`}
                hint="Replaces calories and macros with the database values"
                onClick={() =>
                  onApply({ calories: db.calories, protein_g: db.protein_g, carbs_g: db.carbs_g, fat_g: db.fat_g })
                }
              />
            )}
            {showMacroAction && report.macro && (
              <ActionButton
                label={`Use ${macroKcalNow} kcal`}
                hint="Matches the calories to protein, carbs and fat"
                onClick={() => onApply({ ...values, calories: report.macro!.macroKcal })}
              />
            )}
          </div>
        )}

        {/* How we calculated this */}
        <div style={{ borderTop: '1px solid rgba(27, 35, 64, 0.07)', paddingTop: 10 }}>
          <button
            type="button"
            onClick={() => setShowHow((open) => !open)}
            aria-expanded={showHow}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              border: 'none',
              background: 'transparent',
              padding: '2px 0',
              cursor: 'pointer',
              color: 'var(--scan-navy)',
              fontSize: 13,
              fontWeight: 800,
            }}
          >
            <span>How we calculated this</span>
            <span
              aria-hidden="true"
              style={{
                width: 26,
                height: 26,
                borderRadius: 999,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(27, 35, 64, 0.06)',
                transform: showHow ? 'rotate(180deg)' : 'none',
                transition: 'transform 0.25s ease',
                fontSize: 12,
              }}
            >
              ▾
            </span>
          </button>

          <div
            style={{
              display: 'grid',
              gridTemplateRows: showHow ? '1fr' : '0fr',
              transition: `grid-template-rows 0.3s ${EASE}`,
            }}
          >
            <div style={{ overflow: 'hidden' }}>
              <ol
                style={{
                  listStyle: 'none',
                  margin: '10px 0 2px',
                  padding: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                {steps.map((step, index) => (
                  <li key={index} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <span
                      aria-hidden="true"
                      style={{
                        width: 22,
                        height: 22,
                        flexShrink: 0,
                        borderRadius: 999,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 11,
                        fontWeight: 800,
                        color: 'var(--scan-navy)',
                        background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
                      }}
                    >
                      {index + 1}
                    </span>
                    <span style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--scan-navy)', overflowWrap: 'anywhere' }}>
                      {step}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 11, color: 'var(--scan-muted)', lineHeight: 1.4, marginTop: -4 }}>
          Know the exact value (e.g. from a label)? Tap the kcal number above to edit it.
        </div>
      </div>
    </div>
  );
}

export default AiTrustPanel;
