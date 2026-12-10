import React, { useMemo, useState } from 'react';
import { View, Pressable } from 'react-native-web';
import { useMealCalendar } from '../hooks/useMealCalendar';
import {
  MEAL_CATEGORIES,
  dateKey,
  dayStatus,
  emptyDay,
  type CalendarDay,
  type DayStatus,
  type MealCategory,
} from '../services/calendarService';
import { Card, Row, Txt, Pill, c, Icon } from '../ui';
import { HealthinessScale } from './HealthinessScale';

// Member 5 · Trend → Meal Calendar (SCRUM-63).
// Monthly calendar with a coloured dot per day (vs. the calorie target),
// and the selected day expanded into per-meal breakdown cards.

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const STATUS_COLOR: Record<DayStatus, string> = {
  none: 'transparent',
  under: '#F5B83D',
  on: '#3E9B5F',
  over: '#E0574F',
};

const STATUS_LABEL: Record<Exclude<DayStatus, 'none'>, { text: string; bg: string }> = {
  under: { text: '↓ Under target', bg: '#FFF1C9' },
  on: { text: 'Within target', bg: c.green },
  over: { text: '↑ Over target', bg: c.red },
};

const CATEGORY_EMOJI: Record<MealCategory, string> = {
  Breakfast: '🍳',
  Lunch: '🍛',
  Dinner: '🍲',
  Snacks: '🍪',
};

const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

export default function MealCalendar({ refreshKey = 0 }: { refreshKey?: number }) {
  const today = new Date();
  const todayKey = dateKey(today);

  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(todayKey);
  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const cal = useMealCalendar(year, month, refreshKey);

  // Monday-first grid: leading blanks, then 1..last.
  const cells = useMemo(() => {
    const lead = (new Date(year, month, 1).getDay() + 6) % 7;
    const last = new Date(year, month + 1, 0).getDate();
    return [
      ...Array.from({ length: lead }, () => null),
      ...Array.from({ length: last }, (_, i) => i + 1),
    ];
  }, [year, month]);

  const isCurrentMonth = sameMonth(cursor, today);

  const goMonth = (delta: number) => {
    const next = new Date(year, month + delta, 1);
    if (next > today) return;
    setCursor(next);
    // Keep a sensible selection: today in the current month, otherwise the 1st.
    setSelected(sameMonth(next, today) ? todayKey : dateKey(next));
  };

  const loggedDays = Object.values(cal.days).filter((d) => d.kcal > 0);
  const onTargetDays = loggedDays.filter((d) => dayStatus(d.kcal, cal.target) === 'on').length;

  const day = cal.days[selected] ?? emptyDay(selected);
  const selectedDate = new Date(`${selected}T00:00:00`);

  return (
    <>
      <Card>
        {/* Month navigation */}
        <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <NavButton label="‹" onPress={() => goMonth(-1)} />
          <View style={{ alignItems: 'center' }}>
            <Txt s={16} w="800">
              {cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
            </Txt>
            <Txt s={11} color={c.mute}>
              {cal.loading
                ? 'Loading…'
                : `${loggedDays.length} days logged · ${onTargetDays} on target${cal.isLive ? '' : ' · demo'}`}
            </Txt>
          </View>
          <NavButton label="›" disabled={isCurrentMonth} onPress={() => goMonth(1)} />
        </Row>

        {/* Weekday header */}
        <Row style={{ marginBottom: 4 }}>
          {WEEKDAYS.map((d, i) => (
            <Txt key={i} s={11} color={c.mute} style={{ width: '14.28%', textAlign: 'center' }}>
              {d}
            </Txt>
          ))}
        </Row>

        {/* Day grid */}
        <Row style={{ flexWrap: 'wrap' }}>
          {cells.map((n, i) => {
            if (n === null) return <View key={`b${i}`} style={{ width: '14.28%', height: 46 }} />;

            const key = dateKey(new Date(year, month, n));
            const isFuture = key > todayKey;
            const isToday = key === todayKey;
            const isSelected = key === selected;
            const status = dayStatus(cal.days[key]?.kcal ?? 0, cal.target);

            return (
              <View key={key} style={{ width: '14.28%', height: 46, alignItems: 'center' }}>
                <Pressable
                  disabled={isFuture}
                  onPress={() => setSelected(key)}
                  accessibilityLabel={`${n} ${status === 'none' ? 'nothing logged' : status}`}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isSelected ? c.yellow : 'transparent',
                    borderWidth: isToday ? 1.5 : 0,
                    borderColor: c.dark,
                    opacity: isFuture ? 0.35 : 1,
                  }}
                >
                  <Txt s={12} w={isSelected || isToday ? '800' : '600'}>
                    {n}
                  </Txt>
                </Pressable>
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    marginTop: 3,
                    backgroundColor: STATUS_COLOR[status],
                  }}
                />
              </View>
            );
          })}
        </Row>

        {/* Legend */}
        <Row style={{ justifyContent: 'center', gap: 14, marginTop: 8, flexWrap: 'wrap' }}>
          <Legend color={STATUS_COLOR.on} label="On target (±10%)" />
          <Legend color={STATUS_COLOR.under} label="Under" />
          <Legend color={STATUS_COLOR.over} label="Over" />
        </Row>

        {cal.error ? (
          <Txt s={11} color="#B42318" style={{ marginTop: 8, textAlign: 'center' }}>
            Couldn't load this month: {cal.error}
          </Txt>
        ) : null}
      </Card>

      <DayBreakdown
        day={day}
        target={cal.target}
        title={selectedDate.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        isToday={selected === todayKey}
      />
    </>
  );
}

