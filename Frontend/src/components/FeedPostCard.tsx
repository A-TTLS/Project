import React, { useState } from 'react';
import { View, TextInput, Pressable } from 'react-native-web';
import type { FeedPost, Visibility } from '../services/socialService';
import { ProfileLink } from './ProfileViewer';
import { stripTranslatedChinese } from '../utils/textSanitizer';
import { Row, Txt, Avatar, Pill, Card, c, Icon } from '../ui';
import { streakText } from '../utils/streakText';

// Member 5 · One post in the Following or Discover feed (SCRUM-64).
// Authors also get the "who can see this" switch (SCRUM-27).

// The same three choices everywhere a post is made or edited (SCRUM-82).
// 'circle' reaches followers and squadmates (member3_followers_visibility.sql).
export const VISIBILITY_LABEL: Record<Visibility, string> = {
  public: 'Everyone',
  circle: 'Followers',
  private: 'Only me',
};

export const VISIBILITY_HINT: Record<Visibility, string> = {
  public: 'Shows in Discover and in your followers\' Following.',
  circle: 'Only your followers and squad, in their Following.',
  private: 'Only you, on your profile.',
};

export const VISIBILITY_OPTIONS: Visibility[] = ['public', 'circle', 'private'];

export const VISIBILITY_ICON: Record<Visibility, string> = {
  public: 'globe',
  circle: 'users',
  private: 'lock',
};

