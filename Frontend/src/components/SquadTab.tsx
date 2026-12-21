import React, { useState, type ReactNode } from 'react';
import { View, TextInput, Pressable } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { useSquad } from '../hooks/useSquad';
import { CHEER_EMOJIS, slotPhoto, type BoardMember, type CheerCount, type CheerEmoji, type MealSlot } from '../services/squadService';
import { ProfileLink } from './ProfileViewer';
import { Title, Row, Txt, Avatar, Ring, IconBox, Pill, Card, Btn, c, Icon } from '../ui';

// Member 5 · Roomie Diet Squad (Social → Groups tab).
// Signed in: real squads from Supabase. Signed out: the original demo board.

const SLOTS: MealSlot[] = ['Breakfast', 'Lunch', 'Dinner'];

const todayLabel = () =>
  new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const displayName = (m: BoardMember) => (m.is_me ? 'You' : m.full_name ?? m.username ?? 'Member');

const hasSlot = (m: BoardMember, slot: MealSlot) =>
  slot === 'Breakfast' ? m.has_breakfast : slot === 'Lunch' ? m.has_lunch : m.has_dinner;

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

export default function SquadTab({ header }: { header?: ReactNode }) {
  const { showToast } = useApp();
  const squad = useSquad();
  // The board opens on a preview (you first, then two more) so the rest of the page stays in reach.
  const [showAll, setShowAll] = useState(false);

  const notify = (res: { success: boolean; message: string }) =>
    showToast(res.message);

  if (!squad.isLive) return <DemoSquad loading={squad.loading} header={header} />;

  return (
    <>
      <Title
        title="Your little circle."
        sub="Show up for yourself. Cheer for each other."
        right={<IconBox label="rotate" onPress={() => void squad.reload()} />}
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
      ) : squad.activeSquad ? (
        <>
          {squad.squads.length > 1 ? (
            <Row style={{ flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {squad.squads.map((s) => (
                <Pill key={s.id} active={s.id === squad.activeSquad?.id} onPress={() => squad.selectSquad(s.id)}>
                  {s.name}
                </Pill>
              ))}
            </Row>
          ) : null}

          <SquadCard
            name={squad.activeSquad.name}
            memberCount={squad.activeSquad.member_count}
            totalStreak={squad.activeSquad.total_streak}
            inviteCode={squad.activeSquad.invite_code}
            onCopied={(msg) => showToast(msg)}
          />

          <BoardHeading
            logged={squad.board.filter((m) => m.has_breakfast || m.has_lunch || m.has_dinner || (m.snack_count ?? 0) > 0).length}
            total={squad.board.length}
          />

          {previewRows([...squad.board].sort((a, b) => Number(b.is_me) - Number(a.is_me)), showAll).map((m) => (
            <BoardRow
              key={m.user_id}
              member={m}
              cheers={squad.cheers.filter((ch) => ch.target_user_id === m.user_id)}
              isAdmin={squad.roles[m.user_id] === 'admin'}
              canRemove={squad.activeSquad?.my_role === 'admin' && !m.is_me}
              onNudge={async (slot) => notify(await squad.nudge(m, slot))}
              onCheer={async (slot, emoji) => notify(await squad.cheer(m, slot, emoji))}
              onRemove={async () => notify(await squad.remove(m))}
            />
          ))}
          <SeeAllToggle total={squad.board.length} showAll={showAll} onToggle={() => setShowAll((v) => !v)} />

          {squad.board.length === 1 ? (
            <Txt s={12} color={c.mute} style={{ textAlign: 'center', marginBottom: 12 }}>
              It's just you so far. Share the invite code with your roommates!
            </Txt>
          ) : null}

          <Txt s={11} color={c.mute} style={{ textAlign: 'center', marginTop: 8 }}>
            Photos show meals shared to the feed. Private meals show a check only.
          </Txt>
          <Txt s={11} color={c.mute} style={{ textAlign: 'center', marginTop: 2 }}>
            Tap a check mark to cheer a squadmate · tap your reaction again to remove it.
          </Txt>

          <JoinOrCreate compact onCreate={async (n) => notify(await squad.create(n))} onJoin={async (code) => notify(await squad.join(code))} />

          <LeaveSquad
            squadName={squad.activeSquad.name}
            isAdmin={squad.activeSquad.my_role === 'admin'}
            memberCount={squad.activeSquad.member_count}
            onLeave={async () => notify(await squad.leave())}
          />
        </>
      ) : (
        <>
          <Card bg={c.yellow} style={{ marginBottom: 16 }}>
            <Txt s={18} w="800">No squad yet</Txt>
            <Txt s={12} color={c.mute} style={{ marginTop: 4 }}>
              Start one with your roommates, or join with an invite code.
            </Txt>
          </Card>
          <JoinOrCreate onCreate={async (n) => notify(await squad.create(n))} onJoin={async (code) => notify(await squad.join(code))} />
        </>
      )}
    </>
  );
}

