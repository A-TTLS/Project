import React, { useEffect, useMemo, useState } from 'react';
import { View, Pressable } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { CalendarDay, dateKey, dayStatus, emptyDay, getCalendarMonth } from '../services/calendarService';
import type { TrendRange } from '../services/trendsService';
import { Card, Row, Txt, Icon, CardHeader, c } from '../ui';

// Review of a finished period, following the Trends range switch:
//   Week     → last week (Mon–Sun), one bar per day
//   Month    → last calendar month, one bar per week (average per logged day)
//   6 Months → the last six finished months, one bar per month
// The arrows step back one period at a time. Reads the same data as the Meal
// Calendar, so it needs nothing new in the database.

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

/** First day (inclusive) and end (exclusive) of the period `back` steps before the current one. */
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
    // Days 1–7, 8–14, 15–21, 22–28, 29–end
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

/** Days of the period with meals and metrics, read month by month from the Meal Calendar service. */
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
  // A new range starts again on its most recent finished period.
  useEffect(() => setBack(1), [range]);

  const { start, end } = useMemo(() => periodBounds(range, back), [range, back]);
  const data = usePeriodDays(start, end, todayMeals.length);
  const target = data.target;

  const days = useMemo(
    () => daysBetween(start, end).map((d) => data.days[dateKey(d)] ?? emptyDay(dateKey(d))),
    [start, end, data.days],
  );
  const buckets = useMemo(() => bucketsFor(range, days), [range, days]);

  const logged = days.filter((d) => d.kcal > 0);
  const avg = avgKcal(days);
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

  // One weigh-in per day (the latest), first vs last inside the period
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
  const maxKcal = Math.max(target * 1.3, ...bucketAvgs);
  const lastDay = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1);
  const sub =
    range === 'week'
      ? `${start.getDate()} ${MONTHS[start.getMonth()]} – ${lastDay.getDate()} ${MONTHS[lastDay.getMonth()]}`
      : range === 'month'
        ? start.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
        : `${MONTHS[start.getMonth()]} – ${MONTHS[lastDay.getMonth()]} ${lastDay.getFullYear()}`;
  const barWidth = buckets.length > 6 ? 22 : 30;

  return (
    <Card style={{ marginBottom: 16, gap: 14 }}>
      <CardHeader
        icon="calendar"
        title={period.title}
        sub={`${sub}${back === 1 ? ` · ${period.last}` : ''}`}
        right={
          <Row style={{ gap: 6 }}>
            <NavButton icon="back" label={`Earlier ${period.noun}`} disabled={back >= period.maxBack} onPress={() => setBack((b) => b + 1)} />
            <NavButton icon="next" label={`Later ${period.noun}`} disabled={back <= 1} onPress={() => setBack((b) => b - 1)} />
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
            <Row style={{ alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
              <Txt s={34} w="800">{avg.toLocaleString()}</Txt>
              <Txt s={12} color={c.mute}>kcal avg / logged day</Txt>
            </Row>
            <Txt s={12} w="700" color={Math.abs(diff) <= target * 0.1 ? '#15803D' : diff > 0 ? '#B91C1C' : '#B45309'} style={{ marginTop: 2 }}>
              {Math.abs(diff) <= target * 0.1
                ? `Within 10% of your ${target.toLocaleString()} kcal target`
                : `${Math.abs(diff).toLocaleString()} kcal ${diff > 0 ? 'over' : 'under'} your ${target.toLocaleString()} kcal target`}
            </Txt>
          </View>

          {/* One bar per day / week / month, with the daily target as a dashed line */}
          <View>
            <View style={{ height: CHART_H, position: 'relative', marginTop: 20 }}>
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
              <Row style={{ height: '100%', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                {buckets.map((b, i) => {
                  const v = bucketAvgs[i];
                  const on = dayStatus(v, target) === 'on';
                  const h = v > 0 ? Math.max(8, Math.round((v / maxKcal) * CHART_H)) : 6;
                  return (
                    <View
                      key={b.label + i}
                      style={{ flex: 1, alignItems: 'center' }}
                      accessibilityLabel={`${b.label}: ${v ? `${v} kcal${range === 'week' ? '' : ' average'}${on ? ', on target' : ''}` : 'nothing logged'}`}
                    >
                      <View style={{ width: barWidth, height: h, borderRadius: 8, backgroundColor: v > 0 ? (on ? BAR_ON : BAR_OFF) : BAR_EMPTY }} />
                    </View>
                  );
                })}
              </Row>
            </View>
            <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
              {buckets.map((b, i) => (
                <Txt key={b.label + i} s={11} color={c.mute} style={{ flex: 1, textAlign: 'center' }}>{b.label}</Txt>
              ))}
            </Row>
            <Row style={{ alignItems: 'center', gap: 16, flexWrap: 'wrap', marginTop: 8 }}>
              <Row style={{ alignItems: 'center', gap: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: BAR_ON }} />
                <Txt s={11} color={c.mute}>On target</Txt>
              </Row>
              <Row style={{ alignItems: 'center', gap: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: BAR_OFF }} />
                <Txt s={11} color={c.mute}>Over or under</Txt>
              </Row>
              {range !== 'week' && <Txt s={11} color={c.mute}>Bars: average per logged day</Txt>}
            </Row>
          </View>

          <Row style={{ gap: 8 }}>
            <Stat label="Days logged" value={`${logged.length}/${days.length}`} />
            <Stat label="On target" value={`${onTarget} day${onTarget === 1 ? '' : 's'}`} />
            <Stat label="Avg water" value={avgWater ? `${(avgWater / 1000).toFixed(1)} L` : '–'} />
          </Row>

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
