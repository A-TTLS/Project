import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { Btn, Icon, ModalOverlay, Row, Txt, c } from '../ui';
import { canAutoTrackSteps, readTodaySteps, requestStepsPermission } from '../services/stepsSyncService';
import { getStepSyncInfo, IOS_SHORTCUT_URL, type StepSyncInfo } from '../services/stepSyncService';

// Member 5 · "Connected Health Apps" on Profile.
// Shows where steps come from on this device and lets the user sync or set it up:
// Android app → Health Connect (read steps, sync now); iPhone → Apple Health via the Shortcut.

export type HealthPlatform = 'android' | 'iphone' | 'web';

export function detectHealthPlatform(): HealthPlatform {
  if (canAutoTrackSteps()) return 'android';
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent || '';
  const iPadOS = navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1;
  return /iPhone|iPad|iPod/i.test(ua) || iPadOS ? 'iphone' : 'web';
}

/** One-line summary for the Profile settings list. */
export function healthAppsSummary(platform: HealthPlatform = detectHealthPlatform()): string {
  if (platform === 'android') return 'Health Connect · syncs steps automatically';
  if (platform === 'iphone') return 'Apple Health via Shortcut';
  return 'Health Connect (Android app) / Apple Health (iPhone)';
}

const timeLabel = (date: Date) => {
  const sameDay = date.toDateString() === new Date().toDateString();
  const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return sameDay ? `today ${time}` : `${date.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${time}`;
};

type Tone = 'ok' | 'warn' | 'off' | 'busy';
const TONE: Record<Tone, { bg: string; ink: string }> = {
  ok: { bg: c.green, ink: '#2F6B3F' },
  warn: { bg: c.red, ink: '#A3352B' },
  off: { bg: c.block, ink: c.mute },
  busy: { bg: c.blue, ink: '#25607F' },
};

function StatusPill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: TONE[tone].bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Txt s={11} w="800" color={TONE[tone].ink}>
        {children}
      </Txt>
    </View>
  );
}

function AppRow({
  icon,
  title,
  sub,
  pill,
  children,
}: {
  icon: string;
  title: string;
  sub: string;
  pill: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: c.line,
        borderRadius: 18,
        padding: 14,
        marginBottom: 12,
        backgroundColor: c.card,
        gap: 10,
      }}
    >
      <Row style={{ gap: 12, alignItems: 'center' }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 14,
            backgroundColor: c.bg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Txt s={20}>{icon}</Txt>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt s={14} w="800">
            {title}
          </Txt>
          <Txt s={11} color={c.mute}>
            {sub}
          </Txt>
        </View>
        {pill}
      </Row>
      {children}
    </View>
  );
}

interface HealthAppsSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Scrolls to the iPhone step sync card on Profile. */
  onOpenIphoneSetup: () => void;
}

