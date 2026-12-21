import React, { type ReactNode } from 'react';
import { View, Pressable } from 'react-native-web';
import type { FeedPost } from '../services/socialService';
import { ProfileLink } from './ProfileViewer';
import { VISIBILITY_LABEL } from './FeedPostCard';
import { Avatar, Icon, Row, Txt, c } from '../ui';
import { stripTranslatedChinese } from '../utils/textSanitizer';

// SCRUM-82 · Two-column feed, in the spirit of a food "moments" board:
// photos lead, each tile shows a short title, the author and likes, and
// tapping it opens the full post. Used by Following, Discover and profiles.

/** "Just logged Nasi Lemak for lunch 🍽️ · 520 kcal · 20g protein" → "Nasi Lemak for lunch 🍽️". */
export function postTitle(caption: string | null | undefined): string {
  const text = stripTranslatedChinese(caption || '').trim();
  if (!text) return '';
  return text.replace(/^just logged\s+/i, '').split(' · ')[0].trim();
}

/**
 * Two columns where each tile keeps its own height, so photos are not cropped
 * to one shape. Tiles alternate left, right, left… so the newest two posts sit
 * side by side at the top.
 */
export function MasonryGrid({ children }: { children: ReactNode }) {
  const items = React.Children.toArray(children);
  const column = (side: 0 | 1) => (
    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
      {items.filter((_, i) => i % 2 === side)}
    </div>
  );
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', width: '100%' }}>
      {column(0)}
      {column(1)}
    </div>
  );
}

export function PostGridTile({
  post,
  onOpen,
  onLike,
  showAuthor = true,
}: {
  post: FeedPost;
  onOpen: () => void;
  onLike?: () => void;
  showAuthor?: boolean;
}) {
  const title = postTitle(post.caption) || 'Shared my day';
  const kcal = post.calories ?? null;

  return (
    <div style={{ width: '100%' }}>
      <View
        style={{
          backgroundColor: c.card,
          borderRadius: 16,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: c.line,
        }}
      >
        <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Open post: ${title}`} style={{ cursor: 'pointer' } as any}>
          {post.image_url ? (
            <View style={{ position: 'relative' }}>
              <img
                src={post.image_url}
                alt=""
                loading="lazy"
                style={{ width: '100%', height: 'auto', minHeight: 120, maxHeight: 300, objectFit: 'cover', display: 'block', backgroundColor: c.line }}
              />
              {kcal != null && !isProgressCard(post) ? <KcalBadge kcal={kcal} /> : null}
            </View>
          ) : (
            // Posts without a photo (e.g. a shared day-progress card)
            <View style={{ backgroundColor: c.yellow, alignItems: 'center', justifyContent: 'center', paddingVertical: 26, paddingHorizontal: 10 }}>
              <Txt s={28} w="800">{kcal ?? '–'}</Txt>
              <Txt s={11} color={c.mute}>kcal</Txt>
              {post.pct_daily_goal != null ? (
                <View style={{ marginTop: 8, backgroundColor: 'rgba(255,255,255,0.7)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                  <Txt s={11} w="700">{post.pct_daily_goal}% of goal</Txt>
                </View>
              ) : null}
            </View>
          )}

          <View style={{ paddingHorizontal: 10, paddingTop: 9 }}>
            <Txt s={13} w="800" numberOfLines={2} style={{ lineHeight: 18 }}>{title}</Txt>
          </View>
        </Pressable>

        <Row style={{ paddingHorizontal: 10, paddingTop: 6, paddingBottom: 9, gap: 6 }}>
          {showAuthor ? (
            <ProfileLink userId={post.author_id} name={post.author_name} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Avatar size={20} uri={post.author_avatar} label={post.author_name.charAt(0).toUpperCase()} />
              <Txt s={11} color={c.mute} numberOfLines={1} style={{ flex: 1 }}>
                {post.is_me ? 'You' : post.author_name}
              </Txt>
            </ProfileLink>
          ) : (
            <View style={{ flex: 1 }}>
              {post.visibility !== 'public' ? (
                <Txt s={11} color={c.mute}>{VISIBILITY_LABEL[post.visibility]}</Txt>
              ) : null}
            </View>
          )}
          <Pressable
            onPress={onLike}
            disabled={!onLike}
            accessibilityLabel={post.liked_by_me ? 'Unlike' : 'Like'}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 28, paddingLeft: 4, cursor: onLike ? 'pointer' : 'default' } as any}
          >
            <Icon name={post.liked_by_me ? 'heartFill' : 'heart'} size={14} color={post.liked_by_me ? '#E05D5D' : c.mute} />
            <Txt s={11} color={c.mute}>{post.like_count}</Txt>
          </Pressable>
        </Row>
      </View>
    </div>
  );
}

/** "Share my day" posts: the photo is the progress card, which already shows kcal. */
export function isProgressCard(post: FeedPost): boolean {
  return post.location_name === 'Daily progress';
}

function KcalBadge({ kcal }: { kcal: number }) {
  return (
    <View
      style={{
        position: 'absolute',
        left: 8,
        top: 8,
        backgroundColor: 'rgba(255,255,255,0.92)',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 3,
      }}
    >
      <Txt s={11} w="800">{kcal} kcal</Txt>
    </View>
  );
}
