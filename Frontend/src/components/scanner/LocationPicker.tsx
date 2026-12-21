import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../ui';
import {
  buildGoogleMapsSearchUrl,
  DEFAULT_FOOD_PLACES,
  fetchNearbyFoodPlaces,
  getRecentFoodPlaces,
  saveRecentLocation,
  searchFoodPlaces,
  type FoodPlaceCategory,
  type FoodPlaceOption,
} from '../../services/placeSearchService';

export { saveRecentLocation };

function MapPinIcon({ size = 16, color = '#0E6B9A' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path
        d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11Z"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="rgba(189, 230, 255, 0.45)"
      />
      <circle cx="12" cy="10" r="2.3" fill={color} />
    </svg>
  );
}

function LocateIcon({ size = 13, color = '#0E6B9A' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="4" stroke={color} strokeWidth="2.2" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function ClearIcon({ size = 13, color = '#1B2340' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M6 6L18 18M18 6L6 18" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function ExternalMapIcon({ size = 12, color = '#0E6B9A' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M14 5h5v5M19 5l-9 9" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const CATEGORY_STYLE: Record<FoodPlaceCategory, { emoji: string; bg: string; ink: string }> = {
  'Food Court': { emoji: '🍜', bg: 'var(--scan-carbs-start)', ink: 'var(--scan-carbs-ink)' },
  Kopitiam: { emoji: '☕', bg: 'var(--scan-carbs-start)', ink: 'var(--scan-carbs-ink)' },
  Restaurant: { emoji: '🍽️', bg: 'var(--scan-protein-start)', ink: 'var(--scan-protein-ink)' },
  Cafe: { emoji: '🧋', bg: 'var(--scan-magic-start)', ink: 'var(--scan-magic-ink)' },
  Mamak: { emoji: '🍛', bg: 'var(--scan-fats-start)', ink: 'var(--scan-fats-ink)' },
  Bakery: { emoji: '🥐', bg: 'var(--scan-carbs-start)', ink: 'var(--scan-carbs-ink)' },
  Recent: { emoji: '🕒', bg: 'var(--scan-info-start)', ink: 'var(--scan-info-ink)' },
};

interface LocationPickerProps {
  value: string;
  onChange: (next: string) => void;
  variant?: 'embedded' | 'card';
  animationDelay?: string;
}

/**
 * Restaurant / Kopitiam / Food Court location selector with live map search & pop-out suggestions
 * (uses Google Maps Places API if VITE_GOOGLE_MAPS_API_KEY is configured, and live OpenStreetMap
 * food-venue search + curated Malaysian/campus defaults out of the box).
 */
export function LocationPicker({
  value,
  onChange,
  animationDelay = '400ms',
}: LocationPickerProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationHint, setLocationHint] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [nearbyResults, setNearbyResults] = useState<FoodPlaceOption[] | null>(null);

  const initialDefaults = useMemo(() => {
    const recent = getRecentFoodPlaces();
    const seen = new Set<string>();
    const merged: FoodPlaceOption[] = [];
    for (const item of [...recent, ...DEFAULT_FOOD_PLACES]) {
      const k = item.name.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        merged.push(item);
      }
    }
    return merged;
  }, []);

  const [suggestions, setSuggestions] = useState<FoodPlaceOption[]>(initialDefaults);

  // Close dropdown when clicking outside the card
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isOpen]);

  // Debounced live food-place search as user types
  useEffect(() => {
    if (!isOpen) return;

    const trimmed = value.trim();
    if (!trimmed) {
      abortRef.current?.abort();
      setIsSearching(false);
      setSuggestions(nearbyResults && nearbyResults.length > 0 ? nearbyResults : initialDefaults);
      return;
    }

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsSearching(true);
      try {
        const results = await searchFoodPlaces(trimmed, userCoords, controller.signal);
        if (!controller.signal.aborted) {
          setSuggestions(results);
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setSuggestions(initialDefaults.filter((p) => p.name.toLowerCase().includes(trimmed.toLowerCase())));
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, isOpen, userCoords, nearbyResults, initialDefaults]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleOpenDropdown = () => {
    setIsOpen(true);
    window.setTimeout(() => {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const handleFindNearby = () => {
    if (isLocating) return;
    setIsOpen(true);
    setLocationHint(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationHint('GPS is unavailable on this browser. Search by name below.');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setUserCoords(coords);
        try {
          abortRef.current?.abort();
          const controller = new AbortController();
          abortRef.current = controller;
          const nearby = await fetchNearbyFoodPlaces(coords.lat, coords.lon, controller.signal);
          if (!controller.signal.aborted) {
            setNearbyResults(nearby);
            setSuggestions(nearby);
            setLocationHint(`Found ${nearby.length} food spots near you`);
          }
        } catch {
          setLocationHint('Could not load nearby spots. Showing popular places.');
        } finally {
          setIsLocating(false);
        }
      },
      () => {
        setIsLocating(false);
        setLocationHint('Allow location access to find nearby kopitiams & restaurants.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  };

  const handlePickPlace = (placeName: string) => {
    const clean = placeName.trim();
    onChange(clean);
    if (clean) saveRecentLocation(clean);
    setIsOpen(false);
  };

  const normalizedValue = value.trim().toLowerCase();
  const hasExactMatch = suggestions.some((s) => s.name.toLowerCase() === normalizedValue);
  const selectedMapsUrl = value.trim() ? buildGoogleMapsSearchUrl(value.trim()) : null;

  return (
    <div
      ref={cardRef}
      className="scan-glass scan-enter"
      style={{
        animationDelay,
        borderRadius: 24,
        padding: '16px 18px',
        background: 'rgba(255, 255, 255, 0.88)',
        border: '1px solid var(--scan-glass-border)',
        boxShadow: '0 8px 24px rgba(27, 35, 64, 0.06)',
        display: 'flex',
        flexDirection: 'column',
        gap: 11,
        minWidth: 0,
      }}
    >
      {/* Header Row + Near Me Button */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 14,
            background: 'linear-gradient(135deg, var(--scan-info-start), var(--scan-info-end))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <MapPinIcon size={20} color="#0E6B9A" />
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--scan-navy)' }}>
            Restaurant / Kopitiam
          </div>
          <div style={{ fontSize: 11, color: 'var(--scan-muted)', marginTop: 1 }}>
            Search or pick a food spot for Social Circle filters
          </div>
        </div>

        <button
          type="button"
          onClick={handleFindNearby}
          disabled={isLocating}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '6px 11px',
            borderRadius: 999,
            border: '1px solid rgba(14, 107, 154, 0.24)',
            background: 'linear-gradient(135deg, var(--scan-info-start), var(--scan-info-end))',
            color: 'var(--scan-info-ink)',
            fontSize: 11,
            fontWeight: 800,
            cursor: isLocating ? 'default' : 'pointer',
            flexShrink: 0,
            whiteSpace: 'nowrap',
            opacity: isLocating ? 0.72 : 1,
          }}
        >
          <LocateIcon size={13} color="#0E6B9A" />
          <span>{isLocating ? 'Locating…' : 'Near me'}</span>
        </button>
      </div>

      {/* Search Bar Input */}
      <div style={{ position: 'relative', width: '100%', minWidth: 0 }}>
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: 14,
            top: '50%',
            transform: 'translateY(-50%)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <MapPinIcon size={17} color="#0E6B9A" />
        </span>

        <input
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-label="Search restaurant, kopitiam, or food court"
          placeholder="Search restaurant, kopitiam, food court..."
          value={value}
          onFocus={handleOpenDropdown}
          onClick={handleOpenDropdown}
          onChange={(e) => {
            onChange(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          className="scan-detail-input"
          style={{
            paddingLeft: 38,
            paddingRight: value.trim() ? 38 : 16,
          }}
        />

        {value.trim() ? (
          <button
            type="button"
            aria-label="Clear location"
            onClick={() => {
              onChange('');
              setIsOpen(true);
            }}
            style={{
              position: 'absolute',
              right: 8,
              top: '50%',
              transform: 'translateY(-50%)',
              width: 28,
              height: 28,
              borderRadius: '50%',
              border: 'none',
              backgroundColor: 'rgba(27, 35, 64, 0.08)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <ClearIcon size={13} color="#1B2340" />
          </button>
        ) : null}
      </div>

      {/* Selected spot Google Maps badge when closed */}
      {!isOpen && selectedMapsUrl && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '8px 12px',
            borderRadius: 14,
            backgroundColor: 'rgba(230, 246, 255, 0.55)',
            border: '1px solid rgba(14, 107, 154, 0.16)',
            minWidth: 0,
          }}
        >
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--scan-navy)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              minWidth: 0,
            }}
          >
            📍 {value.trim()}
          </span>
          <a
            href={selectedMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 11,
              fontWeight: 700,
              color: 'var(--scan-info-ink)',
              textDecoration: 'none',
              flexShrink: 0,
              whiteSpace: 'nowrap',
            }}
          >
            <span>Google Maps</span>
            <ExternalMapIcon size={11} color="#0E6B9A" />
          </a>
        </div>
      )}

      {/* Pop-Out Food Places Dropdown (auto-expands on focus/tap or Near me) */}
      {isOpen && (
        <div
          role="listbox"
          aria-label="Food location suggestions"
          className="result-tooltip-pop"
          style={{
            borderRadius: 20,
            backgroundColor: 'rgba(255, 255, 255, 0.96)',
            border: '1px solid rgba(27, 35, 64, 0.1)',
            boxShadow: '0 10px 26px rgba(27, 35, 64, 0.1)',
            overflow: 'hidden',
            minWidth: 0,
          }}
        >
          {/* Dropdown Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '9px 12px',
              backgroundColor: 'var(--scan-bg-top)',
              borderBottom: '1px solid rgba(27, 35, 64, 0.06)',
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--scan-muted)' }}>
              {isSearching
                ? 'Searching restaurants & kopitiams…'
                : value.trim()
                  ? 'Matching food spots on Maps'
                  : nearbyResults
                    ? 'Nearby restaurants, kopitiams & food courts'
                    : 'Default food spots · Tap or search Maps'}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              style={{
                border: 'none',
                background: 'transparent',
                fontSize: 11,
                fontWeight: 700,
                color: 'var(--scan-info-ink)',
                cursor: 'pointer',
                padding: '2px 4px',
              }}
            >
              Done
            </button>
          </div>

          {locationHint && (
            <div
              style={{
                padding: '7px 12px',
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--scan-info-ink)',
                backgroundColor: 'rgba(230, 246, 255, 0.5)',
                borderBottom: '1px solid rgba(27, 35, 64, 0.05)',
              }}
            >
              {locationHint}
            </div>
          )}

          {/* Scrollable List of Food Places */}
          <div
            style={{
              maxHeight: 240,
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {suggestions.map((place) => {
              const cat = CATEGORY_STYLE[place.category] ?? CATEGORY_STYLE.Restaurant;
              const isSelected = normalizedValue === place.name.toLowerCase();
              return (
                <button
                  key={place.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handlePickPlace(place.name)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    border: 'none',
                    borderBottom: '1px solid rgba(27, 35, 64, 0.05)',
                    backgroundColor: isSelected ? 'rgba(255, 243, 196, 0.55)' : 'transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                    minWidth: 0,
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 11,
                      backgroundColor: cat.bg,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 16,
                      flexShrink: 0,
                    }}
                  >
                    {cat.emoji}
                  </span>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 700,
                        color: 'var(--scan-navy)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {place.name}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--scan-muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        marginTop: 1,
                      }}
                    >
                      {place.address}
                    </div>
                  </div>

                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 999,
                      backgroundColor: cat.bg,
                      color: cat.ink,
                      fontSize: 10,
                      fontWeight: 700,
                      flexShrink: 0,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {place.category}
                  </span>

                  {isSelected && (
                    <span style={{ flexShrink: 0, color: 'var(--scan-navy)' }}>
                      <Icon name="check" size={14} color="#1B2340" />
                    </span>
                  )}
                </button>
              );
            })}

            {!isSearching && suggestions.length === 0 && (
              <div style={{ padding: '14px 12px', fontSize: 12, color: 'var(--scan-muted)', textAlign: 'center' }}>
                No matching food spots found on the map.
              </div>
            )}

            {/* Option to confirm custom typed restaurant / kopitiam name */}
            {value.trim() && !hasExactMatch && (
              <button
                type="button"
                onClick={() => handlePickPlace(value)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  border: 'none',
                  backgroundColor: 'rgba(255, 248, 225, 0.75)',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 11,
                    background: 'linear-gradient(135deg, var(--scan-yellow-start), var(--scan-yellow-end))',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <MapPinIcon size={16} color="#1B2340" />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 800,
                      color: 'var(--scan-navy)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    Use &ldquo;{value.trim()}&rdquo;
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--scan-muted)' }}>
                    Save as custom restaurant / kopitiam spot
                  </div>
                </div>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
