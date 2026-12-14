/**
 * SCRUM-73 Modify user target
 * - SCRUM-28: inputs are checked against safe bounds before saving
 * - SCRUM-29: shows whether the target is custom (kept when the profile changes)
 * - SCRUM-30: reset to the calculated target
 *
 * Macros follow the calorie target: changing calories rescales protein, carbs and fat
 * with the same split. Editing a macro changes the split, and a live hint says how far
 * the macros are from the calorie target and what to change.
 */
import { useRef, useState } from 'react';
import { View, Pressable, TextInput, ScrollView } from 'react-native-web';
import { useApp } from '../context/AppContext';
import {
  getCalorieBounds,
  macroKcal,
  macroShares,
  macrosForKcal,
  KCAL_PER_GRAM,
  MACRO_BOUNDS,
  MACRO_KCAL_TOLERANCE,
  validateTargets,
  type DailyTargets,
  type MacroKey,
  type MacroShares,
  type TargetField,
} from '../services/targetService';
import { Row, Txt, Btn, Icon, ModalOverlay, c } from '../ui';

interface TargetsModalProps {
  onClose: () => void;
}

const MACROS: Array<{ key: MacroKey; label: string; short: string; color: string }> = [
  { key: 'protein', label: 'Protein', short: 'P', color: '#3E6B52' },
  { key: 'carbs', label: 'Carbs', short: 'C', color: '#E0B400' },
  { key: 'fat', label: 'Fat', short: 'F', color: '#E05D5D' },
];

const ERROR = '#DC2626';

const inputStyle = (hasError: boolean) => ({
  borderWidth: 1,
  borderColor: hasError ? ERROR : c.line,
  borderRadius: 12,
  paddingHorizontal: 12,
  height: 46,
  fontSize: 16,
  color: '#1E293B',
  minWidth: 0,
  width: '100%',
});

