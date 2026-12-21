import { supabase } from './supabaseClient';
import type { FeedPost, Visibility } from './socialService';

// SCRUM-79 · Visit another user's profile.
// Reads only what the database already lets a signed-in user see: profiles and
// follows are readable to everyone signed in, and posts follow their visibility
// (public, squad-only, private) through the social_posts policy.

export interface PublicProfile {
  id: string;
  name: string;
  username: string | null;
  avatar: string | null;
  bio: string | null;
  streak: number;
  followers: number;
  following: number;
  postCount: number;
  isMe: boolean;
  isFollowing: boolean;
  followsMe: boolean;
  isSquadmate: boolean;
}

export interface PersonRow {
  id: string;
  name: string;
  username: string | null;
  avatar: string | null;
  isMe: boolean;
  isFollowing: boolean;
}

export type Direction = 'followers' | 'following';

async function me(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

const displayName = (p: { full_name?: string | null; username?: string | null }) =>
  p.full_name || p.username || 'Campus foodie';

const countRows = (table: 'follows' | 'social_posts', column: string, id: string) =>
  supabase.from(table).select('*', { count: 'exact', head: true }).eq(column, id);

export async function getPublicProfile(userId: string): Promise<PublicProfile | null> {
  const viewer = await me();
  if (!viewer) return null;

  const [profile, followers, following, posts, iFollow, theyFollow, squad] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, username, avatar_url, bio, streak_days')
      .eq('id', userId)
      .maybeSingle(),
    countRows('follows', 'following_id', userId),
    countRows('follows', 'follower_id', userId),
    // Counts only the posts this viewer is allowed to see.
    countRows('social_posts', 'user_id', userId),
    supabase.from('follows').select('id').eq('follower_id', viewer).eq('following_id', userId).maybeSingle(),
    supabase.from('follows').select('id').eq('follower_id', userId).eq('following_id', viewer).maybeSingle(),
    viewer === userId
      ? Promise.resolve({ data: false, error: null })
      : supabase.rpc('shares_squad', { p_other_user_id: userId }),
  ]);
  if (profile.error) throw profile.error;
  if (!profile.data) return null;
  const p = profile.data;

  return {
    id: p.id,
    name: displayName(p),
    username: p.username,
    avatar: p.avatar_url,
    bio: p.bio,
    streak: p.streak_days ?? 0,
    followers: followers.count ?? 0,
    following: following.count ?? 0,
    postCount: posts.count ?? 0,
    isMe: viewer === userId,
    isFollowing: Boolean(iFollow.data),
    followsMe: Boolean(theyFollow.data),
    // Not critical: if the check fails the badge just doesn't show.
    isSquadmate: squad.error ? false : Boolean(squad.data),
  };
}

/** This user's posts that the viewer may see, newest first, in the same shape the feed uses. */
export async function getUserPosts(userId: string, author: PublicProfile): Promise<FeedPost[]> {
  const viewer = await me();
  if (!viewer) return [];

  const { data, error } = await supabase
    .from('social_posts')
    .select(
      'id, user_id, caption, location_name, image_url, calories, pct_daily_goal, visibility, created_at, ' +
        'post_likes(user_id), post_comments(content, created_at, profiles(username, full_name))',
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw error;

  return ((data ?? []) as any[]).map((row) => {
    const likes: { user_id: string }[] = row.post_likes ?? [];
    const comments = [...(row.post_comments ?? [])]
      .sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at)))
      .map((cm: any) => ({
        author: cm.profiles?.username || cm.profiles?.full_name || 'peer',
        content: cm.content,
      }));
    return {
      post_id: row.id,
      author_id: row.user_id,
      author_name: author.name,
      author_username: author.username,
      author_avatar: author.avatar,
      author_streak: author.streak,
      is_me: author.isMe,
      is_following: author.isFollowing,
      is_squadmate: author.isSquadmate,
      caption: row.caption,
      location_name: row.location_name,
      image_url: row.image_url,
      calories: row.calories,
      protein_g: null,
      pct_daily_goal: row.pct_daily_goal,
      visibility: row.visibility as Visibility,
      created_at: row.created_at,
      like_count: likes.length,
      liked_by_me: likes.some((l) => l.user_id === viewer),
      comments,
    } satisfies FeedPost;
  });
}

/** Who follows this user, or who this user follows, with the viewer's own follow state per person. */
export async function getConnections(userId: string, direction: Direction): Promise<PersonRow[]> {
  const viewer = await me();
  if (!viewer) return [];

  const [match, pick] = direction === 'followers' ? ['following_id', 'follower_id'] : ['follower_id', 'following_id'];
  const { data: links, error } = await supabase
    .from('follows')
    .select(`${pick}, created_at`)
    .eq(match, userId)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;

  const ids = ((links ?? []) as any[]).map((l) => l[pick] as string);
  if (ids.length === 0) return [];

  const [people, mine] = await Promise.all([
    supabase.from('profiles').select('id, full_name, username, avatar_url').in('id', ids),
    supabase.from('follows').select('following_id').eq('follower_id', viewer).in('following_id', ids),
  ]);
  if (people.error) throw people.error;
  const followed = new Set(((mine.data ?? []) as any[]).map((r) => r.following_id as string));
  const byId = new Map(((people.data ?? []) as any[]).map((p) => [p.id as string, p]));

  return ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((p: any) => ({
      id: p.id,
      name: displayName(p),
      username: p.username,
      avatar: p.avatar_url,
      isMe: p.id === viewer,
      isFollowing: followed.has(p.id),
    }));
}
