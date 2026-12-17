import React, { useLayoutEffect, useRef, useState } from 'react';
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

const SPARKLE_RAYS = [
  { x: '-13px', y: '-12px' },
  { x: '13px', y: '-12px' },
  { x: '-14px', y: '10px' },
  { x: '14px', y: '10px' },
] as const;

/**
 * Redesigned "Logged today" meal card:
 * - Left: 56px rounded thumbnail or pastel emoji tile
 * - Middle (flex: 1, min-width: 0): 2-line title, meal-type dot + status, bold kcal + pastel P/C/F pills, thin healthiness bar + pill
 * - Right (flex-shrink: 0): vertical 3-button column (36px, auto-adjusting to 32px if card is shorter than 120px)
 * - Gestures & animations: 60ms staggered entrance, swipe-left to reveal Delete, star sparkle burst, 0.98 press scale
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
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [compactButtons, setCompactButtons] = useState(false);
  const [sparkleKey, setSparkleKey] = useState(0);
  const [swipeX, setSwipeX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const swipeOriginRef = useRef<number>(0);
  const lockedAxisRef = useRef<'x' | 'y' | null>(null);

  const SWIPE_REVEAL_PX = 84;

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const checkHeight = () => {
      // Inner available height (minus 28px top+bottom padding) vs 3×36 + 2×6 = 120px
      const innerHeight = el.clientHeight - 28;
      setCompactButtons(innerHeight < 120);
    };

    checkHeight();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(checkHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, [meal.name, meal.kcal, meal.protein, meal.carbs, meal.fat]);

  const rawUri = meal.photo_url || meal.photoUrl || meal.imageUrl || meal.image;
  const hasPhoto = Boolean(rawUri) && !String(rawUri).startsWith('data:image/svg+xml');
  const typeStyle = MEAL_TYPE_STYLE[meal.category] ?? MEAL_TYPE_STYLE.Lunch;
  const btnSize = compactButtons ? 32 : 36;
  const statusText = meal.meta || `${meal.category || 'Meal'} · Logged`;

  const handleStarClick = async () => {
    if (!isFavourite) {
      setSparkleKey((k) => k + 1);
    }
    await onToggleFavourite();
  };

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

  return (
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
        ref={cardRef}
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

          {/* Meal type & status with tiny coloured dot */}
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

        {/* Right End: Vertical 3-Button Column (36px, or 32px if card is shorter than 120px) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignSelf: 'stretch',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 6,
            width: btnSize,
            flexShrink: 0,
          }}
        >
          {/* Favourite (star, yellow tint, sparkle burst when active) */}
          <button
            type="button"
            aria-label={isFavourite ? `Remove ${meal.name} from favourites` : `Add ${meal.name} to favourites`}
            onClick={(e) => {
              e.stopPropagation();
              void handleStarClick();
            }}
            style={{
              position: 'relative',
              width: btnSize,
              height: btnSize,
              borderRadius: 12,
              border: isFavourite ? '1px solid var(--scan-yellow-end)' : '1px solid rgba(255, 216, 77, 0.45)',
              backgroundColor: 'var(--scan-carbs-start)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
              flexShrink: 0,
              overflow: 'visible',
            }}
          >
            <span key={isFavourite ? `fav-${sparkleKey}` : 'unfav'} className={isFavourite ? 'meal-star-pop' : undefined}>
              <Icon name={isFavourite ? 'starFill' : 'star'} size={16} color={isFavourite ? '#D97706' : '#8A7B56'} />
            </span>

            {sparkleKey > 0 && isFavourite && (
              <span
                key={`burst-${sparkleKey}`}
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {SPARKLE_RAYS.map((ray, rIdx) => (
                  <span
                    key={rIdx}
                    className="meal-star-sparkle"
                    style={
                      {
                        position: 'absolute',
                        width: 5,
                        height: 5,
                        borderRadius: '50%',
                        backgroundColor: rIdx % 2 === 0 ? '#F59E0B' : '#FFD84D',
                        '--sp-x': ray.x,
                        '--sp-y': ray.y,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </span>
            )}
          </button>

          {/* Edit (pencil, light grey-lavender tint) */}
          {onEdit && (
            <button
              type="button"
              aria-label={`Edit ${meal.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
              style={{
                width: btnSize,
                height: btnSize,
                borderRadius: 12,
                border: '1px solid rgba(107, 33, 168, 0.14)',
                backgroundColor: 'var(--scan-magic-start)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                padding: 0,
                flexShrink: 0,
              }}
            >
              <Icon name="edit" size={15} color="#1B2340" />
            </button>
          )}

          {/* Delete (trash, soft coral tint) */}
          {onDelete && (
            <button
              type="button"
              aria-label={`Delete ${meal.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              style={{
                width: btnSize,
                height: btnSize,
                borderRadius: 12,
                border: '1px solid rgba(180, 35, 24, 0.18)',
                backgroundColor: 'var(--scan-fats-start)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                padding: 0,
                flexShrink: 0,
              }}
            >
              <Icon name="trash" size={15} color="#B42318" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