const toValues = (t: DailyTargets): Record<TargetField, string> => ({
  kcal: String(t.kcal),
  protein: String(t.protein),
  carbs: String(t.carbs),
  fat: String(t.fat),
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

  const current: DailyTargets = { kcal: calorieGoal, protein: proteinGoal, carbs: carbsGoal, fat: fatGoal };
  const [values, setValues] = useState<Record<TargetField, string>>(() => toValues(current));
  // The protein/carbs/fat split used when calories change. Starts from the saved target.
  const split = useRef<MacroShares>(macroShares(current));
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
  const gap = macroTotal === null || !(parsed.kcal > 0) ? 0 : parsed.kcal - macroTotal;
  const withinTolerance = parsed.kcal > 0 && Math.abs(gap) / parsed.kcal <= MACRO_KCAL_TOLERANCE;
  const shares = macroTotal ? macroShares(parsed) : null;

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

  const digits = (text: string) => text.replace(/[^0-9]/g, '').slice(0, 5);

  // Calories changed: rescale the macros with the current split.
  const setKcal = (text: string) => {
    const kcalText = digits(text);
    const kcal = Number(kcalText);
    if (kcal >= 500) {
      const m = macrosForKcal(kcal, split.current);
      setValues({ kcal: kcalText, protein: String(m.protein), carbs: String(m.carbs), fat: String(m.fat) });
    } else {
      setValues((prev) => ({ ...prev, kcal: kcalText }));
    }
  };

  // A macro changed by hand: keep the new split for later calorie changes.
  const setMacro = (key: MacroKey, text: string) => {
    setValues((prev) => {
      const next = { ...prev, [key]: digits(text) };
      const grams = { protein: Number(next.protein), carbs: Number(next.carbs), fat: Number(next.fat) };
      if (grams.protein > 0 && grams.carbs > 0 && grams.fat > 0) split.current = macroShares(grams);
      return next;
    });
  };

  // Fit the macros to the calorie target, keeping the split.
  const balanceMacros = () => {
    if (!(parsed.kcal > 0)) return;
    const m = macrosForKcal(parsed.kcal, split.current);
    setValues((prev) => ({ ...prev, protein: String(m.protein), carbs: String(m.carbs), fat: String(m.fat) }));
  };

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
    setValues(toValues(calculatedTargets));
    split.current = macroShares(calculatedTargets);
    setSaving(false);
  };

  // Suggest carbs (the most flexible macro) to close the gap.
  const carbGrams = Math.round(Math.abs(gap) / KCAL_PER_GRAM.carbs);
  const gapHint =
    gap > 0
      ? `Add about ${carbGrams} g carbs (+${Math.round(gap)} kcal), or tap Balance to scale all three to your calories.`
      : `Remove about ${carbGrams} g carbs (${Math.round(gap)} kcal), or tap Balance to scale all three to your calories.`;

  const fieldErrors = [errors.protein, errors.carbs, errors.fat].filter(Boolean) as string[];

  return (
    <ModalOverlay visible>
      <View style={{ width: '100%', maxWidth: 440, maxHeight: '90vh' as any, backgroundColor: c.card, borderRadius: 24, padding: 22, overflow: 'hidden' }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <Txt s={18} w="800">Nutrition & Macro Targets</Txt>
          <Pressable onPress={onClose} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: -8 }} accessibilityLabel="Close">
            <Icon name="close" size={20} color={c.mute} />
          </Pressable>
        </Row>

        {/* SCRUM-29: custom vs calculated status */}
        <Row style={{ alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: isCustomTarget ? c.yellow : c.green }}>
            <Txt s={11} w="700">{isCustomTarget ? 'Custom target' : matchesCalculated ? 'Calculated target' : 'Default target'}</Txt>
          </View>
          <Txt s={12} color={c.mute} style={{ flex: 1 }}>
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
              onChangeText={setKcal}
              inputMode="numeric"
              placeholder={`${kcalBounds.min}–${kcalBounds.max}`}
              placeholderTextColor="#94A3B8"
              accessibilityLabel="Daily calorie target in kcal"
              style={inputStyle(Boolean(errors.kcal))}
            />
            <Txt s={12} color={errors.kcal ? ERROR : c.mute}>
              {errors.kcal || `Safe range: ${kcalBounds.min.toLocaleString()}–${kcalBounds.max.toLocaleString()} kcal. Macros adjust automatically.`}
            </Txt>
          </View>

          <Row style={{ gap: 8 }}>
            {MACROS.map((f) => {
              const bounds = MACRO_BOUNDS[f.key];
              return (
                <View key={f.key} style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Txt s={12} color={c.mute}>{f.label} (g)</Txt>
                  <TextInput
                    value={values[f.key]}
                    onChangeText={(t: string) => setMacro(f.key, t)}
                    inputMode="numeric"
                    placeholder={`${bounds.min}–${bounds.max}`}
                    placeholderTextColor="#94A3B8"
                    accessibilityLabel={`${f.label} target in grams`}
                    style={inputStyle(Boolean(errors[f.key]))}
                  />
                  <Txt s={11} color={c.mute}>
                    {shares ? `${Math.round(shares[f.key] * 100)}%` : '–'} · {KCAL_PER_GRAM[f.key]} kcal/g
                  </Txt>
                </View>
              );
            })}
          </Row>

          {/* Split bar */}
          {shares && (
            <Row style={{ height: 8, borderRadius: 999, overflow: 'hidden', backgroundColor: c.block }}>
              {MACROS.map((f) => (
                <View key={f.key} style={{ width: `${shares[f.key] * 100}%` as any, height: '100%', backgroundColor: f.color }} />
              ))}
            </Row>
          )}

          {fieldErrors.map((msg) => (
            <Txt key={msg} s={12} color={ERROR}>{msg}</Txt>
          ))}
          {anyEmpty && <Txt s={12} color={ERROR}>Fill in all four values.</Txt>}

          {/* Live guidance: how far the macros are from the calorie target */}
          {macroTotal !== null && fieldErrors.length === 0 && !errors.kcal && (
            withinTolerance ? (
              <Row style={{ alignItems: 'center', gap: 6 }}>
                <Icon name="check" size={14} color="#3E6B52" />
                <Txt s={12} color="#3E6B52" style={{ flex: 1 }}>
                  Macros add up to {macroTotal.toLocaleString()} kcal, matching your target.
                </Txt>
              </Row>
            ) : (
              <View style={{ padding: 12, borderRadius: 12, backgroundColor: '#FFF7E0', gap: 8 }}>
                <Txt s={12} w="700">
                  Macros add up to {macroTotal.toLocaleString()} kcal, {Math.abs(Math.round(gap)).toLocaleString()} kcal {gap > 0 ? 'under' : 'over'} your target.
                </Txt>
                <Txt s={12} color={c.mute}>{gapHint}</Txt>
                <Btn bg={c.card} onPress={balanceMacros} style={{ height: 40, borderWidth: 1, borderColor: c.line }}>
                  Balance macros for me
                </Btn>
              </View>
            )
          )}

          <Btn bg={c.yellow} onPress={handleSave} disabled={hasErrors || unchanged || saving} style={{ marginTop: 4, height: 48 }}>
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
            <Txt s={12} color={c.mute}>Based on your sex, age, height, weight, target weight and activity level.</Txt>
            <Btn bg={c.card} onPress={handleReset} disabled={saving || (!isCustomTarget && matchesCalculated)} style={{ height: 44, borderWidth: 1, borderColor: c.line }}>
              Reset to Calculated Target
            </Btn>
          </View>
        </ScrollView>
      </View>
    </ModalOverlay>
  );
}
