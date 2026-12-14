import React, { useEffect, useMemo, useState } from 'react';
import { View, Pressable } from 'react-native-web';
import { useApp } from '../context/AppContext';
import type { TrendRange } from '../services/trendsService';
import { getActivityHistory, toBars, type ActivityBar, type ActivityMetric } from '../services/activityTrendService';
import { Row, Txt, Card, Segmented, CardHeader, c } from '../ui';
import { AnimatedDropIcon, AnimatedRunnerIcon } from './AnimatedIcons';

// Trend → Water intake / Daily steps.
// Same layout as the Calorie intake card: range switch, average, bars with a dashed goal line,
// tap a bar for its numbers. Signed in: daily_metrics. Signed out: demo days plus today's value.

const RANGES: { key: TrendRange; label: string }[] = [
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: '6months', label: '6 Months' },
];

const SUBTITLE: Record<TrendRange, string> = {
  week: 'This week · total per day',
  month: 'Last 5 weeks · average per logged day',
  '6months': 'Last 6 months · average per logged day',
};

const CHART_HEIGHT = 130;

const STYLE: Record<
  ActivityMetric,
  { title: string; icon: string; iconBg: string; bar: string; barSoft: string; unit: string; noun: string }
> = {
  water: { title: 'Water intake', icon: 'droplet', iconBg: '#E0F2FE', bar: '#38BDF8', barSoft: '#BAE6FD', unit: 'ml', noun: 'water' },
  steps: { title: 'Daily steps', icon: 'footprints', iconBg: '#DCFCE7', bar: '#22C55E', barSoft: '#BBF7D0', unit: 'steps', noun: 'steps' },
};

/** Fixed sample days for signed-out visitors, so the chart is never empty. */
function demoPerDay(metric: ActivityMetric, todayValue: number): Record<string, number> {
  const out: Record<string, number> = {};
  const water = [1800, 2100, 1500, 2300, 1900, 1200, 2000, 2400, 1700, 1600];
  const steps = [7200, 9100, 5400, 10200, 8300, 4100, 8800, 11200, 6600, 7900];
  const sample = metric === 'water' ? water : steps;
  const t = new Date();
  for (let back = 1; back <= 190; back += 1) {
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - back);
    if (back % 9 === 4) continue; // a few days with nothing logged
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out[key] = sample[back % sample.length];
  }
  const todayKey = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  out[todayKey] = todayValue;
  return out;
}

