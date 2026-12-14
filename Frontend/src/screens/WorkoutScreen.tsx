import React, { useEffect, useMemo, useState } from 'react';
import { View, Pressable, TextInput } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { AnimatedWorkoutIcon } from '../components/AnimatedIcons';
import { dateKey } from '../services/calendarService';
import {
  INTENSITY_FACTOR,
  Intensity,
  ROUTINES,
  Routine,
  WorkoutDay,
  WorkoutSession,
  getWorkoutSessions,
  estimateWorkoutCalories,
  getWorkoutDays,
  kcalFromMet,
  metFor,
  addWorkoutType,
  removeWorkoutType,
  renameWorkoutType,
  rememberWorkoutType,
  workoutTypesFor,
} from '../services/workoutRoutines';
import { describeWorkoutWithAI } from '../services/visionService';
import { Screen, Row, Txt, Card, CardHeader, SectionHead, IconBox, Icon, ModalOverlay, Btn, c } from '../ui';

// Workouts page (SCRUM-76), opened from the Workout tile on Home.
// This week at a glance, quick-start routines with how-to steps and a timer,
// a custom session, and the last two weeks of workout days.

const WEEK_GOAL_MINS = 150; // WHO: at least 150 minutes of moderate activity a week
const DAY_GOAL_MINS = 30; // the Home tile's daily goal
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const INK = '#5C362C';
const SOFT = '#FCE1D9';
const LINE = '#F3B7A7';

function mondayOf(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
}

