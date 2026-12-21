import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { View, Pressable, TextInput } from 'react-native-web';
import { useApp } from '../context/AppContext';
import type { Visibility } from '../services/socialService';
import { VISIBILITY_HINT, VISIBILITY_ICON, VISIBILITY_LABEL, VISIBILITY_OPTIONS } from './FeedPostCard';
import { Btn, Icon, Pill, Row, Txt, c } from '../ui';
import {
  buildCardShareText,
  downloadCardPng,
  renderProgressCardDataUrl,
  shareCardToOtherApps,
  type CardExportData,
} from '../utils/exportCard';

// SCRUM-25 / SCRUM-82 · Share my day.
// One place for both ways of sharing today's progress:
//   - Post to feed: a post in Following / Discover with this card as its photo
//   - Share to other apps / Save PNG: the same card, outside the app
// A floating button opens it, so the feed itself stays clean.

export function ShareDayButton({
  onPost,
  defaultVisibility = 'circle',
}: {
  /** The choice the sheet starts on; the person can still change it. */
  defaultVisibility?: Visibility;
  /** Posts to the feed; the card image is attached when it is ready. */
  onPost: (caption: string, visibility: Visibility, card: Blob | null) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Share today's progress"
        style={{
          position: 'fixed',
          right: 'max(16px, calc((100vw - 480px) / 2 + 16px))',
          bottom: 'calc(96px + env(safe-area-inset-bottom))',
          zIndex: 91,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: c.dark,
          borderRadius: 999,
          paddingLeft: 16,
          paddingRight: 18,
          height: 48,
          boxShadow: '0 8px 20px -6px rgba(15, 23, 42, 0.35)',
          cursor: 'pointer',
        } as any}
      >
        <Icon name="share" size={17} color="#fff" />
        <Txt s={14} w="800" color="#fff">Share my day</Txt>
      </Pressable>
      {open ? <ShareDaySheet onClose={() => setOpen(false)} onPost={onPost} defaultVisibility={defaultVisibility} /> : null}
    </>
  );
}