export function HealthAppsSheet({ visible, onClose, onOpenIphoneSetup }: HealthAppsSheetProps) {
  const { stepsCount, addSteps, showToast } = useApp();
  const platform = detectHealthPlatform();

  // Android: Health Connect
  const [hcState, setHcState] = useState<'idle' | 'syncing' | 'ok' | 'error'>('idle');
  const [hcSteps, setHcSteps] = useState<number | null>(null);
  const [hcAt, setHcAt] = useState<Date | null>(null);

  // iPhone: Shortcut sync status
  const [iosInfo, setIosInfo] = useState<StepSyncInfo | null>(null);
  const [iosError, setIosError] = useState(false);

  const syncHealthConnect = useCallback(async () => {
    setHcState('syncing');
    try {
      await requestStepsPermission();
      const phoneSteps = await readTodaySteps();
      // Health Connect is the source of truth: only top up, never go backwards.
      const missing = phoneSteps - stepsCount;
      if (missing > 0) await addSteps(missing);
      setHcSteps(phoneSteps);
      setHcAt(new Date());
      setHcState('ok');
      showToast(missing > 0 ? `👟 Added ${missing.toLocaleString()} steps from Health Connect` : '👟 Steps are up to date');
    } catch (err) {
      console.warn('[health apps] Health Connect sync failed:', err);
      setHcState('error');
    }
  }, [stepsCount, addSteps, showToast]);

  useEffect(() => {
    if (!visible) return;
    if (platform === 'android' && hcState === 'idle') void syncHealthConnect();
    if (platform !== 'android') {
      setIosError(false);
      getStepSyncInfo()
        .then(setIosInfo)
        .catch(() => setIosError(true));
    }
    // Only when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!visible) return null;

  const healthConnect =
    platform === 'android' ? (
      <AppRow
        key="hc"
        icon="🤖"
        title="Health Connect"
        sub="Reads today's steps from your Android phone"
        pill={
          hcState === 'ok' ? (
            <StatusPill tone="ok">Connected</StatusPill>
          ) : hcState === 'error' ? (
            <StatusPill tone="warn">Not allowed</StatusPill>
          ) : (
            <StatusPill tone="busy">Checking…</StatusPill>
          )
        }
      >
        {hcState === 'ok' && hcSteps !== null && hcAt && (
          <Txt s={12} color={c.ink}>
            {hcSteps.toLocaleString()} steps today · synced {timeLabel(hcAt)}. It also syncs every 5 minutes while the
            app is open.
          </Txt>
        )}
        {hcState === 'error' && (
          <Txt s={12} color={c.ink}>
            CalorieSnap couldn't read your steps. Open the Health Connect app → App permissions → CalorieSnap → allow
            Steps, then sync again.
          </Txt>
        )}
        <Btn bg={c.yellow} onPress={() => void syncHealthConnect()} disabled={hcState === 'syncing'} style={{ height: 42 }}>
          <Txt s={13} w="800">
            {hcState === 'syncing' ? 'Syncing…' : 'Sync steps now'}
          </Txt>
        </Btn>
      </AppRow>
    ) : (
      <AppRow
        key="hc"
        icon="🤖"
        title="Health Connect"
        sub="Automatic steps in the CalorieSnap Android app"
        pill={<StatusPill tone="off">Android app only</StatusPill>}
      />
    );

  const appleHealth =
    platform === 'android' ? (
      <AppRow
        key="ah"
        icon="🍎"
        title="Apple Health"
        sub="Steps from an iPhone, sent by a Shortcut"
        pill={<StatusPill tone="off">iPhone only</StatusPill>}
      />
    ) : (
      <AppRow
        key="ah"
        icon="🍎"
        title="Apple Health"
        sub="Steps from your iPhone, sent by the CalorieSnap Steps Shortcut"
        pill={
          iosInfo?.lastSyncedAt ? (
            <StatusPill tone="ok">Connected</StatusPill>
          ) : iosError ? (
            <StatusPill tone="warn">Unavailable</StatusPill>
          ) : (
            <StatusPill tone="off">Not set up</StatusPill>
          )
        }
      >
        <Txt s={12} color={c.ink}>
          {iosInfo?.lastSyncedAt
            ? `Last sync ${timeLabel(iosInfo.lastSyncedAt)}${
                iosInfo.lastSteps !== null ? ` · ${iosInfo.lastSteps.toLocaleString()} steps` : ''
              }.`
            : iosError
              ? 'Sign in to set up iPhone step sync.'
              : platform === 'iphone'
                ? 'Copy your sync code, add the Shortcut once, and your steps arrive every time it runs.'
                : 'Open CalorieSnap in Safari on your iPhone to set this up.'}
        </Txt>
        {!iosError && (
          <Btn
            bg={c.yellow}
            onPress={() => {
              onClose();
              onOpenIphoneSetup();
            }}
            style={{ height: 42 }}
          >
            <Txt s={13} w="800">
              {iosInfo?.lastSyncedAt ? 'Manage iPhone step sync' : 'Set up iPhone step sync'}
            </Txt>
          </Btn>
        )}
        {!IOS_SHORTCUT_URL && platform === 'iphone' && !iosInfo?.lastSyncedAt && (
          <Txt s={11} color={c.mute}>
            The shared Shortcut link isn't published yet; the setup card explains how to build it.
          </Txt>
        )}
      </AppRow>
    );

  return (
    <ModalOverlay visible>
      <View style={{ width: '100%', maxWidth: 420, maxHeight: '90%', backgroundColor: c.card, borderRadius: 24, padding: 18 }}>
        <Row style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt s={18} w="800">
              Connected Health Apps
            </Txt>
            <Txt s={11} color={c.mute}>
              Where your steps come from on this device
            </Txt>
          </View>
          <Pressable
            onPress={onClose}
            accessibilityLabel="Close"
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="close" size={20} color={c.mute} />
          </Pressable>
        </Row>

        <ScrollView showsVerticalScrollIndicator={false}>
          {platform === 'android' ? [healthConnect, appleHealth] : [appleHealth, healthConnect]}
          <Txt s={11} color={c.mute} style={{ marginTop: 2 }}>
            No phone sync? You can still add steps by hand on the Steps card on Home.
          </Txt>
        </ScrollView>
      </View>
    </ModalOverlay>
  );
}

export default HealthAppsSheet;
