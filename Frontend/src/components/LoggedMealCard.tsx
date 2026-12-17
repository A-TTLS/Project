import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../ui';
import { HealthinessScale } from './HealthinessScale';

export interface LoggedMealCardProps {
  meal: any;
  index: number;
  emoji: string;
  isFavourite: boolean;
  onToggleFavourite: () => Promise<void> | void;
  onEdit?: () => void;
  onDelete?: () => void;
}

const MEAL_TYPE_STYLE: Record<string, { tileBg: string; dotColor: string }> = {
  Breakfast: {
    tileBg: 'linear-gradient(145deg, var(--scan-carbs-start), var(--scan-yellow-start))',
    dotColor: '#D97706',
  },
  Lunch: {
    tileBg: 'linear-gradient(145deg, var(--scan-protein-start), var(--scan-protein-end))',
    dotColor: '#15803D',
  },
  Dinner: {
    tileBg: 'linear-gradient(145deg, var(--scan-info-start), var(--scan-info-end))',
    dotColor: '#0E6B9A',
  },
  Snacks: {
    tileBg: 'linear-gradient(145deg, var(--scan-fats-start), var(--scan-fats-end))',
    dotColor: '#B42318',
  },
};

function ThreeDotsIcon({ size = 18, color = '#1B2340' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="5.5" r="2" fill={color} />
      <circle cx="12" cy="12" r="2" fill={color} />
      <circle cx="12" cy="18.5" r="2" fill={color} />
    </svg>
  );
}

/**
 * "Logged today" meal card:
 * - Left: 56px rounded thumbnail or pastel emoji tile
 * - Middle (flex: 1, min-width: 0): 2-line title, meal-type dot + status, bold kcal + pastel P/C/F pills, thin healthiness bar + pill
 * - Right (flex-shrink: 0): single Three-Dot (⋮) button that opens an in-app action menu for Favourite, Edit, and Delete
 */
