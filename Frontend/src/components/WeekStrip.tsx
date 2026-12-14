import React, { useMemo, useState } from 'react';
import { View, Pressable } from 'react-native-web';
import { useMealCalendar } from '../hooks/useMealCalendar';
import { CalendarDay, DayStatus, dateKey, dayStatus, emptyDay, MEAL_CATEGORIES } from '../services/calendarService';
import { Card, Row, Txt, Icon, c } from '../ui';

// Home week strip: Monday to Sunday of this week, a coloured dot per day for how
// the calories went, and a tap on an earlier day to see what was eaten.
// Reads the same data as Trend → Meal Calendar, so it needs nothing new in the database.

const STATUS_COLOR: Record<DayStatus, string> = {
  none: 'transparent',
  under: '#F5B83D',
  on: '#3E9B5F',
  over: '#E0574F',
};

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function thisWeek(today: Date): Date[] {
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const mon = new Date(t);
  mon.setDate(t.getDate() - ((t.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
}

interface WeekStripProps {
  /** Today's live calories, so today's dot moves as soon as a meal is logged. */
  todayKcal: number;
  calorieGoal: number;
  /** Changes whenever today's meals change, so the strip refetches. */
  refreshKey: number;
}

export default function WeekStrip({ todayKcal, calorieGoal, refreshKey }: WeekStripProps) {
  const today = new Date();
  const todayKey = dateKey(today);
  const week = useMemo(() => thisWeek(today), [todayKey]);
  const first = week[0];
  const last = week[6];

  // A week can cross into a new month, so read both months when it does.
  const a = useMealCalendar(first.getFullYear(), first.getMonth(), refreshKey);
  const b = useMealCalendar(last.getFullYear(), last.getMonth(), refreshKey);
  const days: Record<string, CalendarDay> = { ...a.days, ...b.days };
  const target = a.target || calorieGoal;

  const [selected, setSelected] = useState<string | null>(null);
  const picked = selected ? days[selected] ?? emptyDay(selected) : null;

  return (
    <View style={{ marginBottom: 16 }}>
      <Card style={{ paddingVertical: 10, paddingHorizontal: 8 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          {week.map((d, i) => {
            const key = dateKey(d);
            const isToday = key === todayKey;
            const isFuture = key > todayKey;
            const kcal = isToday ? todayKcal : days[key]?.kcal ?? 0;
            const status = dayStatus(kcal, isToday ? calorieGoal : target);
            const isPicked = key === selected;
            return (
              <Pressable
                key={key}
                disabled={isFuture}
                onPress={() => setSelected(isToday || isPicked ? null : key)}
                accessibilityRole="button"
                accessibilityLabel={`${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${
                  kcal > 0 ? `, ${Math.round(kcal)} kcal` : ', nothing logged'
                }`}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  paddingVertical: 6,
                  marginHorizontal: 2,
                  borderRadius: 14,
                  backgroundColor: isToday ? c.yellow : isPicked ? c.bg : 'transparent',
                  borderWidth: isPicked ? 1 : 0,
                  borderColor: c.line,
                  opacity: isFuture ? 0.4 : 1,
                }}
              >
                <Txt s={11} w="700" color={isToday ? c.ink : c.mute}>{WEEKDAYS[i]}</Txt>
                <Txt s={16} w="800" style={{ marginTop: 2 }}>{d.getDate()}</Txt>
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    marginTop: 4,
                    backgroundColor: STATUS_COLOR[status],
                    borderWidth: status === 'none' && !isFuture ? 1 : 0,
                    borderColor: c.line,
                  }}
                />
              </Pressable>
            );
          })}
        </Row>
      </Card>

      {picked && <PastDay day={picked} target={target} onClose={() => setSelected(null)} />}
    </View>
  );
}

function PastDay({ day, target, onClose }: { day: CalendarDay; target: number; onClose: () => void }) {
  const date = new Date(`${day.date}T00:00:00`);
  const status = dayStatus(day.kcal, target);
  const pct = Math.min(100, Math.round((day.kcal / Math.max(1, target)) * 100));
  const byCategory = MEAL_CATEGORIES.map((cat) => ({ cat, meals: day.meals.filter((m) => m.category === cat) })).filter((g) => g.meals.length);

  return (
    <Card style={{ marginTop: 10, gap: 10 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt s={16} w="800">{date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}</Txt>
          <Txt s={12} color={c.mute}>
            {day.meals.length ? `${day.meals.length} meal${day.meals.length === 1 ? '' : 's'} logged` : 'Nothing logged this day'}
          </Txt>
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Back to today"
          style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={16} color={c.ink} />
        </Pressable>
      </Row>

      <View>
        <Row style={{ alignItems: 'baseline', gap: 6 }}>
          <Txt s={24} w="800">{Math.round(day.kcal).toLocaleString()}</Txt>
          <Txt s={12} color={c.mute}>/ {target.toLocaleString()} kcal</Txt>
        </Row>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: c.bg, marginTop: 6, overflow: 'hidden' }}>
          <View style={{ width: `${pct}%`, height: '100%', borderRadius: 4, backgroundColor: STATUS_COLOR[status === 'none' ? 'on' : status] }} />
        </View>
      </View>

      {byCategory.map(({ cat, meals }) => (
        <View key={cat}>
          <Txt s={12} w="700" color={c.mute} style={{ marginBottom: 4 }}>{cat}</Txt>
          {meals.map((m) => (
            <Row key={m.id} style={{ justifyContent: 'space-between', paddingVertical: 3 }}>
              <Txt s={13} numberOfLines={1} style={{ flex: 1, marginRight: 8 }}>{m.name}</Txt>
              <Txt s={13} w="700">{Math.round(m.kcal)} kcal</Txt>
            </Row>
          ))}
        </View>
      ))}

      {(day.waterMl > 0 || day.steps > 0) && (
        <Row style={{ gap: 8, flexWrap: 'wrap' }}>
          {day.waterMl > 0 && (
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#F0F9FF', borderWidth: 1, borderColor: '#BAE6FD' }}>
              <Txt s={11} w="700" color="#0369A1">{day.waterMl.toLocaleString()} ml water</Txt>
            </View>
          )}
          {day.steps > 0 && (
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#BBF7D0' }}>
              <Txt s={11} w="700" color="#166534">{day.steps.toLocaleString()} steps</Txt>
            </View>
          )}
        </Row>
      )}
    </Card>
  );
}