export function timeAgo(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export interface FoodTag {
  label: string;
  bg: string;
  color: string;
}

export function getFoodTags(opts: {
  calories?: number | null;
  protein_g?: number | null;
  caption?: string | null;
  location?: string | null;
}): FoodTag[] {
  const tags: FoodTag[] = [];
  const kcal = Number(opts.calories) || 0;
  const protein = Number(opts.protein_g) || 0;
  const text = `${opts.caption || ''} ${opts.location || ''}`.toLowerCase();

  if (kcal > 0 && kcal < 300) {
    tags.push({ label: 'Light (< 300 kcal)', bg: '#ECFDF5', color: '#047857' });
  } else if (kcal > 0 && kcal < 500) {
    tags.push({ label: 'kcal < 500', bg: '#E0F2FE', color: '#0369A1' });
  }

  if (
    protein >= 20 ||
    text.includes('high protein') ||
    text.includes('protein') ||
    text.includes('chicken') ||
    text.includes('salmon') ||
    text.includes('egg')
  ) {
    tags.push({ label: 'High Protein', bg: '#FEF3C7', color: '#B45309' });
  }

  if (
    text.includes('utm') ||
    text.includes('campus') ||
    text.includes('arked') ||
    text.includes('sub6') ||
    text.includes('scholar') ||
    text.includes('cafe')
  ) {
    tags.push({ label: 'Campus Eats', bg: '#DCFCE7', color: '#15803D' });
  }

  if (kcal >= 300 && kcal <= 650) {
    tags.push({ label: 'Balanced', bg: '#F3E8FF', color: '#7E22CE' });
  }

  if (
    text.includes('breakfast') ||
    text.includes('toast') ||
    text.includes('oat') ||
    text.includes('avocado') ||
    text.includes('morning')
  ) {
    tags.push({ label: 'Breakfast', bg: '#FEF9C3', color: '#A16207' });
  }

  if (
    text.includes('lunch') ||
    text.includes('dinner') ||
    text.includes('nasi') ||
    text.includes('mee') ||
    text.includes('laksa') ||
    text.includes('bowl')
  ) {
    tags.push({ label: 'Lunch & Dinner', bg: '#FFE4E6', color: '#BE123C' });
  }

  if (
    text.includes('snack') ||
    text.includes('yogurt') ||
    text.includes('fruit') ||
    text.includes('chia') ||
    text.includes('drink') ||
    text.includes('americano')
  ) {
    tags.push({ label: 'Snacks', bg: '#FCE7F3', color: '#BE185D' });
  }

  if (
    text.includes('penang') ||
    text.includes('nasi') ||
    text.includes('mee') ||
    text.includes('laksa') ||
    text.includes('roti') ||
    text.includes('teh') ||
    text.includes('kopi') ||
    text.includes('ayam') ||
    text.includes('santan')
  ) {
    tags.push({ label: 'Malaysian', bg: '#FFEDD5', color: '#C2410C' });
  }

  return tags;
}

interface Props {
  post: FeedPost;
  onLike: () => void;
  onComment: (text: string) => Promise<boolean>;
  onFollow: () => void;
  onVisibility: (visibility: Visibility) => void;
}

export default function FeedPostCard({ post, onLike, onComment, onFollow, onVisibility }: Props) {
  const [draft, setDraft] = useState('');
  const [showAllComments, setShowAllComments] = useState(false);
  const [editingVisibility, setEditingVisibility] = useState(false);

  const comments = showAllComments ? post.comments : post.comments.slice(-2);
  const place = [post.location_name?.trim(), timeAgo(post.created_at)].filter(Boolean).join(' · ');
  const displayCaption = post.caption ? stripTranslatedChinese(post.caption) : null;

  const send = async () => {
    if (!draft.trim()) return;
    if (await onComment(draft)) setDraft('');
  };

  return (
    <Card style={{ marginBottom: 16 }}>
      {/* Author */}
      <Row style={{ justifyContent: 'space-between' }}>
        {/* SCRUM-79: tap the photo or name to visit their profile */}
        <ProfileLink userId={post.author_id} name={post.author_name} style={{ flex: 1, marginRight: 8, flexDirection: 'row', alignItems: 'center' }}>
          {post.author_avatar ? (
            <img
              src={post.author_avatar}
              alt=""
              style={{ width: 36, height: 36, borderRadius: 18, objectFit: 'cover' }}
            />
          ) : (
            <Avatar size={36} label={post.author_name.charAt(0)} />
          )}
          <View style={{ marginLeft: 10, flex: 1 }}>
            <Txt w="700" numberOfLines={1}>
              {post.is_me ? 'You' : post.author_name}
              {post.is_squadmate ? <Txt s={11} color={c.dark}>  · squad</Txt> : null}
            </Txt>
            <Txt s={11} color={c.mute} numberOfLines={1}>{place}</Txt>
          </View>
        </ProfileLink>

        {post.is_me ? (
          <Pill icon={VISIBILITY_ICON[post.visibility]} onPress={() => setEditingVisibility((v) => !v)}>{VISIBILITY_LABEL[post.visibility]} ▾</Pill>
        ) : (
          <Pill active={!post.is_following} onPress={onFollow}>
            {post.is_following ? 'Following' : '+ Follow'}
          </Pill>
        )}
      </Row>

      {/* Who can see this (author only) */}
      {post.is_me && editingVisibility ? (
        <View style={{ backgroundColor: c.bg, borderRadius: 12, padding: 10, marginTop: 10 }}>
          <Txt s={11} color={c.mute} style={{ marginBottom: 6 }}>Who can see this post?</Txt>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            {(['public', 'circle', 'private'] as Visibility[]).map((v) => (
              <Pill
                key={v}
                active={post.visibility === v}
                onPress={() => {
                  onVisibility(v);
                  setEditingVisibility(false);
                }}
              >
                {VISIBILITY_LABEL[v]}
              </Pill>
            ))}
          </Row>
        </View>
      ) : null}

      {/* Numbers */}
      <Row style={{ justifyContent: 'space-between', marginVertical: 10 }}>
        <Txt s={12} w="700">
          {post.calories ?? 0} kcal
          {post.protein_g ? <Txt s={12} color={c.mute}>  · {Math.round(Number(post.protein_g))}g protein</Txt> : null}
        </Txt>
        <Txt s={11} color={c.mute}>{post.pct_daily_goal ?? 0}% of daily target</Txt>
      </Row>

      {/* Food Tags */}
      {(() => {
        const tags = getFoodTags({
          calories: post.calories,
          protein_g: post.protein_g,
          caption: displayCaption,
          location: post.location_name,
        });
        if (!tags.length) return null;
        return (
          <Row style={{ gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {tags.map((t) => (
              <View
                key={t.label}
                style={{
                  backgroundColor: t.bg,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 999,
                }}
              >
                <Txt s={10} w="700" color={t.color}>
                  {t.label}
                </Txt>
              </View>
            ))}
          </Row>
        );
      })()}

      {/* Photo */}
      {post.image_url ? (
        <View style={{ width: '100%', height: 200, borderRadius: 16, overflow: 'hidden', backgroundColor: c.block }}>
          <img
            src={post.image_url}
            alt={displayCaption || 'Meal photo'}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </View>
      ) : null}

      {/* Likes, streak, caption */}
      <Row style={{ marginTop: 10, justifyContent: 'space-between' }}>
        <Pressable onPress={onLike} accessibilityLabel={post.liked_by_me ? 'Unlike' : 'Like'} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingRight: 8 } as any}>
          <Icon name={post.liked_by_me ? 'heartFill' : 'heart'} size={18} color={post.liked_by_me ? '#E05D5D' : c.mute} />
          <Txt s={12} w="600">{post.like_count} {post.like_count === 1 ? 'like' : 'likes'}</Txt>
        </Pressable>
        <Row style={{ alignItems: 'center', gap: 4 }}>
          <Icon name="flame" size={13} color={c.mute} />
          <Txt s={12} color={c.mute}>{streakText(post.author_streak, post.is_me)}</Txt>
        </Row>
      </Row>
      {displayCaption ? <Txt s={13} style={{ marginVertical: 8 }}>{displayCaption}</Txt> : null}

      {/* Comments */}
      {post.comments.length > 2 && !showAllComments ? (
        <Pressable onPress={() => setShowAllComments(true)}>
          <Txt s={11} color={c.mute} style={{ marginBottom: 4 }}>View all {post.comments.length} comments</Txt>
        </Pressable>
      ) : null}
      {comments.map((cm, i) => (
        <Row key={i} style={{ backgroundColor: c.bg, borderRadius: 10, padding: 8, marginBottom: 4 }}>
          <Txt s={11}>
            <Txt s={11} w="700">{cm.author.startsWith('@') ? cm.author : `@${cm.author}`}</Txt>  {cm.content}
          </Txt>
        </Row>
      ))}

      <Row style={{ marginTop: 8, gap: 8 }}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={send}
          placeholder="Add a comment…"
          placeholderTextColor="#94A3B8"
          maxLength={500}
          style={{
            flex: 1,
            backgroundColor: c.bg,
            borderRadius: 999,
            paddingHorizontal: 14,
            paddingVertical: 8,
            fontSize: 12,
            color: c.ink,
            outlineStyle: 'none',
          } as any}
        />
        <Pressable onPress={send} style={{ justifyContent: 'center', paddingHorizontal: 6 }}>
          <Txt s={12} w="700" color={draft.trim() ? c.dark : c.mute}>Post</Txt>
        </Pressable>
      </Row>
    </Card>
  );
}