function SquadCard({
  name,
  memberCount,
  totalStreak,
  inviteCode,
  onCopied,
}: {
  name: string;
  memberCount: number;
  totalStreak: number;
  inviteCode: string;
  onCopied: (message: string) => void;
}) {
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(inviteCode);
      onCopied(`Invite code copied: ${inviteCode}`);
    } catch {
      onCopied(`Invite code: ${inviteCode}`);
    }
  };

  return (
    <Card style={{ marginBottom: 16 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Txt s={18} w="800">{name}</Txt>
          <Txt s={11} color={c.mute}>
            {memberCount} {memberCount === 1 ? 'Member' : 'Members'} · Private campus circle
          </Txt>
        </View>
        <Pill bg={c.yellow}>Active</Pill>
      </Row>

      <Card bg={c.yellow} style={{ marginVertical: 12 }}>
        <Row style={{ alignItems: 'center', gap: 8 }}>
          <Icon name="flame" size={20} color={c.ink} />
          <Txt s={22} w="800">{totalStreak} total streak-days</Txt>
        </Row>
        <Txt s={11} color={c.mute} style={{ marginTop: 2 }}>
          Every day someone logs a meal keeps their streak alive.
        </Txt>
      </Card>

      <Pressable
        onPress={copyCode}
        style={{ alignItems: 'center', borderWidth: 1, borderColor: c.line, borderRadius: 20, padding: 12, cursor: 'pointer' as any }}
      >
        <Txt w="700">+ Invite Friend · {inviteCode}</Txt>
      </Pressable>
    </Card>
  );
}

function BoardRow({
  member,
  cheers,
  isAdmin,
  canRemove,
  onNudge,
  onCheer,
  onRemove,
}: {
  member: BoardMember;
  cheers: CheerCount[];
  isAdmin: boolean;
  canRemove: boolean;
  onNudge: (slot: MealSlot) => void;
  onCheer: (slot: MealSlot, emoji: CheerEmoji) => void;
  onRemove: () => void;
}) {
  const pct = member.calorie_target > 0 ? Math.round((member.calories_today / member.calorie_target) * 100) : 0;
  const [confirmRemove, setConfirmRemove] = useState(false);
  const firstName = displayName(member).split(' ')[0];

  return (
    <Card style={{ marginBottom: 12, padding: 12 }}>
    <Row style={{ alignItems: 'stretch' }}>
      <View style={{ alignItems: 'center', width: 75, borderRightWidth: 1, borderColor: c.line, paddingRight: 8 }}>
        <ProfileLink userId={member.user_id} name={member.full_name ?? member.username ?? 'Member'} style={{ alignItems: 'center', width: '100%' }}>
          <Avatar size={40} label={displayName(member).charAt(0)} />
          <Txt w="800" style={{ marginTop: 4, textAlign: 'center' }} numberOfLines={1}>{displayName(member).split(' ')[0]}</Txt>
        </ProfileLink>
        <Row style={{ alignItems: 'center', justifyContent: 'center', gap: 3, marginBottom: 4 }}>
          <Icon name="flame" size={12} color={c.mute} />
          <Txt s={11} color={c.mute}>{member.streak_days} {member.streak_days === 1 ? 'day' : 'days'}</Txt>
        </Row>
        <Ring size={40} label={`${pct}%`} progress={Math.min(pct, 100) / 100} />
        {isAdmin ? (
          <Row style={{ alignItems: 'center', gap: 3, marginTop: 4 }}>
            <Icon name="starFill" size={11} color={c.dark} />
            <Txt s={11} w="700" color={c.dark}>Admin</Txt>
          </Row>
        ) : null}
        {canRemove ? (
          <Pressable onPress={() => setConfirmRemove(true)} style={{ marginTop: 4, cursor: 'pointer' as any }}>
            <Txt s={11} w="700" color={c.mute}>Remove</Txt>
          </Pressable>
        ) : null}
      </View>

      <Row style={{ flex: 1, paddingLeft: 8 }}>
        {SLOTS.map((slot) => {
          const logged = hasSlot(member, slot);
          const nudged = member.nudged_slots.includes(slot);
          return (
            <View key={slot} style={{ flex: 1, alignItems: 'center', marginHorizontal: 3 }}>
              <Txt s={11} color={c.mute}>{slot}</Txt>
              {logged ? (
                <LoggedSlot
                  isMe={member.is_me}
                  photo={slotPhoto(member, slot)}
                  cheers={cheers.filter((ch) => ch.meal_slot === slot)}
                  onCheer={(emoji) => onCheer(slot, emoji)}
                />
              ) : member.is_me ? (
                <View style={{ height: 75, alignSelf: 'stretch', borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.line, marginTop: 4, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt s={11} color={c.mute}>Not yet</Txt>
                </View>
              ) : (
                <Pressable
                  disabled={nudged}
                  onPress={() => onNudge(slot)}
                  style={{
                    height: 75,
                    alignSelf: 'stretch',
                    borderRadius: 12,
                    borderWidth: 1.5,
                    borderStyle: 'dashed',
                    borderColor: nudged ? c.dark : c.mute,
                    backgroundColor: nudged ? '#e2f0d9' : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 4,
                    cursor: (nudged ? 'default' : 'pointer') as any,
                  }}
                >
                  <Txt s={11} w="700" color={nudged ? c.dark : c.ink}>{nudged ? 'Nudged' : 'Nudge'}</Txt>
                </Pressable>
              )}
            </View>
          );
        })}
      </Row>
    </Row>

      <SnackLine count={member.snack_count ?? 0} photo={member.snack_photo ?? null} />

      {confirmRemove ? (
        <Row style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderColor: c.line, alignItems: 'center', gap: 8 }}>
          <Txt s={12} style={{ flex: 1 }}>Remove {firstName} from this squad?</Txt>
          <Pill onPress={() => setConfirmRemove(false)}>Cancel</Pill>
          <Pill
            bg={c.red}
            onPress={() => {
              setConfirmRemove(false);
              onRemove();
            }}
          >
            Remove
          </Pill>
        </Row>
      ) : null}
    </Card>
  );
}

// SCRUM-39: leave with a confirmation step, explaining what happens next.
function LeaveSquad({
  squadName,
  isAdmin,
  memberCount,
  onLeave,
}: {
  squadName: string;
  isAdmin: boolean;
  memberCount: number;
  onLeave: () => void;
}) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <Pressable onPress={() => setConfirming(true)} style={{ alignItems: 'center', padding: 12, marginTop: 4 }}>
        <Txt s={12} color={c.mute}>Leave {squadName}</Txt>
      </Pressable>
    );
  }

  const note =
    memberCount <= 1
      ? "You're the last member, so the squad will be deleted."
      : isAdmin
        ? 'The member who joined earliest will become admin.'
        : 'You can rejoin later with the invite code.';

  return (
    <Card style={{ marginTop: 8 }}>
      <Txt w="800">Leave {squadName}?</Txt>
      <Txt s={12} color={c.mute} style={{ marginTop: 4, marginBottom: 10 }}>{note}</Txt>
      <Row style={{ gap: 8 }}>
        <Pill onPress={() => setConfirming(false)}>Cancel</Pill>
        <Pill
          bg={c.red}
          onPress={() => {
            setConfirming(false);
            onLeave();
          }}
        >
          Leave squad
        </Pill>
      </Row>
    </Card>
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
    height: 75,
    alignSelf: 'stretch',
    backgroundColor: c.mint,
    borderRadius: 12,
    marginTop: 4,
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

function BoardHeading({ logged, total }: { logged: number; total: number }) {
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 8, marginBottom: 12 }}>
      <View>
        <Txt s={18} w="800">Today's meal board</Txt>
        <Txt s={12} color={c.mute} style={{ marginTop: 2 }}>
          {logged} of {total} logged today
        </Txt>
      </View>
      <Txt s={11} color={c.mute}>{todayLabel()}</Txt>
    </Row>
  );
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
  compact,
  onCreate,
  onJoin,
}: {
  compact?: boolean;
  onCreate: (name: string) => Promise<void>;
  onJoin: (code: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [open, setOpen] = useState(!compact);

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} style={{ alignItems: 'center', padding: 12, marginTop: 12 }}>
        <Txt s={12} w="700">+ Join or start another squad</Txt>
      </Pressable>
    );
  }

  return (
    <Card style={{ marginTop: 12, marginBottom: 12 }}>
      <Txt w="800" style={{ marginBottom: 8 }}>Join with an invite code</Txt>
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

      <Txt w="800" style={{ marginBottom: 8 }}>Or start a new squad</Txt>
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
    </Card>
  );
}

