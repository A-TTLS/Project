import React, { useCallback, useEffect, useState } from 'react';
import { View, Pressable } from 'react-native-web';
import { supabase } from '../services/supabaseClient';
import { canAutoTrackSteps } from '../services/stepsSyncService';
import {
  getStepSyncInfo,
  IOS_SHORTCUT_URL,
  resetStepSyncCode,
  type StepSyncInfo,
} from '../services/stepSyncService';
import { useApp } from '../context/AppContext';
import { Row, Txt, Card, c } from '../ui';
import ShortcutBuildSteps from './ShortcutBuildSteps';

// Member 5 · iPhone step sync card on Profile.
// Shows the private code for the "CalorieSnap Steps" Apple Shortcut.
// Hidden when signed out and inside the Android app (it syncs Health Connect itself).

const mask = (code: string) => `${code.slice(0, 4)} •••• •••• ${code.slice(-4)}`;

export default function StepSyncCard() {
  const { showToast } = useApp();
  const [info, setInfo] = useState<StepSyncInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setInfo(await getStepSyncInfo());
    } catch (err) {
      const msg = (err as { message?: string })?.message ?? String(err);
      setError(
        msg.includes('get_step_sync_code')
          ? 'Step sync is not set up yet: run database/member5_step_sync.sql in Supabase.'
          : msg,
      );
    }
  }, []);

  useEffect(() => {
    void load();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') void load();
    });
    return () => data.subscription.unsubscribe();
  }, [load]);

  if (canAutoTrackSteps()) return null; // Android app: Health Connect handles steps
  if (!info && !error) return null; // signed out / loading

  const copy = async () => {
    if (!info) return;
    try {
      await navigator.clipboard.writeText(info.code);
      showToast('📋 Sync code copied');
    } catch {
      setRevealed(true);
      showToast('Copy not allowed here — the code is shown, copy it by hand');
    }
  };

  const reset = async () => {
    if (busy) return;
    if (!window.confirm('Make a new sync code? Your Shortcut will stop syncing until you paste the new code.')) return;
    setBusy(true);
    try {
      const code = await resetStepSyncCode();
      setInfo({ code, lastSyncedAt: null, lastSteps: null });
      setRevealed(true);
      showToast('🔁 New sync code created');
    } catch (err) {
      showToast(`⚠️ ${(err as { message?: string })?.message ?? 'Could not reset the code'}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ marginBottom: 16 }}>
      <Row style={{ alignItems: 'center', marginBottom: 6 }}>
        <Txt s={20} style={{ marginRight: 8 }}>
          📱
        </Txt>
        <View style={{ flex: 1 }}>
          <Txt s={15} w="800">
            iPhone step sync
          </Txt>
          <Txt s={11} color={c.mute}>
            Send your Apple Health steps to CalorieSnap with a Shortcut
          </Txt>
        </View>
      </Row>

      {error ? (
        <Txt s={12} color="#B42318" style={{ marginTop: 6 }}>
          {error}
        </Txt>
      ) : info ? (
        <>
          <Pressable
            onPress={() => setRevealed(!revealed)}
            style={{
              marginTop: 8,
              padding: 12,
              borderRadius: 12,
              backgroundColor: c.bg,
              borderWidth: 1,
              borderColor: c.line,
            }}
          >
            <Txt s={11} color={c.mute}>
              Your sync code {revealed ? '(tap to hide)' : '(tap to show)'}
            </Txt>
            <Txt s={14} w="800" style={{ fontFamily: 'monospace', marginTop: 2 }} selectable>
              {revealed ? info.code : mask(info.code)}
            </Txt>
          </Pressable>

          <Row style={{ gap: 8, marginTop: 10 }}>
            <Pressable
              onPress={() => void copy()}
              style={{ flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center', backgroundColor: c.yellow }}
            >
              <Txt s={13} w="800">
                Copy code
              </Txt>
            </Pressable>
            {IOS_SHORTCUT_URL ? (
              <Pressable
                onPress={() => window.open(IOS_SHORTCUT_URL, '_blank')}
                style={{ flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center', backgroundColor: c.green }}
              >
                <Txt s={13} w="800">
                  Get Shortcut
                </Txt>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => void reset()}
              disabled={busy}
              style={{
                paddingVertical: 9,
                paddingHorizontal: 12,
                borderRadius: 10,
                alignItems: 'center',
                borderWidth: 1,
                borderColor: c.line,
                opacity: busy ? 0.5 : 1,
              }}
            >
              <Txt s={13} w="700">
                Reset
              </Txt>
            </Pressable>
          </Row>
          <ShortcutBuildSteps />

          <Txt s={11} color={c.mute} style={{ marginTop: 10 }}>
            {info.lastSyncedAt
              ? `Last sync: ${info.lastSyncedAt.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} · ${(
                  info.lastSteps ?? 0
                ).toLocaleString()} steps`
              : 'Not synced yet. Add the Shortcut, paste this code, then run it once.'}
          </Txt>
          <Txt s={10} color={c.mute} style={{ marginTop: 4 }}>
            Keep this code private. It can only add steps to your account. Reset it if it leaks.
          </Txt>
        </>
      ) : null}
    </Card>
  );
}
