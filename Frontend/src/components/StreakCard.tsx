import React from 'react';
import { View } from 'react-native-web';
import { useStreak } from '../hooks/useStreak';
import { Row, Txt, Card, Pill, c, Icon, CardHeader } from '../ui';
import { AnimatedFlameIcon } from './AnimatedIcons';

// Member 5 · SCRUM-40: "See my logging streak" card on Profile.
// Current streak, best streak, total logged days and a 5-week calendar.
// Hidden when signed out (the demo profile keeps its own badge).

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Today's date in Malaysia as 'YYYY-MM-DD'. */
function todayMY(): string {
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 35 dates: Monday four weeks ago up to this Sunday. */
function calendarDays(today: string): string[] {
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  const start = addDays(today, -weekday - 28);
  return Array.from({ length: 35 }, (_, i) => addDays(start, i));
}

export default function StreakCard() {
  const { summary, loading } = useStreak();
  if (loading || !summary) return null;

  const today = todayMY();
  const logged = new Set(summary.recent_days);
  const days = calendarDays(today);
  const message = summary.logged_today
    ? 'Today is logged. Your streak is safe.'
    : summary.current_streak > 0
      ? `Log a meal today to keep your ${summary.current_streak}-day streak alive.`
      : 'Log a meal today to start a new streak.';

  return (
    <Card style={{ marginBottom: 16 }}>
      <CardHeader
        icon={<AnimatedFlameIcon active={summary.logged_today} />}
        title="Logging streak"
        right={<Pill bg={summary.logged_today ? c.green : c.yellow}>{summary.logged_today ? 'Logged today' : 'Not yet today'}</Pill>}
      />

      {/* Three equal columns so the numbers line up with each other and the calendar below. */}
      <Row style={{ marginTop: 16, paddingVertical: 12, borderRadius: 14, backgroundColor: c.bg }}>
        {([
          [summary.current_streak, 'Current', 'flame'],
          [summary.longest_streak, 'Best', 'starFill'],
          [summary.total_days, 'Days logged', 'calendar'],
        ] as const).map(([value, label, icon]) => (
          <View key={label} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
            <Row style={{ alignItems: 'center', gap: 6 }}>
              <Icon name={icon} size={16} color={c.ink} />
              <Txt s={22} w="800">{value}</Txt>
            </Row>
            <Txt s={12} color={c.mute}>{label}</Txt>
          </View>
        ))}
      </Row>

      {/* Last 5 weeks */}
      <View style={{ marginTop: 16 }}>
        <Row style={{ gap: 6, marginBottom: 6 }}>
          {WEEKDAYS.map((d, i) => (
            <Txt key={i} s={11} w="700" color={c.mute} style={{ flex: 1, textAlign: 'center' }}>{d}</Txt>
          ))}
        </Row>
        {[0, 1, 2, 3, 4].map((week) => (
          <Row key={week} style={{ gap: 6, marginBottom: 6 }}>
            {days.slice(week * 7, week * 7 + 7).map((day) => {
              const isLogged = logged.has(day);
              const isToday = day === today;
              const isFuture = day > today;
              return (
                <View
                  key={day}
                  style={{
                    flex: 1,
                    height: 34,
                    borderRadius: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isLogged ? c.mint : isFuture ? 'transparent' : c.bg,
                    borderWidth: isToday ? 1.5 : 0,
                    borderColor: c.ink,
                    opacity: isFuture ? 0.35 : 1,
                  }}
                >
                  <Txt s={12} w={isLogged ? '800' : '500'} color={isLogged ? c.ink : c.mute}>
                    {Number(day.slice(8, 10))}
                  </Txt>
                </View>
              );
            })}
          </Row>
        ))}
      </View>

      <Txt s={13} color={c.mute} style={{ marginTop: 6 }}>{message}</Txt>
    </Card>
  );
}
