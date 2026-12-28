import React, { useEffect, useMemo, useState } from 'react';
import { View, Pressable } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { CalendarDay, dateKey, dayStatus, emptyDay, getCalendarMonth } from '../services/calendarService';
import type { TrendRange } from '../services/trendsService';
import { Card, Row, Txt, Icon, CardHeader, c } from '../ui';

const BAR_ON = c.dark;
const BAR_OFF = c.mint;
const BAR_EMPTY = c.block;
const CHART_H = 70;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const PERIOD: Record<TrendRange, { title: string; noun: string; last: string; maxBack: number }> = {
  week: { title: 'Weekly review', noun: 'week', last: 'last week', maxBack: 12 },
  month: { title: 'Monthly review', noun: 'month', last: 'last month', maxBack: 12 },
  '6months': { title: '6-month review', noun: '6 months', last: 'last 6 months', maxBack: 2 },
};

interface Bucket {
  label: string;
  days: CalendarDay[];
}

function periodBounds(range: TrendRange, back: number): { start: Date; end: Date } {
  const t = new Date();
  if (range === 'week') {
    const mon = new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7) - back * 7);
    return { start: mon, end: new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 7) };
  }
  if (range === 'month') {
    const start = new Date(t.getFullYear(), t.getMonth() - back, 1);
    return { start, end: new Date(start.getFullYear(), start.getMonth() + 1, 1) };
  }
  const end = new Date(t.getFullYear(), t.getMonth() - (back - 1) * 6, 1);
  return { start: new Date(end.getFullYear(), end.getMonth() - 6, 1), end };
}

function daysBetween(start: Date, end: Date): Date[] {
  const out: Date[] = [];
  for (let d = new Date(start); d < end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) out.push(d);
  return out;
}

function bucketsFor(range: TrendRange, days: CalendarDay[]): Bucket[] {
  if (range === 'week') return days.map((d, i) => ({ label: WEEKDAYS[i], days: [d] }));
  if (range === 'month') {
    const out: Bucket[] = [];
    for (let i = 0; i < days.length; i += 7) {
      const first = new Date(`${days[i].date}T00:00:00`);
      out.push({ label: `${first.getDate()} ${MONTHS[first.getMonth()]}`, days: days.slice(i, i + 7) });
    }
    return out;
  }
  const byMonth = new Map<string, Bucket>();
  days.forEach((d) => {
    const m = d.date.slice(0, 7);
    if (!byMonth.has(m)) byMonth.set(m, { label: MONTHS[Number(d.date.slice(5, 7)) - 1], days: [] });
    byMonth.get(m)!.days.push(d);
  });
  return [...byMonth.values()];
}

const avgKcal = (days: CalendarDay[]) => {
  const logged = days.filter((d) => d.kcal > 0);
  return logged.length ? Math.round(logged.reduce((s, d) => s + d.kcal, 0) / logged.length) : 0;
};

function usePeriodDays(start: Date, end: Date, refreshKey: number) {
  const [state, setState] = useState<{ days: Record<string, CalendarDay>; target: number; loading: boolean; error: boolean }>({
    days: {},
    target: 1850,
    loading: true,
    error: false,
  });
  const key = `${dateKey(start)}_${dateKey(end)}`;

  useEffect(() => {
    let cancelled = false;
    const months: { y: number; m: number }[] = [];
    for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d < end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      months.push({ y: d.getFullYear(), m: d.getMonth() });
    }
    setState((s) => ({ ...s, loading: true, error: false }));
    Promise.all(months.map(({ y, m }) => getCalendarMonth(y, m)))
      .then((results) => {
        if (cancelled) return;
        const days: Record<string, CalendarDay> = {};
        let target = 1850;
        results.forEach((r) => {
          if (!r) return;
          Object.assign(days, r.days);
          target = r.target;
        });
        setState({ days, target, loading: false, error: false });
      })
      .catch(() => !cancelled && setState((s) => ({ ...s, loading: false, error: true })));
    return () => {
      cancelled = true;
    };
  }, [key, refreshKey]);

  return state;
}

