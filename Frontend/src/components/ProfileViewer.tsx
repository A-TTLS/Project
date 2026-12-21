import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { View, Pressable } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { addComment, setFollow, setLike, setPostVisibility, type FeedPost, type Visibility } from '../services/socialService';
import { getConnections, getPublicProfile, getUserPosts, type Direction, type PersonRow, type PublicProfile } from '../services/profileService';
import FeedPostCard from './FeedPostCard';
import { Avatar, Btn, Card, Icon, Pill, Row, Txt, c } from '../ui';
import { stripTranslatedChinese } from '../utils/textSanitizer';

// SCRUM-79 · Visit Profile.
// Tap a name or photo anywhere in Social (posts, progress rings, squad board) or
// the Followers / Following numbers on your own profile, and this page slides
// over the current screen. It keeps its own small back stack
// (profile → followers → another profile → a post …) and works with the
// phone's back gesture, so closing it returns you exactly where you were.

type View_ =
  | { kind: 'profile'; id: string }
  | { kind: 'connections'; id: string; direction: Direction; name: string }
  | { kind: 'post'; post: FeedPost };

interface ProfileViewerApi {
  openProfile: (userId: string) => void;
  openConnections: (userId: string, direction: Direction, name?: string) => void;
  openPost: (post: FeedPost) => void;
  /** Goes up by one each time a follow changes inside the viewer, so screens underneath can refresh. */
  changes: number;
}

const Ctx = createContext<ProfileViewerApi>({ openProfile: () => {}, openConnections: () => {}, openPost: () => {}, changes: 0 });

export const useProfileViewer = () => useContext(Ctx);

