import React, { useRef, useState } from 'react';
import { View, Pressable, TextInput, ScrollView, Switch } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { useProfileStats } from '../hooks/useProfileStats';
import { ExportCardModal } from '../components/ExportCardModal';
import { TargetsModal } from '../components/TargetsModal';
import { useProfileViewer } from '../components/ProfileViewer';
import {
  collectPilotEvaluationMetrics,
  formatPilotMetricsCsv,
  triggerFileDownload,
  type PilotEvaluationMetrics,
} from '../services/pilotEvaluationService';
import {
  Screen,
  Row,
  Txt,
  Card,
  Avatar,
  Pill,
  IconBox,
  Btn,
  SectionHead,
  Icon,
  c,
  ModalOverlay,
} from '../ui';
import StreakCard from '@/components/StreakCard';
import StepSyncCard from '@/components/StepSyncCard';
import { HealthAppsSheet, healthAppsSummary } from '@/components/HealthAppsSheet';
import { streakText } from '../utils/streakText';

interface ProfileScreenProps {
  onNavigate: (screen: string) => void;
  onLogOut?: () => void;
}

export default function ProfileScreen({ onNavigate, onLogOut }: ProfileScreenProps) {
  const { openConnections, openProfile } = useProfileViewer();
  const {
    userId,
    userName,
    userHandle,
    userBio,
    userEmail,
    streakDays,
    snapPoints,
    followersCount,
    followingCount,
    currentWeight,
    targetWeight,
    weightHistory,
    bmi,
    calorieGoal,
    proteinGoal,
    carbsGoal,
    fatGoal,
    consumedKcal,
    burnedKcal,
    proteinGrams,
    carbsGrams,
    fatsGrams,
    waterMl,
    stepsCount,
    workoutMins,
    todayMeals,
    updateProfile,
    isCustomTarget,
    signOut,
    changePassword,
    deleteAccount,
    preferences,
    updatePreferences,
    avatarUrl,
    uploadAvatar,
    showToast,
  } = useApp();

  const live = useProfileStats();
  const shownStreak = live?.streakDays ?? streakDays;
  const shownPoints = live?.snapPoints ?? snapPoints;
  // Modals state
  const [isEditing, setIsEditing] = useState(false);
  const [showTargetsModal, setShowTargetsModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [showExportModal, setShowExportModal] = useState(false);
  const [showExportCardModal, setShowExportCardModal] = useState(false);
  const [showHealthApps, setShowHealthApps] = useState(false);
  const [isExportingPilot, setIsExportingPilot] = useState(false);
  const [pilotMetrics, setPilotMetrics] = useState<PilotEvaluationMetrics | null>(null);

  const handleOpenExportModal = async () => {
    setShowExportModal(true);
    setIsExportingPilot(true);
    try {
      const data = await collectPilotEvaluationMetrics({
        userId,
        userName,
        userHandle,
        streakDays: shownStreak,
        snapPoints: shownPoints,
        currentWeight,
        targetWeight,
        bmi,
        calorieGoal,
        proteinGoal,
        carbsGoal,
        fatGoal,
        consumedKcal,
        burnedKcal,
        proteinGrams,
        carbsGrams,
        fatsGrams,
        waterMl,
        stepsCount,
        workoutMins,
        todayMeals,
        weightHistory,
      });
      setPilotMetrics(data);
    } finally {
      setIsExportingPilot(false);
    }
  };

  const handleDownloadPilot = (format: 'csv' | 'json') => {
    if (!pilotMetrics) return;
    const dateSlug = pilotMetrics.exportedAt.slice(0, 10);
    if (format === 'csv') {
      const csv = formatPilotMetricsCsv(pilotMetrics);
      triggerFileDownload(`caloriesnap-pilot-metrics-${dateSlug}.csv`, csv, 'text/csv;charset=utf-8;');
      showToast('Pilot evaluation metrics exported (CSV)');
    } else {
      const json = JSON.stringify(pilotMetrics, null, 2);
      triggerFileDownload(`caloriesnap-pilot-metrics-${dateSlug}.json`, json, 'application/json');
      showToast('Pilot evaluation metrics exported (JSON)');
    }
  };

  // Edit Profile Form State - filled with the current values when the form opens
  const [editName, setEditName] = useState('');
  const [editHandle, setEditHandle] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editCurrentWeight, setEditCurrentWeight] = useState('');
  const [editTarget, setEditTarget] = useState('');

  // Settings Toggles
  // Settings are saved through AppContext (device + profiles.app_preferences)
  const isPrivateProfile = preferences.privateProfile;
  const autoShareMeals = preferences.autoShareMeals;
  const isMetric = preferences.units === 'metric';
  const [waterTarget, setWaterTarget] = useState(String(preferences.waterGoalMl));
  const [stepTarget, setStepTarget] = useState(String(preferences.stepGoal));
  const [goalError, setGoalError] = useState('');

  const saveDailyGoals = () => {
    const water = parseInt(waterTarget, 10);
    const steps = parseInt(stepTarget, 10);
    if (!Number.isFinite(water) || water < 500 || water > 6000) {
      setGoalError('Water goal must be between 500 and 6000 ml.');
      return;
    }
    if (!Number.isFinite(steps) || steps < 1000 || steps > 50000) {
      setGoalError('Step goal must be between 1,000 and 50,000 steps.');
      return;
    }
    setGoalError('');
    void updatePreferences({ waterGoalMl: water, stepGoal: steps });
    showToast('Daily goals saved');
  };

  // Profile photo upload
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingAvatar(true);
    const res = await uploadAvatar(file);
    setIsUploadingAvatar(false);
    showToast(res.success ? 'Profile photo updated' : res.error || 'Could not update photo');
  };

  // Change Password Form
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const openEditModal = () => {
    setEditName(userName);
    setEditHandle(userHandle);
    setEditBio(userBio);
    setEditCurrentWeight(currentWeight ? String(currentWeight) : '');
    setEditTarget(targetWeight ? String(targetWeight) : '');
    setIsEditing(true);
  };

  const handleSaveProfile = async () => {
    await updateProfile({
      name: editName.trim() ? editName.trim() : userName,
      username: editHandle.trim() ? (editHandle.trim().startsWith('@') ? editHandle.trim() : `@${editHandle.trim()}`) : userHandle,
      // An empty bio is allowed: clearing the box removes it.
      bio: editBio.trim(),
      currentWeight: parseFloat(editCurrentWeight) || currentWeight,
      targetWeight: parseFloat(editTarget) || targetWeight,
    });
    setIsEditing(false);
  };

  const handleCopyEmail = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(userEmail);
      showToast('Email copied to clipboard!');
    } else {
      showToast(userEmail);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    if (onLogOut) onLogOut();
    else onNavigate('landing');
  };

  const handleChangePassword = async () => {
    if (!oldPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8 || !/\d/.test(newPassword)) {
      setPasswordError('New password must be at least 8 characters and include a number.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    if (newPassword === oldPassword) {
      setPasswordError('New password must be different from your current one.');
      return;
    }
    setPasswordError('');
    setIsChangingPassword(true);
    const res = await changePassword(oldPassword, newPassword);
    setIsChangingPassword(false);
    if (!res.success) {
      setPasswordError(res.error || 'Could not update your password.');
      return;
    }
    showToast('Password updated');
    setShowPasswordModal(false);
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  return (
    <Screen
      tab="Profile"
      onSelectTab={onNavigate}
      hideTabBar={isEditing || showSettingsModal || showPasswordModal || showDeleteModal}
    >
      {/* Top Header */}
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
          <Txt s={12} color={c.mute}>Account & Health</Txt>
          <Txt s={26} w="800">Your Profile</Txt>
        </View>
        <Row style={{ gap: 8 }}>
          <IconBox
            size={40}
            label="settings"
            onPress={() => setShowSettingsModal(true)}
          />
        </Row>
      </Row>

      {/* Profile Overview Header Card */}
      <Card style={{ alignItems: 'center', paddingVertical: 22, marginBottom: 16 }}>
        <View style={{ position: 'relative' }}>
          <Avatar size={88} label={userName.charAt(0)} uri={avatarUrl} />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleAvatarFile}
            style={{ display: 'none' }}
          />
          <Pressable
            onPress={() => fileInputRef.current?.click()}
            disabled={isUploadingAvatar}
            accessibilityLabel="Change profile photo"
            style={{
              opacity: isUploadingAvatar ? 0.5 : 1,
              position: 'absolute',
              bottom: 0,
              right: 0,
              backgroundColor: c.ink,
              width: 34,
              height: 34,
              borderRadius: 17,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2,
              borderColor: '#fff',
            }}
          >
            <Icon name="camera" size={16} color="#fff" />
          </Pressable>
        </View>

        <Txt s={22} w="800" style={{ marginTop: 12 }}>{userName}</Txt>
        <Txt s={13} color={c.mute} style={{ marginTop: 2 }}>{userHandle}</Txt>
        
        {userBio.trim() ? (
          <Txt s={13} style={{ marginVertical: 8, textAlign: 'center', maxWidth: 300, lineHeight: 18 }} color="#4A5568">
            {userBio}
          </Txt>
        ) : (
          <View style={{ height: 8 }} />
        )}

        <Row style={{ gap: 8, marginTop: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Pill active bg={c.yellow} icon="flame" onPress={() => onNavigate('Rewards')}>
            {streakText(shownStreak, true)}
          </Pill>
          <Pill bg={c.blue} icon="gift" onPress={() => onNavigate('Rewards')}>
            {shownPoints.toLocaleString()} SnapPoints
          </Pill>
        </Row>

        {/* Social Network Counters */}
        <Row style={{ width: '100%', justifyContent: 'space-around', marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderColor: c.line }}>
          {([
            // Same three numbers as on other people's profiles; Posts opens your own grid.
            [live ? String(live.posts) : '–', live?.posts === 1 ? 'Post' : 'Posts', () => (userId ? openProfile(userId) : onNavigate('Social'))],
            [String(live?.followers ?? followersCount), 'Followers', () => (userId ? openConnections(userId, 'followers', userName) : onNavigate('Social'))],
            [String(live?.following ?? followingCount), 'Following', () => (userId ? openConnections(userId, 'following', userName) : onNavigate('Social'))],
          ] as [string, string, () => void][]).map(([n, l, open]) => (
            // SCRUM-79: Followers / Following open the list of people.
            <Pressable key={l} onPress={open} accessibilityRole="button" accessibilityLabel={`${n} ${l}`} style={{ alignItems: 'center', minWidth: 72, minHeight: 44, justifyContent: 'center', cursor: 'pointer' } as any}>
              <Txt s={18} w="800">{n}</Txt>
              <Txt s={11} color={c.mute}>{l}</Txt>
            </Pressable>
          ))}
        </Row>

        {/* Action Button */}
        <Row style={{ width: '100%', gap: 10, marginTop: 16 }}>
          <Btn bg={c.bg} onPress={openEditModal} style={{ flex: 1, height: 44 }}>
            <Row style={{ gap: 6, justifyContent: 'center' }}>
              <Icon name="edit" size={14} color={c.ink} />
              <Txt s={13} w="700">Edit Profile & Bio</Txt>
            </Row>
          </Btn>
        </Row>
      </Card>
      <StreakCard/>
      <div id="step-sync-card" style={{ scrollMarginTop: 16 }}>
        <StepSyncCard />
      </div>
      {/* Health & Body Metrics Card */}
      <Card style={{ marginBottom: 16 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <Txt s={16} w="800">Body stats & targets</Txt>
          <Pressable onPress={openEditModal} style={{ minHeight: 40, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center' }}>
            <Txt s={12} color={c.mute} w="600">Update ›</Txt>
          </Pressable>
        </Row>

        <Row style={{ justifyContent: 'space-around', paddingVertical: 6 }}>
          {[
            [isMetric ? `${currentWeight}` : `${Math.round(currentWeight * 2.20462 * 10) / 10}`, isMetric ? 'Current (kg)' : 'Current (lbs)'],
            [isMetric ? `${targetWeight}` : `${Math.round(targetWeight * 2.20462 * 10) / 10}`, isMetric ? 'Target (kg)' : 'Target (lbs)'],
            [`${bmi}`, 'BMI'],
          ].map(([n, l]) => (
            <View key={l} style={{ alignItems: 'center' }}>
              <Txt s={22} w="800">{n}</Txt>
              <Txt s={11} color={c.mute}>{l}</Txt>
            </View>
          ))}
        </Row>

        <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderColor: c.line }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 4 }}>
            <Txt s={12} color={c.mute}>Daily Calorie Target</Txt>
            <Txt s={14} w="800">{calorieGoal.toLocaleString()} kcal</Txt>
          </Row>
          
          <Row style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 4 }}>
            <Txt s={12} color={c.mute}>Macro Split (P / C / F)</Txt>
            <Txt s={13} w="700">{proteinGoal}g · {carbsGoal}g · {fatGoal}g</Txt>
          </Row>
        </View>
      </Card>

      {/* Gamification & Vouchers Card */}
      <Card bg={c.yellow} style={{ marginBottom: 16 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt s={12} color="#665200" w="700">Campus rewards</Txt>
            <Txt s={16} w="800">Little wins. Real treats.</Txt>
          </View>
          <IconBox size={32} label="wallet" onPress={() => onNavigate('Rewards')} />
        </Row>

        <Txt s={28} w="800" style={{ marginVertical: 8 }}>
          {shownPoints.toLocaleString()} <Txt s={16} w="600">SnapPoints</Txt>
        </Txt>

        <Card style={{ marginBottom: 12, padding: 12 }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt s={13} w="700">RM5 Off Salad Atelier</Txt>
              <Txt s={11} color={c.mute}>Campus outlet · 500 points</Txt>
            </View>
            <Pill bg={c.green}>Fresh</Pill>
          </Row>
        </Card>

        <Btn bg={c.card} onPress={() => onNavigate('Rewards')}>
          <Row style={{ gap: 6, justifyContent: 'center' }}>
            <Txt w="700">Explore Rewards Catalog</Txt>
            <Icon name="arrow" size={14} color={c.ink} />
          </Row>
        </Btn>
      </Card>

      {/* Main Settings Menu (RiceCal Inspired) */}
      <SectionHead title="Settings & Preferences" />
      <Card style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
        {[
          { label: 'Account & Security', icon: 'lock', desc: userEmail, action: () => setShowSettingsModal(true) },
          { label: 'Nutrition & Macro Targets', icon: 'target', desc: `${calorieGoal.toLocaleString()} kcal · ${proteinGoal}g P · ${isCustomTarget ? 'Custom' : 'Calculated'}`, action: () => setShowTargetsModal(true) },
          { label: 'Connected Health Apps', icon: 'smartphone', desc: healthAppsSummary(), action: () => setShowHealthApps(true) },
          { label: 'Privacy & Group Circles', icon: 'shield', desc: isPrivateProfile ? 'Private' : 'Public', action: () => setShowSettingsModal(true) },
          { label: 'Vouchers & My Wallet', icon: 'gift', desc: 'Active student discounts', action: () => onNavigate('Rewards') },
          { label: 'Export My Card to Other Apps', icon: 'share', desc: 'Share PNG progress card to WhatsApp, X, Telegram', action: () => setShowExportCardModal(true) },
          { label: 'Export Pilot Evaluation Metrics', icon: 'chart', desc: 'Download CSV or JSON report', action: handleOpenExportModal },
          { label: 'Log Out', icon: 'logout', desc: 'Sign out of this device', danger: true, action: handleSignOut },
        ].map((item, i) => (
          <Pressable
            key={item.label}
            onPress={item.action}
            style={({ pressed }: { pressed: boolean }) => [
              {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingVertical: 14,
                paddingHorizontal: 16,
                borderTopWidth: i ? 1 : 0,
                borderColor: '#eee',
                backgroundColor: pressed ? '#f8f8f8' : c.card,
                cursor: 'pointer' as any,
              },
            ]}
          >
            <Row style={{ alignItems: 'center', gap: 12, flex: 1, minWidth: 0, paddingRight: 8 }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: item.danger ? '#FEE2E2' : c.bg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Icon name={item.icon} size={18} color={item.danger ? '#DC2626' : c.ink} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt s={14} w={item.danger ? '700' : '600'} color={item.danger ? '#DC2626' : c.ink}>
                  {item.label}
                </Txt>
                <Txt s={11} color={c.mute}>{item.desc}</Txt>
              </View>
            </Row>
            <Icon name="chevronRight" size={16} color={c.mute} />
          </Pressable>
        ))}
      </Card>

      {/* SCRUM-73: Nutrition & Macro Targets editor */}
      {showTargetsModal && <TargetsModal onClose={() => setShowTargetsModal(false)} />}

      {/* Edit Profile & Bio Modal */}
      {isEditing && (
        <ModalOverlay visible>
          <View style={{ width: '100%', maxWidth: 440, maxHeight: '90vh', backgroundColor: c.card, borderRadius: 24, padding: 22, overflow: 'hidden' }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Txt s={18} w="800">Edit Profile</Txt>
              <Pressable onPress={() => setIsEditing(false)} style={{ padding: 4 }}>
                <Icon name="close" size={20} color={c.mute} />
              </Pressable>
            </Row>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 10 }}>
              <View style={{ gap: 4 }}>
                <Txt s={12} color={c.mute}>Full Name</Txt>
                <TextInput
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Your full name"
                  placeholderTextColor="#94A3B8"
                  style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 10, fontSize: 14, color: '#1E293B' }}
                />
              </View>

              <View style={{ gap: 4 }}>
                <Txt s={12} color={c.mute}>Username Handle</Txt>
                <TextInput
                  value={editHandle}
                  onChangeText={setEditHandle}
                  placeholder="@username"
                  placeholderTextColor="#94A3B8"
                  style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 10, fontSize: 14, color: '#1E293B' }}
                />
              </View>

              <View style={{ gap: 4 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Txt s={12} color={c.mute}>Bio</Txt>
                  <Txt s={11} color={c.mute}>{editBio.length}/140</Txt>
                </Row>
                <TextInput
                  value={editBio}
                  onChangeText={setEditBio}
                  maxLength={140}
                  multiline
                  numberOfLines={3}
                  placeholder="Tell your squad a little about you..."
                  placeholderTextColor="#94A3B8"
                  style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 10, fontSize: 14, minHeight: 64, color: '#1E293B' }}
                />
              </View>

              <Row style={{ gap: 10 }}>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Txt s={12} color={c.mute}>Current Weight (kg)</Txt>
                  <TextInput
                    value={editCurrentWeight}
                    onChangeText={setEditCurrentWeight}
                    inputMode="decimal"
                    placeholder="e.g. 60"
                    placeholderTextColor="#94A3B8"
                    style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 10, fontSize: 14, color: '#1E293B', minWidth: 0, width: '100%' }}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Txt s={12} color={c.mute}>Target Weight (kg)</Txt>
                  <TextInput
                    value={editTarget}
                    onChangeText={setEditTarget}
                    inputMode="decimal"
                    placeholder="e.g. 55"
                    placeholderTextColor="#94A3B8"
                    style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 10, fontSize: 14, color: '#1E293B', minWidth: 0, width: '100%' }}
                  />
                </View>
              </Row>

              <Pressable
                onPress={() => { setIsEditing(false); setShowTargetsModal(true); }}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 12, backgroundColor: c.bg, cursor: 'pointer' as any }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt s={13} w="700">Calorie & macro targets</Txt>
                  <Txt s={11} color={c.mute}>{calorieGoal} kcal · {proteinGoal}g P · {carbsGoal}g C · {fatGoal}g F</Txt>
                </View>
                <Icon name="chevronRight" size={16} color={c.mute} />
              </Pressable>

              <Btn bg={c.yellow} onPress={handleSaveProfile} style={{ marginTop: 12, height: 46 }}>
                Save changes
              </Btn>
            </ScrollView>
          </View>
        </ModalOverlay>
      )}

      {/* Comprehensive Settings Modal */}
      {showSettingsModal && (
        <ModalOverlay visible>
          <View style={{ width: '100%', maxWidth: 440, maxHeight: '90vh', backgroundColor: c.card, borderRadius: 24, padding: 22, overflow: 'hidden' }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Txt s={18} w="800">Account & Settings</Txt>
              <Pressable onPress={() => setShowSettingsModal(false)} style={{ padding: 4 }}>
                <Icon name="close" size={20} color={c.mute} />
              </Pressable>
            </Row>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingBottom: 10 }}>
              {/* Account info card */}
              <View style={{ backgroundColor: c.bg, borderRadius: 16, padding: 14 }}>
                <Txt s={12} color={c.mute} w="700">Signed in as</Txt>
                <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                  <Txt s={14} w="700">{userEmail}</Txt>
                  <Pressable onPress={handleCopyEmail} style={{ padding: 6, backgroundColor: '#fff', borderRadius: 8 }}>
                    <Icon name="copy" size={14} color={c.ink} />
                  </Pressable>
                </Row>
                <Txt s={11} color="#15803D" style={{ marginTop: 4 }}>● Active UTM Student Session</Txt>
              </View>

              {/* Password & Security */}
              <View style={{ gap: 8 }}>
                <Txt s={13} w="700">Security</Txt>
                <Pressable
                  onPress={() => { setPasswordError(''); setShowPasswordModal(true); }}
                  style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, backgroundColor: c.bg, borderRadius: 12 }}
                >
                  <Row style={{ gap: 8 }}>
                    <Icon name="lock" size={16} color={c.ink} />
                    <Txt s={13} w="600">Change Account Password</Txt>
                  </Row>
                  <Icon name="chevronRight" size={14} color={c.mute} />
                </Pressable>
              </View>

              {/* Preferences */}
              <View style={{ gap: 10 }}>
                <Txt s={13} w="700">Preferences</Txt>

                <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4, gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt s={13} w="600">Measurement Units</Txt>
                    <Txt s={11} color={c.mute}>{isMetric ? 'Metric (kg, cm)' : 'Imperial (lb, in)'}</Txt>
                  </View>
                  <Pressable
                    onPress={() => void updatePreferences({ units: isMetric ? 'imperial' : 'metric' })}
                    style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: c.yellow, flexShrink: 0 }}
                  >
                    <Txt s={12} w="700">{isMetric ? 'Metric' : 'Imperial'}</Txt>
                  </Pressable>
                </Row>

                <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4, gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt s={13} w="600">Private Profile</Txt>
                    <Txt s={11} color={c.mute}>Auto-shared meals go to your Circle only, not Discover</Txt>
                  </View>
                  <Switch
                    value={isPrivateProfile}
                    onValueChange={(v: boolean) => void updatePreferences({ privateProfile: v })}
                  />
                </Row>

                <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4, gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt s={13} w="600">Auto-Share Meals</Txt>
                    <Txt s={11} color={c.mute}>Share logged meal snaps with Circle</Txt>
                  </View>
                  <Switch
                    value={autoShareMeals}
                    onValueChange={(v: boolean) => void updatePreferences({ autoShareMeals: v })}
                  />
                </Row>

                <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4, gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt s={13} w="600">Meal &amp; Water Reminders</Txt>
                    <Txt s={11} color={c.mute}>Gentle alerts at 9 AM, 1 PM &amp; 7 PM + water intake</Txt>
                  </View>
                  <Switch
                    value={preferences.mealReminders !== false}
                    onValueChange={(v: boolean) => void updatePreferences({ mealReminders: v })}
                  />
                </Row>

                <Row style={{ gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <Txt s={12} color={c.mute}>Water goal (ml)</Txt>
                    <TextInput
                      value={waterTarget}
                      onChangeText={(t: string) => setWaterTarget(t.replace(/[^0-9]/g, ''))}
                      inputMode="numeric"
                      placeholder="2000"
                      placeholderTextColor="#94A3B8"
                      style={{ borderWidth: 1, borderColor: c.line, borderRadius: 10, padding: 8, fontSize: 13, color: '#1E293B', minWidth: 0, width: '100%' }}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <Txt s={12} color={c.mute}>Step goal</Txt>
                    <TextInput
                      value={stepTarget}
                      onChangeText={(t: string) => setStepTarget(t.replace(/[^0-9]/g, ''))}
                      inputMode="numeric"
                      placeholder="8000"
                      placeholderTextColor="#94A3B8"
                      style={{ borderWidth: 1, borderColor: c.line, borderRadius: 10, padding: 8, fontSize: 13, color: '#1E293B', minWidth: 0, width: '100%' }}
                    />
                  </View>
                </Row>
                {goalError ? <Txt s={11} color="#DC2626">{goalError}</Txt> : null}
                <Btn bg={c.bg} onPress={saveDailyGoals} style={{ height: 38 }}>
                  Save Daily Goals
                </Btn>
              </View>

              {/* Danger Zone */}
              <View style={{ gap: 8, paddingTop: 10, borderTopWidth: 1, borderColor: c.line }}>
                <Txt s={13} w="700" color="#DC2626">Account Actions</Txt>

                <Pressable
                  onPress={handleSignOut}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: '#FEE2E2', borderRadius: 12 }}
                >
                  <Icon name="logout" size={16} color="#DC2626" />
                  <Txt s={13} w="700" color="#DC2626">Log Out of CalorieSnap</Txt>
                </Pressable>

                <Pressable
                  onPress={() => setShowDeleteModal(true)}
                  style={{ padding: 8, alignItems: 'center' }}
                >
                  <Txt s={12} color={c.mute}>Delete Account & Data</Txt>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </ModalOverlay>
      )}

      {/* Change Password Modal */}
      {showPasswordModal && (
        <ModalOverlay visible>
          <View style={{ width: '100%', maxWidth: 400, backgroundColor: c.card, borderRadius: 24, padding: 22, gap: 14 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Txt s={18} w="800">Change Password</Txt>
              <Pressable onPress={() => setShowPasswordModal(false)}>
                <Icon name="close" size={20} color={c.mute} />
              </Pressable>
            </Row>

            <View style={{ gap: 4 }}>
              <Txt s={12} color={c.mute}>Current Password</Txt>
              <TextInput
                secureTextEntry
                value={oldPassword}
                onChangeText={setOldPassword}
                placeholder="••••••••"
                placeholderTextColor="#94A3B8"
                style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 10, fontSize: 14, color: '#1E293B' }}
              />
            </View>

            <View style={{ gap: 4 }}>
              <Txt s={12} color={c.mute}>New Password (min 8 chars)</Txt>
              <TextInput
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="••••••••"
                placeholderTextColor="#94A3B8"
                style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 10, fontSize: 14, color: '#1E293B' }}
              />
            </View>

            <View style={{ gap: 4 }}>
              <Txt s={12} color={c.mute}>Confirm New Password</Txt>
              <TextInput
                secureTextEntry
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="••••••••"
                placeholderTextColor="#94A3B8"
                style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 10, fontSize: 14, color: '#1E293B' }}
              />
            </View>

            {passwordError ? <Txt s={12} color="#DC2626">{passwordError}</Txt> : null}

            <Btn bg={c.yellow} onPress={handleChangePassword} disabled={isChangingPassword} style={{ marginTop: 8 }}>
              {isChangingPassword ? 'Updating...' : 'Update Password'}
            </Btn>
          </View>
        </ModalOverlay>
      )}

      {/* Delete Account Modal (RiceCal standard) */}
      {showDeleteModal && (
        <ModalOverlay visible>
          <View style={{ width: '100%', maxWidth: 400, backgroundColor: c.card, borderRadius: 24, padding: 22, gap: 14 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Txt s={18} w="800" color="#DC2626">Delete Account</Txt>
              <Pressable onPress={() => setShowDeleteModal(false)}>
                <Icon name="close" size={20} color={c.mute} />
              </Pressable>
            </Row>

            <Txt s={13} color="#4A5568" style={{ lineHeight: 18 }}>
              This action cannot be undone. All your meal history, SnapPoints, streaks, and personal health metrics will be permanently erased.
            </Txt>

            <View style={{ gap: 4 }}>
              <Txt s={12} color={c.mute}>Type <Txt w="700">delete</Txt> to confirm:</Txt>
              <TextInput
                value={deleteConfirmText}
                onChangeText={setDeleteConfirmText}
                placeholder="delete"
                placeholderTextColor="#94A3B8"
                style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 10, fontSize: 14, color: '#1E293B' }}
              />
            </View>

            <Btn
              bg="#DC2626"
              disabled={isDeleting || deleteConfirmText.trim().toLowerCase() !== 'delete'}
              onPress={async () => {
                setDeleteError('');
                setIsDeleting(true);
                const res = await deleteAccount();
                setIsDeleting(false);
                if (!res.success) {
                  setDeleteError(res.error || 'Your account could not be deleted.');
                  return;
                }
                setShowDeleteModal(false);
                setShowSettingsModal(false);
                showToast('Your account and data have been deleted.');
                if (onLogOut) onLogOut();
              }}
            >
              <Txt w="700" color="#fff">{isDeleting ? 'Deleting...' : 'Permanently Delete Account'}</Txt>
            </Btn>
            {deleteError ? <Txt s={12} color="#DC2626">{deleteError}</Txt> : null}
          </View>
        </ModalOverlay>
      )}

      {/* Export Pilot Evaluation Metrics Modal */}
      {showExportModal && (
        <ModalOverlay visible>
          <View style={{ width: '100%', maxWidth: 420, backgroundColor: c.card, borderRadius: 24, padding: 22, gap: 14 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Txt s={18} w="800">Export Pilot Evaluation Metrics</Txt>
              <Pressable onPress={() => setShowExportModal(false)}>
                <Icon name="close" size={20} color={c.mute} />
              </Pressable>
            </Row>

            {isExportingPilot || !pilotMetrics ? (
              <Txt s={13} color={c.mute}>Collecting evaluation metrics…</Txt>
            ) : (
              <>
                <View style={{ backgroundColor: c.bg, borderRadius: 14, padding: 12, gap: 6 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt s={12} color={c.mute}>Participant</Txt>
                    <Txt s={12} w="700">{pilotMetrics.participant.name}</Txt>
                  </Row>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt s={12} color={c.mute}>Streak / SnapPoints</Txt>
                    <Txt s={12} w="700">{pilotMetrics.participant.streakDays}d · {pilotMetrics.participant.snapPoints} pts</Txt>
                  </Row>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt s={12} color={c.mute}>Today Adherence</Txt>
                    <Txt s={12} w="700">{pilotMetrics.todaySummary.consumedKcal} / {pilotMetrics.dailyTargets.calorieGoalKcal} kcal ({pilotMetrics.todaySummary.calorieAdherencePct}%)</Txt>
                  </Row>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt s={12} color={c.mute}>Total Meals / Days / Weights</Txt>
                    <Txt s={12} w="700">
                      {pilotMetrics.historicalEngagement.totalMealsLogged} meals · {pilotMetrics.historicalEngagement.totalDaysTracked} days · {pilotMetrics.historicalEngagement.totalWeightEntries} weights
                    </Txt>
                  </Row>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt s={12} color={c.mute}>Social Engagement</Txt>
                    <Txt s={12} w="700">
                      {pilotMetrics.historicalEngagement.totalSocialPosts} posts · {pilotMetrics.historicalEngagement.totalSocialLikes} likes · {pilotMetrics.historicalEngagement.totalSocialComments} comments
                    </Txt>
                  </Row>
                </View>

                <Row style={{ gap: 10 }}>
                  <Btn bg={c.yellow} onPress={() => handleDownloadPilot('csv')} style={{ flex: 1 }}>
                    <Txt s={13} w="800">Download CSV</Txt>
                  </Btn>
                  <Btn bg={c.blue} onPress={() => handleDownloadPilot('json')} style={{ flex: 1 }}>
                    <Txt s={13} w="800">Download JSON</Txt>
                  </Btn>
                </Row>
              </>
            )}
          </View>
        </ModalOverlay>
      )}
      <ExportCardModal visible={showExportCardModal} onClose={() => setShowExportCardModal(false)} />
      <HealthAppsSheet
        visible={showHealthApps}
        onClose={() => setShowHealthApps(false)}
        onOpenIphoneSetup={() =>
          window.setTimeout(
            () => document.getElementById('step-sync-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
            50,
          )
        }
      />
    </Screen>
  );
}