export default function WeeklyReview({ range }: { range: TrendRange }) {
  const { weightHistory, todayMeals } = useApp();
  const period = PERIOD[range];
  const [back, setBack] = useState(1);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setBack(1);
    setSelectedIdx(null);
    setCopied(false);
  }, [range]);

  const { start, end } = useMemo(() => periodBounds(range, back), [range, back]);
  const priorBounds = useMemo(() => periodBounds(range, Math.min(back + 1, period.maxBack + 1)), [range, back, period.maxBack]);

  const data = usePeriodDays(start, end, todayMeals.length);
  const priorData = usePeriodDays(priorBounds.start, priorBounds.end, todayMeals.length);
  const target = data.target;

  const days = useMemo(
    () => daysBetween(start, end).map((d) => data.days[dateKey(d)] ?? emptyDay(dateKey(d))),
    [start, end, data.days],
  );
  const priorDays = useMemo(
    () => daysBetween(priorBounds.start, priorBounds.end).map((d) => priorData.days[dateKey(d)] ?? emptyDay(dateKey(d))),
    [priorBounds.start, priorBounds.end, priorData.days],
  );

  const buckets = useMemo(() => bucketsFor(range, days), [range, days]);
  const logged = days.filter((d) => d.kcal > 0);
  const priorLogged = priorDays.filter((d) => d.kcal > 0);
  const avg = avgKcal(days);
  const priorAvg = avgKcal(priorDays);
  const avgDelta = logged.length && priorLogged.length ? avg - priorAvg : null;

  const onTarget = logged.filter((d) => dayStatus(d.kcal, target) === 'on').length;
  const waterDays = days.filter((d) => d.waterMl > 0);
  const avgWater = waterDays.length ? Math.round(waterDays.reduce((s, d) => s + d.waterMl, 0) / waterDays.length) : 0;
  const stepDays = days.filter((d) => d.steps > 0);
  const avgSteps = stepDays.length ? Math.round(stepDays.reduce((s, d) => s + d.steps, 0) / stepDays.length) : 0;

  const best = logged.length ? logged.reduce((x, y) => (Math.abs(y.kcal - target) < Math.abs(x.kcal - target) ? y : x)) : null;
  const bestLabel = best
    ? new Date(`${best.date}T00:00:00`).toLocaleDateString('en-GB', range === 'week' ? { weekday: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' })
    : '';

  const topFoods = useMemo(() => {
    const count = new Map<string, number>();
    days.forEach((d) => d.meals.forEach((m) => count.set(m.name, (count.get(m.name) || 0) + 1)));
    return [...count.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3);
  }, [days]);

  const weighIns = useMemo(() => {
    const byDay = new Map<string, { weightKg: number; recordedAt: string }>();
    [...(weightHistory || [])]
      .filter((w) => {
        const t = new Date(w.recordedAt);
        return t >= start && t < end;
      })
      .sort((x, y) => new Date(x.recordedAt).getTime() - new Date(y.recordedAt).getTime())
      .forEach((w) => byDay.set(new Date(w.recordedAt).toDateString(), w));
    return [...byDay.values()];
  }, [weightHistory, start, end]);
  const weightChange = weighIns.length >= 2 ? Math.round((weighIns[weighIns.length - 1].weightKg - weighIns[0].weightKg) * 10) / 10 : null;

  const diff = avg - target;
  const bucketAvgs = buckets.map((b) => avgKcal(b.days));
  const bestBucketIdx = useMemo(() => {
    let bestI = -1;
    let bestGap = Infinity;
    bucketAvgs.forEach((v, i) => {
      if (v <= 0) return;
      const gap = Math.abs(v - target);
      if (gap < bestGap) {
        bestGap = gap;
        bestI = i;
      }
    });
    return bestI;
  }, [bucketAvgs, target]);

  const maxKcal = Math.max(target * 1.3, ...bucketAvgs);
  const lastDay = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1);
  const sub =
    range === 'week'
      ? `${start.getDate()} ${MONTHS[start.getMonth()]} – ${lastDay.getDate()} ${MONTHS[lastDay.getMonth()]}`
      : range === 'month'
        ? start.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
        : `${MONTHS[start.getMonth()]} – ${MONTHS[lastDay.getMonth()]} ${lastDay.getFullYear()}`;
  const barWidth = buckets.length > 6 ? 22 : 30;

  const activeBucket = selectedIdx !== null ? buckets[selectedIdx] : null;
  const activeAvg = activeBucket ? avgKcal(activeBucket.days) : 0;
  const activeDelta = activeAvg - target;

  const handleCopySummary = async () => {
    const lines = [
      `${period.title} (${sub})`,
      `Avg: ${avg.toLocaleString()} kcal/day · ${logged.length}/${days.length} days logged · ${onTarget} on target`,
      topFoods.length ? `Top foods: ${topFoods.map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)).join(', ')}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(lines);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      setCopied(false);
    }
  };

  return (
    <Card style={{ marginBottom: 16, gap: 14 }}>
      <CardHeader
        icon="calendar"
        title={period.title}
        sub={`${sub}${back === 1 ? ` · ${period.last}` : ''}`}
        right={
          <Row style={{ gap: 6, alignItems: 'center' }}>
            {back > 1 && (
              <Pressable
                onPress={() => {
                  setSelectedIdx(null);
                  setBack(1);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Jump to latest ${period.noun}`}
                style={{
                  paddingHorizontal: 10,
                  height: 34,
                  borderRadius: 12,
                  backgroundColor: c.bg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Txt s={11} w="700" color={c.ink}>Latest</Txt>
              </Pressable>
            )}
            <NavButton
              icon="back"
              label={`Earlier ${period.noun}`}
              disabled={back >= period.maxBack}
              onPress={() => {
                setSelectedIdx(null);
                setBack((b) => b + 1);
              }}
            />
            <NavButton
              icon="next"
              label={`Later ${period.noun}`}
              disabled={back <= 1}
              onPress={() => {
                setSelectedIdx(null);
                setBack((b) => b - 1);
              }}
            />
          </Row>
        }
      />

      {data.loading && logged.length === 0 ? (
        <Txt s={12} color={c.mute}>Loading…</Txt>
      ) : data.error ? (
        <Txt s={12} color="#C0392B">Couldn't load this {period.noun}. Pull to refresh or try again later.</Txt>
      ) : logged.length === 0 ? (
        <View style={{ backgroundColor: c.bg, borderRadius: 14, padding: 14 }}>
          <Txt s={14} w="700">Nothing logged {range === '6months' ? 'in these 6 months' : `this ${period.noun}`}</Txt>
          <Txt s={12} color={c.mute} style={{ marginTop: 2 }}>
            {back === 1 ? 'Use the arrow to look further back.' : 'Try an earlier or later period with the arrows.'}
          </Txt>
        </View>
      ) : (
        <>
          <View>
            <Row style={{ alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
              <Txt s={34} w="800">{avg.toLocaleString()}</Txt>
              <Txt s={12} color={c.mute}>kcal avg / logged day</Txt>
              {avgDelta !== null && (
                <View style={{ backgroundColor: c.bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                  <Txt s={11} w="700" color={c.ink}>
                    {avgDelta === 0 ? 'Same vs prior' : `${avgDelta > 0 ? '+' : ''}${avgDelta.toLocaleString()} kcal vs prior`}
                  </Txt>
                </View>
              )}
            </Row>
            <Txt s={12} w="700" color={Math.abs(diff) <= target * 0.1 ? '#15803D' : diff > 0 ? '#B91C1C' : '#B45309'} style={{ marginTop: 2 }}>
              {Math.abs(diff) <= target * 0.1
                ? `Within 10% of your ${target.toLocaleString()} kcal target`
                : `${Math.abs(diff).toLocaleString()} kcal ${diff > 0 ? 'over' : 'under'} your ${target.toLocaleString()} kcal target`}
            </Txt>
          </View>

          <View>
            <View style={{ position: 'relative', marginTop: 20 }}>
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: CHART_H - Math.round((target / maxKcal) * CHART_H),
                  borderTopWidth: 1.5,
                  borderStyle: 'dashed',
                  borderColor: c.ink,
                  opacity: 0.35,
                }}
              />
              <Txt s={11} color={c.mute} style={{ position: 'absolute', right: 0, top: Math.max(CHART_H - Math.round((target / maxKcal) * CHART_H) - 16, 0) }}>
                Target {target.toLocaleString()}
              </Txt>
              <Row style={{ alignItems: 'flex-end', justifyContent: 'space-between' }}>
                {buckets.map((b, i) => {
                  const v = bucketAvgs[i];
                  const on = dayStatus(v, target) === 'on';
                  const h = v > 0 ? Math.max(8, Math.round((v / maxKcal) * CHART_H)) : 6;
                  const isSelected = selectedIdx === i;
                  const isBest = i === bestBucketIdx;
                  return (
                    <Pressable
                      key={b.label + i}
                      onPress={() => setSelectedIdx((cur) => (cur === i ? null : i))}
                      accessibilityRole="button"
                      accessibilityLabel={`${b.label}: ${v ? `${v} kcal${range === 'week' ? '' : ' average'}${on ? ', on target' : ''}` : 'nothing logged'}`}
                      style={{ flex: 1, alignItems: 'center' }}
                    >
                      <View style={{ height: CHART_H + 10, justifyContent: 'flex-end', alignItems: 'center' }}>
                        {isBest && (
                          <View
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: 999,
                              backgroundColor: c.ink,
                              marginBottom: 4,
                            }}
                          />
                        )}
                        <View
                          style={{
                            width: barWidth,
                            height: h,
                            borderRadius: 8,
                            backgroundColor: v > 0 ? (on ? BAR_ON : BAR_OFF) : BAR_EMPTY,
                            borderWidth: isSelected ? 2 : 0,
                            borderColor: c.ink,
                          }}
                        />
                      </View>
                      <Txt s={11} color={isSelected ? c.ink : c.mute} w={isSelected ? '700' : '400'} style={{ marginTop: 6, textAlign: 'center' }}>
                        {b.label}
                      </Txt>
                    </Pressable>
                  );
                })}
              </Row>
            </View>

            {activeBucket && (
              <View style={{ marginTop: 10, backgroundColor: c.bg, borderRadius: 12, padding: 10 }}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Txt s={12} w="700">{activeBucket.label}</Txt>
                  <Row style={{ alignItems: 'center', gap: 8 }}>
                    <Txt s={12} w="700" color={activeAvg > 0 ? (activeDelta <= 0 ? '#15803D' : '#B91C1C') : c.mute}>
                      {activeAvg > 0 ? `${activeAvg.toLocaleString()} kcal (${activeDelta > 0 ? '+' : ''}${activeDelta})` : 'No meals logged'}
                    </Txt>
                    <Pressable
                      onPress={() => setSelectedIdx(null)}
                      accessibilityRole="button"
                      accessibilityLabel="Clear selection"
                      style={{ paddingHorizontal: 4 }}
                    >
                      <Txt s={12} color={c.mute}>×</Txt>
                    </Pressable>
                  </Row>
                </Row>
                {activeBucket.days.some((d) => d.meals.length > 0) && (
                  <Txt s={11} color={c.mute} style={{ marginTop: 4 }}>
                    {activeBucket.days.flatMap((d) => d.meals.map((m) => m.name)).slice(0, 4).join(', ')}
                  </Txt>
                )}
              </View>
            )}

            <Row style={{ alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 8 }}>
              <Row style={{ alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                <Row style={{ alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: BAR_ON }} />
                  <Txt s={11} color={c.mute}>On target (±10%)</Txt>
                </Row>
                <Row style={{ alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: BAR_OFF }} />
                  <Txt s={11} color={c.mute}>Over or under</Txt>
                </Row>
                {bestBucketIdx >= 0 && (
                  <Row style={{ alignItems: 'center', gap: 6 }}>
                    <View style={{ width: 6, height: 6, borderRadius: 999, backgroundColor: c.ink }} />
                    <Txt s={11} color={c.mute}>Closest to target</Txt>
                  </Row>
                )}
              </Row>

              <Pressable
                onPress={handleCopySummary}
                accessibilityRole="button"
                accessibilityLabel="Copy period summary"
                style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: c.bg }}
              >
                <Txt s={11} w="700" color={c.ink}>{copied ? 'Copied' : 'Copy summary'}</Txt>
              </Pressable>
            </Row>
          </View>

          <Row style={{ gap: 8 }}>
            <Stat label="Days logged" value={`${logged.length}/${days.length}`} />
            <Stat label="On target" value={`${onTarget} day${onTarget === 1 ? '' : 's'}`} />
            <Stat label="Avg water" value={avgWater ? `${(avgWater / 1000).toFixed(1)} L` : '–'} />
          </Row>

          {range === 'week' && logged.length < 3 && (
            <Txt s={11} color={c.mute}>
              {logged.length} logged day{logged.length === 1 ? '' : 's'} this week — log {3 - logged.length} more to spot a clearer pattern.
            </Txt>
          )}

          <View style={{ gap: 6 }}>
            {best && <Line icon="target" text={`Best day: ${bestLabel}, ${Math.round(best.kcal).toLocaleString()} kcal`} />}
            {topFoods.length > 0 && (
              <Line icon="heart" text={`Most logged: ${topFoods.map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)).join(', ')}`} />
            )}
            {weightChange !== null && (
              <Line
                icon="scale"
                text={`Weight ${weightChange === 0 ? 'held steady' : `${weightChange > 0 ? 'up' : 'down'} ${Math.abs(weightChange)} kg`} over the ${period.noun}`}
              />
            )}
            {avgSteps > 0 && <Line icon="footprints" text={`${avgSteps.toLocaleString()} steps on an average active day`} />}
          </View>
        </>
      )}
    </Card>
  );
}

function NavButton({ icon, label, disabled, onPress }: { icon: 'back' | 'next'; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        width: 34,
        height: 34,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: c.line,
        backgroundColor: c.card,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.35 : 1,
      }}
    >
      <View style={{ transform: [{ rotate: icon === 'back' ? '180deg' : '0deg' }] }}>
        <Icon name="arrow" size={14} color={c.ink} />
      </View>
    </Pressable>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center' }}>
      <Txt s={16} w="800">{value}</Txt>
      <Txt s={11} color={c.mute} style={{ marginTop: 2 }}>{label}</Txt>
    </View>
  );
}

function Line({ icon, text }: { icon: string; text: string }) {
  return (
    <Row style={{ alignItems: 'center', gap: 8 }}>
      <View style={{ width: 26, height: 26, borderRadius: 9, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={14} color={c.ink} />
      </View>
      <Txt s={13} style={{ flex: 1 }}>{text}</Txt>
    </Row>
  );
}