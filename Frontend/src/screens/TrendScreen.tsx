import React, { useState, useEffect } from 'react';
import { View } from 'react-native-web';
import { useApp } from '../context/AppContext';
import CalorieIntakeChart from '../components/CalorieIntakeChart';
import { WeightTrendCard } from '../components/WeightTrendCard';
import MealCalendar from '../components/MealCalendar';
import {
  collectPilotEvaluationMetrics,
  formatPilotMetricsCsv,
  triggerFileDownload,
} from '../services/pilotEvaluationService';
import { buildBmiTrendAiInsight } from '../services/bmiTrendAiService';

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

  const handleExportPilotCsv = async () => {
    const metrics = await collectPilotEvaluationMetrics({
      userId,
      userName,
      userHandle,
      streakDays,
      snapPoints,
      currentWeight,
      targetWeight,
      bmi,
      calorieGoal,
      proteinGoal,
      carbsGoal,
      fatGoal,
      consumedKcal,
      burnedKcal,
      proteinGrams,
      carbsGrams,
      fatsGrams,
      waterMl,
      stepsCount,
      workoutMins,
      todayMeals,
      weightHistory,
    });
    const csv = formatPilotMetricsCsv(metrics);
    triggerFileDownload(
      `caloriesnap-pilot-metrics-${metrics.exportedAt.slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    showToast('📊 Pilot evaluation metrics exported (CSV)');
  };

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
          {/* CALORIE INTAKE CHART (Member 5) */}
          <CalorieIntakeChart />

          {/* WEIGHT TREND GRAPH */}
          <WeightTrendCard
            currentWeight={currentWeight}
            targetWeight={targetWeight}
            weightLogs={mappedWeightLogs}
            onLogWeight={async (kg, note) => {
              await logWeight(kg, note);
              return { success: true };
            }}
          />

          {/* BMI TREND AI SUGGESTION (SCRUM-77) */}
          <Card
            style={{
              marginTop: 14,
              padding: 16,
              borderRadius: 20,
              gap: 10,
            }}
          >
            {/* Card Top Row */}
            <Row
              style={{
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <Row style={{ alignItems: 'center', gap: 8 }}>
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: '#FEF9C3',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Txt s={13} w="800" color={c.ink}>
                    ✦
                  </Txt>
                </View>
                <View>
                  <Txt s={14} w="800" color={c.ink}>
                    BMI Trend AI Suggestion
                  </Txt>
                  <Txt s={10} w="600" color={c.mute}>
                    Smart trend read · May make mistakes
                  </Txt>
                </View>
              </Row>

              {bmi ? (
                <View
                  style={{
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
            </Row>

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

          {/* WATER + STEPS */}
          <Row style={{ marginTop: 16 }}>
            <Card bg={c.blue} style={{ flex: 1, marginRight: 6 }}>
              <Txt s={26} w="800">
                {(waterMl / 1000).toFixed(1)}L
              </Txt>
              <Txt s={11} color={c.mute}>
                Daily average water
              </Txt>
            </Card>

            <Card bg={c.green} style={{ flex: 1, marginLeft: 6 }}>
              <Txt s={26} w="800">
                {stepsCount.toLocaleString()}
              </Txt>
              <Txt s={11} color={c.mute}>
                Daily average steps
              </Txt>
            </Card>
          </Row>

          <Card style={{ marginTop: 16 }}>
            <Row
              style={{
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <View style={{ flex: 1 }}>
                <Txt s={14} w="800">
                  Pilot Evaluation Metrics
                </Txt>
                <Txt s={11} color={c.mute}>
                  Export adherence, engagement & daily nutrition summary as CSV.
                </Txt>
              </View>
              <Btn bg={c.yellow} onPress={handleExportPilotCsv}>
                <Txt s={12} w="800">
                  Export CSV
                </Txt>
              </Btn>
            </Row>
          </Card>
        </>
      )}

      {/* MEAL CALENDAR TAB (Member 5 · SCRUM-63) */}
      {activeTab === 1 && <MealCalendar refreshKey={todayMeals.length} />}
    </Screen>
  );
}