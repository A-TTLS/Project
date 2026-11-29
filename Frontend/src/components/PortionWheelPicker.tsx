import React, { useEffect, useRef, useState } from 'react';
import { View, Pressable, TextInput } from 'react-native-web';
import { Row, Txt, c } from '../ui';

export interface PortionOption {
  label: string;
  value: number;
}

export const FRACTION_OPTIONS: PortionOption[] = [
  { label: '1/8', value: 0.125 },
  { label: '1/4', value: 0.25 },
  { label: '1/3', value: 1 / 3 },
  { label: '1/2', value: 0.5 },
  { label: '2/3', value: 2 / 3 },
  { label: '3/4', value: 0.75 },
  { label: '1', value: 1 },
  { label: '1.25', value: 1.25 },
  { label: '1.5', value: 1.5 },
  { label: '2', value: 2 },
  { label: '2.5', value: 2.5 },
  { label: '3', value: 3 },
];

export const GRAM_PRESETS = [50, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900];

const ITEM_HEIGHT = 36;
const VISIBLE_ITEMS = 3;
const WHEEL_HEIGHT = ITEM_HEIGHT * VISIBLE_ITEMS;

interface PortionWheelPickerProps {
  mode: 'fractions' | 'grams';
  onModeChange: (mode: 'fractions' | 'grams') => void;
  fractionValue: number;
  onFractionChange: (opt: PortionOption) => void;
  gramsValue: number;
  onGramsChange: (grams: number) => void;
  baseServingLabel?: string;
}

