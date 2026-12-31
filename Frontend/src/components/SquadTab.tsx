import React, { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { View, TextInput, Pressable } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { useSquad } from '../hooks/useSquad';
import { CHEER_EMOJIS, slotPhoto, type BoardMember, type CheerCount, type CheerEmoji, type MealSlot, type SquadRole } from '../services/squadService';
import { ProfileLink } from './ProfileViewer';
import { Title, Row, Txt, Avatar, Ring, IconBox, Pill, Card, Btn, c, Icon } from '../ui';
import { streakText } from '../utils/streakText';

// Member 5 · Roomie Diet Squad (Social → Groups tab).
// Signed in: real squads from Supabase. Signed out: the original demo board.
// SCRUM-81: one clean squad header (members, streak, invite), simpler member cards,
// and the squad settings (invite code, members, join or start, leave) in one sheet.

const SLOTS: MealSlot[] = ['Breakfast', 'Lunch', 'Dinner'];

const todayLabel = () =>
  new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

const displayName = (m: BoardMember) => (m.is_me ? 'You' : m.full_name ?? m.username ?? 'Member');

const hasSlot = (m: BoardMember, slot: MealSlot) =>
  slot === 'Breakfast' ? m.has_breakfast : slot === 'Lunch' ? m.has_lunch : m.has_dinner;

const hasLogged = (m: BoardMember) => m.has_breakfast || m.has_lunch || m.has_dinner || (m.snack_count ?? 0) > 0;

const inputStyle = {
  flex: 1,
  borderWidth: 1,
  borderColor: c.line,
  borderRadius: 14,
  paddingHorizontal: 12,
  paddingVertical: 10,
  backgroundColor: c.card,
  fontSize: 14,
  color: c.ink,
} as const;

const TILE_HEIGHT = 80;

// Some saved photo links (e.g. expired Google photos) no longer load; show the initial instead.
function MemberAvatar({ size, uri, label }: { size: number; uri?: string | null; label: string }) {
  const [failed, setFailed] = useState(false);
  if (!uri || failed) return <Avatar size={size} label={label} />;
  return (
    <>
      <Avatar size={size} uri={uri} label={label} />
      <img src={uri} alt="" onError={() => setFailed(true)} style={{ display: 'none' }} />
    </>
  );
}

export default function SquadTab({ header }: { header?: ReactNode }) {
  const { showToast } = useApp();
  const squad = useSquad();
  // The board opens on a preview (you first, then two more) so the rest of the page stays in reach.
  const [showAll, setShowAll] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const notify = (res: { success: boolean; message: string }) => showToast(res.message);

  if (!squad.isLive) return <DemoSquad loading={squad.loading} header={header} />;

  const active = squad.activeSquad;
  const board = [...squad.board].sort((a, b) => Number(b.is_me) - Number(a.is_me));

  return (
    <>
      <Title
        title="Your little circle."
        sub="Show up for yourself. Cheer for each other."
        right={<IconBox label="settings" onPress={() => setShowSettings(true)} />}
      />
      {header}

      {squad.error ? (
        <Card bg={c.red} style={{ marginBottom: 16 }}>
          <Txt w="700">Couldn't load your squad</Txt>
          <Txt s={12} color={c.mute} style={{ marginVertical: 6 }}>{squad.error}</Txt>
          <Pill onPress={() => void squad.reload()}>Try again</Pill>
        </Card>
      ) : null}

      {squad.loading && squad.squads.length === 0 ? (
        <Txt color={c.mute}>Loading your squad…</Txt>
      ) : active ? (
        <>
          {squad.squads.length > 1 ? (
            <div role="tablist" aria-label="Your squads" style={chipRow}>
              {squad.squads.map((s) => (
                <div key={s.id} style={{ flexShrink: 0 }}>
                  <Pill active={s.id === active.id} icon="users" onPress={() => squad.selectSquad(s.id)}>
                    {s.name}
                  </Pill>
                </div>
              ))}
            </div>
          ) : null}

          <SquadHero
            name={active.name}
            members={board}
            memberCount={active.member_count}
            totalStreak={active.total_streak}
            inviteCode={active.invite_code}
            onToast={showToast}
          />

          <BoardHeading logged={board.filter(hasLogged).length} total={board.length} />

          {previewRows(board, showAll).map((m) => (
            <BoardRow
              key={m.user_id}
              member={m}
              cheers={squad.cheers.filter((ch) => ch.target_user_id === m.user_id)}
              isAdmin={squad.roles[m.user_id] === 'admin'}
              onNudge={async (slot) => notify(await squad.nudge(m, slot))}
              onCheer={async (slot, emoji) => notify(await squad.cheer(m, slot, emoji))}
            />
          ))}
          <SeeAllToggle total={board.length} showAll={showAll} onToggle={() => setShowAll((v) => !v)} />

          {board.length === 1 ? (
            <InviteNudge code={active.invite_code} onToast={showToast} />
          ) : (
            <Txt s={11} color={c.mute} style={{ textAlign: 'center', marginTop: 4, lineHeight: 16 }}>
              Tap a logged meal to cheer, or an empty one to nudge.{'\n'}Private meals show a check, not the photo.
            </Txt>
          )}

          {showSettings ? (
            <SquadSettingsSheet
              name={active.name}
              inviteCode={active.invite_code}
              isAdmin={active.my_role === 'admin'}
              memberCount={active.member_count}
              members={board}
              roles={squad.roles}
              onToast={showToast}
              onClose={() => setShowSettings(false)}
              onRemove={async (m) => notify(await squad.remove(m))}
              onCreate={async (n) => {
                notify(await squad.create(n));
                setShowSettings(false);
              }}
              onJoin={async (code) => {
                notify(await squad.join(code));
                setShowSettings(false);
              }}
              onLeave={async () => {
                setShowSettings(false);
                notify(await squad.leave());
              }}
            />
          ) : null}
        </>
      ) : (
        <NoSquad onCreate={async (n) => notify(await squad.create(n))} onJoin={async (code) => notify(await squad.join(code))} />
      )}
    </>
  );
}

const chipRow: React.CSSProperties = {
  display: 'flex',
  overflowX: 'auto',
  scrollbarWidth: 'none',
  marginBottom: 12,
  paddingBottom: 2,
};

// ---------------------------------------------------------------------------
// Squad header: name, who is in it, the shared streak and the invite button.
// ---------------------------------------------------------------------------

async function shareInvite(name: string, code: string, onToast: (msg: string) => void) {
  const text = `Join my squad "${name}" on CalorieSnap. Invite code: ${code}`;
  const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> };
  if (nav.share) {
    try {
      await nav.share({ title: 'Join my squad', text });
      return;
    } catch (err) {
      // Closing the share menu is not an error worth a toast.
      if ((err as { name?: string })?.name === 'AbortError') return;
    }
  }
  await copyCode(code, onToast);
}