export function LoggedMealCard({
  meal,
  index,
  emoji,
  isFavourite,
  onToggleFavourite,
  onEdit,
  onDelete,
}: LoggedMealCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const swipeOriginRef = useRef<number>(0);
  const lockedAxisRef = useRef<'x' | 'y' | null>(null);

  const SWIPE_REVEAL_PX = 84;

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const rawUri = meal.photo_url || meal.photoUrl || meal.imageUrl || meal.image;
  const hasPhoto = Boolean(rawUri) && !String(rawUri).startsWith('data:image/svg+xml');
  const typeStyle = MEAL_TYPE_STYLE[meal.category] ?? MEAL_TYPE_STYLE.Lunch;
  const statusText = meal.meta || `${meal.category || 'Meal'} · Logged`;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!onDelete || e.touches.length !== 1) return;
    const t = e.touches[0];
    touchStartXRef.current = t.clientX;
    touchStartYRef.current = t.clientY;
    swipeOriginRef.current = swipeX;
    lockedAxisRef.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!onDelete || touchStartXRef.current === null || touchStartYRef.current === null) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartXRef.current;
    const dy = t.clientY - touchStartYRef.current;

    if (!lockedAxisRef.current && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      lockedAxisRef.current = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }

    if (lockedAxisRef.current === 'x') {
      setIsSwiping(true);
      const next = Math.max(-SWIPE_REVEAL_PX - 12, Math.min(0, swipeOriginRef.current + dx));
      setSwipeX(next);
    }
  };

  const handleTouchEnd = () => {
    if (!onDelete) return;
    if (lockedAxisRef.current === 'x') {
      setSwipeX((prev) => (prev < -SWIPE_REVEAL_PX * 0.45 ? -SWIPE_REVEAL_PX : 0));
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    lockedAxisRef.current = null;
    setIsSwiping(false);
  };

  const actionSheet = menuOpen ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Actions for ${meal.name}`}
      className="meal-sheet-backdrop"
      onClick={() => setMenuOpen(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9998,
        backgroundColor: 'rgba(27, 35, 64, 0.45)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
    >
      <div
        className="meal-sheet-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 460,
          backgroundColor: 'rgba(255, 255, 255, 0.98)',
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          borderTop: '1px solid var(--scan-glass-border)',
          paddingTop: 12,
          paddingLeft: 18,
          paddingRight: 18,
          paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))',
          boxShadow: '0 -14px 40px rgba(27, 35, 64, 0.18)',
          boxSizing: 'border-box',
        }}
      >
        {/* Drag handle */}
        <div
          aria-hidden="true"
          style={{
            width: 40,
            height: 4,
            borderRadius: 999,
            backgroundColor: 'rgba(27, 35, 64, 0.16)',
            margin: '0 auto 14px',
          }}
        />

        {/* Meal summary header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            paddingBottom: 14,
            marginBottom: 12,
            borderBottom: '1px solid rgba(27, 35, 64, 0.08)',
            minWidth: 0,
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              background: typeStyle.tileBg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              overflow: 'hidden',
            }}
          >
            {hasPhoto ? (
              <img
                src={rawUri}
                alt={meal.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            ) : (
              <span style={{ fontSize: 22, lineHeight: 1 }} aria-hidden="true">
                {emoji}
              </span>
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 15,
                fontWeight: 800,
                color: 'var(--scan-navy)',
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: 2,
                overflow: 'hidden',
                overflowWrap: 'anywhere',
                wordBreak: 'break-word',
              }}
            >
              {meal.name}
            </div>
            <div style={{ fontSize: 12, color: 'var(--scan-muted)', marginTop: 2 }}>
              {Math.round(Number(meal.kcal) || 0)} kcal · {statusText}
            </div>
          </div>
        </div>

        {/* Action options: Favourite, Edit, Delete */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            type="button"
            onClick={async () => {
              setMenuOpen(false);
              await onToggleFavourite();
            }}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '12px 14px',
              borderRadius: 18,
              border: '1px solid rgba(255, 216, 77, 0.45)',
              backgroundColor: 'rgba(255, 243, 196, 0.45)',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                backgroundColor: 'var(--scan-carbs-start)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Icon name={isFavourite ? 'starFill' : 'star'} size={17} color={isFavourite ? '#D97706' : '#8A7B56'} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--scan-navy)' }}>
                {isFavourite ? 'Remove from Favourites' : 'Add to Favourites'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--scan-muted)' }}>
                {isFavourite ? 'Remove from your quick re-log list' : 'Save for one-tap re-logging'}
              </div>
            </div>
          </button>

          {onEdit && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onEdit();
              }}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 14px',
                borderRadius: 18,
                border: '1px solid rgba(107, 33, 168, 0.14)',
                backgroundColor: 'rgba(247, 238, 255, 0.55)',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: 'var(--scan-magic-start)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Icon name="edit" size={16} color="#1B2340" />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--scan-navy)' }}>Edit Meal</div>
                <div style={{ fontSize: 11, color: 'var(--scan-muted)' }}>Update name, portion, calories, or photo</div>
              </div>
            </button>
          )}

          {onDelete && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDelete();
              }}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 14px',
                borderRadius: 18,
                border: '1px solid rgba(180, 35, 24, 0.16)',
                backgroundColor: 'rgba(253, 225, 216, 0.45)',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: 'var(--scan-fats-start)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Icon name="trash" size={16} color="#B42318" />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#B42318' }}>Delete Meal</div>
                <div style={{ fontSize: 11, color: 'var(--scan-muted)' }}>Remove this entry from today&apos;s log</div>
              </div>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen(false)}
          style={{
            marginTop: 12,
            width: '100%',
            height: 46,
            borderRadius: 16,
            border: '1px solid rgba(27, 35, 64, 0.1)',
            backgroundColor: 'var(--scan-bg-top)',
            color: 'var(--scan-navy)',
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div
        className="meal-card-enter"
        style={{
          animationDelay: `${Math.min(index, 12) * 60}ms`,
          position: 'relative',
          borderRadius: 24,
          overflow: 'hidden',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        {/* Revealed Swipe-Left Delete Action */}
        {onDelete && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              bottom: 0,
              width: SWIPE_REVEAL_PX + 12,
              background: 'linear-gradient(135deg, #FB7185, #DC2626)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              paddingRight: 16,
              borderRadius: 24,
              opacity: swipeX < -4 ? 1 : 0,
              transition: 'opacity 0.16s ease',
            }}
          >
            <button
              type="button"
              aria-label={`Confirm delete ${meal.name}`}
              onClick={() => {
                setSwipeX(0);
                onDelete();
              }}
              style={{
                border: 'none',
                background: 'transparent',
                color: '#FFFFFF',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                cursor: 'pointer',
                padding: 6,
              }}
            >
              <Icon name="trash" size={18} color="#FFFFFF" />
              <span style={{ fontSize: 11, fontWeight: 800 }}>Delete</span>
            </button>
          </div>
        )}

        {/* Foreground Glass Meal Card */}
        <div
          className="scan-glass meal-card-press"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          onClick={() => {
            if (swipeX !== 0) setSwipeX(0);
          }}
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'stretch',
            gap: 12,
            padding: 14,
            borderRadius: 24,
            background: 'rgba(255, 255, 255, 0.9)',
            border: '1px solid var(--scan-glass-border)',
            boxShadow: '0 8px 24px rgba(27, 35, 64, 0.06)',
            boxSizing: 'border-box',
            width: '100%',
            minWidth: 0,
            transform: swipeX !== 0 ? `translate3d(${swipeX}px, 0, 0)` : undefined,
            transition: isSwiping ? 'none' : 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
            touchAction: 'pan-y',
          }}
        >
          {/* Left: 56px Thumbnail or Pastel Emoji Tile */}
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              background: typeStyle.tileBg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              overflow: 'hidden',
              alignSelf: 'flex-start',
              border: '1px solid rgba(255, 255, 255, 0.8)',
              boxShadow: '0 4px 12px rgba(27, 35, 64, 0.06)',
            }}
          >
            {hasPhoto ? (
              <img
                src={rawUri}
                alt={meal.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            ) : (
              <span style={{ fontSize: 26, lineHeight: 1 }} aria-hidden="true">
                {emoji}
              </span>
            )}
          </div>

          {/* Middle: Vertical Flow (flex: 1, min-width: 0) */}
          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 5,
            }}
          >
            {/* Food name: bold navy, line-clamp: 2, overflow-wrap: anywhere */}
            <div
              title={meal.name}
              style={{
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: 2,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                overflowWrap: 'anywhere',
                wordBreak: 'break-word',
                fontSize: 15,
                fontWeight: 800,
                lineHeight: 1.25,
                color: 'var(--scan-navy)',
              }}
            >
              {meal.name}
            </div>

            {/* Meal type & status with tiny coloured dot (+ subtle favourite star indicator) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                minWidth: 0,
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  backgroundColor: typeStyle.dotColor,
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 500,
                  color: 'var(--scan-muted)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  minWidth: 0,
                }}
              >
                {statusText}
              </span>
              {isFavourite && (
                <span aria-label="Favourited" style={{ display: 'inline-flex', flexShrink: 0 }}>
                  <Icon name="starFill" size={12} color="#D97706" />
                </span>
              )}
            </div>

            {/* Calories + tiny pastel macro pills */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '5px 8px',
                minWidth: 0,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 3, whiteSpace: 'nowrap' }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--scan-navy)' }}>
                  {Math.round(Number(meal.kcal) || 0)}
                </span>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--scan-muted)' }}>kcal</span>
              </span>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, minWidth: 0 }}>
                <span
                  style={{
                    padding: '2px 6px',
                    borderRadius: 999,
                    backgroundColor: 'var(--scan-protein-start)',
                    color: 'var(--scan-protein-ink)',
                    fontSize: 11,
                    fontWeight: 700,
                    lineHeight: 1.3,
                    whiteSpace: 'nowrap',
                  }}
                >
                  P {Math.round(Number(meal.protein) || 0)}g
                </span>
                <span
                  style={{
                    padding: '2px 6px',
                    borderRadius: 999,
                    backgroundColor: 'var(--scan-carbs-start)',
                    color: 'var(--scan-carbs-ink)',
                    fontSize: 11,
                    fontWeight: 700,
                    lineHeight: 1.3,
                    whiteSpace: 'nowrap',
                  }}
                >
                  C {Math.round(Number(meal.carbs) || 0)}g
                </span>
                <span
                  style={{
                    padding: '2px 6px',
                    borderRadius: 999,
                    backgroundColor: 'var(--scan-fats-start)',
                    color: 'var(--scan-fats-ink)',
                    fontSize: 11,
                    fontWeight: 700,
                    lineHeight: 1.3,
                    whiteSpace: 'nowrap',
                  }}
                >
                  F {Math.round(Number(meal.fat) || 0)}g
                </span>
              </div>
            </div>

            {/* Thin healthiness progress bar + truncated healthiness pill */}
            <HealthinessScale
              compact
              meal={{
                name: meal.name,
                kcal: Number(meal.kcal) || 0,
                protein: Number(meal.protein) || 0,
                carbs: Number(meal.carbs) || 0,
                fat: Number(meal.fat) || 0,
              }}
            />
          </div>

          {/* Right End: Single Three-Dot (⋮) Menu Button */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              aria-label={`More actions for ${meal.name}`}
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              onClick={(e) => {
                e.stopPropagation();
                setSwipeX(0);
                setMenuOpen(true);
              }}
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                border: '1px solid rgba(27, 35, 64, 0.08)',
                backgroundColor: 'var(--scan-bg-top)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                padding: 0,
                flexShrink: 0,
              }}
            >
              <ThreeDotsIcon size={18} color="#1B2340" />
            </button>
          </div>
        </div>
      </div>

      {actionSheet && (typeof document !== 'undefined' ? createPortal(actionSheet, document.body) : actionSheet)}
    </>
  );
}
