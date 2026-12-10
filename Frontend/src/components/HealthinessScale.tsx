import React from 'react';
import { View } from 'react-native-web';
import { Row, Txt, c } from '../ui';
import { evaluateMealHealthiness, type MealHealthiness, type MealNutritionInput } from '../services/healthAdviceService';

interface HealthinessScaleProps {
  healthiness?: MealHealthiness;
  meal?: MealNutritionInput;
  compact?: boolean;
}

/**
 * Displays a visual 1–10 healthiness scale bar + label badge.
 * - compact=true: slim inline bar for logged meal rows (HomeScreen, MealCalendar)
 * - compact=false: full 10-segment scale meter for ScanResultScreen AI Suggestion card
 */
export function HealthinessScale({ healthiness, meal, compact = false }: HealthinessScaleProps) {
  const result = healthiness ?? (meal ? evaluateMealHealthiness(meal) : null);
  if (!result) return null;

  const pct = Math.max(10, Math.min(100, result.score * 10));

  if (compact) {
    return (
      <Row style={{ alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
        <View
          style={{
            width: 54,
            height: 6,
            borderRadius: 999,
            backgroundColor: '#E2E8F0',
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              width: `${pct}%`,
              height: '100%',
              borderRadius: 999,
              backgroundColor: result.barColor,
            }}
          />
        </View>
        <View
          style={{
            backgroundColor: result.bg,
            borderRadius: 999,
            paddingHorizontal: 7,
            paddingVertical: 1.5,
          }}
        >
          <Txt s={10} w="700" color={result.color}>
            Healthiness {result.score}/10 · {result.label}
          </Txt>
        </View>
      </Row>
    );
  }

  return (
    <View style={{ marginTop: 10 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <Txt s={11} w="700" color="#475569" style={{ letterSpacing: 0.4 }}>
          HEALTHINESS SCALE
        </Txt>
        <View
          style={{
            backgroundColor: result.bg,
            borderWidth: 1,
            borderColor: result.borderColor,
            borderRadius: 999,
            paddingHorizontal: 9,
            paddingVertical: 2,
          }}
        >
          <Txt s={11} w="800" color={result.color}>
            {result.score}/10 · {result.label}
          </Txt>
        </View>
      </Row>

      {/* 10-segment visual meter */}
      <Row style={{ gap: 3 }}>
        {Array.from({ length: 10 }, (_, idx) => {
          const filled = idx < result.score;
          return (
            <View
              key={idx}
              style={{
                flex: 1,
                height: 8,
                borderRadius: 4,
                backgroundColor: filled ? result.barColor : '#E2E8F0',
              }}
            />
          );
        })}
      </Row>
      <Row style={{ justifyContent: 'space-between', marginTop: 3 }}>
        <Txt s={10} color={c.mute}>Less healthy</Txt>
        <Txt s={10} color={c.mute}>Very healthy</Txt>
      </Row>
    </View>
  );
}
