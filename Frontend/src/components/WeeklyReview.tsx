import React, { useMemo, useState } from 'react';
import { View, Pressable } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { useMealCalendar } from '../hooks/useMealCalendar';
import { CalendarDay, dateKey, dayStatus, emptyDay } from '../services/calendarService';
import { Card, Row, Txt, Icon, CardHeader, c } from '../ui';

// Weekly review: one finished week (Mon–Sun) read as a single card.
// Starts on last week and goes back up to 12 weeks. Reads the same data as the
// Meal Calendar, so it needs nothing new in the database.

const MAX_WEEKS_BACK = 12;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// Same rule as the water and steps charts: one colour, dark when the day was on
// target (within 10%), light when it was not. Over or under shows in the bar's
// height against the dashed target line, not in a warning colour.
const BAR_ON = c.dark;
const BAR_OFF = c.mint;
const BAR_EMPTY = c.block;
const CHART_H = 70;

function weekStarting(weeksBack: number): Date[] {
  const t = new Date();
  const mon = new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7) - weeksBack * 7);
  return Array.from({ length: 7 }, (_, i) => new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
}

const fmt = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export default function WeeklyReview() {
  const { weightHistory, refreshKeyForReview } = useReviewInputs();
  const [weeksBack, setWeeksBack] = useState(1);
  const week = useMemo(() => weekStarting(weeksBack), [weeksBack]);
  const first = week[0];
  const last = week[6];

  const a = useMealCalendar(first.getFullYear(), first.getMonth(), refreshKeyForReview);
  const b = useMealCalendar(last.getFullYear(), last.getMonth(), refreshKeyForReview);
  const target = a.target;
  const days: CalendarDay[] = week.map((d) => ({ ...a.days, ...b.days })[dateKey(d)] ?? emptyDay(dateKey(d)));
  const loading = a.loading || b.loading;

  const logged = days.filter((d) => d.kcal > 0);
  const avg = logged.length ? Math.round(logged.reduce((s, d) => s + d.kcal, 0) / logged.length) : 0;
  const onTarget = logged.filter((d) => dayStatus(d.kcal, target) === 'on').length;
  const waterDays = days.filter((d) => d.waterMl > 0);
  const avgWater = waterDays.length ? Math.round(waterDays.reduce((s, d) => s + d.waterMl, 0) / waterDays.length) : 0;
  const stepDays = days.filter((d) => d.steps > 0);
  const avgSteps = stepDays.length ? Math.round(stepDays.reduce((s, d) => s + d.steps, 0) / stepDays.length) : 0;

  // Closest day to the target
  const best = logged.length
    ? logged.reduce((x, y) => (Math.abs(y.kcal - target) < Math.abs(x.kcal - target) ? y : x))
    : null;

  // Most-logged foods this week
  const topFoods = useMemo(() => {
    const count = new Map<string, number>();
    days.forEach((d) => d.meals.forEach((m) => count.set(m.name, (count.get(m.name) || 0) + 1)));
    return [...count.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3);
  }, [days.map((d) => d.meals.length).join(',')]);

  // Weight change across the week (first and last weigh-in inside it)
  const end = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1);
  const weighIns = (weightHistory || [])
    .filter((w) => {
      const t = new Date(w.recordedAt);
      return t >= first && t < end;
    })
    .sort((x, y) => new Date(x.recordedAt).getTime() - new Date(y.recordedAt).getTime());
  const weightChange = weighIns.length >= 2 ? Math.round((weighIns[weighIns.length - 1].weightKg - weighIns[0].weightKg) * 10) / 10 : null;

  const diff = avg - target;
  const maxKcal = Math.max(target * 1.3, ...days.map((d) => d.kcal));

  return (
    <Card style={{ marginBottom: 16, gap: 14 }}>
      <CardHeader
        icon="calendar"
        title="Weekly review"
        sub={`${fmt(first)} – ${fmt(last)}${weeksBack === 1 ? ' · last week' : ''}`}
        right={
          <Row style={{ gap: 6 }}>
            <NavButton icon="back" label="Earlier week" disabled={weeksBack >= MAX_WEEKS_BACK} onPress={() => setWeeksBack((w) => w + 1)} />
            <NavButton icon="next" label="Later week" disabled={weeksBack <= 1} onPress={() => setWeeksBack((w) => w - 1)} />
          </Row>
        }
      />

      {loading && logged.length === 0 ? (
        <Txt s={12} color={c.mute}>Loading the week…</Txt>
      ) : logged.length === 0 ? (
        <View style={{ backgroundColor: c.bg, borderRadius: 14, padding: 14 }}>
          <Txt s={14} w="700">Nothing logged this week</Txt>
          <Txt s={12} color={c.mute} style={{ marginTop: 2 }}>Meals you log will show up here once the week is over.</Txt>
        </View>
      ) : (
        <>
          {/* Headline */}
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

          {/* Seven days at a glance, with the daily target as a dashed line */}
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
              <Txt
                s={11}
                color={c.mute}
                style={{ position: 'absolute', right: 0, top: Math.max(CHART_H - Math.round((target / maxKcal) * CHART_H) - 16, 0) }}
              >
                Target {target.toLocaleString()}
              </Txt>
              <Row style={{ height: '100%', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                {days.map((d, i) => {
                  const on = dayStatus(d.kcal, target) === 'on';
                  const h = d.kcal > 0 ? Math.max(8, Math.round((d.kcal / maxKcal) * CHART_H)) : 6;
                  return (
                    <View
                      key={d.date}
                      style={{ flex: 1, alignItems: 'center' }}
                      accessibilityLabel={`${WEEKDAYS[i]}: ${d.kcal ? `${Math.round(d.kcal)} kcal${on ? ', on target' : ''}` : 'nothing logged'}`}
                    >
                      <View style={{ width: 22, height: h, borderRadius: 8, backgroundColor: d.kcal > 0 ? (on ? BAR_ON : BAR_OFF) : BAR_EMPTY }} />
                    </View>
                  );
                })}
              </Row>
            </View>
            <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
              {WEEKDAYS.map((w) => (
                <Txt key={w} s={11} color={c.mute} style={{ flex: 1, textAlign: 'center' }}>{w}</Txt>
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
            </Row>
          </View>

          {/* Stats */}
          <Row style={{ gap: 8 }}>
            <Stat label="Days logged" value={`${logged.length}/7`} />
            <Stat label="On target" value={`${onTarget} day${onTarget === 1 ? '' : 's'}`} />
            <Stat label="Avg water" value={avgWater ? `${(avgWater / 1000).toFixed(1)} L` : '–'} />
          </Row>

          {/* What stood out */}
          <View style={{ gap: 6 }}>
            {best && (
              <Line icon="target" text={`Best day: ${new Date(`${best.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })}, ${Math.round(best.kcal).toLocaleString()} kcal`} />
            )}
            {topFoods.length > 0 && (
              <Line icon="heart" text={`Most logged: ${topFoods.map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)).join(', ')}`} />
            )}
            {weightChange !== null && (
              <Line icon="scale" text={`Weight ${weightChange === 0 ? 'held steady' : `${weightChange > 0 ? 'up' : 'down'} ${Math.abs(weightChange)} kg`} over the week`} />
            )}
            {avgSteps > 0 && <Line icon="footprints" text={`${avgSteps.toLocaleString()} steps on an average active day`} />}
          </View>
        </>
      )}
    </Card>
  );
}

// Inputs from the app, in one place so the component above reads cleanly.
function useReviewInputs() {
  const { weightHistory, todayMeals } = useApp();
  return { weightHistory, refreshKeyForReview: todayMeals.length };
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
