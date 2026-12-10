import React, { useState, useEffect } from 'react';
import { View, Pressable } from 'react-native-web';
import { useApp } from '../context/AppContext';
import CalorieIntakeChart from '../components/CalorieIntakeChart';
import { WeightTrendCard } from '../components/WeightTrendCard';
import MealCalendar from '../components/MealCalendar';
import {
  collectPilotEvaluationMetrics,
  formatPilotMetricsCsv,
  triggerFileDownload,
} from '../services/pilotEvaluationService';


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
    triggerFileDownload(`caloriesnap-pilot-metrics-${metrics.exportedAt.slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8;');
    showToast('📊 Pilot evaluation metrics exported (CSV)');
  };

  const mappedWeightLogs = (weightHistory || []).map((w) => ({
    id: w.id,
    user_id: '',
    weight_kg: w.weightKg,
    note: w.note ?? null,
    recorded_at: w.recordedAt,
  }));




  return (
    <Screen
      tab="Trend"
      onSelectTab={onNavigate}
    >

      {/* HEADER */}
      <Title
        title={
          activeTab === 0
            ? "Your everyday, in focus."
            : "A look back."
        }
        sub={
          activeTab === 0
            ? "Small habits. A bigger picture."
            : "Your meals, one day at a time."
        }
        right={
          <IconBox
            label="cal"
            onPress={() =>
              setActiveTab(activeTab === 0 ? 1 : 0)
            }
          />
        }
      />


      <Segmented
        items={[
          "Analytics & Trends",
          "Meal Calendar"
        ]}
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



          {/* WATER + STEPS */}

          <Row
            style={{
              marginTop:16
            }}
          >

            <Card
              bg={c.blue}
              style={{
                flex:1,
                marginRight:6
              }}
            >

              <Txt
                s={26}
                w="800"
              >
                {(
                  waterMl / 1000
                ).toFixed(1)}L
              </Txt>


              <Txt
                s={11}
                color={c.mute}
              >
                Daily average water
              </Txt>

            </Card>



            <Card
              bg={c.green}
              style={{
                flex:1,
                marginLeft:6
              }}
            >

              <Txt
                s={26}
                w="800"
              >
                {stepsCount.toLocaleString()}
              </Txt>


              <Txt
                s={11}
                color={c.mute}
              >
                Daily average steps
              </Txt>

            </Card>


          </Row>

          <Card style={{ marginTop: 16 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Txt s={14} w="800">Pilot Evaluation Metrics</Txt>
                <Txt s={11} color={c.mute}>
                  Export adherence, engagement & daily nutrition summary as CSV.
                </Txt>
              </View>
              <Btn bg={c.yellow} onPress={handleExportPilotCsv}>
                <Txt s={12} w="800">Export CSV</Txt>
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