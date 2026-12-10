/**
 * SCRUM-73 Modify user target
 * - SCRUM-28: inputs are checked against safe bounds before saving
 * - SCRUM-29: shows whether the target is custom (kept when the profile changes)
 * - SCRUM-30: reset to the calculated target
 */
import { useState } from 'react';
import { View, Pressable, TextInput, ScrollView } from 'react-native-web';
import { useApp } from '../context/AppContext';
import {
  getCalorieBounds,
  macroKcal,
  MACRO_BOUNDS,
  validateTargets,
  type DailyTargets,
  type TargetField,
} from '../services/targetService';
import { Row, Txt, Btn, Icon, c } from '../ui';

interface TargetsModalProps {
  onClose: () => void;
}

const FIELDS: Array<{ key: TargetField; label: string; unit: string }> = [
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbs', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
];

const inputStyle = (hasError: boolean) => ({
  borderWidth: 1,
  borderColor: hasError ? '#DC2626' : c.line,
  borderRadius: 12,
  padding: 10,
  fontSize: 14,
  color: '#1E293B',
  minWidth: 0,
  width: '100%',
});

export function TargetsModal({ onClose }: TargetsModalProps) {
  const {
    calorieGoal,
    proteinGoal,
    carbsGoal,
    fatGoal,
    isCustomTarget,
    calculatedTargets,
    userGender,
    setCustomTargets,
    resetToCalculatedTargets,
  } = useApp();

  const [values, setValues] = useState<Record<TargetField, string>>({
    kcal: String(calorieGoal),
    protein: String(proteinGoal),
    carbs: String(carbsGoal),
    fat: String(fatGoal),
  });
  const [saving, setSaving] = useState(false);

  const parsed: DailyTargets = {
    kcal: Number(values.kcal),
    protein: Number(values.protein),
    carbs: Number(values.carbs),
    fat: Number(values.fat),
  };
  const anyEmpty = Object.values(values).some((v) => v.trim() === '');
  const errors = anyEmpty ? {} : validateTargets(parsed, userGender);
  const hasErrors = anyEmpty || Object.keys(errors).length > 0;
  const kcalBounds = getCalorieBounds(userGender);
  const macroTotal = anyEmpty ? null : macroKcal(parsed);

  const unchanged =
    parsed.kcal === calorieGoal &&
    parsed.protein === proteinGoal &&
    parsed.carbs === carbsGoal &&
    parsed.fat === fatGoal;
  const matchesCalculated =
    calorieGoal === calculatedTargets.kcal &&
    proteinGoal === calculatedTargets.protein &&
    carbsGoal === calculatedTargets.carbs &&
    fatGoal === calculatedTargets.fat;

  const setField = (key: TargetField, text: string) =>
    setValues((prev) => ({ ...prev, [key]: text.replace(/[^0-9]/g, '') }));

  const handleSave = async () => {
    if (hasErrors || saving) return;
    setSaving(true);
    const res = await setCustomTargets(parsed);
    setSaving(false);
    if (res.success) onClose();
  };

  const handleReset = async () => {
    if (saving) return;
    setSaving(true);
    await resetToCalculatedTargets();
    setValues({
      kcal: String(calculatedTargets.kcal),
      protein: String(calculatedTargets.protein),
      carbs: String(calculatedTargets.carbs),
      fat: String(calculatedTargets.fat),
    });
    setSaving(false);
  };

  return (
    <View style={{ position: 'fixed' as any, top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', padding: 16, zIndex: 999 }}>
      <View style={{ width: '100%', maxWidth: 440, maxHeight: '90vh' as any, backgroundColor: c.card, borderRadius: 24, padding: 22, overflow: 'hidden' }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <Txt s={18} w="800">Nutrition & Macro Targets</Txt>
          <Pressable onPress={onClose} style={{ padding: 4 }} accessibilityLabel="Close">
            <Icon name="close" size={20} color={c.mute} />
          </Pressable>
        </Row>

        {/* SCRUM-29: custom vs calculated status */}
        <Row style={{ alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: isCustomTarget ? c.yellow : c.green }}>
            <Txt s={11} w="700">{isCustomTarget ? 'Custom target' : 'Calculated target'}</Txt>
          </View>
          <Txt s={11} color={c.mute} style={{ flex: 1 }}>
            {isCustomTarget
              ? 'Stays the same when you update your weight.'
              : 'Updates automatically when you update your weight.'}
          </Txt>
        </Row>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 10 }}>
          <View style={{ gap: 4 }}>
            <Txt s={12} color={c.mute}>Daily Calorie Target (kcal)</Txt>
            <TextInput
              value={values.kcal}
              onChangeText={(t: string) => setField('kcal', t)}
              inputMode="numeric"
              placeholder={`${kcalBounds.min}–${kcalBounds.max}`}
              placeholderTextColor="#94A3B8"
              style={inputStyle(Boolean(errors.kcal))}
            />
            <Txt s={11} color={errors.kcal ? '#DC2626' : c.mute}>
              {errors.kcal || `Safe range: ${kcalBounds.min}–${kcalBounds.max} kcal`}
            </Txt>
          </View>

          <Row style={{ gap: 8 }}>
            {FIELDS.map((f) => {
              const bounds = MACRO_BOUNDS[f.key as keyof typeof MACRO_BOUNDS];
              return (
                <View key={f.key} style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Txt s={11} color={c.mute}>{f.label} ({f.unit})</Txt>
                  <TextInput
                    value={values[f.key]}
                    onChangeText={(t: string) => setField(f.key, t)}
                    inputMode="numeric"
                    placeholder={`${bounds.min}–${bounds.max}`}
                    placeholderTextColor="#94A3B8"
                    style={inputStyle(Boolean(errors[f.key]))}
                  />
                </View>
              );
            })}
          </Row>

          {(errors.protein || errors.carbs || errors.fat || errors.macros) && (
            <View style={{ gap: 2 }}>
              {[errors.protein, errors.carbs, errors.fat, errors.macros]
                .filter(Boolean)
                .map((msg) => (
                  <Txt key={msg} s={11} color="#DC2626">{msg}</Txt>
                ))}
            </View>
          )}
          {anyEmpty && <Txt s={11} color="#DC2626">Fill in all four values.</Txt>}
          {macroTotal !== null && !errors.macros && (
            <Txt s={11} color={c.mute}>Macros add up to {macroTotal} kcal.</Txt>
          )}

          <Btn bg={c.yellow} onPress={handleSave} disabled={hasErrors || unchanged || saving} style={{ marginTop: 4, height: 46 }}>
            {saving ? 'Saving...' : 'Save Custom Target'}
          </Btn>

          {/* SCRUM-30: calculated target and reset */}
          <View style={{ marginTop: 6, padding: 14, borderRadius: 16, backgroundColor: c.bg, gap: 8 }}>
            <Row style={{ alignItems: 'center', gap: 6 }}>
              <Icon name="sparkles" size={14} color={c.ink} />
              <Txt s={12} w="700">Your calculated target</Txt>
            </Row>
            <Txt s={13}>
              {calculatedTargets.kcal.toLocaleString()} kcal · {calculatedTargets.protein}g P · {calculatedTargets.carbs}g C · {calculatedTargets.fat}g F
            </Txt>
            <Txt s={11} color={c.mute}>Based on your sex, age, height, weight, target weight and activity level.</Txt>
            <Btn bg={c.card} onPress={handleReset} disabled={saving || (!isCustomTarget && matchesCalculated)} style={{ height: 40, borderWidth: 1, borderColor: c.line }}>
              Reset to Calculated Target
            </Btn>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}