async function copyCode(code: string, onToast: (msg: string) => void) {
  try {
    await navigator.clipboard.writeText(code);
    onToast(`Invite code copied: ${code}`);
  } catch {
    onToast(`Invite code: ${code}`);
  }
}

function AvatarStack({ members, total, demo }: { members: BoardMember[]; total: number; demo?: boolean }) {
  const shown = members.slice(0, 5);
  const extra = Math.max(0, total - shown.length);
  return (
    <Row style={{ alignItems: 'center' }}>
      {shown.map((m, i) => (
        <View key={m.user_id} style={{ marginLeft: i === 0 ? 0 : -10, borderRadius: 20, borderWidth: 2, borderColor: c.card, zIndex: 10 - i }}>
          <ProfileLink userId={demo || m.is_me ? null : m.user_id} name={m.full_name ?? m.username ?? 'Member'}>
            <MemberAvatar size={34} uri={m.avatar_url} label={displayName(m).charAt(0)} />
          </ProfileLink>
        </View>
      ))}
      {extra > 0 ? (
        <View style={{ marginLeft: -10, width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: c.card, backgroundColor: c.block, alignItems: 'center', justifyContent: 'center' }}>
          <Txt s={11} w="700">+{extra}</Txt>
        </View>
      ) : null}
    </Row>
  );
}

