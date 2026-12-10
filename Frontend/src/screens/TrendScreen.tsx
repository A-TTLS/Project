import React, { useState, useEffect } from 'react';
import { View } from 'react-native-web';
import { useApp } from '../context/AppContext';
import CalorieIntakeChart from '../components/CalorieIntakeChart';
import { WeightTrendCard } from '../components/WeightTrendCard';
import ActivityTrendCard from '../components/ActivityTrendCard';
import { AnimatedSparkleIcon } from '../components/AnimatedIcons';
import MealCalendar from '../components/MealCalendar';
import WeeklyReview from '../components/WeeklyReview';
import { buildBmiTrendAiInsight } from '../services/bmiTrendAiService';
import type { TrendRange } from '../services/trendsService';

// One range for every chart on the page, so the cards can be read against each other.
const RANGES: { key: TrendRange; label: string }[] = [
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: '6months', label: '6 Months' },
];

import {
  Screen,
  Title,
  Segmented,
  Row,
  Txt,
  Card,
  IconBox,
  Btn,
  c,
  Icon,
  CardHeader,
} from '../ui';

interface TrendScreenProps {
  onNavigate: (screen: string) => void;
  initialTab?: number;
}

export default function TrendScreen({
  onNavigate,
  initialTab = 0,
}: TrendScreenProps) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [range, setRange] = useState<TrendRange>('week');

  // Follow the tab chosen from outside (e.g. "Trend · Calendar" in the top bar).
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const {
    userId,
    userName,
    userHandle,
    streakDays,
    snapPoints,
    currentWeight,
    targetWeight,
    weightHistory,
    bmi,
    calorieGoal,
    proteinGoal,
    carbsGoal,
    fatGoal,
    logWeight,
    consumedKcal,
    burnedKcal,
    proteinGrams,
    carbsGrams,
    fatsGrams,
    waterMl,
    stepsCount,
    workoutMins,
    todayMeals,
    showToast,
  } = useApp();


  const mappedWeightLogs = (weightHistory || []).map((w) => ({
    id: w.id,
    user_id: '',
    weight_kg: w.weightKg,
    note: w.note ?? null,
    recorded_at: w.recordedAt,
  }));

  const bmiAiInsight = buildBmiTrendAiInsight({
    bmi,
    currentWeight,
    targetWeight,
    weightHistory,
  });

  const getBmiBadgeStyle = () => {
    switch (bmiAiInsight.category) {
      case 'Normal':
        return { bg: '#DCFCE7', text: '#15803D', boxBg: '#F0FDF4', boxBorder: '#BBF7D0' };
      case 'Underweight':
        return { bg: '#E0F2FE', text: '#0369A1', boxBg: '#F0F9FF', boxBorder: '#BAE6FD' };
      case 'Overweight':
      case 'Obese':
        return { bg: '#FEF3C7', text: '#B45309', boxBg: '#FFFBEB', boxBorder: '#FDE68A' };
      default:
        return { bg: '#F1F5F9', text: c.mute, boxBg: '#F8FAFC', boxBorder: '#E2E8F0' };
    }
  };

  const badgePalette = getBmiBadgeStyle();

  return (
    <Screen tab="Trend" onSelectTab={onNavigate}>
      {/* HEADER */}
      <Title
        title={activeTab === 0 ? 'Your everyday, in focus.' : 'A look back.'}
        sub={
          activeTab === 0
            ? 'Small habits. A bigger picture.'
            : 'Your meals, one day at a time.'
        }
        right={
          <IconBox
            label="cal"
            onPress={() => setActiveTab(activeTab === 0 ? 1 : 0)}
          />
        }
      />

      <Segmented
        items={['Analytics & Trends', 'Meal Calendar']}
        active={activeTab}
        onSelect={setActiveTab}
      />

      {activeTab === 0 && (
        <>
          {/* SHARED RANGE: every chart below follows it */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              marginBottom: 16,
            }}
          >
            <Txt s={13} w="700" color={c.mute}>Showing</Txt>
            <View style={{ flex: 1 }}>
              <Segmented
                compact
                items={RANGES.map((r) => r.label)}
                active={Math.max(0, RANGES.findIndex((r) => r.key === range))}
                onSelect={(i) => setRange(RANGES[i].key)}
              />
            </View>
          </View>

          {/* CALORIE INTAKE CHART (Member 5) */}
          <CalorieIntakeChart range={range} />

          {/* WEIGHT TREND GRAPH */}
          <WeightTrendCard
            currentWeight={currentWeight}
            targetWeight={targetWeight}
            weightLogs={mappedWeightLogs}
            range={range}
            onLogWeight={async (kg, note) => {
              await logWeight(kg, note);
              return { success: true };
            }}
          />

          {/* WATER + STEPS: same range and layout as Calorie intake */}
          <ActivityTrendCard metric="water" range={range} />
          <ActivityTrendCard metric="steps" range={range} />

          {/* BMI TREND AI SUGGESTION (SCRUM-77) */}
          <Card
            style={{
              marginBottom: 16,
              gap: 10,
            }}
          >
            <CardHeader icon={<AnimatedSparkleIcon />} title="BMI Trend AI Suggestion" sub="Smart trend read · May make mistakes" />
            {bmi ? (
              <View
                style={{
                  alignSelf: 'flex-start',
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 999,
                  backgroundColor: badgePalette.bg,
                }}
              >
                <Txt s={11} w="800" color={badgePalette.text}>
                  BMI {bmi.toFixed(1)} · {bmiAiInsight.category}
                </Txt>
              </View>
            ) : null}

            {/* Trend Headline */}
            <Txt s={13} w="700" color={c.ink}>
              {bmiAiInsight.headline}
            </Txt>

            {/* Inner Suggestion Box */}
            <View
              style={{
                backgroundColor: badgePalette.boxBg,
                borderWidth: 1,
                borderColor: badgePalette.boxBorder,
                borderRadius: 14,
                padding: 12,
              }}
            >
              <Txt s={12} color={c.ink} style={{ lineHeight: 18 }}>
                {bmiAiInsight.suggestion}
              </Txt>
            </View>

            {/* Disclaimer */}
            <View
              style={{
                paddingTop: 4,
              }}
            >
              <Txt s={11} color={c.mute} style={{ lineHeight: 16 }}>
                {bmiAiInsight.aiDisclaimer}
              </Txt>
            </View>
          </Card>


          {/* WEEKLY REVIEW: a finished week, not tied to the range switch */}
          <WeeklyReview />
        </>
      )}

      {/* MEAL CALENDAR TAB (Member 5 · SCRUM-63) */}
      {activeTab === 1 && <MealCalendar refreshKey={todayMeals.length} />}
    </Screen>
  );
}