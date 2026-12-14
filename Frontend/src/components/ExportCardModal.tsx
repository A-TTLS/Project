import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { Btn, Row, Txt, c, ModalOverlay, Icon } from '../ui';
import {
  buildCardShareText,
  downloadCardPng,
  renderProgressCardDataUrl,
  shareCardToOtherApps,
  type CardExportData,
} from '../utils/exportCard';

interface ExportCardModalProps {
  visible: boolean;
  onClose: () => void;
  initialCaption?: string;
}

export function ExportCardModal({ visible, onClose, initialCaption = '' }: ExportCardModalProps) {
  const {
    userName,
    userHandle,
    streakDays,
    consumedKcal,
    calorieGoal,
    proteinGrams,
    proteinGoal,
    carbsGrams,
    carbsGoal,
    fatsGrams,
    fatGoal,
    waterMl,
    stepsCount,
    todayMeals,
    showToast,
  } = useApp();

  const [caption, setCaption] = useState(initialCaption);
  const [previewUrl, setPreviewUrl] = useState('');
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);

  useEffect(() => {
    if (visible) {
      setCaption(initialCaption);
    }
  }, [visible, initialCaption]);

  const cardData: CardExportData = useMemo(
    () => ({
      userName: userName || 'CalorieSnap User',
      userHandle: userHandle || 'caloriesnap',
      streakDays,
      consumedKcal,
      calorieGoal,
      proteinGrams,
      proteinGoal,
      carbsGrams,
      carbsGoal,
      fatsGrams,
      fatGoal,
      waterMl,
      stepsCount,
      mealsCount: todayMeals.length,
      caption,
    }),
    [
      userName,
      userHandle,
      streakDays,
      consumedKcal,
      calorieGoal,
      proteinGrams,
      proteinGoal,
      carbsGrams,
      carbsGoal,
      fatsGrams,
      fatGoal,
      waterMl,
      stepsCount,
      todayMeals.length,
      caption,
    ]
  );

  useEffect(() => {
    if (!visible) return;
    let active = true;
    renderProgressCardDataUrl(cardData).then(({ dataUrl, blob }) => {
      if (!active) return;
      setPreviewUrl(dataUrl);
      setCardBlob(blob);
    });
    return () => {
      active = false;
    };
  }, [visible, cardData]);

  const shareText = useMemo(() => buildCardShareText(cardData), [cardData]);

  const handleNativeShare = async () => {
    const result = await shareCardToOtherApps(cardData, cardBlob);
    if (result === 'shared') {
      showToast('Card shared!');
      return;
    }
    // Fallback on desktop browsers without Web Share API: copy text + download PNG
    try {
      await navigator.clipboard?.writeText(shareText);
    } catch { }
    if (previewUrl) {
      downloadCardPng(previewUrl);
    }
    showToast('PNG card saved & summary copied for pasting into any app!');
  };

  const handleDownloadPng = () => {
    if (!previewUrl) return;
    downloadCardPng(previewUrl);
    showToast('Progress card saved as PNG');
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      showToast('Card summary copied to clipboard');
    } catch {
      showToast('Unable to copy automatically — please save the PNG card');
    }
  };

  const openExternalApp = (url: string) => {
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const encodedText = encodeURIComponent(shareText);

  if (!visible) return null;

  return (
    <ModalOverlay visible>
        <View
          style={{
            width: '100%',
            maxWidth: 420,
            maxHeight: '90%',
            backgroundColor: c.card,
            borderRadius: 24,
            padding: 18,
          }}
        >
          <Row style={{ justifyContent: 'space-between', marginBottom: 12 }}>
            <View>
              <Txt s={18} w="800">Export Card to Other Apps</Txt>
              <Txt s={11} color={c.mute}>Share your daily progress card anywhere</Txt>
            </View>
            <Pressable onPress={onClose} accessibilityLabel="Close" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="close" size={20} color={c.mute} />
            </Pressable>
          </Row>

          <ScrollView showsVerticalScrollIndicator={false}>
            {previewUrl ? (
              <View
                style={{
                  borderRadius: 16,
                  overflow: 'hidden',
                  borderWidth: 1,
                  borderColor: c.line,
                  marginBottom: 12,
                  backgroundColor: c.bg,
                }}
              >
                <img
                  src={previewUrl}
                  alt="CalorieSnap Progress Card"
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                />
              </View>
            ) : (
              <View style={{ padding: 40, alignItems: 'center' }}>
                <Txt s={12} color={c.mute}>Generating your card…</Txt>
              </View>
            )}

            <Txt s={11} w="700" color={c.mute} style={{ marginBottom: 4 }}>
              Optional caption on card
            </Txt>
            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="e.g. Staying consistent today!"
              placeholderTextColor="#94A3B8"
              maxLength={90}
              style={{
                backgroundColor: c.bg,
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 13,
                color: c.ink,
                borderWidth: 1,
                borderColor: c.line,
                marginBottom: 12,
              }}
            />

            <Btn bg={c.dark} onPress={handleNativeShare} style={{ marginBottom: 8 }}>
              <Row style={{ gap: 6, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="share" size={15} color={"#FFFFFF"} />
                <Txt s={13} w="800" color="#FFFFFF">Share to Other Apps</Txt>
              </Row>
            </Btn>

            <Row style={{ gap: 8, marginBottom: 12 }}>
              <Btn bg={c.yellow} onPress={handleDownloadPng} style={{ flex: 1 }}>
                <Row style={{ gap: 6, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="download" size={15} color={c.ink} />
                <Txt s={12} w="800">Save PNG</Txt>
              </Row>
              </Btn>
              <Btn bg={c.green} onPress={handleCopyText} style={{ flex: 1 }}>
                <Row style={{ gap: 6, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="copy" size={15} color={c.ink} />
                <Txt s={12} w="800">Copy Text</Txt>
              </Row>
              </Btn>
            </Row>

            <Txt s={11} w="700" color={c.mute} style={{ marginBottom: 6 }}>
              Quick share via
            </Txt>
            <Row style={{ gap: 8 }}>
              <Btn
                bg="#DCFCE7"
                onPress={() => openExternalApp(`https://wa.me/?text=${encodedText}`)}
                style={{ flex: 1, paddingVertical: 10 }}
              >
                <Txt s={12} w="700" color="#166534">WhatsApp</Txt>
              </Btn>
              <Btn
                bg="#E0F2FE"
                onPress={() => openExternalApp(`https://t.me/share/url?url=${encodeURIComponent('https://caloriesnap.app')}&text=${encodedText}`)}
                style={{ flex: 1, paddingVertical: 10 }}
              >
                <Txt s={12} w="700" color="#0369A1">Telegram</Txt>
              </Btn>
              <Btn
                bg="#F3F4F6"
                onPress={() => openExternalApp(`https://twitter.com/intent/tweet?text=${encodedText}`)}
                style={{ flex: 1, paddingVertical: 10 }}
              >
                <Txt s={12} w="700" color="#111827">X / Twitter</Txt>
              </Btn>
            </Row>
          </ScrollView>
        </View>
      </ModalOverlay>
  );
}