export function ProfileViewerProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<View_[]>([]);
  const [changes, setChanges] = useState(0);
  const depth = useRef(0);
  depth.current = stack.length;

  const push = useCallback((view: View_) => {
    setStack((prev) => {
      const top = prev[prev.length - 1];
      // Tapping the person whose page is already open does nothing.
      if (top?.kind === 'profile' && view.kind === 'profile' && top.id === view.id) return prev;
      try {
        const screen = window.history.state?.screen;
        window.history.pushState({ screen, profileViewer: prev.length + 1 }, '');
      } catch { /* history unavailable */ }
      return [...prev, view];
    });
  }, []);

  // The phone's back gesture, and our own back arrow, both go through history.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const level = typeof e.state?.profileViewer === 'number' ? e.state.profileViewer : 0;
      if (level < depth.current) setStack((prev) => prev.slice(0, level));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Lock the page underneath while the viewer is open.
  useEffect(() => {
    if (!stack.length) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [stack.length]);

  const back = useCallback(() => {
    try { window.history.back(); } catch { setStack((prev) => prev.slice(0, -1)); }
  }, []);

  const closeAll = useCallback(() => {
    const n = depth.current;
    try { window.history.go(-n); } catch { setStack([]); }
  }, []);

  const api = useMemo<ProfileViewerApi>(
    () => ({
      openProfile: (id) => id && push({ kind: 'profile', id }),
      openConnections: (id, direction, name = '') => push({ kind: 'connections', id, direction, name }),
      openPost: (post) => push({ kind: 'post', post }),
      changes,
    }),
    [push, changes],
  );

  const top = stack[stack.length - 1];
  const onChanged = () => setChanges((n) => n + 1);

  return (
    <Ctx.Provider value={api}>
      {children}
      {top
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              style={{ position: 'fixed', inset: 0, zIndex: 9000, backgroundColor: c.bg, overflowY: 'auto', overscrollBehavior: 'contain' }}
            >
              <div style={{ maxWidth: 580, margin: '0 auto', padding: '0 16px calc(32px + env(safe-area-inset-bottom))', boxSizing: 'border-box' }}>
                {top.kind === 'profile' ? (
                  <ProfilePage key={`p-${top.id}-${stack.length}`} id={top.id} onBack={back} onClose={stack.length > 1 ? closeAll : undefined} onChanged={onChanged} />
                ) : top.kind === 'connections' ? (
                  <ConnectionsPage key={`c-${top.id}-${top.direction}`} view={top} onBack={back} onChanged={onChanged} />
                ) : (
                  <PostPage key={`post-${top.post.post_id}`} post={top.post} onBack={back} onChanged={onChanged} />
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </Ctx.Provider>
  );
}

// ---------------------------------------------------------------------------
// Top bar: back arrow, title, optional close-all
// ---------------------------------------------------------------------------
function TopBar({ title, onBack, onClose }: { title: string; onBack: () => void; onClose?: () => void }) {
  const btn = { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' } as any;
  return (
    <Row
      style={{
        position: 'sticky' as any,
        top: 0,
        zIndex: 2,
        backgroundColor: c.bg,
        paddingTop: 'calc(10px + env(safe-area-inset-top))' as any,
        paddingBottom: 8,
        marginBottom: 4,
        gap: 8,
      }}
    >
      <Pressable onPress={onBack} accessibilityLabel="Back" style={btn}>
        <Icon name="arrowLeft" size={22} color={c.ink} />
      </Pressable>
      <Txt s={16} w="800" numberOfLines={1} style={{ flex: 1 }}>{title}</Txt>
      {onClose ? (
        <Pressable onPress={onClose} accessibilityLabel="Close" style={btn}>
          <Icon name="close" size={20} color={c.ink} />
        </Pressable>
      ) : null}
    </Row>
  );
}

// Some usernames are saved with a leading @; show exactly one.
const handle = (u: string) => `@${u.replace(/^@+/, '')}`;

function Photo({ uri, name, size }: { uri: string | null; name: string; size: number }) {
  return <Avatar size={size} uri={uri} label={name.charAt(0).toUpperCase()} />;
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.');

// ---------------------------------------------------------------------------
// Profile page
// ---------------------------------------------------------------------------
function ProfilePage({ id, onBack, onClose, onChanged }: { id: string; onBack: () => void; onClose?: () => void; onChanged: () => void }) {
  const { showToast } = useApp();
  const { openConnections, openPost } = useProfileViewer();
  const [person, setPerson] = useState<PublicProfile | null>(null);
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const p = await getPublicProfile(id);
      if (!p) { setState('missing'); return; }
      setPerson(p);
      setState('ready');
      setPosts(await getUserPosts(id, p));
    } catch {
      setState('error');
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const toggleFollow = async () => {
    if (!person || busy) return;
    const follow = !person.isFollowing;
    setBusy(true);
    // Show it straight away; undo if the server says no.
    setPerson({ ...person, isFollowing: follow, followers: person.followers + (follow ? 1 : -1) });
    try {
      await setFollow(person.id, follow);
      setPosts((prev) => prev?.map((p) => ({ ...p, is_following: follow })) ?? prev);
      onChanged();
    } catch (err) {
      setPerson(person);
      showToast(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <TopBar title={person ? (person.isMe ? 'My profile' : person.name) : 'Profile'} onBack={onBack} onClose={onClose} />

      {state === 'loading' && !person ? <ProfileSkeleton /> : null}

      {state === 'missing' ? (
        <Card bg={c.yellow} style={{ marginTop: 12 }}>
          <Txt w="800">This profile isn't available.</Txt>
          <Txt s={12} color={c.mute} style={{ marginTop: 4 }}>The account may have been removed.</Txt>
        </Card>
      ) : null}

      {state === 'error' ? (
        <Card bg={c.red} style={{ marginTop: 12 }}>
          <Txt w="800">Couldn't load this profile</Txt>
          <Txt s={12} color={c.mute} style={{ marginVertical: 6 }}>Check your connection and try again.</Txt>
          <Pill onPress={() => void load()}>Try again</Pill>
        </Card>
      ) : null}

      {person ? (
        <>
          {/* Header: photo, name, handle, badges, bio */}
          <Row style={{ gap: 16, alignItems: 'center', marginTop: 4 }}>
            <Photo uri={person.avatar} name={person.name} size={76} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt s={20} w="800" numberOfLines={1}>{person.name}</Txt>
              {person.username ? <Txt s={13} color={c.mute} numberOfLines={1}>{handle(person.username)}</Txt> : null}
              <Row style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                <Badge icon="flame" bg={c.yellow}>{person.streak}-day streak</Badge>
                {person.isSquadmate ? <Badge icon="users" bg={c.green}>Squad</Badge> : null}
                {person.followsMe && !person.isMe ? <Badge bg={c.card}>Follows you</Badge> : null}
              </Row>
            </View>
          </Row>

          {person.bio ? (
            <Txt s={13} color="#4A5568" style={{ marginTop: 12, lineHeight: 19 }}>{person.bio}</Txt>
          ) : null}

          {/* Numbers: posts, followers, following (the last two open the lists) */}
          <Row
            style={{
              marginTop: 16,
              backgroundColor: c.card,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: c.line,
              paddingVertical: 10,
            }}
          >
            <Stat n={person.postCount} label={person.postCount === 1 ? 'Post' : 'Posts'} />
            <Divider />
            <Stat n={person.followers} label={person.followers === 1 ? 'Follower' : 'Followers'} onPress={() => openConnections(person.id, 'followers', person.name)} />
            <Divider />
            <Stat n={person.following} label="Following" onPress={() => openConnections(person.id, 'following', person.name)} />
          </Row>

          {person.isMe ? (
            <Txt s={12} color={c.mute} style={{ textAlign: 'center', marginTop: 12 }}>
              This is how others see your profile.
            </Txt>
          ) : (
            <Btn
              bg={person.isFollowing ? c.card : c.dark}
              onPress={() => void toggleFollow()}
              disabled={busy}
              style={{ marginTop: 14, height: 46, borderWidth: person.isFollowing ? 1 : 0, borderColor: c.line } as any}
            >
              <Txt w="800" color={person.isFollowing ? c.ink : '#fff'}>
                {person.isFollowing ? 'Following ✓' : person.followsMe ? 'Follow back' : 'Follow'}
              </Txt>
            </Btn>
          )}

          {/* Posts grid */}
          <View style={{ marginTop: 22, marginBottom: 10 }}>
            <Txt s={15} w="800">Posts</Txt>
          </View>

          {posts === null ? (
            <View><Txt color={c.mute}>Loading posts…</Txt></View>
          ) : null}

          {posts && posts.length === 0 ? (
            <Card bg={c.green}>
              <Txt w="800">No posts to show yet.</Txt>
              <Txt s={12} color={c.mute} style={{ marginTop: 2 }}>
                {person.isMe
                  ? 'Share a meal or your day from the Following tab.'
                  : 'Posts shared with their squad show here once you are in the same squad.'}
              </Txt>
            </Card>
          ) : null}

          {posts && posts.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
              {posts.map((p) => (
                <PostTile key={p.post_id} post={p} onPress={() => openPost(p)} />
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}

function Badge({ children, icon, bg }: { children: ReactNode; icon?: 'flame' | 'users'; bg: string }) {
  return (
    <Row style={{ gap: 4, backgroundColor: bg, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, borderWidth: 1, borderColor: c.line }}>
      {icon ? <Icon name={icon} size={11} color={c.ink} /> : null}
      <Txt s={11} w="700">{children}</Txt>
    </Row>
  );
}

function Stat({ n, label, onPress }: { n: number; label: string; onPress?: () => void }) {
  const body = (
    <>
      <Txt s={18} w="800">{n.toLocaleString()}</Txt>
      <Txt s={11} color={c.mute}>{label}</Txt>
    </>
  );
  const style = { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44 } as any;
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${n} ${label}`} style={{ ...style, cursor: 'pointer' }}>
      {body}
    </Pressable>
  ) : (
    <View style={style}>{body}</View>
  );
}

const Divider = () => <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: c.line }} />;

function ProfileSkeleton() {
  const block = (w: number | string, h: number, r = 8) => (
    <View style={{ width: w as any, height: h, borderRadius: r, backgroundColor: c.line, opacity: 0.6 }} />
  );
  return (
    <View style={{ gap: 12, marginTop: 4 }}>
      <Row style={{ gap: 16 }}>
        {block(76, 76, 38)}
        <View style={{ flex: 1, gap: 8 }}>{block('60%', 18)}{block('40%', 12)}</View>
      </Row>
      {block('100%', 64, 18)}
      {block('100%', 46, 999)}
    </View>
  );
}

// A post as a grid tile: photo on top (or a coloured card when there is no
// photo, e.g. a shared day-progress card), then two lines of caption and likes.
function PostTile({ post, onPress }: { post: FeedPost; onPress: () => void }) {
  const caption = post.caption ? stripTranslatedChinese(post.caption) : '';
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={caption || 'Open post'}
      style={{ backgroundColor: c.card, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: c.line, cursor: 'pointer' } as any}
    >
      {post.image_url ? (
        <img src={post.image_url} alt="" style={{ width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', display: 'block' }} />
      ) : (
        <View style={{ aspectRatio: 4 / 5, backgroundColor: c.yellow, alignItems: 'center', justifyContent: 'center', padding: 10 } as any}>
          <Txt s={26} w="800">{post.calories ?? '–'}</Txt>
          <Txt s={11} color={c.mute}>kcal</Txt>
          {post.pct_daily_goal != null ? (
            <Txt s={11} w="700" style={{ marginTop: 6 }}>{post.pct_daily_goal}% of goal</Txt>
          ) : null}
        </View>
      )}
      <View style={{ padding: 9, gap: 4 }}>
        <Txt s={12} w="700" numberOfLines={2} style={{ minHeight: 32 }}>{caption || 'Shared my day'}</Txt>
        <Row style={{ gap: 4 }}>
          <Icon name={post.liked_by_me ? 'heartFill' : 'heart'} size={12} color={post.liked_by_me ? '#E11D48' : c.mute} />
          <Txt s={11} color={c.mute}>{post.like_count}</Txt>
          {post.visibility !== 'public' ? (
            <Txt s={11} color={c.mute} style={{ marginLeft: 'auto' as any }}>{post.visibility === 'circle' ? 'Squad' : 'Only me'}</Txt>
          ) : null}
        </Row>
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// One post, full size, with likes and comments
// ---------------------------------------------------------------------------
function PostPage({ post: initial, onBack, onChanged }: { post: FeedPost; onBack: () => void; onChanged: () => void }) {
  const { showToast } = useApp();
  const [post, setPost] = useState(initial);

  const like = async () => {
    const liked = !post.liked_by_me;
    const before = post;
    setPost({ ...post, liked_by_me: liked, like_count: post.like_count + (liked ? 1 : -1) });
    try { await setLike(post.post_id, liked); onChanged(); } catch { setPost(before); }
  };

  const comment = async (text: string) => {
    try {
      await addComment(post.post_id, text);
      setPost((p) => ({ ...p, comments: [...p.comments, { author: 'you', content: text.trim() }] }));
      onChanged();
      showToast('Comment posted!');
      return true;
    } catch (err) {
      showToast(errorText(err));
      return false;
    }
  };

  const follow = async () => {
    const next = !post.is_following;
    try {
      await setFollow(post.author_id, next);
      setPost((p) => ({ ...p, is_following: next }));
      onChanged();
      showToast(next ? `Following ${post.author_name}` : `Unfollowed ${post.author_name}`);
    } catch (err) {
      showToast(errorText(err));
    }
  };

  const visibility = async (v: Visibility) => {
    try {
      await setPostVisibility(post.post_id, v);
      setPost((p) => ({ ...p, visibility: v }));
      onChanged();
    } catch (err) {
      showToast(errorText(err));
    }
  };

  return (
    <>
      <TopBar title="Post" onBack={onBack} />
      <FeedPostCard post={post} onLike={() => void like()} onComment={comment} onFollow={() => void follow()} onVisibility={(v) => void visibility(v)} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Followers / Following list
// ---------------------------------------------------------------------------
function ConnectionsPage({
  view,
  onBack,
  onChanged,
}: {
  view: { id: string; direction: Direction; name: string };
  onBack: () => void;
  onChanged: () => void;
}) {
  const { showToast } = useApp();
  const { openProfile } = useProfileViewer();
  const [direction, setDirection] = useState<Direction>(view.direction);
  const [people, setPeople] = useState<PersonRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setPeople(null);
    setFailed(false);
    try { setPeople(await getConnections(view.id, direction)); } catch { setFailed(true); }
  }, [view.id, direction]);

  useEffect(() => { void load(); }, [load]);

  const toggle = async (person: PersonRow) => {
    const follow = !person.isFollowing;
    setPeople((prev) => prev?.map((p) => (p.id === person.id ? { ...p, isFollowing: follow } : p)) ?? prev);
    try {
      await setFollow(person.id, follow);
      onChanged();
    } catch (err) {
      setPeople((prev) => prev?.map((p) => (p.id === person.id ? { ...p, isFollowing: !follow } : p)) ?? prev);
      showToast(errorText(err));
    }
  };

  return (
    <>
      <TopBar title={view.name || 'Connections'} onBack={onBack} />
      <Row style={{ gap: 6, marginBottom: 14 }}>
        <Pill active={direction === 'followers'} onPress={() => setDirection('followers')}>Followers</Pill>
        <Pill active={direction === 'following'} onPress={() => setDirection('following')}>Following</Pill>
      </Row>

      {failed ? (
        <Card bg={c.red}>
          <Txt w="800">Couldn't load this list</Txt>
          <Pill onPress={() => void load()}>Try again</Pill>
        </Card>
      ) : null}

      {people === null && !failed ? <Txt color={c.mute}>Loading…</Txt> : null}

      {people && people.length === 0 ? (
        <Card bg={c.green}>
          <Txt w="800">{direction === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}</Txt>
        </Card>
      ) : null}

      {people?.map((p) => (
        <Row key={p.id} style={{ gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line }}>
          <Pressable
            onPress={() => openProfile(p.id)}
            accessibilityLabel={`Open ${p.name}'s profile`}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0, cursor: 'pointer' } as any}
          >
            <Photo uri={p.avatar} name={p.name} size={44} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt w="700" numberOfLines={1}>{p.isMe ? 'You' : p.name}</Txt>
              {p.username ? <Txt s={12} color={c.mute} numberOfLines={1}>{handle(p.username)}</Txt> : null}
            </View>
          </Pressable>
          {p.isMe ? null : (
            <Pill active={!p.isFollowing} onPress={() => void toggle(p)}>
              {p.isFollowing ? 'Following' : 'Follow'}
            </Pill>
          )}
        </Row>
      ))}
    </>
  );
}

/** Wraps a name or photo so tapping it opens that person's profile. */
export function ProfileLink({ userId, name, children, style }: { userId: string | null | undefined; name?: string; children: ReactNode; style?: any }) {
  const { openProfile } = useProfileViewer();
  if (!userId) return <>{children}</>;
  return (
    <Pressable
      onPress={() => openProfile(userId)}
      accessibilityRole="link"
      accessibilityLabel={name ? `Open ${name}'s profile` : 'Open profile'}
      style={{ cursor: 'pointer', ...style }}
    >
      {children}
    </Pressable>
  );
}
