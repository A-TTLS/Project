import React, { useState, useEffect } from 'react';
import { View, Pressable, TextInput, useWindowDimensions } from 'react-native-web';
import { Card, Row, Txt, Btn, Icon, ModalOverlay, c } from '../ui';
import { AnimatedRunnerIcon } from './AnimatedIcons';

interface StepCounterCardProps {
  stepsCount: number;
  goalSteps?: number;
  workoutMins?: number;
  burnedKcal?: number;
  onUpdateSteps: (newSteps: number) => Promise<void> | void;
}


export function StepCounterCard({
  stepsCount,
  goalSteps = 8000,
  workoutMins = 0,
  onUpdateSteps,
}: StepCounterCardProps) {
  const { width } = useWindowDimensions();
  const isCompactPhone = width < 380;
  const [showEditModal, setShowEditModal] = useState(false);
  const [inputSteps, setInputSteps] = useState(String(stepsCount));
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (showEditModal) {
      setInputSteps(String(stepsCount));
    }
  }, [stepsCount, showEditModal]);

  const distanceKm = (stepsCount * 0.00078).toFixed(2);
  const stepKcal = Math.round(stepsCount * 0.04);
  const progressRatio = Math.min(1, Math.max(0, stepsCount / goalSteps));
  const pct = Math.round((stepsCount / goalSteps) * 100);

  const parsedInputSteps = Math.max(0, parseInt(inputSteps.replace(/[^\d]/g, ''), 10) || 0);

  const handleOpenModal = () => {
    setInputSteps(String(stepsCount));
    setShowEditModal(true);
  };

  const handleInputChange = (valOrEvent: any) => {
    const raw =
      typeof valOrEvent === 'string'
        ? valOrEvent
        : valOrEvent?.target?.value ?? valOrEvent?.nativeEvent?.text ?? '';
    const digitsOnly = String(raw).replace(/[^\d]/g, '');
    setInputSteps(digitsOnly);
  };

  const handleSaveSteps = async (targetValue?: number) => {
    const finalTotal =
      targetValue !== undefined
        ? Math.max(0, Math.round(targetValue))
        : parsedInputSteps;

    setIsSubmitting(true);
    try {
      await onUpdateSteps(finalTotal);
      setShowEditModal(false);
    } catch (err) {
      console.error('Failed to update steps:', err);
      setShowEditModal(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickAdd = async (increment: number) => {
    const newTotal = Math.max(0, stepsCount + increment);
    await onUpdateSteps(newTotal);
  };

  return (
    <>
      <Card
        style={{
          flex: 1,
          minWidth: 0,
          padding: isCompactPhone ? 12 : 14,
          justifyContent: 'space-between',
          // Same treatment as Weight / Water / Workout: a soft tint of the tile's own colour.
          backgroundColor: '#F0FDF4',
          borderWidth: 1,
          borderColor: '#BBF7D0',
        }}
      >
        <View>
          {/* Header with Animated Runner SVG */}
          <Row style={{ alignItems: 'center', gap: 8, minWidth: 0 }}>
            <AnimatedRunnerIcon active={stepsCount > 0 || workoutMins > 0} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt s={14} w="800" color="#14532D">Steps</Txt>
              <Txt s={11} w="600" color="#15803D" numberOfLines={1}>Goal {goalSteps.toLocaleString()}</Txt>
            </View>
          </Row>

          {/* Main Stats and Progress Ring */}
          <Row style={{ alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 6 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt s={isCompactPhone ? 19 : 22} w="800" color="#0F172A">
                {stepsCount.toLocaleString()} <Txt s={11} color={c.mute}>steps</Txt>
              </Txt>
              <Txt s={11} color="#15803D" w="600" style={{ marginTop: 2, lineHeight: 15 }}>
                {distanceKm} km · ~{stepKcal} kcal
              </Txt>
            </View>

            <View style={{ width: 46, height: 46, position: 'relative', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <svg width="46" height="46" viewBox="0 0 44 44">
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="#DCFCE7"
                  strokeWidth="4"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="#16A34A"
                  strokeWidth="4"
                  strokeDasharray={2 * Math.PI * 18}
                  strokeDashoffset={2 * Math.PI * 18 * (1 - progressRatio)}
                  strokeLinecap="round"
                  transform="rotate(-90 22 22)"
                  style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
              </svg>
              <View style={{ position: 'absolute' }}>
                <Txt s={10} w="800" color="#15803D">{pct}%</Txt>
              </View>
            </View>
          </Row>

          {/* Progress Bar */}
          <View
            style={{
              width: '100%',
              height: 6,
              backgroundColor: '#DCFCE7',
              borderRadius: 3,
              overflow: 'hidden',
              marginTop: 8,
              marginBottom: 10,
            }}
          >
            <View
              style={{
                width: `${Math.min(100, (stepsCount / goalSteps) * 100)}%`,
                height: '100%',
                backgroundColor: '#16A34A',
                borderRadius: 3,
                transition: 'width 0.55s cubic-bezier(0.22, 1, 0.36, 1)' as any,
              }}
            />
          </View>
        </View>

        {/* Action Buttons */}
        <View style={{ gap: 6 }}>
          <Row style={{ gap: 6 }}>
            <Pressable
              onPress={() => handleQuickAdd(500)}
              style={({ pressed }: { pressed: boolean }) => ({
                flex: 1,
                minHeight: 38,
                paddingVertical: 7,
                paddingHorizontal: 4,
                borderRadius: 10,
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: '#BBF7D0',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer' as any,
              })}
            >
              <Txt s={11} w="700" color="#166534">+500</Txt>
            </Pressable>
            <Pressable
              onPress={() => handleQuickAdd(1000)}
              style={({ pressed }: { pressed: boolean }) => ({
                flex: 1,
                minHeight: 38,
                paddingVertical: 7,
                paddingHorizontal: 4,
                borderRadius: 10,
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: '#BBF7D0',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer' as any,
              })}
            >
              <Txt s={11} w="700" color="#166534">+1,000</Txt>
            </Pressable>
          </Row>

          <Pressable
            onPress={handleOpenModal}
            style={({ pressed }: { pressed: boolean }) => ({
              width: '100%',
              minHeight: 38,
                paddingVertical: 7,
              borderRadius: 10,
              backgroundColor: '#FFFFFF',
              borderWidth: 1,
              borderColor: '#BBF7D0',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer' as any,
            })}
          >
            <Txt s={11} w="700" color="#166534">Edit Steps ›</Txt>
          </Pressable>
        </View>
      </Card>

      {/* Manual Step Log / Edit Modal */}
      <ModalOverlay visible={showEditModal}>
        <div
          className="cs-modal-pop"
          onClick={(e) => e.stopPropagation()}
          style={{
            width: '100%',
            maxWidth: 360,
            maxHeight: '90vh',
            overflowY: 'auto',
            backgroundColor: c.card,
            borderRadius: 22,
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            boxShadow: '0 20px 40px rgba(0,0,0,0.25)',
          }}
        >
          <Row style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Row style={{ alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
              <AnimatedRunnerIcon active />
              <Txt s={18} w="800">Edit Today's Steps</Txt>
            </Row>
            <Pressable
              onPress={() => {
                if (!isSubmitting) setShowEditModal(false);
              }}
              style={{ padding: 4, flexShrink: 0 }}
            >
              <Icon name="close" size={20} color={c.mute} />
            </Pressable>
          </Row>

          <View style={{ gap: 6 }}>
            <Txt s={12} color={c.mute}>Total Steps Walked Today</Txt>
            <TextInput
              value={inputSteps}
              onChangeText={handleInputChange}
              onChange={handleInputChange}
              inputMode="numeric"
              placeholder="e.g. 7500"
              placeholderTextColor="#94A3B8"
              style={{
                borderWidth: 1,
                borderColor: c.line,
                borderRadius: 12,
                padding: 12,
                fontSize: 16,
                fontWeight: '700',
                backgroundColor: '#FFFFFF',
                color: '#1E293B',
                minWidth: 0,
              }}
            />
          </View>

          {/* Quick Presets */}
          <View style={{ gap: 6 }}>
            <Txt s={11} color={c.mute}>Quick Presets</Txt>
            <Row style={{ gap: 6, flexWrap: 'wrap' }}>
              {[3000, 5000, 8000, 10000].map((preset) => (
                <Pressable
                  key={preset}
                  onPress={() => setInputSteps(String(preset))}
                  style={{
                    flex: 1,
                    minWidth: 64,
                    minHeight: 38,
                paddingVertical: 7,
                    borderRadius: 8,
                    backgroundColor: parsedInputSteps === preset ? c.ink : c.bg,
                    alignItems: 'center',
                  }}
                >
                  <Txt s={11} w="700" color={parsedInputSteps === preset ? '#FFFFFF' : c.ink}>
                    {preset >= 1000 ? `${preset / 1000}k` : preset}
                  </Txt>
                </Pressable>
              ))}
            </Row>
          </View>

          {/* Calculated Preview */}
          <View
            style={{
              backgroundColor: '#F8FAFC',
              padding: 10,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: '#E2E8F0',
            }}
          >
            <Txt s={11} color={c.mute}>
              Estimated: ~{(parsedInputSteps * 0.00078).toFixed(2)} km · ~{Math.round(parsedInputSteps * 0.04)} active kcal
            </Txt>
          </View>

          {/* Modal Actions */}
          <Row style={{ gap: 10, marginTop: 4 }}>
            <Pressable
              onPress={() => setShowEditModal(false)}
              disabled={isSubmitting}
              style={{
                flex: 1,
                height: 42,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: c.line,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#FFFFFF',
                cursor: 'pointer' as any,
              }}
            >
              <Txt s={13} w="700" color={c.mute}>Cancel</Txt>
            </Pressable>
            <Btn
              bg={c.yellow}
              onPress={() => {
                void handleSaveSteps();
              }}
              disabled={isSubmitting}
              style={{ flex: 1.5, height: 42, borderRadius: 12 }}
            >
              {isSubmitting ? 'Saving...' : 'Update Steps'}
            </Btn>
          </Row>
        </div>
      </ModalOverlay>
    </>
  );
}