// ---------------------------------------------------------------------------

function NavButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={{
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.bg,
        opacity: disabled ? 0.3 : 1,
      }}
    >
      <Txt s={18} w="700">
        {label}
      </Txt>
    </Pressable>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <Row style={{ alignItems: 'center', gap: 5 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Txt s={11} color={c.mute}>
        {label}
      </Txt>
    </Row>
  );
}

function DayBreakdown({
  day,
  target,
  title,
  isToday,
}: {
  day: CalendarDay;
  target: number;
  title: string;
  isToday: boolean;
}) {
  const status = dayStatus(day.kcal, target);
  const pct = Math.min(1, target > 0 ? day.kcal / target : 0);

  return (
    <>
      <Row style={{ justifyContent: 'space-between', marginTop: 22, alignItems: 'center' }}>
        <Txt s={17} w="800">
          {title}
        </Txt>
        <Txt s={11} color={c.mute}>
          {isToday ? 'Today' : 'Selected day'}
        </Txt>
      </Row>

      {/* Day summary */}
      <Card bg={c.blue} style={{ marginVertical: 12 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Txt s={11} color={c.mute}>
              Calories eaten
            </Txt>
            <Row style={{ alignItems: 'baseline' }}>
              <Txt s={32} w="800">
                {day.kcal.toLocaleString()}
              </Txt>
              <Txt s={13} style={{ marginLeft: 6 }}>
                / {target.toLocaleString()} kcal
              </Txt>
            </Row>
          </View>
          {status !== 'none' ? <Pill bg={STATUS_LABEL[status].bg}>{STATUS_LABEL[status].text}</Pill> : null}
        </Row>

        <View style={{ height: 8, borderRadius: 4, backgroundColor: '#FFFFFF', marginTop: 10, overflow: 'hidden' }}>
          <View
            style={{
              width: `${Math.round(pct * 100)}%`,
              height: 8,
              borderRadius: 4,
              backgroundColor: STATUS_COLOR[status === 'none' ? 'on' : status],
            }}
          />
        </View>

        <Row style={{ justifyContent: 'space-between', marginTop: 10 }}>
          <Macro label="Protein" grams={day.protein} />
          <Macro label="Carbs" grams={day.carbs} />
          <Macro label="Fat" grams={day.fat} />
        </Row>

        <Row
          style={{
            justifyContent: 'space-between',
            marginTop: 12,
            paddingTop: 10,
            borderTopWidth: 1,
            borderColor: c.line,
          }}
        >
          {([
            ['droplet', `${day.waterMl.toLocaleString()} ml`],
            ['footprints', `${day.steps.toLocaleString()} steps`],
            ['flame', `${day.burned.toLocaleString()} kcal`],
          ] as const).map(([icon, text]) => (
            <Row key={icon} style={{ alignItems: 'center', gap: 4 }}>
              <Icon name={icon} size={13} color={c.ink} />
              <Txt s={12} w="700">{text}</Txt>
            </Row>
          ))}
        </Row>
      </Card>

      {/* Per-meal breakdown */}
      {day.meals.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 22 }}>
          <Txt s={13} w="700">
            Nothing logged on this day
          </Txt>
          <Txt s={11} color={c.mute} style={{ marginTop: 4 }}>
            Meals you snap or add will show up here.
          </Txt>
        </Card>
      ) : (
        MEAL_CATEGORIES.map((cat) => <CategoryCard key={`${day.date}-${cat}`} category={cat} day={day} />)
      )}
    </>
  );
}

