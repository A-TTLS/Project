import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useQuickRelog, type QuickRelogState } from '../hooks/useQuickRelog';
import { categoryForNow, type QuickFood } from '../services/favouritesService';
import { Row, Txt, Pill, c, Icon } from '../ui';

// Member 5 · SCRUM-16 Re-log from recent foods and favourites.
// Home → "Log again": tap a food to log it again now; tap ☆ to save it as a favourite.

type Tab = 'recent' | 'favourites';

/** Pass `quick` from the parent so the ☆ on logged meals and this row share one state. */
export default function QuickRelog({ quick: shared }: { quick?: QuickRelogState }) {
  const { todayMeals, logMeal, showToast } = useApp();
  const own = useQuickRelog(shared ? [] : (todayMeals as any));
  const quick = shared ?? own;
  const [tab, setTab] = useState<Tab>('recent');
  const [busy, setBusy] = useState<string | null>(null);

  const list = tab === 'recent' ? quick.recent : quick.favourites;

  const relog = async (food: QuickFood) => {
    if (busy) return;
    setBusy(food.name);
    try {
      const category = categoryForNow();
      await logMeal({
        name: food.name,
        category,
        meta: `${category} · Re-logged`,
        kcal: Math.round(food.kcal),
        protein: Math.round(food.protein),
        carbs: Math.round(food.carbs),
        fat: Math.round(food.fat),
      });
    } finally {
      setBusy(null);
    }
  };

  const star = async (food: QuickFood) => {
    const res = await quick.toggleFavourite(food);
    showToast(res.message);
  };

  return (
    <div style={{ marginBottom: 16, minWidth: 0, width: '100%' }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
        <Txt s={13} w="800" color="var(--scan-navy)">
          Log again
        </Txt>
        <Row style={{ gap: 6 }}>
          <Pill icon="clock" active={tab === 'recent'} onPress={() => setTab('recent')}>
            Recent
          </Pill>
          <Pill icon="star" active={tab === 'favourites'} onPress={() => setTab('favourites')}>
            Favourites{quick.favourites.length ? ` (${quick.favourites.length})` : ''}
          </Pill>
        </Row>
      </Row>

      {list.length === 0 ? (
        <div
          style={{
            border: '1px dashed rgba(27, 35, 64, 0.16)',
            borderRadius: 20,
            padding: 14,
            backgroundColor: 'rgba(255, 255, 255, 0.55)',
            fontSize: 12,
            color: 'var(--scan-muted)',
            lineHeight: 1.45,
          }}
        >
          {quick.loading
            ? 'Loading…'
            : tab === 'recent'
              ? 'Foods you log will appear here so you can log them again in one tap.'
              : 'Tap the star on a recent food or a logged meal to keep it here.'}
        </div>
      ) : (
        <div
          className="result-hscroll"
          style={{
            display: 'flex',
            flexDirection: 'row',
            gap: 10,
            width: '100%',
            paddingBottom: 4,
            boxSizing: 'border-box',
          }}
        >
          {list.map((food) => {
            const fav = quick.isFavourite(food.name);
            const logging = busy === food.name;
            return (
              <div
                key={`${tab}-${food.name}`}
                className="scan-glass"
                style={{
                  width: 160,
                  minWidth: 160,
                  maxWidth: 160,
                  minHeight: 136,
                  flexShrink: 0,
                  scrollSnapAlign: 'start',
                  background: 'rgba(255, 255, 255, 0.88)',
                  borderRadius: 20,
                  border: '1px solid var(--scan-glass-border)',
                  boxShadow: '0 6px 18px rgba(27, 35, 64, 0.06)',
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 10,
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  {/* Top row: 2-line food name + flex-shrink: 0 star */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: 6,
                      minWidth: 0,
                    }}
                  >
                    <div
                      title={food.name}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: '-webkit-box',
                        WebkitBoxOrient: 'vertical',
                        WebkitLineClamp: 2,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        overflowWrap: 'anywhere',
                        wordBreak: 'break-word',
                        fontSize: 13,
                        fontWeight: 800,
                        lineHeight: 1.28,
                        color: 'var(--scan-navy)',
                      }}
                    >
                      {food.name}
                    </div>

                    <button
                      type="button"
                      aria-label={fav ? `Remove ${food.name} from favourites` : `Add ${food.name} to favourites`}
                      onClick={() => void star(food)}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 10,
                        border: fav ? '1px solid var(--scan-yellow-end)' : '1px solid rgba(255, 216, 77, 0.35)',
                        backgroundColor: 'var(--scan-carbs-start)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      <span className={fav ? 'meal-star-pop' : undefined}>
                        <Icon name={fav ? 'starFill' : 'star'} size={15} color={fav ? '#D97706' : '#8A7B56'} />
                      </span>
                    </button>
                  </div>

                  {/* Calories + Protein summary */}
                  <div
                    style={{
                      marginTop: 6,
                      fontSize: 11,
                      fontWeight: 600,
                      color: 'var(--scan-muted)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      minWidth: 0,
                    }}
                  >
                    {Math.round(food.kcal)} kcal · P {Math.round(food.protein)}g
                  </div>
                </div>

                {/* Pinned bottom "+ Log" CTA */}
                <button
                  type="button"
                  aria-label={`Log ${food.name} again`}
                  disabled={!!busy}
                  onClick={() => void relog(food)}
                  style={{
                    paddingTop: 8,
                    paddingBottom: 8,
                    width: '100%',
                    borderRadius: 12,
                    border: 'none',
                    background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
                    boxShadow: '0 4px 12px rgba(255, 216, 77, 0.32)',
                    color: 'var(--scan-navy)',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: busy ? 'default' : 'pointer',
                    opacity: busy && !logging ? 0.5 : 1,
                    flexShrink: 0,
                  }}
                >
                  {logging ? 'Logging…' : '+ Log'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {quick.error ? (
        <Txt s={11} color="#B42318" style={{ marginTop: 6 }}>
          {quick.error.includes('favourite_foods')
            ? 'Favourites table missing: run database/member5_favourites.sql in Supabase.'
            : quick.error}
        </Txt>
      ) : null}
    </div>
  );
}
