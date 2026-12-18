# iPhone step sync — "CalorieSnap Steps" Apple Shortcut

iPhone users open CalorieSnap as a web app (https://caloriesnap-orpin.vercel.app), which cannot read Apple Health.
This Shortcut reads today's steps from Apple Health and sends them to CalorieSnap.

Requires `database/member5_step_sync.sql` to be run in Supabase.

## 1. Build the Shortcut (once, on one iPhone)

Open **Shortcuts → + (new shortcut)**, name it **CalorieSnap Steps**, and add these actions in order:

1. **Text** — leave the text empty for now (this will hold the sync code).
2. **Find Health Samples**
   - *Type*: **Steps**
   - Add filter: **Start Date** **is today**
   - *Group By*: **Day** (avoids double counting iPhone + Apple Watch)
3. **Calculate Statistics** → **Sum** of *Health Samples*
4. **Round Number** → *Statistics*, **Normal**
5. **Get Contents of URL**
   - URL: `https://muwicchqaayarwrsjhrp.supabase.co/rest/v1/rpc/sync_steps`
   - Method: **POST**
   - Headers:
     - `apikey` = `sb_publishable_n1ZwdrtpHh-VyvwBbfKYxQ_w3G0l77Q`
     - `Content-Type` = `application/json`
   - Request Body: **JSON**
     - `p_code` (Text) = the **Text** variable from step 1
     - `p_steps` (Number) = **Rounded Number** from step 4
6. **Get Dictionary Value** → key `steps` from *Contents of URL*
7. **Show Notification** → `✅ Synced [Dictionary Value] steps to CalorieSnap`

The `apikey` above is Supabase's public (publishable) key, the same one the web app already uses.

## 2. Share it with the team

1. Shortcut → **⋯ (details) → Setup → Import Questions → + → Text** (step 1)
   Question: **"Paste your CalorieSnap sync code (Profile → iPhone step sync)"**, and clear any default value.
2. **Share → Copy iCloud Link**.
3. Paste the link into `IOS_SHORTCUT_URL` in `Frontend/src/services/stepSyncService.ts`
   so the Profile card shows a **Get Shortcut** button.

## 3. Each iPhone user (≈3 minutes)

1. Open CalorieSnap → **Profile → iPhone step sync → Copy code**.
2. Open the iCloud Shortcut link → **Add Shortcut** → paste the code when asked.
3. Run **CalorieSnap Steps** once → allow access to **Health → Steps**.
4. Check: notification "✅ Synced … steps", and the Steps card / "Hit 8,000 steps" mission in CalorieSnap update after a refresh.

### Optional: run automatically

**Shortcuts → Automation → + → Time of Day** (e.g. 12:00, 18:00, 21:00) → **Daily** →
**Run Immediately** → choose **CalorieSnap Steps**. Repeat for more times of day.

## Notes

- The code can only **raise** today's step count for its owner (Malaysia date). It cannot read or change anything else.
- If a code leaks, press **Reset** on the Profile card and paste the new code into the Shortcut (Shortcut → ⋯ → edit the Text action).
- Android users don't need this: the Android app reads Health Connect directly.