/** `range` comes from the Trends page switch; without it the card shows its own switch. */
export default function ActivityTrendCard({ metric, range: sharedRange }: { metric: ActivityMetric; range?: TrendRange }) {
  const { waterMl, stepsCount, preferences } = useApp();
  const look = STYLE[metric];
  const goal = metric === 'water' ? preferences.waterGoalMl || 2000 : preferences.stepGoal || 8000;
  const todayValue = Math.round(metric === 'water' ? waterMl : stepsCount);

  const [ownRange, setRange] = useState<TrendRange>('week');
  const range = sharedRange ?? ownRange;
  const [selected, setSelected] = useState<number | null>(null);
  const [liveBars, setLiveBars] = useState<ActivityBar[] | null>(null);
  const [isLive, setIsLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => setSelected(null), [range]);

  // Refetch when the range changes or today's value changes on Home.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    getActivityHistory(metric, range, goal)
      .then((bars) => {
        if (cancelled) return;
        setIsLive(bars !== null);
        setLiveBars(bars);
      })
      .catch(() => !cancelled && setError(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [metric, range, goal, todayValue, reloadKey]);

  const bars = useMemo(
    () => (isLive && liveBars ? liveBars : toBars(range, demoPerDay(metric, todayValue), goal)),
    [isLive, liveBars, range, metric, todayValue, goal],
  );

  const logged = bars.filter((b) => b.daysLogged > 0);
  const totalDays = logged.reduce((s, b) => s + b.daysLogged, 0);
  const onGoalDays = logged.reduce((s, b) => s + b.daysOnGoal, 0);
  const average = totalDays
    ? Math.round(logged.reduce((s, b) => s + (range === 'week' ? b.value : b.value * b.daysLogged), 0) / totalDays)
    : 0;

  const scaleMax = Math.max(goal * 1.25, ...bars.map((b) => b.value), 1);
  const goalTop = CHART_HEIGHT - (goal / scaleMax) * CHART_HEIGHT;
  const picked = selected !== null ? bars[selected] : null;
  const barWidth = bars.length > 6 ? 22 : 30;
  const fmt = (n: number) => `${n.toLocaleString()} ${look.unit}`;

  return (
    <Card style={{ marginBottom: 16 }}>
      <CardHeader icon={metric === 'water' ? <AnimatedDropIcon /> : <AnimatedRunnerIcon />} title={look.title} sub={SUBTITLE[range]} />

      {!sharedRange && (
        <View style={{ marginTop: 12 }}>
          <Segmented
            compact
            items={RANGES.map((r) => r.label)}
            active={Math.max(0, RANGES.findIndex((r) => r.key === range))}
            onSelect={(i) => setRange(RANGES[i].key)}
          />
        </View>
      )}

      <Row style={{ alignItems: 'baseline', marginTop: 12, flexWrap: 'wrap' }}>
        <Txt s={34} w="800">{(picked ? picked.value : average).toLocaleString()}</Txt>
        <Txt s={12} color={c.mute} style={{ marginLeft: 8 }}>
          {picked
            ? `${look.unit} · ${picked.label}${range === 'week' ? '' : ' avg/day'}`
            : `${look.unit} avg / logged day`}
        </Txt>
      </Row>

      {!isLive && !loading ? (
        <Txt s={11} color={c.mute} style={{ marginTop: 4 }}>Showing demo data. Sign in to see your own trend.</Txt>
      ) : null}
      {error ? (
        <Pressable onPress={() => setReloadKey((k) => k + 1)}>
          <Txt s={11} color="#C0392B" style={{ marginTop: 4 }}>Couldn't load your trend. Tap to retry.</Txt>
        </Pressable>
      ) : null}

      {/* Chart */}
      <View style={{ height: CHART_HEIGHT, marginTop: 20, position: 'relative' }}>
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: goalTop,
            borderTopWidth: 1.5,
            borderStyle: 'dashed',
            borderColor: c.ink,
            opacity: 0.35,
          }}
        />
        <Txt s={11} color={c.mute} style={{ position: 'absolute', right: 0, top: Math.max(goalTop - 16, 0) }}>
          Goal {goal.toLocaleString()}
        </Txt>

        <Row style={{ height: '100%', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          {bars.map((b, i) => {
            const isPicked = selected === i;
            const reached = b.value >= goal;
            return (
              <Pressable
                key={b.key}
                accessibilityRole="button"
                accessibilityLabel={`${b.label}: ${fmt(b.value)}`}
                onPress={() => setSelected(isPicked ? null : i)}
                style={{ alignItems: 'center', opacity: selected === null || isPicked ? 1 : 0.45, cursor: 'pointer' as any }}
              >
                {b.value === 0 ? (
                  <View style={{ width: barWidth, height: 6, borderRadius: 4, backgroundColor: c.block }} />
                ) : (
                  <View
                    style={{
                      width: barWidth,
                      height: Math.max((b.value / scaleMax) * CHART_HEIGHT, 6),
                      borderRadius: 10,
                      backgroundColor: reached ? look.bar : look.barSoft,
                      borderWidth: b.isCurrent ? 1.5 : 0,
                      borderColor: c.ink,
                    }}
                  />
                )}
              </Pressable>
            );
          })}
        </Row>
      </View>

      <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
        {bars.map((b, i) => (
          <Txt
            key={b.key}
            s={11}
            w={b.isCurrent || selected === i ? '800' : '400'}
            color={b.isCurrent || selected === i ? c.ink : c.mute}
            style={{ width: barWidth + 14, textAlign: 'center' }}
            numberOfLines={1}
          >
            {b.label}
          </Txt>
        ))}
      </Row>

      {/* Summary, or the tapped bar's details */}
      <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderColor: c.line }}>
        {picked ? (
          <Txt s={12} color={c.mute}>
            {picked.daysLogged === 0
              ? `No ${look.noun} logged for ${picked.label}.`
              : range === 'week'
                ? `${Math.round((picked.value / goal) * 100)}% of your ${fmt(goal)} goal`
                : `${picked.daysLogged} logged ${picked.daysLogged === 1 ? 'day' : 'days'} · goal reached on ${picked.daysOnGoal}`}
          </Txt>
        ) : (
          <Row style={{ alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <Row style={{ alignItems: 'center', gap: 6 }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: look.bar }} />
              <Txt s={11} color={c.mute}>Goal reached</Txt>
            </Row>
            <Row style={{ alignItems: 'center', gap: 6 }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: look.barSoft }} />
              <Txt s={11} color={c.mute}>Below goal</Txt>
            </Row>
            <Txt s={11} w="700" color={c.ink} style={{ marginLeft: 'auto' as any }}>
              {totalDays ? `Goal hit ${onGoalDays} of ${totalDays} days` : 'Nothing logged yet'}
            </Txt>
          </Row>
        )}
      </View>
    </Card>
  );
}
