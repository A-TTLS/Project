import React, { useRef, useState } from 'react';
import { View, Pressable, TextInput } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { addComment, setFollow, setLike, setPostVisibility, type FeedPost, type Visibility } from '../services/socialService';
import { getFoodTags, VISIBILITY_HINT, VISIBILITY_ICON, VISIBILITY_LABEL, VISIBILITY_OPTIONS } from './FeedPostCard';
import { postTitle } from './PostGrid';
import { ProfileLink } from './ProfileViewer';
import { Avatar, Icon, Pill, Row, Txt, c } from '../ui';
import { stripTranslatedChinese } from '../utils/textSanitizer';
import { streakText } from '../utils/streakText';

// SCRUM-82 · One post, full page: author bar, big photo, title, nutrition,
// tags, date, place, comments, and a like / comment bar pinned at the bottom.
// Opens from any grid tile (Following, Discover, profiles).

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.');

export default function PostDetail({
  post: initial,
  onBack,
  onChanged,
}: {
  post: FeedPost;
  onBack: () => void;
  onChanged: () => void;
}) {
  const { showToast } = useApp();
  const [post, setPost] = useState(initial);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [editingVisibility, setEditingVisibility] = useState(false);
  const inputRef = useRef<any>(null);

  const caption = post.caption ? stripTranslatedChinese(post.caption) : '';
  const title = postTitle(post.caption) || 'Shared my day';
  const tags = getFoodTags({ calories: post.calories, protein_g: post.protein_g, caption, location: post.location_name });
  const date = new Date(post.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

  const like = async () => {
    const liked = !post.liked_by_me;
    const before = post;
    setPost({ ...post, liked_by_me: liked, like_count: post.like_count + (liked ? 1 : -1) });
    try { await setLike(post.post_id, liked); onChanged(); } catch { setPost(before); }
  };

  const follow = async () => {
    const next = !post.is_following;
    setPost((p) => ({ ...p, is_following: next }));
    try {
      await setFollow(post.author_id, next);
      onChanged();
      showToast(next ? `Following ${post.author_name}` : `Unfollowed ${post.author_name}`);
    } catch (err) {
      setPost((p) => ({ ...p, is_following: !next }));
      showToast(errorText(err));
    }
  };

  const changeVisibility = async (v: Visibility) => {
    setEditingVisibility(false);
    try {
      await setPostVisibility(post.post_id, v);
      setPost((p) => ({ ...p, visibility: v }));
      onChanged();
    } catch (err) {
      showToast(errorText(err));
    }
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await addComment(post.post_id, text);
      setPost((p) => ({ ...p, comments: [...p.comments, { author: 'you', content: text }] }));
      setDraft('');
      onChanged();
    } catch (err) {
      showToast(errorText(err));
    } finally {
      setSending(false);
    }
  };

  const iconBtn = { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' } as any;

  return (
    <>
      {/* Author bar */}
      <Row
        style={{
          position: 'sticky' as any,
          top: 0,
          zIndex: 2,
          backgroundColor: c.bg,
          paddingTop: 'calc(10px + env(safe-area-inset-top))' as any,
          paddingBottom: 8,
          gap: 8,
        }}
      >
        <Pressable onPress={onBack} accessibilityLabel="Back" style={iconBtn}>
          <Icon name="arrowLeft" size={22} color={c.ink} />
        </Pressable>
        <ProfileLink userId={post.author_id} name={post.author_name} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Avatar size={34} uri={post.author_avatar} label={post.author_name.charAt(0).toUpperCase()} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt w="800" numberOfLines={1}>{post.is_me ? 'You' : post.author_name}</Txt>
            <Row style={{ gap: 4 }}>
              <Icon name="flame" size={11} color={c.mute} />
              <Txt s={11} color={c.mute} numberOfLines={1}>
                {streakText(post.author_streak, post.is_me)}{post.is_squadmate ? ' · squad' : ''}
              </Txt>
            </Row>
          </View>
        </ProfileLink>
        {post.is_me ? (
          <Pill icon={post.visibility === 'public' ? 'globe' : post.visibility === 'circle' ? 'users' : 'lock'} onPress={() => setEditingVisibility((v) => !v)}>
            {VISIBILITY_LABEL[post.visibility]} ▾
          </Pill>
        ) : (
          <Pressable
            onPress={() => void follow()}
            accessibilityRole="button"
            style={{
              borderRadius: 999,
              borderWidth: 1.5,
              borderColor: c.dark,
              backgroundColor: post.is_following ? c.card : c.dark,
              paddingHorizontal: 16,
              minHeight: 36,
              justifyContent: 'center',
              cursor: 'pointer',
            } as any}
          >
            <Txt s={13} w="800" color={post.is_following ? c.dark : '#fff'}>{post.is_following ? 'Following' : 'Follow'}</Txt>
          </Pressable>
        )}
      </Row>

      {post.is_me && editingVisibility ? (
        <View style={{ backgroundColor: c.card, borderRadius: 14, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: c.line }}>
          <Txt s={11} color={c.mute} style={{ marginBottom: 6 }}>Who can see this post?</Txt>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            {VISIBILITY_OPTIONS.map((v) => (
              <Pill key={v} icon={VISIBILITY_ICON[v]} active={post.visibility === v} onPress={() => void changeVisibility(v)}>{VISIBILITY_LABEL[v]}</Pill>
            ))}
          </Row>
          <Txt s={11} color={c.mute} style={{ marginTop: 6 }}>{VISIBILITY_HINT[post.visibility]}</Txt>
        </View>
      ) : null}

      {/* Photo */}
      {post.image_url ? (
        <img
          src={post.image_url}
          alt={title}
          style={{ width: '100%', height: 'auto', maxHeight: '62vh', objectFit: 'cover', borderRadius: 18, display: 'block', backgroundColor: c.line }}
        />
      ) : (
        <View style={{ backgroundColor: c.yellow, borderRadius: 18, alignItems: 'center', paddingVertical: 34 }}>
          <Txt s={40} w="800">{post.calories ?? '–'}</Txt>
          <Txt s={13} color={c.mute}>kcal</Txt>
          {post.pct_daily_goal != null ? <Txt s={13} w="700" style={{ marginTop: 6 }}>{post.pct_daily_goal}% of daily goal</Txt> : null}
        </View>
      )}

      {/* Title and full caption */}
      <View style={{ marginTop: 16 }}>
        <Txt s={20} w="800" style={{ lineHeight: 27 }}>{title}</Txt>
      </View>
      {/* Auto captions ("Just logged … · 250 kcal") repeat the chips below, so only show a caption the person wrote. */}
      {caption && caption !== title && !/^just logged\s/i.test(caption) ? (
        <View style={{ marginTop: 6 }}>
          <Txt s={13} color="#4A5568" style={{ lineHeight: 19 }}>{caption}</Txt>
        </View>
      ) : null}

      {/* Nutrition */}
      <Row style={{ gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
        {post.calories != null ? <Stat>{post.calories} kcal</Stat> : null}
        {post.protein_g ? <Stat>{Math.round(Number(post.protein_g))}g protein</Stat> : null}
        {post.pct_daily_goal != null ? <Stat>{post.pct_daily_goal}% of daily target</Stat> : null}
      </Row>

      {tags.length ? (
        <Row style={{ gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
          {tags.map((t) => (
            <View key={t.label} style={{ backgroundColor: t.bg, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 }}>
              <Txt s={11} w="700" color={t.color}>#{t.label}</Txt>
            </View>
          ))}
        </Row>
      ) : null}

      <View style={{ marginTop: 12 }}>
        <Txt s={12} color={c.mute}>{date}</Txt>
      </View>

      {/* Place */}
      {post.location_name && post.location_name !== 'Daily progress' ? (
        <Row style={{ marginTop: 14, backgroundColor: c.card, borderRadius: 16, borderWidth: 1, borderColor: c.line, padding: 12, gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: c.green, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="pin" size={20} color={c.dark} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt w="800" numberOfLines={1}>{post.location_name}</Txt>
            <Txt s={11} color={c.mute}>Where it was eaten</Txt>
          </View>
        </Row>
      ) : null}

      {/* Comments */}
      <View style={{ marginTop: 22, marginBottom: 8 }}>
        <Txt s={15} w="800">Comments{post.comments.length ? ` (${post.comments.length})` : ''}</Txt>
      </View>
      {post.comments.length === 0 ? (
        <View><Txt s={12} color={c.mute}>No comments yet. Say something nice!</Txt></View>
      ) : (
        post.comments.map((cm, i) => (
          <Row key={i} style={{ alignItems: 'flex-start', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderColor: c.line }}>
            <Avatar size={26} label={cm.author.replace(/^@+/, '').charAt(0).toUpperCase()} />
            <View style={{ flex: 1 }}>
              <Txt s={12} w="700">@{cm.author.replace(/^@+/, '')}</Txt>
              <Txt s={13} style={{ marginTop: 1 }}>{cm.content}</Txt>
            </View>
          </Row>
        ))
      )}

      {/* Spacer so the last comment is not hidden behind the bar */}
      <View style={{ height: 90 }} />

      {/* Bottom bar: like, comment */}
      <View
        style={{
          position: 'fixed' as any,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 3,
          backgroundColor: c.card,
          borderTopWidth: 1,
          borderColor: c.line,
          paddingBottom: 'env(safe-area-inset-bottom)' as any,
        }}
      >
        <Row style={{ maxWidth: 580, width: '100%', marginHorizontal: 'auto' as any, paddingHorizontal: 12, paddingVertical: 8, gap: 8 }}>
          <TextInput
            ref={inputRef}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => void send()}
            placeholder="Add a comment…"
            placeholderTextColor="#94A3B8"
            maxLength={500}
            style={{ flex: 1, minWidth: 0, backgroundColor: c.bg, borderRadius: 999, paddingHorizontal: 14, height: 40, fontSize: 13, color: c.ink, outlineStyle: 'none' } as any}
          />
          {draft.trim() ? (
            <Pressable onPress={() => void send()} accessibilityLabel="Post comment" style={{ paddingHorizontal: 10, minHeight: 40, justifyContent: 'center', cursor: 'pointer' } as any}>
              <Txt w="800" color={c.dark}>{sending ? '…' : 'Post'}</Txt>
            </Pressable>
          ) : (
            <>
              <BarButton icon={post.liked_by_me ? 'heartFill' : 'heart'} color={post.liked_by_me ? '#E05D5D' : c.ink} label={post.liked_by_me ? 'Unlike' : 'Like'} count={post.like_count} onPress={() => void like()} />
              <BarButton icon="comment" color={c.ink} label="Comment" count={post.comments.length} onPress={() => inputRef.current?.focus?.()} />
            </>
          )}
        </Row>
      </View>
    </>
  );
}

function Stat({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 }}>
      <Txt s={12} w="700">{children}</Txt>
    </View>
  );
}

function BarButton({ icon, color, label, count, onPress }: { icon: string; color: string; label: string; count: number; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`${label} (${count})`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40, paddingHorizontal: 8, cursor: 'pointer' } as any}
    >
      <Icon name={icon} size={20} color={color} />
      <Txt s={13} w="700">{count}</Txt>
    </Pressable>
  );
}
