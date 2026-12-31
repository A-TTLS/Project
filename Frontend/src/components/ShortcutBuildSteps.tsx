import React, { useState } from 'react';
import { View, Pressable } from 'react-native-web';
import { IOS_SHORTCUT_URL } from '../services/stepSyncService';
import { Txt, c } from '../ui';

// Member 5 · Shown on the iPhone step sync card while no shared Shortcut link is published:
// the steps to build the "CalorieSnap Steps" Shortcut by hand.

// Values the Shortcut needs. The publishable key is public by design (the web app uses the same one).
const SYNC_URL = `${import.meta.env.VITE_SUPABASE_URL || 'https://muwicchqaayarwrsjhrp.supabase.co'}/rest/v1/rpc/sync_steps`;
const SYNC_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_n1ZwdrtpHh-VyvwBbfKYxQ_w3G0l77Q';

const BUILD_STEPS = [
  'Shortcuts app → + → name it "CalorieSnap Steps".',
  'Add "Text" and paste your sync code.',
  'Add "Find Health Samples": Steps, Start Date is today, Group By Day. Then "Calculate Statistics" (Sum) and "Round Number".',
  'Add "Get Contents of URL": Method POST, the URL below, headers apikey = the key below and Content-Type = application/json, Request Body JSON with p_code (Text) = Text and p_steps (Number) = Rounded Number.',
  'Add "Get Dictionary Value" (key steps) and "Show Notification". Run it once and allow Health.',
];

const mono = { fontFamily: 'monospace', overflowWrap: 'anywhere' } as any;

export default function ShortcutBuildSteps() {
  const [open, setOpen] = useState(false);
  if (IOS_SHORTCUT_URL) return null; // the "Get Shortcut" button covers it

  return (
    <View style={{ marginTop: 10 }}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Txt s={12} w="800" color="#25607F">
          {open ? '▾' : '▸'} No Shortcut link yet: how to build it (5 min)
        </Txt>
      </Pressable>
      {open && (
        <View style={{ marginTop: 8, gap: 6 }}>
          {BUILD_STEPS.map((step, i) => (
            <Txt key={i} s={12} color={c.ink}>
              {i + 1}. {step}
            </Txt>
          ))}
          <Txt s={11} color={c.mute} style={{ marginTop: 4 }}>
            URL
          </Txt>
          <Txt s={11} w="700" selectable style={mono}>
            {SYNC_URL}
          </Txt>
          <Txt s={11} color={c.mute}>
            apikey
          </Txt>
          <Txt s={11} w="700" selectable style={mono}>
            {SYNC_KEY}
          </Txt>
          <Txt s={11} color={c.mute} style={{ marginTop: 4 }}>
            Sharing it with friends? Add an Import Question on the Text step first, so your code isn't shared.
          </Txt>
        </View>
      )}
    </View>
  );
}