/** `openLog`: arrived from the Home tile's Log Session button, so open the log sheet straight away. */
export default function WorkoutScreen({ onNavigate, openLog = false }: { onNavigate: (screen: string) => void; openLog?: boolean }) {
  const { workoutMins, burnedKcal, workoutLabel, logWorkout, currentWeight } = useApp();
  const [history, setHistory] = useState<WorkoutDay[]>([]);
  // One row per logged workout; null until loaded, or when the sessions table is not there yet
  const [sessions, setSessions] = useState<WorkoutSession[] | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [openRoutine, setOpenRoutine] = useState<Routine | null>(null);
  const [customOpen, setCustomOpen] = useState(openLog);

  const today = new Date();
  const todayKey = dateKey(today);
  const monday = mondayOf(today);
  const since = dateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 13));

  // Reload after each log (today's totals change)
  useEffect(() => {
    let cancelled = false;
    const mondayKey = dateKey(monday);
    const from = mondayKey < since ? mondayKey : since;
    Promise.all([getWorkoutDays(from), getWorkoutSessions(since)])
      .then(([rows, list]) => {
        if (cancelled) return;
        setHistory(rows ?? []);
        setSessions(list);
        setLoadError(false);
      })
      .catch(() => !cancelled && setLoadError(true));
    return () => {
      cancelled = true;
    };
  }, [workoutMins, burnedKcal, reloadKey]);

  // Today's row comes from the app state, so it is right even before the database answers.
  const days = useMemo(() => {
    const byDate = new Map(history.map((d) => [d.date, d]));
    if (workoutMins > 0 || burnedKcal > 0) {
      byDate.set(todayKey, { date: todayKey, minutes: workoutMins, kcal: burnedKcal, label: workoutLabel || 'Workout' });
    } else {
      byDate.delete(todayKey);
    }
    return byDate;
  }, [history, workoutMins, burnedKcal, workoutLabel, todayKey]);

  const week = WEEKDAYS.map((label, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const key = dateKey(d);
    return { label, key, isFuture: key > todayKey, isToday: key === todayKey, mins: days.get(key)?.minutes ?? 0 };
  });
  const weekMins = week.reduce((s, d) => s + d.mins, 0);
  const weekKcal = week.reduce((s, d) => s + (days.get(d.key)?.kcal ?? 0), 0);
  const activeDays = week.filter((d) => d.mins > 0).length;
  const recent = [...days.values()].filter((d) => d.date >= since).sort((a, b) => (a.date < b.date ? 1 : -1));
  // History by day: each saved session on its own row. Minutes logged before sessions were
  // saved separately (or from another device without the update) show as one "earlier" row.
  const historyDays = recent.map((d) => {
    const list = (sessions ?? []).filter((x) => x.date === d.date);
    const listed = list.reduce((sum, x) => sum + x.minutes, 0);
    const rest = d.minutes - listed;
    return { ...d, list, restMins: rest > 0 ? rest : 0, restKcal: Math.max(0, d.kcal - list.reduce((sum, x) => sum + x.kcal, 0)) };
  });
  const maxBar = Math.max(DAY_GOAL_MINS * 1.5, ...week.map((d) => d.mins));

  return (
    <Screen hideTabBar onSelectTab={onNavigate}>
      <Row style={{ alignItems: 'center', marginBottom: 12 }}>
        <IconBox size={40} label="arrowLeft" onPress={() => onNavigate('Home')} />
        <View style={{ flex: 1, marginHorizontal: 12 }}>
          <Txt s={22} w="800">Workouts</Txt>
          <Txt s={12} color={c.mute}>Move a little, most days.</Txt>
        </View>
      </Row>

      {/* This week */}
      <Card style={{ marginBottom: 16, gap: 14 }}>
        <CardHeader icon={<AnimatedWorkoutIcon active={workoutMins > 0} />} title="This week" sub={`Goal ${WEEK_GOAL_MINS} mins a week`} />
        <View>
          <Row style={{ alignItems: 'baseline', gap: 6 }}>
            <Txt s={34} w="800">{weekMins}</Txt>
            <Txt s={12} color={c.mute}>/ {WEEK_GOAL_MINS} mins</Txt>
          </Row>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: SOFT, marginTop: 8, overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, (weekMins / WEEK_GOAL_MINS) * 100)}%`, height: '100%', borderRadius: 4, backgroundColor: '#C2593F' }} />
          </View>
        </View>

        <View>
          <Row style={{ height: 64, alignItems: 'flex-end', justifyContent: 'space-between' }}>
            {week.map((d) => (
              <View key={d.key} style={{ flex: 1, alignItems: 'center' }} accessibilityLabel={`${d.label}: ${d.mins} minutes`}>
                <View
                  style={{
                    width: 22,
                    height: d.mins > 0 ? Math.max(8, Math.round((d.mins / maxBar) * 64)) : 6,
                    borderRadius: 8,
                    backgroundColor: d.mins >= DAY_GOAL_MINS ? '#C2593F' : d.mins > 0 ? '#F5C4B6' : c.block,
                    opacity: d.isFuture ? 0.4 : 1,
                  }}
                />
              </View>
            ))}
          </Row>
          <Row style={{ marginTop: 6 }}>
            {week.map((d) => (
              <Txt key={d.key} s={11} w={d.isToday ? '800' : '400'} color={d.isToday ? c.ink : c.mute} style={{ flex: 1, textAlign: 'center' }}>
                {d.label}
              </Txt>
            ))}
          </Row>
          <Row style={{ alignItems: 'center', gap: 16, marginTop: 8, flexWrap: 'wrap' }}>
            <Legend color="#C2593F" label={`${DAY_GOAL_MINS}+ mins`} />
            <Legend color="#F5C4B6" label="Some movement" />
          </Row>
        </View>

        <Row style={{ gap: 8 }}>
          <Stat value={`${activeDays}/7`} label="Active days" />
          <Stat value={weekKcal.toLocaleString()} label="kcal burned" />
          <Stat value={`${workoutMins}`} label="mins today" />
        </Row>
      </Card>

      {/* Routines */}
      <SectionHead title="Quick start" right="Tap for steps" />
      <View style={{ gap: 10, marginBottom: 16 }}>
        {ROUTINES.map((r) => (
          <Pressable
            key={r.id}
            onPress={() => setOpenRoutine(r)}
            accessibilityRole="button"
            accessibilityLabel={`${r.name}, ${r.minutes} minutes, ${r.level}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: '#EFEFEF', padding: 12 }}
          >
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: r.tint, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={r.icon} size={20} color={c.ink} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt s={15} w="800">{r.name}</Txt>
              <Txt s={12} color={c.mute} numberOfLines={1}>{r.blurb}</Txt>
              <Txt s={11} w="700" color={INK} style={{ marginTop: 2 }}>
                {r.minutes} min · ~{estimateWorkoutCalories(r.minutes, r.label, currentWeight)} kcal · {r.level}
              </Txt>
            </View>
            <Icon name="arrow" size={14} color={c.mute} />
          </Pressable>
        ))}
        <Pressable
          onPress={() => setCustomOpen(true)}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: LINE }}
        >
          <Icon name="plus" size={16} color={INK} />
          <Txt s={14} w="700" color={INK}>Log something else</Txt>
        </Pressable>
      </View>

      {/* History */}
      <SectionHead title="Last 2 weeks" right={recent.length ? `${recent.length} active day${recent.length === 1 ? '' : 's'}` : undefined} />
      <Card style={{ marginBottom: 16, paddingVertical: 6 }}>
        {loadError ? (
          <Txt s={12} color="#C0392B" style={{ paddingVertical: 10 }}>Couldn't load your history. Check your connection.</Txt>
        ) : recent.length === 0 ? (
          <Txt s={13} color={c.mute} style={{ paddingVertical: 12 }}>No workouts yet. Pick a quick start above.</Txt>
        ) : (
          historyDays.map((d, i) => (
            <View key={d.date} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: '#F1F1F1', gap: 6 }}>
              {/* Day: date, then the day's totals */}
              <Row style={{ alignItems: 'center', gap: 10 }}>
                <View style={{ width: 44, alignItems: 'center' }}>
                  <Txt s={11} color={c.mute}>{new Date(`${d.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })}</Txt>
                  <Txt s={16} w="800">{Number(d.date.slice(8, 10))}</Txt>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt s={14} w="800">{d.list.length + (d.restMins > 0 ? 1 : 0) > 1 ? `${d.list.length + (d.restMins > 0 ? 1 : 0)} workouts` : d.list[0]?.label ?? d.label}</Txt>
                  <Txt s={12} color={c.mute}>{d.kcal.toLocaleString()} kcal burned</Txt>
                </View>
                <Txt s={14} w="800" color={INK}>{d.minutes} min</Txt>
              </Row>

              {/* Sessions of that day (only when there is more than one line to show) */}
              {d.list.length + (d.restMins > 0 ? 1 : 0) > 1 && (
                <View style={{ marginLeft: 54, gap: 4 }}>
                  {d.list.map((x) => (
                    <Row key={x.id} style={{ alignItems: 'center', gap: 8, backgroundColor: c.bg, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                      <Txt s={11} color={c.mute} style={{ width: 52 }}>
                        {new Date(x.loggedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                      </Txt>
                      <Txt s={13} w="700" numberOfLines={1} style={{ flex: 1 }}>{x.label}</Txt>
                      {x.intensity ? <Txt s={11} color={c.mute}>{x.intensity}</Txt> : null}
                      <Txt s={13} w="700" color={INK}>{x.minutes} min</Txt>
                    </Row>
                  ))}
                  {d.restMins > 0 && (
                    <Row style={{ alignItems: 'center', gap: 8, backgroundColor: c.bg, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                      <Txt s={11} color={c.mute} style={{ width: 52 }}>Earlier</Txt>
                      <Txt s={13} w="700" numberOfLines={1} style={{ flex: 1 }} color={c.mute}>
                        {d.list.length ? 'Other workouts' : d.label}
                      </Txt>
                      <Txt s={13} w="700" color={INK}>{d.restMins} min</Txt>
                    </Row>
                  )}
                </View>
              )}
            </View>
          ))
        )}
      </Card>
      <Txt s={11} color={c.mute} style={{ textAlign: 'center', marginBottom: 24 }}>
        Calories are estimates from your weight and the type of workout.
      </Txt>

      {openRoutine && (
        <RoutineSheet
          routine={openRoutine}
          weightKg={currentWeight}
          onClose={() => setOpenRoutine(null)}
          onLog={async (mins) => {
            const effort = openRoutine.level === 'Easy' ? 'Light' : openRoutine.level;
            await logWorkout(mins, estimateWorkoutCalories(mins, openRoutine.label, currentWeight), openRoutine.label, effort);
            rememberWorkoutType(openRoutine.label);
            setReloadKey((k) => k + 1);
            setOpenRoutine(null);
          }}
        />
      )}
      {customOpen && (
        <CustomSheet
          weightKg={currentWeight}
          historyLabels={[...(sessions ?? []).map((x) => x.label), ...recent.map((d) => d.label)]}
          onClose={() => setCustomOpen(false)}
          onLog={async (mins, label, kcal, effort) => {
            await logWorkout(mins, kcal, label, effort);
            rememberWorkoutType(label);
            setReloadKey((k) => k + 1);
            setCustomOpen(false);
          }}
        />
      )}
    </Screen>
  );
}

function RoutineSheet({
  routine,
  weightKg,
  onClose,
  onLog,
}: {
  routine: Routine;
  weightKg: number;
  onClose: () => void;
  onLog: (mins: number) => Promise<void>;
}) {
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0); // seconds
  const [saving, setSaving] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  // Counted from the clock, not by ticks, so time keeps counting while the phone
  // is locked or the browser is in the background.
  const startedAt = React.useRef<number | null>(null);
  const banked = React.useRef(0);

  useEffect(() => {
    if (!running) return;
    startedAt.current = Date.now();
    const tick = () => setElapsed(banked.current + Math.floor((Date.now() - (startedAt.current ?? Date.now())) / 1000));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearInterval(id);
      banked.current += Math.floor((Date.now() - (startedAt.current ?? Date.now())) / 1000);
      startedAt.current = null;
    };
  }, [running]);

  // Closing with time on the clock asks first, so a session is never lost by accident.
  const requestClose = () => (elapsed > 0 ? setConfirmClose(true) : onClose());

  // Which step the timer is on, from each step's rough minutes
  let acc = 0;
  const currentStep = elapsed > 0 ? routine.steps.findIndex((s) => (acc += s.mins * 60) > elapsed) : -1;
  const doneAll = elapsed > 0 && currentStep === -1;
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');
  const elapsedMins = Math.max(1, Math.round(elapsed / 60));

  const log = async (mins: number) => {
    setSaving(true);
    setRunning(false);
    try {
      await onLog(mins);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalOverlay visible>
      <View style={{ width: '100%', maxWidth: 420, maxHeight: '90%', backgroundColor: c.card, borderRadius: 24, padding: 20, gap: 14, overflow: 'auto' as any }}>
        <Row style={{ alignItems: 'center', gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: routine.tint, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={routine.icon} size={20} color={c.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt s={18} w="800">{routine.name}</Txt>
            <Txt s={12} color={c.mute}>
              {routine.minutes} min · ~{estimateWorkoutCalories(routine.minutes, routine.label, weightKg)} kcal · {routine.level}
            </Txt>
          </View>
          <Pressable onPress={requestClose} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={20} color={c.mute} />
          </Pressable>
        </Row>

        {/* Steps */}
        <View style={{ gap: 8 }}>
          {routine.steps.map((s, i) => {
            const isNow = running || elapsed > 0 ? i === currentStep : false;
            const isDone = elapsed > 0 && (doneAll || (currentStep > -1 && i < currentStep));
            return (
              <Row
                key={s.title}
                style={{
                  gap: 10,
                  alignItems: 'flex-start',
                  padding: 10,
                  borderRadius: 14,
                  backgroundColor: isNow ? SOFT : c.bg,
                  borderWidth: 1,
                  borderColor: isNow ? LINE : 'transparent',
                }}
              >
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: isDone ? c.dark : isNow ? '#C2593F' : c.card,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {isDone ? <Icon name="check" size={13} color="#FFFFFF" /> : <Txt s={11} w="800" color={isNow ? '#FFFFFF' : c.ink}>{i + 1}</Txt>}
                </View>
                <View style={{ flex: 1 }}>
                  <Row style={{ justifyContent: 'space-between', gap: 8 }}>
                    <Txt s={14} w="800">{s.title}</Txt>
                    <Txt s={11} color={c.mute}>{s.mins} min</Txt>
                  </Row>
                  <Txt s={12} color={c.mute} style={{ marginTop: 2, lineHeight: 17 }}>{s.detail}</Txt>
                </View>
              </Row>
            );
          })}
        </View>

        {/* Timer */}
        {elapsed > 0 || running ? (
          <View style={{ alignItems: 'center', gap: 2 }}>
            <Txt s={36} w="800">{mm}:{ss}</Txt>
            <Txt s={12} color={c.mute}>{doneAll ? 'All steps done. Nice work.' : running ? 'Follow the highlighted step' : 'Paused'}</Txt>
          </View>
        ) : null}

        {elapsed === 0 && !running ? (
          <View style={{ gap: 8 }}>
            <Btn bg="#C2593F" onPress={() => setRunning(true)} style={{ minHeight: 48 }}>
              <Txt s={15} w="800" color="#FFFFFF">Start with timer</Txt>
            </Btn>
            <Btn bg={c.card} onPress={() => log(routine.minutes)} disabled={saving} style={{ minHeight: 44, borderWidth: 1, borderColor: c.line }}>
              <Txt s={14} w="700">Already did it · log {routine.minutes} min</Txt>
            </Btn>
          </View>
        ) : (
          <Row style={{ gap: 8 }}>
            <Btn bg={c.card} onPress={() => setRunning((r) => !r)} style={{ flex: 1, minHeight: 48, borderWidth: 1, borderColor: c.line }}>
              <Txt s={14} w="700">{running ? 'Pause' : 'Resume'}</Txt>
            </Btn>
            <Btn bg="#C2593F" onPress={() => log(elapsedMins)} disabled={saving} style={{ flex: 1.4, minHeight: 48 }}>
              <Txt s={14} w="800" color="#FFFFFF">Finish · log {elapsedMins} min</Txt>
            </Btn>
          </Row>
        )}

        {confirmClose && (
          <View style={{ backgroundColor: SOFT, borderWidth: 1, borderColor: LINE, borderRadius: 14, padding: 12, gap: 8 }}>
            <Txt s={13} w="800">Close without logging {mm}:{ss}?</Txt>
            <Row style={{ gap: 8 }}>
              <Btn bg={c.card} onPress={() => setConfirmClose(false)} style={{ flex: 1, minHeight: 42, borderWidth: 1, borderColor: c.line }}>
                <Txt s={13} w="700">Keep going</Txt>
              </Btn>
              <Btn bg={c.card} onPress={onClose} style={{ flex: 1, minHeight: 42, borderWidth: 1, borderColor: '#F3B7A7' }}>
                <Txt s={13} w="700" color="#B91C1C">Discard</Txt>
              </Btn>
            </Row>
          </View>
        )}

        <Txt s={11} color={c.mute} style={{ textAlign: 'center' }}>
          Go at your own pace. Stop if you feel pain, dizziness or chest tightness.
        </Txt>
      </View>
    </ModalOverlay>
  );
}

function CustomSheet({
  weightKg,
  historyLabels,
  onClose,
  onLog,
}: {
  weightKg: number;
  historyLabels: string[];
  onClose: () => void;
  onLog: (mins: number, label: string, kcal: number, intensity: Intensity) => Promise<void>;
}) {
  // Type: one of the chips, or the user's own name for it
  // Your own recent workouts first, then a short common list; anything else is "Other".
  const [typesVersion, setTypesVersion] = useState(0); // bumps after add / rename / remove
  const [editing, setEditing] = useState(false);
  const { mine, common } = useMemo(() => workoutTypesFor(historyLabels), [historyLabels.join('|'), typesVersion]);
  const refreshTypes = () => setTypesVersion((v) => v + 1);
  const allTypes = [...mine, ...common];
  const [type, setType] = useState(allTypes[0] ?? 'Walking');
  const [ownType, setOwnType] = useState('');
  const [usingOwn, setUsingOwn] = useState(false);
  const [intensity, setIntensity] = useState<Intensity>('Moderate');
  const [minsText, setMinsText] = useState('30');
  // Set by the AI: the energy cost it read for this exact workout. Cleared when type or effort is changed by hand.
  const [aiMet, setAiMet] = useState<number | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [describe, setDescribe] = useState('');
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);

  const label = (usingOwn ? ownType.trim() : type) || 'Workout';
  const mins = Math.min(240, Math.max(0, Math.round(Number(minsText) || 0)));
  const met = aiMet ?? metFor(label) * INTENSITY_FACTOR[intensity];
  const kcal = kcalFromMet(mins, met, weightKg);
  const canLog = mins >= 1 && label.length > 0 && !saving;

  const setMins = (n: number) => setMinsText(String(Math.min(240, Math.max(1, n))));
  const handEdit = () => {
    setAiMet(null);
    setAiNote(null);
  };

  const readWithAI = async () => {
    setReading(true);
    try {
      const res = await describeWorkoutWithAI(describe);
      if (!res.valid) {
        setAiNote(res.reason || 'Could not read that.');
        return;
      }
      const match = allTypes.find((t) => t.toLowerCase() === (res.label || '').toLowerCase());
      if (match) {
        setType(match);
        setUsingOwn(false);
      } else {
        setOwnType(res.label || describe.trim());
        setUsingOwn(true);
      }
      setIntensity(res.intensity || 'Moderate');
      setMinsText(String(res.minutes || 30));
      setAiMet(res.met ?? null);
      setAiNote(`AI read: ${res.label} · ${res.intensity} · ${res.minutes} min. Change anything below.`);
    } finally {
      setReading(false);
    }
  };

  return (
    <ModalOverlay visible>
      <View style={{ width: '100%', maxWidth: 420, maxHeight: '92%', backgroundColor: c.card, borderRadius: 24, padding: 20, gap: 14, overflow: 'auto' as any }}>
        <Row style={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Txt s={18} w="800">{editing ? 'My workouts' : 'Log a workout'}</Txt>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={20} color={c.mute} />
          </Pressable>
        </Row>

        {!editing && (
          <>
        {/* Describe it: AI works out type, effort and time; calories use your weight */}
        <View style={{ backgroundColor: '#EEF2FF', borderWidth: 1, borderColor: '#C7D2FE', borderRadius: 16, padding: 12, gap: 8 }}>
          <Row style={{ alignItems: 'center', gap: 8 }}>
            <Icon name="sparkles" size={16} color="#4338CA" />
            <Txt s={13} w="800">Describe it</Txt>
            <Txt s={11} color={c.mute}>AI fills the rest</Txt>
          </Row>
          <TextInput
            value={describe}
            onChangeText={setDescribe}
            multiline
            maxLength={300}
            placeholder={'e.g. "1 hour futsal, played hard" or "leg day, 40 min"'}
            placeholderTextColor="#9CA3AF"
            style={{ minHeight: 56, borderWidth: 1, borderColor: '#C7D2FE', borderRadius: 12, padding: 10, fontSize: 16, backgroundColor: '#FFFFFF', textAlignVertical: 'top' as any }}
          />
          <Btn bg="#4338CA" onPress={readWithAI} disabled={reading || describe.trim().length < 3} style={{ minHeight: 42 }}>
            <Txt s={14} w="800" color="#FFFFFF">{reading ? 'Reading…' : 'Fill in with AI'}</Txt>
          </Btn>
          {aiNote ? <Txt s={12} color={c.ink}>{aiNote}</Txt> : null}
        </View>
          </>
        )}

        <View style={{ gap: 6 }}>
          {!editing && (
            <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Txt s={12} w="700" color={c.mute}>Type</Txt>
              <Pressable onPress={() => setEditing(true)} accessibilityRole="button" style={{ paddingHorizontal: 8, paddingVertical: 4 }}>
                <Txt s={12} w="800" color={INK}>Edit my list</Txt>
              </Pressable>
            </Row>
          )}

          {editing ? (
            <TypeEditor
              mine={mine}
              common={common}
              onChange={(fn) => {
                fn();
                refreshTypes();
              }}
              onRenamed={(from, to) => {
                if (!usingOwn && type === from) setType(to);
              }}
            />
          ) : (
            <>
              {mine.length > 0 && <Txt s={11} color={c.mute}>My workouts</Txt>}
              {mine.length > 0 && (
                <Row style={{ flexWrap: 'wrap', gap: 6 }}>
                  {mine.map((t) => (
                    <Chip key={t} label={t} active={!usingOwn && t === type} onPress={() => { setType(t); setUsingOwn(false); handEdit(); }} />
                  ))}
                </Row>
              )}
              {mine.length > 0 && <Txt s={11} color={c.mute} style={{ marginTop: 4 }}>More</Txt>}
              <Row style={{ flexWrap: 'wrap', gap: 6 }}>
                {common.map((t) => (
                  <Chip key={t} label={t} active={!usingOwn && t === type} onPress={() => { setType(t); setUsingOwn(false); handEdit(); }} />
                ))}
                <Chip label="+ Other" active={usingOwn} onPress={() => { setUsingOwn(true); handEdit(); }} />
              </Row>
              {!usingOwn && mine.length === 0 && (
                <Txt s={11} color={c.mute}>Not here? Tap Edit my list to add your own, or + Other for a one-off.</Txt>
              )}
            </>
          )}
          {!editing && usingOwn && (
            <TextInput
              value={ownType}
              onChangeText={(v: string) => { setOwnType(v); handEdit(); }}
              maxLength={30}
              placeholder="Type anything, e.g. Zumba, Hiking, Muay Thai"
              placeholderTextColor="#9CA3AF"
              style={{ height: 44, borderWidth: 1, borderColor: LINE, borderRadius: 12, paddingHorizontal: 12, fontSize: 16 }}
            />
          )}
        </View>

        {editing ? (
          <Btn bg="#C2593F" onPress={() => setEditing(false)} style={{ minHeight: 48 }}>
            <Txt s={15} w="800" color="#FFFFFF">Done</Txt>
          </Btn>
        ) : (
          <>
        <View style={{ gap: 6 }}>
          <Txt s={12} w="700" color={c.mute}>How hard</Txt>
          <Row style={{ gap: 6 }}>
            {(['Light', 'Moderate', 'Hard'] as Intensity[]).map((i) => (
              <View key={i} style={{ flex: 1 }}>
                <Chip label={i} active={intensity === i} onPress={() => { setIntensity(i); handEdit(); }} />
              </View>
            ))}
          </Row>
          <Txt s={11} color={c.mute}>
            {intensity === 'Light' ? 'You could chat the whole time.' : intensity === 'Moderate' ? 'Breathing harder, can still talk.' : 'Hard to say more than a few words.'}
          </Txt>
        </View>

        <View style={{ gap: 6 }}>
          <Txt s={12} w="700" color={c.mute}>How long</Txt>
          <Row style={{ alignItems: 'center', gap: 10 }}>
            <Step label="−5" onPress={() => setMins(mins - 5)} />
            <Row style={{ flex: 1, alignItems: 'baseline', justifyContent: 'center', gap: 4 }}>
              <TextInput
                value={minsText}
                onChangeText={(v: string) => setMinsText(v.replace(/[^0-9]/g, '').slice(0, 3))}
                inputMode="numeric"
                accessibilityLabel="Minutes"
                style={{ width: 72, textAlign: 'center', fontSize: 28, fontWeight: '800', color: c.ink, borderBottomWidth: 1, borderColor: c.line }}
              />
              <Txt s={13} color={c.mute}>min</Txt>
            </Row>
            <Step label="+5" onPress={() => setMins(mins + 5)} />
          </Row>
          <Txt s={13} w="700" color={INK} style={{ textAlign: 'center' }}>About {kcal.toLocaleString()} kcal</Txt>
          <Txt s={11} color={c.mute} style={{ textAlign: 'center' }}>From your weight, the type and how hard it was</Txt>
        </View>

        <Btn
          bg="#C2593F"
          disabled={!canLog}
          style={{ minHeight: 48 }}
          onPress={async () => {
            setSaving(true);
            try {
              await onLog(mins, label, kcal, intensity);
            } finally {
              setSaving(false);
            }
          }}
        >
          <Txt s={15} w="800" color="#FFFFFF">{mins >= 1 ? `Log ${mins} min of ${label.toLowerCase()}` : 'Enter the minutes'}</Txt>
        </Btn>
          </>
        )}
      </View>
    </ModalOverlay>
  );
}

function TypeEditor({
  mine,
  common,
  onChange,
  onRenamed,
}: {
  mine: string[];
  common: string[];
  onChange: (apply: () => void) => void;
  onRenamed: (from: string, to: string) => void;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [newText, setNewText] = useState('');

  const saveRename = () => {
    if (renaming && renameText.trim()) {
      const from = renaming;
      const to = renameText.trim();
      onChange(() => renameWorkoutType(from, to));
      onRenamed(from, to);
    }
    setRenaming(null);
  };
  const addNew = () => {
    const name = newText.trim();
    if (!name) return;
    onChange(() => addWorkoutType(name));
    setNewText('');
  };

  return (
    <View style={{ gap: 8 }}>
      <Txt s={11} color={c.mute}>Tap a name to rename it. Tap the bin to remove it.</Txt>
      {mine.length === 0 ? (
        <Txt s={12} color={c.mute}>Nothing here yet. Add one below.</Txt>
      ) : (
        mine.map((t) => (
          <Row key={t} style={{ alignItems: 'center', gap: 8 }}>
            {renaming === t ? (
              <TextInput
                value={renameText}
                onChangeText={setRenameText}
                onSubmitEditing={saveRename}
                onBlur={saveRename}
                autoFocus
                maxLength={30}
                style={{ flex: 1, height: 40, borderWidth: 1, borderColor: INK, borderRadius: 12, paddingHorizontal: 12, fontSize: 16 }}
              />
            ) : (
              <Pressable
                onPress={() => {
                  setRenaming(t);
                  setRenameText(t);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Rename ${t}`}
                style={{ flex: 1, height: 40, borderRadius: 12, backgroundColor: c.bg, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}
              >
                <Txt s={14} w="700" style={{ flex: 1 }} numberOfLines={1}>{t}</Txt>
                <Icon name="edit" size={14} color={c.mute} />
              </Pressable>
            )}
            <Pressable
              onPress={() => onChange(() => removeWorkoutType(t))}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${t}`}
              style={{ width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="trash" size={15} color="#C0504A" />
            </Pressable>
          </Row>
        ))
      )}

      <Row style={{ gap: 8, marginTop: 2 }}>
        <TextInput
          value={newText}
          onChangeText={setNewText}
          onSubmitEditing={addNew}
          maxLength={30}
          placeholder="Add a workout, e.g. Hiking"
          placeholderTextColor="#9CA3AF"
          style={{ flex: 1, height: 44, borderWidth: 1, borderColor: LINE, borderRadius: 12, paddingHorizontal: 12, fontSize: 16 }}
        />
        <Pressable
          onPress={addNew}
          disabled={!newText.trim()}
          accessibilityRole="button"
          style={{ paddingHorizontal: 14, height: 44, borderRadius: 12, backgroundColor: newText.trim() ? '#C2593F' : c.block, alignItems: 'center', justifyContent: 'center' }}
        >
          <Txt s={14} w="800" color={newText.trim() ? '#FFFFFF' : c.mute}>Add</Txt>
        </Pressable>
      </Row>

      {common.length > 0 && (
        <>
          <Txt s={11} color={c.mute} style={{ marginTop: 4 }}>Quick add</Txt>
          <Row style={{ flexWrap: 'wrap', gap: 6 }}>
            {common.map((t) => (
              <Chip key={t} label={`+ ${t}`} active={false} onPress={() => onChange(() => addWorkoutType(t))} />
            ))}
          </Row>
        </>
      )}
      <Txt s={11} color={c.mute}>Saved on this phone. Past workouts keep the name they were logged with.</Txt>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={{ paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', alignItems: 'center', borderRadius: 999, borderWidth: 1, borderColor: active ? INK : c.line, backgroundColor: active ? SOFT : c.card }}
    >
      <Txt s={12} w={active ? '800' : '600'} color={active ? INK : c.ink}>{label}</Txt>
    </Pressable>
  );
}

function Step({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ width: 52, height: 44, borderRadius: 12, borderWidth: 1, borderColor: LINE, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card }}
    >
      <Txt s={15} w="800" color={INK}>{label}</Txt>
    </Pressable>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, borderRadius: 14, paddingVertical: 10, alignItems: 'center' }}>
      <Txt s={16} w="800">{value}</Txt>
      <Txt s={11} color={c.mute} style={{ marginTop: 2 }}>{label}</Txt>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <Row style={{ alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <Txt s={11} color={c.mute}>{label}</Txt>
    </Row>
  );
}