function Macro({ label, grams }: { label: string; grams: number }) {
  return (
    <View>
      <Txt s={11} color={c.mute}>
        {label}
      </Txt>
      <Txt s={13} w="800">
        {Math.round(grams)} g
      </Txt>
    </View>
  );
}

function CategoryCard({ category, day }: { category: MealCategory; day: CalendarDay }) {
  const meals = day.meals.filter((m) => m.category === category);
  const [open, setOpen] = useState(meals.length > 0);
  const kcal = meals.reduce((s, m) => s + m.kcal, 0);
  const share = day.kcal > 0 ? Math.round((kcal / day.kcal) * 100) : 0;

  return (
    <Card style={{ marginBottom: 10, padding: 0, overflow: 'hidden' }}>
      <Pressable
        onPress={() => setOpen(!open)}
        disabled={meals.length === 0}
        style={{ flexDirection: 'row', alignItems: 'center', padding: 14 }}
      >
        <Txt s={20} style={{ marginRight: 10 }}>
          {CATEGORY_EMOJI[category]}
        </Txt>
        <View style={{ flex: 1 }}>
          <Txt s={14} w="800">
            {category}
          </Txt>
          <Txt s={11} color={c.mute}>
            {meals.length === 0
              ? 'Not logged'
              : `${meals.length} item${meals.length > 1 ? 's' : ''} · ${share}% of the day`}
          </Txt>
        </View>
        <Txt s={14} w="800" color={meals.length ? c.ink : c.mute}>
          {kcal.toLocaleString()} kcal
        </Txt>
        {meals.length > 0 ? (
          <Txt s={14} color={c.mute} style={{ marginLeft: 8 }}>
            {open ? '▴' : '▾'}
          </Txt>
        ) : null}
      </Pressable>

      {open && meals.length > 0 ? (
        <View style={{ borderTopWidth: 1, borderColor: c.line, paddingHorizontal: 14, paddingBottom: 6 }}>
          {meals.map((m) => (
            <Row
              key={m.id}
              style={{ justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10 }}
            >
              <View style={{ flex: 1, marginRight: 10 }}>
                <Txt s={13} w="700">
                  {m.name}
                </Txt>
                <Txt s={11} color={c.mute}>
                  {m.time} · P {Math.round(m.protein)}g · C {Math.round(m.carbs)}g · F {Math.round(m.fat)}g
                </Txt>
                <HealthinessScale
                  compact
                  meal={{
                    name: m.name,
                    kcal: Number(m.kcal) || 0,
                    protein: Number(m.protein) || 0,
                    carbs: Number(m.carbs) || 0,
                    fat: Number(m.fat) || 0,
                  }}
                />
              </View>
              <Txt s={13} w="700">
                {m.kcal.toLocaleString()} kcal
              </Txt>
            </Row>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