export function PortionWheelPicker({
  mode,
  onModeChange,
  fractionValue,
  onFractionChange,
  gramsValue,
  onGramsChange,
  baseServingLabel,
}: PortionWheelPickerProps) {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const isProgrammaticScrollRef = useRef(false);
  const [gramsInputText, setGramsInputText] = useState<string>(String(gramsValue));

  useEffect(() => {
    setGramsInputText(String(gramsValue));
  }, [gramsValue]);

  const activeIndex =
    mode === 'fractions'
      ? Math.max(
          0,
          FRACTION_OPTIONS.findIndex((o) => Math.abs(o.value - fractionValue) < 0.01)
        )
      : (() => {
          const exact = GRAM_PRESETS.indexOf(gramsValue);
          if (exact !== -1) return exact;
          // Find nearest preset for wheel highlight
          let bestIdx = 0;
          let bestDiff = Infinity;
          GRAM_PRESETS.forEach((g, idx) => {
            const diff = Math.abs(g - gramsValue);
            if (diff < bestDiff) {
              bestDiff = diff;
              bestIdx = idx;
            }
          });
          return bestIdx;
        })();

  // Scroll wheel to the active index when mode changes or value updates externally
  useEffect(() => {
    const el = wheelRef.current;
    if (!el) return;
    const targetTop = activeIndex * ITEM_HEIGHT;
    if (Math.abs(el.scrollTop - targetTop) > 2) {
      isProgrammaticScrollRef.current = true;
      el.scrollTo({ top: targetTop, behavior: 'auto' });
      window.setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 60);
    }
  }, [mode, activeIndex]);

  const handleScroll = () => {
    const el = wheelRef.current;
    if (!el || isProgrammaticScrollRef.current) return;

    if (scrollTimerRef.current) {
      window.clearTimeout(scrollTimerRef.current);
    }

    scrollTimerRef.current = window.setTimeout(() => {
      const idx = Math.round(el.scrollTop / ITEM_HEIGHT);
      if (mode === 'fractions') {
        const clamped = Math.min(FRACTION_OPTIONS.length - 1, Math.max(0, idx));
        const opt = FRACTION_OPTIONS[clamped];
        if (opt && Math.abs(opt.value - fractionValue) > 0.005) {
          onFractionChange(opt);
        }
      } else {
        const clamped = Math.min(GRAM_PRESETS.length - 1, Math.max(0, idx));
        const selectedGram = GRAM_PRESETS[clamped];
        if (selectedGram && selectedGram !== gramsValue) {
          onGramsChange(selectedGram);
        }
      }
    }, 60);
  };

  const selectIndex = (idx: number) => {
    const el = wheelRef.current;
    if (el) {
      el.scrollTo({ top: idx * ITEM_HEIGHT, behavior: 'smooth' });
    }
    if (mode === 'fractions') {
      const opt = FRACTION_OPTIONS[idx];
      if (opt) onFractionChange(opt);
    } else {
      const selectedGram = GRAM_PRESETS[idx];
      if (selectedGram) onGramsChange(selectedGram);
    }
  };

  return (
    <View
      style={{
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: c.line,
        borderRadius: 16,
        padding: 12,
        gap: 10,
      }}
    >
      {/* Header & Mode Switcher */}
      <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <View>
          <Txt s={12} w="700" color={c.ink}>
            Portion Size
          </Txt>
          {baseServingLabel ? (
            <Txt s={10} color={c.mute}>
              Base: {baseServingLabel}
            </Txt>
          ) : null}
        </View>

        <Row
          style={{
            backgroundColor: '#E2E8F0',
            borderRadius: 999,
            padding: 2,
            gap: 2,
          }}
        >
          <Pressable
            onPress={() => onModeChange('fractions')}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: mode === 'fractions' ? '#FFFFFF' : 'transparent',
            }}
          >
            <Txt s={11} w={mode === 'fractions' ? '800' : '600'} color={c.ink}>
              Servings
            </Txt>
          </Pressable>
          <Pressable
            onPress={() => onModeChange('grams')}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: mode === 'grams' ? '#FFFFFF' : 'transparent',
            }}
          >
            <Txt s={11} w={mode === 'grams' ? '800' : '600'} color={c.ink}>
              Grams (g)
            </Txt>
          </Pressable>
        </Row>
      </Row>

      {/* Scroll Wheel + Right-Side Controls */}
      <Row style={{ gap: 10, alignItems: 'center' }}>
        {/* Vertical Scroll Wheel */}
        <div
          style={{
            position: 'relative',
            flex: 1,
            height: WHEEL_HEIGHT,
            borderRadius: 12,
            backgroundColor: '#FFFFFF',
            border: `1px solid ${c.line}`,
            overflow: 'hidden',
          }}
        >
          {/* Center highlight band */}
          <div
            style={{
              position: 'absolute',
              top: ITEM_HEIGHT,
              left: 6,
              right: 6,
              height: ITEM_HEIGHT,
              borderRadius: 8,
              backgroundColor: '#FEF3C7',
              border: '1px solid #F59E0B',
              pointerEvents: 'none',
              zIndex: 1,
            }}
          />

          <div
            ref={wheelRef}
            onScroll={handleScroll}
            style={{
              position: 'relative',
              zIndex: 2,
              height: WHEEL_HEIGHT,
              overflowY: 'auto',
              scrollSnapType: 'y mandatory',
              scrollbarWidth: 'none',
              paddingTop: ITEM_HEIGHT,
              paddingBottom: ITEM_HEIGHT,
              boxSizing: 'border-box',
              cursor: 'ns-resize',
            }}
          >
            {mode === 'fractions'
              ? FRACTION_OPTIONS.map((opt, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <div
                      key={opt.label}
                      onClick={() => selectIndex(idx)}
                      style={{
                        height: ITEM_HEIGHT,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        scrollSnapAlign: 'center',
                        fontSize: selected ? 15 : 13,
                        fontWeight: selected ? 800 : 500,
                        color: selected ? '#0F172A' : '#94A3B8',
                        userSelect: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      {opt.label} {opt.value === 1 ? 'serving' : 'servings'}
                    </div>
                  );
                })
              : GRAM_PRESETS.map((g, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <div
                      key={g}
                      onClick={() => selectIndex(idx)}
                      style={{
                        height: ITEM_HEIGHT,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        scrollSnapAlign: 'center',
                        fontSize: selected ? 15 : 13,
                        fontWeight: selected ? 800 : 500,
                        color: selected ? '#0F172A' : '#94A3B8',
                        userSelect: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      {g} g
                    </div>
                  );
                })}
          </div>
        </div>

        {/* Right Side: Manual Entry Input (for grams) or Scroll Buttons (for servings) */}
        <View style={{ width: 104, gap: 6, alignItems: 'stretch' }}>
          {mode === 'grams' ? (
            <>
              <Txt s={10} w="600" color={c.mute} style={{ textAlign: 'center' }}>
                Manual (1–999g)
              </Txt>
              <Row
                style={{
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: c.line,
                  borderRadius: 10,
                  backgroundColor: '#FFFFFF',
                  paddingHorizontal: 8,
                }}
              >
                <TextInput
                  value={gramsInputText}
                  onChangeText={(val: string) => {
                    const cleaned = val.replace(/[^0-9]/g, '').slice(0, 3);
                    setGramsInputText(cleaned);
                    if (cleaned) {
                      const num = Math.min(999, Math.max(1, parseInt(cleaned, 10) || 1));
                      onGramsChange(num);
                    }
                  }}
                  onBlur={() => {
                    if (!gramsInputText.trim()) {
                      setGramsInputText(String(gramsValue));
                    }
                  }}
                  inputMode="numeric"
                  maxLength={3}
                  placeholder="100"
                  placeholderTextColor="#9CA3AF"
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    fontSize: 15,
                    fontWeight: '700',
                    textAlign: 'center',
                    color: '#0F172A',
                    minWidth: 0,
                  }}
                />
                <Txt s={12} w="700" color={c.mute}>
                  g
                </Txt>
              </Row>
            </>
          ) : (
            <View style={{ gap: 4 }}>
              <Txt s={10} color={c.mute} style={{ textAlign: 'center' }}>
                Scroll up/down
              </Txt>
              <Row style={{ gap: 4 }}>
                <Pressable
                  onPress={() => selectIndex(Math.max(0, activeIndex - 1))}
                  style={{
                    flex: 1,
                    backgroundColor: '#FFFFFF',
                    borderWidth: 1,
                    borderColor: c.line,
                    borderRadius: 8,
                    paddingVertical: 6,
                    alignItems: 'center',
                  }}
                >
                  <Txt s={12} w="800">▲</Txt>
                </Pressable>
                <Pressable
                  onPress={() => selectIndex(Math.min(FRACTION_OPTIONS.length - 1, activeIndex + 1))}
                  style={{
                    flex: 1,
                    backgroundColor: '#FFFFFF',
                    borderWidth: 1,
                    borderColor: c.line,
                    borderRadius: 8,
                    paddingVertical: 6,
                    alignItems: 'center',
                  }}
                >
                  <Txt s={12} w="800">▼</Txt>
                </Pressable>
              </Row>
            </View>
          )}
        </View>
      </Row>
    </View>
  );
}