function ShareDaySheet({
  onClose,
  onPost,
  defaultVisibility,
}: {
  defaultVisibility: Visibility;
  onClose: () => void;
  onPost: (caption: string, visibility: Visibility, card: Blob | null) => Promise<boolean>;
}) {
  const app = useApp();
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<Visibility>(defaultVisibility);
  const [preview, setPreview] = useState<{ url: string; blob: Blob | null } | null>(null);
  const [busy, setBusy] = useState(false);

  const mealsCount = app.todayMeals.length;

  const card: CardExportData = useMemo(
    () => ({
      userName: app.userName || 'CalorieSnap User',
      userHandle: app.userHandle || 'caloriesnap',
      streakDays: app.streakDays,
      consumedKcal: app.consumedKcal,
      calorieGoal: app.calorieGoal,
      proteinGrams: app.proteinGrams,
      proteinGoal: app.proteinGoal,
      carbsGrams: app.carbsGrams,
      carbsGoal: app.carbsGoal,
      fatsGrams: app.fatsGrams,
      fatGoal: app.fatGoal,
      waterMl: app.waterMl,
      stepsCount: app.stepsCount,
      mealsCount,
      caption,
    }),
    [app.userName, app.userHandle, app.streakDays, app.consumedKcal, app.calorieGoal, app.proteinGrams, app.proteinGoal,
      app.carbsGrams, app.carbsGoal, app.fatsGrams, app.fatGoal, app.waterMl, app.stepsCount, mealsCount, caption],
  );

  // Redraw the card as the caption changes (a short pause so typing stays smooth).
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      renderProgressCardDataUrl(card).then(({ dataUrl, blob }) => {
        if (active) setPreview({ url: dataUrl, blob });
      });
    }, preview ? 250 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card]);

  const close = () => {
    if (!busy) onClose();
  };

  const post = async () => {
    if (busy || mealsCount === 0) return;
    setBusy(true);
    const ok = await onPost(caption, visibility, preview?.blob ?? null);
    setBusy(false);
    if (ok) onClose();
  };

  const shareOut = async () => {
    const result = await shareCardToOtherApps(card, preview?.blob ?? null);
    if (result === 'shared') {
      app.showToast('Card shared!');
      return;
    }
    // Computers without a share menu: save the picture and copy the summary.
    try { await navigator.clipboard?.writeText(buildCardShareText(card)); } catch { /* ignore */ }
    if (preview) downloadCardPng(preview.url);
    app.showToast('Card saved as PNG and summary copied');
  };

  const savePng = () => {
    if (!preview) return;
    downloadCardPng(preview.url);
    app.showToast('Progress card saved as PNG');
  };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Share today's progress" style={{ position: 'fixed', inset: 0, zIndex: 9500 }}>
      <div onClick={close} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)' }} />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          maxWidth: 580,
          maxHeight: '92vh',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          margin: '0 auto',
          backgroundColor: c.card,
          borderRadius: '24px 24px 0 0',
          padding: '10px 18px calc(18px + env(safe-area-inset-bottom))',
          boxSizing: 'border-box',
          boxShadow: '0 -10px 30px rgba(15, 23, 42, 0.18)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.line, marginBottom: 12 }} />
        <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <View>
            <Txt s={17} w="800">Share my day</Txt>
            <Txt s={12} color={c.mute}>This is the card people will see.</Txt>
          </View>
          <Pressable onPress={close} accessibilityLabel="Close" style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' } as any}>
            <Icon name="close" size={18} color={c.ink} />
          </Pressable>
        </Row>

        {/* Card preview */}
        <View style={{ borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: c.line, backgroundColor: c.bg, marginBottom: 12, minHeight: 160, alignItems: 'center', justifyContent: 'center' }}>
          {preview ? (
            <img src={preview.url} alt="Today's progress card" style={{ width: '100%', height: 'auto', display: 'block' }} />
          ) : (
            <Txt s={12} color={c.mute}>Making your card…</Txt>
          )}
        </View>

        <TextInput
          value={caption}
          onChangeText={setCaption}
          placeholder="Add a caption (shows on the card)"
          placeholderTextColor="#94A3B8"
          maxLength={90}
          style={{
            backgroundColor: c.card,
            borderRadius: 999,
            height: 44,
            paddingHorizontal: 18,
            marginBottom: 12,
            borderWidth: 1,
            borderColor: c.line,
            fontSize: 13,
            outlineStyle: 'none',
            width: '100%',
          } as any}
        />

        <Txt s={11} color={c.mute} style={{ marginBottom: 6 }}>Who can see it in the app?</Txt>
        <Row style={{ gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
          {VISIBILITY_OPTIONS.map((v) => (
            <Pill key={v} icon={VISIBILITY_ICON[v]} active={visibility === v} onPress={() => setVisibility(v)}>{VISIBILITY_LABEL[v]}</Pill>
          ))}
        </Row>
        <Txt s={11} color={c.mute} style={{ marginBottom: 14 }}>{VISIBILITY_HINT[visibility]}</Txt>

        {mealsCount === 0 ? (
          <View style={{ backgroundColor: c.yellow, borderRadius: 12, padding: 10, marginBottom: 10 }}>
            <Txt s={12} w="700">Log a meal first, then share your day.</Txt>
          </View>
        ) : null}

        <Btn bg={c.dark} onPress={() => void post()} disabled={busy || mealsCount === 0} style={{ marginBottom: 8 }}>
          <Row style={{ gap: 6, justifyContent: 'center' }}>
            <Icon name="users" size={15} color="#fff" />
            <Txt s={13} w="800" color="#fff">{busy ? 'Posting…' : 'Post to feed'}</Txt>
          </Row>
        </Btn>

        <Row style={{ gap: 8 }}>
          <Btn bg={c.green} onPress={() => void shareOut()} disabled={!preview} style={{ flex: 1 }}>
            <Row style={{ gap: 6, justifyContent: 'center' }}>
              <Icon name="share" size={14} color={c.ink} />
              <Txt s={12} w="800">Other apps</Txt>
            </Row>
          </Btn>
          <Btn bg={c.yellow} onPress={savePng} disabled={!preview} style={{ flex: 1 }}>
            <Row style={{ gap: 6, justifyContent: 'center' }}>
              <Icon name="download" size={14} color={c.ink} />
              <Txt s={12} w="800">Save PNG</Txt>
            </Row>
          </Btn>
        </Row>
      </div>
    </div>,
    document.body,
  );
}
