import { supabase } from './supabaseClient';

// Member 5 · Roomie Diet Squad: squads, today's meal board, nudges.
// Every call goes through an SQL function in database/member5_squad.sql,
// which checks that the signed-in user is allowed to see or do it.

export type MealSlot = 'Breakfast' | 'Lunch' | 'Dinner';

export interface Squad {
  id: string;
  name: string;
  description: string | null;
  invite_code: string;
  my_role: 'admin' | 'member';
  member_count: number;
  total_streak: number;
}

export interface BoardMember {
  user_id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  is_me: boolean;
  streak_days: number;
  calories_today: number;
  calorie_target: number;
  has_breakfast: boolean;
  has_lunch: boolean;
  has_dinner: boolean;
  nudged_slots: MealSlot[];
  // From database/member3_squad_board_photos.sql. Optional so the board still works
  // if that migration has not been run yet. A photo is only sent for meals the
  // owner shared to the feed; private meals come back as null.
  breakfast_photo?: string | null;
  lunch_photo?: string | null;
  dinner_photo?: string | null;
  snack_count?: number;
  snack_photo?: string | null;
}

/** The shared photo for one slot, or null when the meal is private or not logged. */
export function slotPhoto(member: BoardMember, slot: MealSlot): string | null {
  if (slot === 'Breakfast') return member.breakfast_photo ?? null;
  if (slot === 'Lunch') return member.lunch_photo ?? null;
  return member.dinner_photo ?? null;
}

/** Returns null when nobody is signed in, so screens can fall back to demo data. */
export async function getMySquads(): Promise<Squad[] | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const { data, error } = await supabase.rpc('my_squads');
  if (error) throw error;
  return (data ?? []) as Squad[];
}

export async function createSquad(name: string, description?: string): Promise<Squad> {
  const { data, error } = await supabase.rpc('create_squad', {
    p_name: name,
    p_description: description ?? null,
  });
  if (error) throw error;
  return data as Squad;
}

export async function joinSquad(inviteCode: string): Promise<Squad> {
  const { data, error } = await supabase.rpc('join_squad', { p_invite_code: inviteCode });
  if (error) throw error;
  return data as Squad;
}

export async function getSquadBoard(squadId: string): Promise<BoardMember[]> {
  const { data, error } = await supabase.rpc('squad_board', { p_group_id: squadId });
  if (error) throw error;
  return (data ?? []) as BoardMember[];
}

export async function sendNudge(squadId: string, targetUserId: string, slot: MealSlot): Promise<void> {
  const { error } = await supabase.rpc('send_nudge', {
    p_group_id: squadId,
    p_target_user_id: targetUserId,
    p_meal_slot: slot,
  });
  if (error) throw error;
}

/** SCRUM-39: leave a squad. The server hands admin to the longest member, and deletes an empty squad. */
export async function leaveSquad(squadId: string): Promise<void> {
  const { error } = await supabase.rpc('leave_squad', { p_group_id: squadId });
  if (error) throw error;
}

/** SCRUM-39: an admin removes someone from the squad. */
export async function removeSquadMember(squadId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_squad_member', { p_group_id: squadId, p_user_id: userId });
  if (error) throw error;
}

export type SquadRole = 'admin' | 'member';

/** Who is admin in this squad (squadmates may read the member list). */
export async function getSquadRoles(squadId: string): Promise<Record<string, SquadRole>> {
  const { data, error } = await supabase.from('group_members').select('user_id, role').eq('group_id', squadId);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r: { user_id: string; role: SquadRole }) => [r.user_id, r.role]));
}

// ---------------------------------------------------------------------------
// SCRUM-38 · Encouragement reactions (database/member5_cheers.sql)
// ---------------------------------------------------------------------------

export const CHEER_EMOJIS = ['👏', '🔥', '💪', '🥗'] as const;
export type CheerEmoji = (typeof CHEER_EMOJIS)[number];

export interface CheerCount {
  target_user_id: string;
  meal_slot: MealSlot;
  emoji: CheerEmoji;
  cheer_count: number;
  /** True if the signed-in user sent this emoji. */
  mine: boolean;
}

export async function getCheersToday(squadId: string): Promise<CheerCount[]> {
  const { data, error } = await supabase.rpc('squad_cheers_today', { p_group_id: squadId });
  if (error) throw error;
  return (data ?? []) as CheerCount[];
}

/** Cheer a squadmate's logged meal. Sending again with another emoji replaces it. */
export async function sendCheer(squadId: string, targetUserId: string, slot: MealSlot, emoji: CheerEmoji): Promise<void> {
  const { error } = await supabase.rpc('send_cheer', {
    p_group_id: squadId,
    p_target_user_id: targetUserId,
    p_meal_slot: slot,
    p_emoji: emoji,
  });
  if (error) throw error;
}

export async function removeCheer(squadId: string, targetUserId: string, slot: MealSlot): Promise<void> {
  const { error } = await supabase.rpc('remove_cheer', {
    p_group_id: squadId,
    p_target_user_id: targetUserId,
    p_meal_slot: slot,
  });
  if (error) throw error;
}