// The original prototype board, shown when nobody is signed in.
// Demo board: which meals were "shared" (photo) and how many snacks, keyed by first name.
// Slots without a photo here are treated as private and keep the plain check tile.
const DEMO_PHOTOS: Record<string, { photos: (string | null)[]; snacks: number; snackPhoto?: string }> = {
  Marcus: { photos: ['/images/foods/nasi-goreng.jpg', '/images/foods/laksa.jpg', null], snacks: 1, snackPhoto: '/images/foods/curry-puff.jpg' },
  Sarah: { photos: ['/images/foods/boiled-eggs.jpg', null, null], snacks: 0 },
  Amirul: { photos: [null, '/images/foods/mee-goreng.jpg', null], snacks: 2 },
  Chloe: { photos: [null, null, null], snacks: 0 },
};

function DemoSquad({ loading, header }: { loading: boolean; header?: ReactNode }) {
  const { groupMembers, nudgeMember, showToast } = useApp();
  const [showAll, setShowAll] = useState(false);

  return (
    <>
      <Title
        title="Your little circle."
        sub="Show up for yourself. Cheer for each other."
        right={<IconBox label="more" onPress={() => showToast('Group settings: Roomie Diet Squad')} />}
      />
      {header}
      {!loading ? (
        <Txt s={12} color={c.mute} style={{ marginBottom: 12 }}>
          Showing demo data. Sign in to see your own squad.
        </Txt>
      ) : null}

      <Card style={{ marginBottom: 16 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Txt s={18} w="800">Roomie Diet Squad</Txt>
            <Txt s={11} color={c.mute}>4 Members · Private campus circle</Txt>
          </View>
          <Pill bg={c.yellow}>Active</Pill>
        </Row>
        <Card bg={c.yellow} style={{ marginVertical: 12 }}>
          <Row style={{ alignItems: 'center', gap: 8 }}>
          <Icon name="flame" size={20} color={c.ink} />
          <Txt s={22} w="800">42 total streak-days</Txt>
        </Row>
          <Txt s={11} color={c.mute} style={{ marginTop: 2 }}>
            Every meal check-in adds to the squad leaderboard!
          </Txt>
        </Card>
        <Pressable
          onPress={() => showToast('Group invite code copied: CALORIE-SQUAD-2026')}
          style={{ alignItems: 'center', borderWidth: 1, borderColor: c.line, borderRadius: 20, padding: 12, cursor: 'pointer' as any }}
        >
          <Txt w="700">+ Invite Friend</Txt>
        </Pressable>
      </Card>

      <BoardHeading logged={groupMembers.filter((m) => m.slots > 0).length} total={groupMembers.length} />

      {previewRows(groupMembers, showAll).map((member) => (
        <Card key={member.name} style={{ marginBottom: 12, padding: 12 }}>
        <Row style={{ alignItems: 'stretch' }}>
          <View style={{ alignItems: 'center', width: 75, borderRightWidth: 1, borderColor: c.line, paddingRight: 8 }}>
            <Avatar size={40} label={member.name.charAt(0)} />
            <Txt w="800" style={{ marginTop: 4, textAlign: 'center' }} numberOfLines={1}>{member.name.split(' ')[0]}</Txt>
            <Row style={{ alignItems: 'center', justifyContent: 'center', gap: 3, marginBottom: 4 }}>
              <Icon name="flame" size={12} color={c.mute} />
              <Txt s={11} color={c.mute}>{member.streak.replace(/^1-day streak$/, '1 day').replace('-day streak', ' days')}</Txt>
            </Row>
            <Ring size={40} label={member.pct.split(' ')[0]} progress={Math.min(parseInt(member.pct, 10) || 0, 100) / 100} />
          </View>
          <Row style={{ flex: 1, paddingLeft: 8 }}>
            {SLOTS.map((slot, i) => (
              <View key={slot} style={{ flex: 1, alignItems: 'center', marginHorizontal: 3 }}>
                <Txt s={11} color={c.mute}>{slot}</Txt>
                {i < member.slots ? (
                  <LoggedSlot
                    isMe={false}
                    photo={DEMO_PHOTOS[member.name.split(' ')[0]]?.photos[i] ?? null}
                    cheers={[]}
                    onCheer={() => showToast(`Cheer sent to ${member.name.split(' ')[0]}`)}
                  />
                ) : (
                  <Pressable
                    onPress={() => nudgeMember(member.name)}
                    style={{
                      height: 75,
                      alignSelf: 'stretch',
                      borderRadius: 12,
                      borderWidth: 1.5,
                      borderStyle: 'dashed',
                      borderColor: member.nudged ? c.dark : c.mute,
                      backgroundColor: member.nudged ? '#e2f0d9' : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginTop: 4,
                      cursor: 'pointer' as any,
                    }}
                  >
                    <Txt s={11} w="700" color={member.nudged ? c.dark : c.ink}>
                      {member.nudged ? 'Nudged' : 'Nudge'}
                    </Txt>
                  </Pressable>
                )}
              </View>
            ))}
          </Row>
        </Row>
          <SnackLine
            count={DEMO_PHOTOS[member.name.split(' ')[0]]?.snacks ?? 0}
            photo={DEMO_PHOTOS[member.name.split(' ')[0]]?.snackPhoto ?? null}
          />
        </Card>
      ))}
      <SeeAllToggle total={groupMembers.length} showAll={showAll} onToggle={() => setShowAll((v) => !v)} />

      <Txt s={11} color={c.mute} style={{ textAlign: 'center', marginTop: 8 }}>
        Photos show meals shared to the feed. Private meals show a check only.
      </Txt>
    </>
  );
}