function Stat({ icon, value, label }: { icon: string; value: string; label: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 10 }}>
      <Row style={{ alignItems: 'center', gap: 5 }}>
        <Icon name={icon} size={14} color={c.dark} />
        <Txt s={17} w="800">{value}</Txt>
      </Row>
      <Txt s={11} color={c.mute} style={{ marginTop: 2 }}>{label}</Txt>
    </View>
  );
}

function SquadHero({
  name,
  members,
  memberCount,
  totalStreak,
  inviteCode,
  onToast,
  demo,
}: {
  name: string;
  members: BoardMember[];
  memberCount: number;
  totalStreak: number;
  inviteCode: string;
  onToast: (message: string) => void;
  demo?: boolean;
}) {
  const logged = members.filter(hasLogged).length;
  return (
    <Card style={{ marginBottom: 20, padding: 16 }}>
      <Txt s={20} w="800" numberOfLines={2}>{name}</Txt>
      <Row style={{ alignItems: 'center', gap: 10, marginTop: 8 }}>
        <AvatarStack members={members} total={memberCount} demo={demo} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt s={12} w="700">{memberCount} {memberCount === 1 ? 'member' : 'members'}</Txt>
          <Row style={{ alignItems: 'center', gap: 4 }}>
            <Icon name="lock" size={11} color={c.mute} />
            <Txt s={11} color={c.mute}>Private squad</Txt>
          </Row>
        </View>
      </Row>

      <Row style={{ gap: 8, marginTop: 14 }}>
        <Stat icon="flame" value={String(totalStreak)} label="Streak-days together" />
        <Stat icon="check" value={members.length ? `${logged}/${members.length}` : '–'} label="Logged today" />
      </Row>

      <Row style={{ gap: 8, marginTop: 12, alignItems: 'center' }}>
        <Pressable
          onPress={() => void shareInvite(name, inviteCode, onToast)}
          accessibilityRole="button"
          style={{ flex: 1, height: 44, borderRadius: 999, backgroundColor: c.dark, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' } as any}
        >
          <Icon name="share" size={16} color="#fff" />
          <Txt w="700" color="#fff">Invite friends</Txt>
        </Pressable>
        <Pressable
          onPress={() => void copyCode(inviteCode, onToast)}
          accessibilityRole="button"
          accessibilityLabel={`Copy invite code ${inviteCode}`}
          style={{ height: 44, borderRadius: 999, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6, cursor: 'pointer' } as any}
        >
          <Txt s={12} w="700">{inviteCode}</Txt>
          <Icon name="copy" size={14} color={c.ink} />
        </Pressable>
      </Row>
    </Card>
  );
}

function BoardHeading({ logged, total }: { logged: number; total: number }) {
  const pct = total > 0 ? logged / total : 0;
  return (
    <View style={{ marginBottom: 12 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Txt s={18} w="800">Today's meals</Txt>
        <Txt s={12} color={c.mute}>{todayLabel()}</Txt>
      </Row>
      <Row style={{ alignItems: 'center', gap: 10, marginTop: 8 }}>
        <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.block, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(pct * 100)}%`, height: '100%', borderRadius: 3, backgroundColor: c.dark }} />
        </View>
        <Txt s={12} w="700">{logged} of {total} logged</Txt>
      </Row>
    </View>
  );
}

// ---------------------------------------------------------------------------
// One member: who, streak and goal on top; breakfast, lunch and dinner below.
// ---------------------------------------------------------------------------

function BoardRow({
  member,
  cheers,
  isAdmin,
  onNudge,
  onCheer,
  demo,
}: {
  member: BoardMember;
  cheers: CheerCount[];
  isAdmin: boolean;
  onNudge: (slot: MealSlot) => void;
  onCheer: (slot: MealSlot, emoji: CheerEmoji) => void;
  demo?: boolean;
}) {
  const pct = member.calorie_target > 0 ? Math.round((member.calories_today / member.calorie_target) * 100) : 0;
  const name = displayName(member);

  return (
    <Card style={{ marginBottom: 12, padding: 12 }}>
      <Row style={{ alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <ProfileLink
          userId={demo || member.is_me ? null : member.user_id}
          name={member.full_name ?? member.username ?? 'Member'}
          style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }}
        >
          <MemberAvatar size={38} uri={member.avatar_url} label={name.charAt(0)} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Row style={{ alignItems: 'center', gap: 6 }}>
              <Txt w="800" numberOfLines={1} style={{ flexShrink: 1 }}>{member.is_me ? 'You' : name}</Txt>
              {isAdmin ? (
                <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, backgroundColor: c.yellow }}>
                  <Txt s={11} w="700">Admin</Txt>
                </View>
              ) : null}
            </Row>
            <Row style={{ alignItems: 'center', gap: 3, marginTop: 1 }}>
              <Icon name="flame" size={11} color={member.streak_days > 0 ? '#E07A2E' : c.mute} />
              <Txt s={11} color={c.mute}>
                {streakText(member.streak_days, member.is_me)}
              </Txt>
            </Row>
          </View>
        </ProfileLink>
        <View style={{ alignItems: 'center' }}>
          <Ring size={38} label={`${pct}%`} progress={Math.min(pct, 100) / 100} trackColor={c.green} progressColor={c.dark} />
          <Txt s={11} color={c.mute} style={{ marginTop: 2 }}>of goal</Txt>
        </View>
      </Row>

      <Row style={{ gap: 6 }}>
        {SLOTS.map((slot) => {
          const logged = hasSlot(member, slot);
          const nudged = member.nudged_slots.includes(slot);
          return (
            <View key={slot} style={{ flex: 1, minWidth: 0 }}>
              <Txt s={11} color={c.mute} style={{ marginBottom: 4, textAlign: 'center' }}>{slot}</Txt>
              {logged ? (
                <LoggedSlot
                  isMe={member.is_me}
                  photo={slotPhoto(member, slot)}
                  cheers={cheers.filter((ch) => ch.meal_slot === slot)}
                  onCheer={(emoji) => onCheer(slot, emoji)}
                />
              ) : member.is_me ? (
                <View style={{ ...emptyTile, borderColor: c.line }}>
                  <Txt s={11} color={c.mute}>Not yet</Txt>
                </View>
              ) : (
                <Pressable
                  disabled={nudged}
                  onPress={() => onNudge(slot)}
                  accessibilityLabel={nudged ? `${name} nudged for ${slot}` : `Nudge ${name} about ${slot}`}
                  style={{
                    ...emptyTile,
                    borderColor: nudged ? c.dark : c.line,
                    backgroundColor: nudged ? c.green : 'transparent',
                    cursor: (nudged ? 'default' : 'pointer') as any,
                  }}
                >
                  <Icon name={nudged ? 'check' : 'bell'} size={14} color={nudged ? c.dark : c.mute} />
                  <Txt s={11} w="700" color={nudged ? c.dark : c.ink} style={{ marginTop: 3 }}>
                    {nudged ? 'Nudged' : 'Nudge'}
                  </Txt>
                </Pressable>
              )}
            </View>
          );
        })}
      </Row>

      <SnackLine count={member.snack_count ?? 0} photo={member.snack_photo ?? null} />
    </Card>
  );
}

const emptyTile = {
  height: TILE_HEIGHT,
  alignSelf: 'stretch',
  borderRadius: 12,
  borderWidth: 1.5,
  borderStyle: 'dashed',
  alignItems: 'center',
  justifyContent: 'center',
} as const;

function InviteNudge({ code, onToast }: { code: string; onToast: (msg: string) => void }) {
  return (
    <Card bg={c.yellow} style={{ marginTop: 4, padding: 14 }}>
      <Txt w="800">It's just you so far</Txt>
      <Txt s={12} color={c.mute} style={{ marginTop: 2, marginBottom: 10 }}>
        Send your roommates the code {code}. They can join from Groups → settings.
      </Txt>
      <Pill icon="copy" bg={c.card} onPress={() => void copyCode(code, onToast)}>Copy invite code</Pill>
    </Card>
  );
}

function NoSquad({ onCreate, onJoin }: { onCreate: (name: string) => Promise<void>; onJoin: (code: string) => Promise<void> }) {
  return (
    <>
      <Card style={{ marginBottom: 12, padding: 18, alignItems: 'center' }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.green, alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
          <Icon name="users" size={26} color={c.dark} />
        </View>
        <Txt s={18} w="800">No squad yet</Txt>
        <Txt s={12} color={c.mute} style={{ marginTop: 4, textAlign: 'center' }}>
          Start one with your roommates, or join with an invite code. You'll see each other's meals for the day and can cheer or nudge.
        </Txt>
      </Card>
      <Card style={{ marginBottom: 12 }}>
        <JoinOrCreate onCreate={onCreate} onJoin={onJoin} />
      </Card>
    </>
  );
}

// ---------------------------------------------------------------------------
// Settings sheet: invite code, members (admins can remove), join or start, leave.
// ---------------------------------------------------------------------------

function SquadSettingsSheet({
  name,
  inviteCode,
  isAdmin,
  memberCount,
  members,
  roles,
  onToast,
  onClose,
  onRemove,
  onCreate,
  onJoin,
  onLeave,
}: {
  name: string;
  inviteCode: string;
  isAdmin: boolean;
  memberCount: number;
  members: BoardMember[];
  roles: Record<string, SquadRole>;
  onToast: (msg: string) => void;
  onClose: () => void;
  onRemove: (member: BoardMember) => Promise<void>;
  onCreate: (name: string) => Promise<void>;
  onJoin: (code: string) => Promise<void>;
  onLeave: () => Promise<void>;
}) {
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const leaveNote =
    memberCount <= 1
      ? "You're the last member, so the squad will be deleted."
      : isAdmin
        ? 'The member who joined earliest will become admin.'
        : 'You can rejoin later with the invite code.';

  return (
    <BottomSheet title={name} sub="Squad settings" onClose={onClose}>
      <SheetSection title="Invite code">
        <Row style={{ alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, height: 44, borderRadius: 12, backgroundColor: c.bg, justifyContent: 'center', paddingHorizontal: 12 }}>
            <Txt w="800" style={{ letterSpacing: 1 }}>{inviteCode}</Txt>
          </View>
          <Pill icon="copy" onPress={() => void copyCode(inviteCode, onToast)}>Copy</Pill>
        </Row>
      </SheetSection>

      <SheetSection title={`Members · ${members.length}`}>
        {members.map((m) => {
          const label = m.is_me ? 'You' : displayName(m);
          const canRemove = isAdmin && !m.is_me;
          return (
            <View key={m.user_id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: c.line }}>
              <Row style={{ alignItems: 'center', gap: 10 }}>
                <MemberAvatar size={32} uri={m.avatar_url} label={label.charAt(0)} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt w="700" numberOfLines={1}>{label}</Txt>
                  <Txt s={11} color={c.mute}>{roles[m.user_id] === 'admin' ? 'Admin' : 'Member'}</Txt>
                </View>
                {canRemove && confirmRemove !== m.user_id ? (
                  <Pressable onPress={() => setConfirmRemove(m.user_id)} style={{ padding: 6, cursor: 'pointer' } as any}>
                    <Txt s={12} w="700" color="#C0504A">Remove</Txt>
                  </Pressable>
                ) : null}
              </Row>
              {confirmRemove === m.user_id ? (
                <Row style={{ alignItems: 'center', gap: 8, marginTop: 8 }}>
                  <Txt s={12} style={{ flex: 1 }}>Remove {label.split(' ')[0]} from {name}?</Txt>
                  <Pill onPress={() => setConfirmRemove(null)}>Cancel</Pill>
                  <Pill
                    bg={c.red}
                    onPress={() => {
                      setConfirmRemove(null);
                      void onRemove(m);
                    }}
                  >
                    Remove
                  </Pill>
                </Row>
              ) : null}
            </View>
          );
        })}
      </SheetSection>

      <SheetSection title="Join or start another squad">
        <JoinOrCreate onCreate={onCreate} onJoin={onJoin} />
      </SheetSection>

      <View style={{ marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderColor: c.line }}>
        {confirmLeave ? (
          <View>
            <Txt w="800">Leave {name}?</Txt>
            <Txt s={12} color={c.mute} style={{ marginTop: 4, marginBottom: 10 }}>{leaveNote}</Txt>
            <Row style={{ gap: 8 }}>
              <Pill onPress={() => setConfirmLeave(false)}>Cancel</Pill>
              <Pill bg={c.red} onPress={() => void onLeave()}>Leave squad</Pill>
            </Row>
          </View>
        ) : (
          <Pressable onPress={() => setConfirmLeave(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, cursor: 'pointer' } as any}>
            <Icon name="logout" size={16} color="#C0504A" />
            <Txt w="700" color="#C0504A">Leave {name}</Txt>
          </Pressable>
        )}
      </View>
    </BottomSheet>
  );
}

function SheetSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginBottom: 18 }}>
      <Txt s={12} w="700" color={c.mute} style={{ marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>{title}</Txt>
      {children}
    </View>
  );
}

function BottomSheet({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: ReactNode }) {
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} style={{ position: 'fixed', inset: 0, zIndex: 9500 }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)' }} />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          maxWidth: 580,
          maxHeight: '85vh',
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
        <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt s={17} w="800" numberOfLines={1}>{title}</Txt>
            {sub ? <Txt s={12} color={c.mute}>{sub}</Txt> : null}
          </View>
          <Pressable onPress={onClose} accessibilityLabel="Close" style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' } as any}>
            <Icon name="close" size={18} color={c.ink} />
          </Pressable>
        </Row>
        <div style={{ overflowY: 'auto', overscrollBehavior: 'contain', display: 'flex', flexDirection: 'column' }}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}

// SCRUM-38: a logged meal slot. Squadmates tap it to send a reaction;
// the owner sees the reactions they received.
function LoggedSlot({
  isMe,
  photo,
  cheers,
  onCheer,
}: {
  isMe: boolean;
  /** Shared meal photo; null for private meals, which keep the plain check tile. */
  photo?: string | null;
  cheers: CheerCount[];
  onCheer: (emoji: CheerEmoji) => void;
}) {
  const [picking, setPicking] = useState(false);
  const myEmoji = cheers.find((ch) => ch.mine)?.emoji;
  const tile = {
    height: TILE_HEIGHT,
    alignSelf: 'stretch',
    backgroundColor: c.mint,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: myEmoji ? 1.5 : 0,
    borderColor: c.dark,
    overflow: 'hidden',
  } as const;

  const summary = cheers.length ? (
    <Row
      style={[
        { flexWrap: 'wrap', justifyContent: 'center', marginTop: 2 },
        photo ? { marginTop: 0, paddingHorizontal: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.92)' } : null,
      ]}
    >
      {cheers.map((ch) => (
        <Txt key={ch.emoji} s={11}>
          {ch.emoji}
          {ch.cheer_count > 1 ? ch.cheer_count : ''}{' '}
        </Txt>
      ))}
    </Row>
  ) : null;

  // Shared photo: the meal fills the tile, a small check stays in the corner,
  // reactions (or "+ Cheer") sit on a white chip at the bottom.
  const photoLayer = photo ? (
    <>
      <img
        src={photo}
        alt="Shared meal photo"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
      />
      <View
        style={{
          position: 'absolute',
          top: 5,
          right: 5,
          width: 20,
          height: 20,
          borderRadius: 10,
          backgroundColor: c.mint,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="check" size={12} color={c.dark} />
      </View>
    </>
  ) : null;
  const photoTile = photo ? { ...tile, justifyContent: 'flex-end' as const, paddingBottom: 5 } : tile;

  // My own slot: just show what I received.
  if (isMe) {
    return (
      <View style={photoTile}>
        {photoLayer ?? <Icon name="check" size={20} color={c.dark} />}
        {summary}
      </View>
    );
  }

  // Picking an emoji: 2 × 2 grid inside the tile.
  if (picking) {
    return (
      <View style={{ ...tile, backgroundColor: '#fff', borderWidth: 1.5, borderColor: c.dark, padding: 4 }}>
        <Row style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
          {CHEER_EMOJIS.map((emoji) => (
            <Pressable
              key={emoji}
              onPress={() => {
                setPicking(false);
                onCheer(emoji);
              }}
              style={{
                width: 28,
                height: 28,
                margin: 1,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: emoji === myEmoji ? c.yellow : 'transparent',
                cursor: 'pointer' as any,
              }}
            >
              <Txt s={15}>{emoji}</Txt>
            </Pressable>
          ))}
        </Row>
      </View>
    );
  }

  return (
    <Pressable
      onPress={() => setPicking(true)}
      accessibilityLabel={photo ? 'Shared meal photo. Tap to cheer' : 'Logged. Tap to cheer'}
      style={{ ...photoTile, cursor: 'pointer' as any }}
    >
      {photoLayer ?? <Icon name="check" size={20} color={c.dark} />}
      {summary ??
        (photo ? (
          <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.92)' }}>
            <Txt s={11} color={c.dark} w="700">+ Cheer</Txt>
          </View>
        ) : (
          <Txt s={11} color={c.dark} w="700">+ Cheer</Txt>
        ))}
    </Pressable>
  );
}

// Snacks are not a slot (nobody should be nudged to snack); a quiet line under the
// three main meals shows how many were logged, with a thumbnail when one was shared.
const PREVIEW_ROWS = 3;

function previewRows<T>(rows: T[], showAll: boolean): T[] {
  return showAll ? rows : rows.slice(0, PREVIEW_ROWS);
}


function SeeAllToggle({ total, showAll, onToggle }: { total: number; showAll: boolean; onToggle: () => void }) {
  if (total <= PREVIEW_ROWS) return null;
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded: showAll }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        minHeight: 44,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: c.line,
        backgroundColor: c.card,
        marginBottom: 12,
      }}
    >
      <Txt s={13} w="700">{showAll ? 'Show less' : `See all ${total} members`}</Txt>
      <View style={{ transform: [{ rotate: showAll ? '-90deg' : '90deg' }] }}>
        <Icon name="arrow" size={14} color={c.ink} />
      </View>
    </Pressable>
  );
}

function SnackLine({ count, photo }: { count: number; photo: string | null }) {
  if (count <= 0) return null;
  return (
    <Row
      style={{
        alignItems: 'center',
        gap: 8,
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderColor: c.line,
      }}
    >
      {photo ? (
        <View style={{ width: 28, height: 28, borderRadius: 8, overflow: 'hidden', backgroundColor: c.block }}>
          <img src={photo} alt="Shared snack photo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </View>
      ) : (
        <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: '#FFF7D6', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="sparkles" size={14} color={c.ink} />
        </View>
      )}
      <Txt s={12} color={c.mute}>
        <Txt s={12} w="800" color={c.ink}>{count} {count === 1 ? 'snack' : 'snacks'}</Txt> logged today
      </Txt>
    </Row>
  );
}

function JoinOrCreate({
  onCreate,
  onJoin,
}: {
  onCreate: (name: string) => Promise<void>;
  onJoin: (code: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');

  return (
    <View>
      <Txt w="700" style={{ marginBottom: 8 }}>Join with an invite code</Txt>
      <Row style={{ gap: 8, marginBottom: 16 }}>
        <TextInput value={code} onChangeText={setCode} placeholder="SQUAD-XXXXXX" placeholderTextColor="#94A3B8" autoCapitalize="characters" style={inputStyle as any} />
        <Btn
          onPress={async () => {
            if (!code.trim()) return;
            await onJoin(code);
            setCode('');
          }}
        >
          Join
        </Btn>
      </Row>

      <Txt w="700" style={{ marginBottom: 8 }}>Or start a new squad</Txt>
      <Row style={{ gap: 8 }}>
        <TextInput value={name} onChangeText={setName} placeholder="Roomie Diet Squad" placeholderTextColor="#94A3B8" maxLength={40} style={inputStyle as any} />
        <Btn
          bg={c.green}
          onPress={async () => {
            if (!name.trim()) return;
            await onCreate(name);
            setName('');
          }}
        >
          Create
        </Btn>
      </Row>
    </View>
  );
}

// Demo board: which meals were "shared" (photo) and how many snacks, keyed by first name.
// Slots without a photo here are treated as private and keep the plain check tile.
const DEMO_PHOTOS: Record<string, { photos: (string | null)[]; snacks: number; snackPhoto?: string }> = {
  Marcus: { photos: ['/images/foods/nasi-goreng.jpg', '/images/foods/laksa.jpg', null], snacks: 1, snackPhoto: '/images/foods/curry-puff.jpg' },
  Sarah: { photos: ['/images/foods/boiled-eggs.jpg', null, null], snacks: 0 },
  Amirul: { photos: [null, '/images/foods/mee-goreng.jpg', null], snacks: 2 },
  Chloe: { photos: [null, null, null], snacks: 0 },
};


// Signed out: the demo members, turned into board rows so they use the same cards.
function DemoSquad({ loading, header }: { loading: boolean; header?: ReactNode }) {
  const { groupMembers, nudgeMember, showToast } = useApp();
  const [showAll, setShowAll] = useState(false);

  const board: BoardMember[] = groupMembers.map((m) => {
    const first = m.name.split(' ')[0];
    const demo = DEMO_PHOTOS[first];
    const logged = (i: number) => i < m.slots;
    return {
      user_id: m.name,
      full_name: m.name,
      username: null,
      avatar_url: null,
      is_me: false,
      streak_days: parseInt(m.streak, 10) || 0,
      calories_today: parseInt(m.pct, 10) || 0,
      calorie_target: 100,
      has_breakfast: logged(0),
      has_lunch: logged(1),
      has_dinner: logged(2),
      nudged_slots: m.nudged ? SLOTS.filter((_, i) => !logged(i)) : [],
      breakfast_photo: logged(0) ? demo?.photos[0] ?? null : null,
      lunch_photo: logged(1) ? demo?.photos[1] ?? null : null,
      dinner_photo: logged(2) ? demo?.photos[2] ?? null : null,
      snack_count: demo?.snacks ?? 0,
      snack_photo: demo?.snackPhoto ?? null,
    };
  });

  return (
    <>
      <Title
        title="Your little circle."
        sub="Show up for yourself. Cheer for each other."
        right={<IconBox label="settings" onPress={() => showToast('Sign in to manage your squad')} />}
      />
      {header}
      {!loading ? (
        <Txt s={12} color={c.mute} style={{ marginBottom: 12 }}>
          Showing demo data. Sign in to see your own squad.
        </Txt>
      ) : null}

      <SquadHero
        name="Roomie Diet Squad"
        members={board}
        memberCount={board.length}
        totalStreak={42}
        inviteCode="CALORIE-SQUAD"
        onToast={showToast}
        demo
      />

      <BoardHeading logged={board.filter(hasLogged).length} total={board.length} />

      {previewRows(board, showAll).map((m) => (
        <BoardRow
          key={m.user_id}
          member={m}
          cheers={[]}
          isAdmin={false}
          demo
          onNudge={() => nudgeMember(m.user_id)}
          onCheer={() => showToast(`Cheer sent to ${m.user_id.split(' ')[0]}`)}
        />
      ))}
      <SeeAllToggle total={board.length} showAll={showAll} onToggle={() => setShowAll((v) => !v)} />

      <Txt s={11} color={c.mute} style={{ textAlign: 'center', marginTop: 4 }}>
        Private meals show a check, not the photo.
      </Txt>
    </>
  );
}
