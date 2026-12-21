import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, TextInput, Pressable } from 'react-native-web';
import { useApp, type SocialPost } from '../context/AppContext';
import { useSocial } from '../hooks/useSocial';
import type { FeedFilter, FeedTab, Visibility } from '../services/socialService';
import FeedPostCard, { getFoodTags } from './FeedPostCard';
import { stripTranslatedChinese } from '../utils/textSanitizer';
import { ExportCardModal } from './ExportCardModal';
import { ProfileLink, useProfileViewer } from './ProfileViewer';
import { Title, Row, Txt, Ring, Post, IconBox, Pill, Card, Btn, Icon, c } from '../ui';

// Member 5 · Social → Following and Discover tabs (SCRUM-61).
// Signed in: real posts from Supabase. Signed out: the original demo feed.

type ExtendedFilter =
  | FeedFilter
  | 'light_300'
  | 'balanced'
  | 'breakfast'
  | 'main_meal'
  | 'snacks'
  | 'malaysian';

const FILTERS: { key: ExtendedFilter; rpcFilter: FeedFilter; label: string }[] = [
  { key: 'all', rpcFilter: 'all', label: 'All' },
  { key: 'under_500', rpcFilter: 'under_500', label: 'kcal < 500' },
  { key: 'light_300', rpcFilter: 'all', label: 'Light (< 300 kcal)' },
  { key: 'high_protein', rpcFilter: 'high_protein', label: 'High Protein' },
  { key: 'balanced', rpcFilter: 'all', label: 'Balanced' },
  { key: 'breakfast', rpcFilter: 'all', label: 'Breakfast' },
  { key: 'main_meal', rpcFilter: 'all', label: 'Lunch & Dinner' },
  { key: 'snacks', rpcFilter: 'all', label: 'Snacks' },
  { key: 'malaysian', rpcFilter: 'all', label: 'Malaysian' },
  { key: 'campus', rpcFilter: 'campus', label: 'Campus Eats' },
];

const searchStyle = {
  backgroundColor: '#fff',
  borderRadius: 999,
  height: 48,
  paddingHorizontal: 18,
  marginBottom: 12,
  borderWidth: 1,
  borderColor: c.line,
  fontSize: 13,
  outlineStyle: 'none',
} as any;

export default function SocialFeedTab({ tab, header }: { tab: FeedTab; header?: ReactNode }) {
  const { showToast } = useApp();
  const feed = useSocial(tab);
  const [selectedChip, setSelectedChip] = useState<ExtendedFilter>('all');
  const [showExportCard, setShowExportCard] = useState(false);

  // A follow, like or comment made on someone's profile page shows here too.
  const { changes } = useProfileViewer();
  const seenChanges = useRef(changes);
  useEffect(() => {
    if (changes === seenChanges.current) return;
    seenChanges.current = changes;
    void feed.reload();
  }, [changes, feed.reload]);

  const notify = (res: { success: boolean; message: string }) => {
    showToast(res.message);
    return res.success;
  };

  if (!feed.isLive && !feed.loading) return <DemoFeed tab={tab} header={header} />;

  const isFollowing = tab === 'following';

  const visiblePosts = isFollowing
    ? feed.posts
    : feed.posts.filter((post) => {
        const q = feed.search.trim().toLowerCase();
        if (q) {
          const hay = `${post.caption || ''} ${post.author_name || ''} ${post.location_name || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        const tags = getFoodTags({
          calories: post.calories,
          protein_g: post.protein_g,
          caption: post.caption,
          location: post.location_name,
        }).map((t) => t.label);
        if (selectedChip === 'under_500') return (post.calories ?? 0) > 0 && (post.calories ?? 0) < 500;
        if (selectedChip === 'high_protein') return tags.includes('High Protein');
        if (selectedChip === 'light_300') return tags.includes('Light (< 300 kcal)');
        if (selectedChip === 'campus') return tags.includes('Campus Eats');
        if (selectedChip === 'balanced') return tags.includes('Balanced');
        if (selectedChip === 'breakfast') return tags.includes('Breakfast');
        if (selectedChip === 'main_meal') return tags.includes('Lunch & Dinner');
        if (selectedChip === 'snacks') return tags.includes('Snacks');
        if (selectedChip === 'malaysian') return tags.includes('Malaysian');
        return true;
      });

  return (
    <>
      {isFollowing ? (
        <Title
          title="Better together."
          sub="A little inspiration from your people."
          right={<IconBox label="rotate" onPress={() => void feed.reload()} />}
        />
      ) : (
        <Title
          title="Find your next favourite."
          sub="Fresh ideas, from campus and beyond."
          right={<IconBox label="rotate" onPress={() => void feed.reload()} />}
        />
      )}
      {header}

      {/* Following: progress rings for me and my squad */}
      {isFollowing && feed.people.length > 0 ? (
        <Row style={{ justifyContent: 'space-around', marginBottom: 20, flexWrap: 'wrap', gap: 8 }}>
          {feed.people.map((p) => (
            <ProfileLink key={p.user_id} userId={p.user_id} name={p.name} style={{ alignItems: 'center', width: 70 }}>
              <Ring size={56} label={`${p.pct_today}%`} progress={Math.min(p.pct_today, 100) / 100} />
              <Txt s={12} w="700" style={{ marginTop: 6 }} numberOfLines={1}>{p.is_me ? 'You' : p.name}</Txt>
              <Txt s={10} color={c.mute}>today</Txt>
            </ProfileLink>
          ))}
        </Row>
      ) : null}

      {isFollowing ? (
        <ShareCard
          onShare={async (caption, v) => notify(await feed.share(caption, v))}
          onExportExternal={() => setShowExportCard(true)}
        />
      ) : null}

      {/* Discover: search and filters */}
      {!isFollowing ? (
        <>
          <TextInput
            placeholder="Search food (e.g. Penang), people or spots..."
            placeholderTextColor="#94A3B8"
            value={feed.search}
            onChangeText={feed.setSearch}
            style={searchStyle}
          />
          <Row style={{ marginBottom: 14, gap: 6, flexWrap: 'wrap' }}>
            {FILTERS.map((f) => (
              <Pill
                key={f.key}
                active={selectedChip === f.key}
                onPress={() => {
                  setSelectedChip(f.key);
                  feed.setFilter(f.rpcFilter);
                }}
              >
                {f.label}
              </Pill>
            ))}
          </Row>
        </>
      ) : null}

      {feed.error ? (
        <Card bg={c.red} style={{ marginBottom: 16 }}>
          <Txt w="700">Couldn't load the feed</Txt>
          <Txt s={12} color={c.mute} style={{ marginVertical: 6 }}>{feed.error}</Txt>
          <Pill onPress={() => void feed.reload()}>Try again</Pill>
        </Card>
      ) : null}

      {feed.loading && visiblePosts.length === 0 ? <Txt color={c.mute}>Loading posts…</Txt> : null}

      {visiblePosts.map((post) => (
        <FeedPostCard
          key={post.post_id}
          post={post}
          onLike={() => void feed.toggleLike(post)}
          onComment={async (text) => notify(await feed.comment(post, text))}
          onFollow={async () => notify(await feed.toggleFollow(post))}
          onVisibility={async (v) => notify(await feed.changeVisibility(post, v))}
        />
      ))}

      {!feed.loading && visiblePosts.length === 0 && !feed.error ? (
        <Card bg={c.green} style={{ marginBottom: 16 }}>
          {isFollowing ? (
            <>
              <Txt w="800">Your feed is quiet.</Txt>
              <Txt s={12} color={c.mute} style={{ marginTop: 2 }}>
                Follow people from Discover, or join a squad in Groups, to see their meals here.
              </Txt>
            </>
          ) : (
            <>
              <Txt w="800">No posts match.</Txt>
              <Txt s={12} color={c.mute} style={{ marginTop: 2 }}>Try another search or filter.</Txt>
            </>
          )}
        </Card>
      ) : null}

      {isFollowing && feed.posts.length > 0 ? (
        <View style={{ alignSelf: 'center', marginVertical: 16 }}>
          <Pill bg={c.green} icon="check">You're all caught up with your circle</Pill>
        </View>
      ) : null}

      <ExportCardModal visible={showExportCard} onClose={() => setShowExportCard(false)} />
    </>
  );
}

// SCRUM-25: share today's progress card, choosing who sees it.
function ShareCard({
  onShare,
  onExportExternal,
}: {
  onShare: (caption: string, visibility: Visibility) => Promise<boolean>;
  onExportExternal: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('circle');
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <Card
        bg={c.yellow}
        style={{
          width: '94%',
          alignSelf: 'center',
          marginBottom: 16,
          paddingVertical: 14,
          paddingHorizontal: 16,
        }}
      >
        <Row style={{ justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <Row style={{ alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 10,
                backgroundColor: '#DDF0D3',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="share" size={15} color="#166534" />
            </View>
            <Txt s={14} w="800">Share Today's Progress</Txt>
          </Row>
          <Txt
            s={11}
            color={c.mute}
            style={{ flex: 1, textAlign: 'right' }}
            numberOfLines={2}
          >
            Let your squad cheer you on
          </Txt>
        </Row>

        <Row style={{ gap: 10, marginTop: 14 }}>
          <Pressable
            onPress={onExportExternal}
            style={({ pressed }: { pressed: boolean }) => ({
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: c.card,
              paddingVertical: 9,
              paddingHorizontal: 12,
              borderRadius: 999,
              opacity: pressed ? 0.78 : 1,
              cursor: 'pointer' as any,
            })}
          >
            <Icon name="share" size={14} color={c.ink} />
            <Txt s={12} w="700" color={c.ink}>Export</Txt>
          </Pressable>

          <Pressable
            onPress={() => setOpen(true)}
            style={({ pressed }: { pressed: boolean }) => ({
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: c.card,
              paddingVertical: 9,
              paddingHorizontal: 12,
              borderRadius: 999,
              opacity: pressed ? 0.78 : 1,
              cursor: 'pointer' as any,
            })}
          >
            <Txt s={12} w="700" color={c.ink}>Share</Txt>
            <Icon name="arrow" size={14} color={c.ink} />
          </Pressable>
        </Row>
      </Card>
    );
  }

  return (
    <Card bg={c.yellow} style={{ width: '94%', alignSelf: 'center', marginBottom: 16 }}>
      <Txt w="800" style={{ marginBottom: 8 }}>Share Today's Progress</Txt>
      <TextInput
        value={caption}
        onChangeText={setCaption}
        placeholder="Say something (optional)"
        placeholderTextColor="#94A3B8"
        maxLength={200}
        style={{ ...searchStyle, height: 42, marginBottom: 10 }}
      />
      <Txt s={11} color={c.mute} style={{ marginBottom: 6 }}>Who can see it?</Txt>
      <Row style={{ gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        <Pill icon="users" active={visibility === 'circle'} onPress={() => setVisibility('circle')}>My squad</Pill>
        <Pill icon="globe" active={visibility === 'public'} onPress={() => setVisibility('public')}>Everyone</Pill>
      </Row>
      <Row style={{ gap: 8 }}>
        <Btn
          bg={c.card}
          style={{ flex: 1 }}
          onPress={() => {
            setOpen(false);
            setCaption('');
          }}
        >
          Cancel
        </Btn>
        <Btn
          bg={c.green}
          style={{ flex: 1 }}
          onPress={async () => {
            if (busy) return;
            setBusy(true);
            const ok = await onShare(caption, visibility);
            setBusy(false);
            if (ok) {
              setOpen(false);
              setCaption('');
            }
          }}
        >
          {busy ? 'Sharing…' : 'Share'}
        </Btn>
      </Row>
    </Card>
  );
}

// The original prototype feed, shown when nobody is signed in.
function DemoFeed({ tab, header }: { tab: FeedTab; header?: ReactNode }) {
  const { followingPosts, discoverPosts, toggleLikePost, addPostComment, showToast } = useApp();
  const [demoSearch, setDemoSearch] = useState('');
  const [demoFilter, setDemoFilter] = useState<ExtendedFilter>('all');
  const [showExportCard, setShowExportCard] = useState(false);
  const isDiscover = tab === 'discover';

  const demoPenangExtras: SocialPost[] = isDiscover
    ? [
        {
          id: 'demo_penang_1',
          user: 'Mei Ling · Penang Heritage',
          place: 'Lunch snap · 1:05 PM',
          kcal: '420 kcal',
          pct: '23% of daily target',
          caption: 'Penang Asam Laksa with fresh mackerel & pineapple — tangy, light, and high protein!',
          likes: 34,
          liked: false,
          comments: ['Love Penang Asam Laksa!'],
        },
        {
          id: 'demo_penang_2',
          user: 'Daniel Tan · Campus Cafe',
          place: 'Dinner · 7:15 PM',
          kcal: '480 kcal',
          pct: '26% of daily target',
          caption: 'Penang White Curry Mee (less santan) + extra poached chicken breast.',
          likes: 27,
          liked: false,
          comments: ['Great protein swap!'],
        },
      ]
    : [];

  const allPosts = isDiscover ? [...discoverPosts, ...demoPenangExtras] : followingPosts;

  const filteredPosts = isDiscover
    ? allPosts.filter((post) => {
        const kcalNum = parseInt(String(post.kcal || '').replace(/[^0-9]/g, ''), 10) || 0;
        const tags = getFoodTags({
          calories: kcalNum,
          caption: post.caption,
          location: `${post.user} ${post.place}`,
        }).map((t) => t.label);

        const q = demoSearch.trim().toLowerCase();
        if (q) {
          const hay = `${post.caption || ''} ${post.user || ''} ${post.place || ''} ${tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (demoFilter === 'under_500') return kcalNum > 0 && kcalNum < 500;
        if (demoFilter === 'high_protein') return tags.includes('High Protein');
        if (demoFilter === 'light_300') return tags.includes('Light (< 300 kcal)');
        if (demoFilter === 'campus') return tags.includes('Campus Eats');
        if (demoFilter === 'balanced') return tags.includes('Balanced');
        if (demoFilter === 'breakfast') return tags.includes('Breakfast');
        if (demoFilter === 'main_meal') return tags.includes('Lunch & Dinner');
        if (demoFilter === 'snacks') return tags.includes('Snacks');
        if (demoFilter === 'malaysian') return tags.includes('Malaysian');
        return true;
      })
    : allPosts;

  return (
    <>
      <Title
        title={isDiscover ? 'Find your next favourite.' : 'Better together.'}
        sub={isDiscover ? 'Fresh ideas, from campus and beyond.' : 'A little inspiration from your people.'}
        right={<IconBox label="bell" onPress={() => showToast('Sign in to see your own feed')} />}
      />
      {header}
      {isDiscover ? (
        <>
          <TextInput
            placeholder="Search food (e.g. Penang), people or spots..."
            placeholderTextColor="#94A3B8"
            value={demoSearch}
            onChangeText={setDemoSearch}
            style={searchStyle}
          />
          <Row style={{ marginBottom: 14, gap: 6, flexWrap: 'wrap' }}>
            {FILTERS.map((f) => (
              <Pill key={f.key} active={demoFilter === f.key} onPress={() => setDemoFilter(f.key)}>
                {f.label}
              </Pill>
            ))}
          </Row>
        </>
      ) : null}
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8 }}>
        <Txt s={12} color={c.mute} style={{ flex: 1 }}>
          Showing demo data. Sign in to see your own feed.
        </Txt>
        <Pill bg={c.yellow} icon="share" onPress={() => setShowExportCard(true)}>Export card</Pill>
      </Row>
      {filteredPosts.map((post) => {
        const cleanCaption = stripTranslatedChinese(post.caption);
        const kcalNum = parseInt(String(post.kcal || '').replace(/[^0-9]/g, ''), 10) || 0;
        const tags = getFoodTags({
          calories: kcalNum,
          caption: cleanCaption,
          location: `${post.user} ${post.place}`,
        });
        return (
          <View key={post.id}>
            <Post
              user={post.user}
              place={post.place}
              kcal={post.kcal}
              pct={post.pct}
              caption={cleanCaption}
              streak={post.streak}
              avatarUrl={post.avatarUrl}
              image={post.image_url || post.image}
              likes={post.likes}
              liked={post.liked}
              comments={post.comments}
              onLike={() => toggleLikePost(post.id, isDiscover)}
              onAddComment={(text) => addPostComment(post.id, text, isDiscover)}
              tags={tags}
            />
          </View>
        );
      })}
      {filteredPosts.length === 0 ? (
        <Card bg={c.green} style={{ marginBottom: 16 }}>
          <Txt w="800">No posts match.</Txt>
          <Txt s={12} color={c.mute} style={{ marginTop: 2 }}>Try another search or filter.</Txt>
        </Card>
      ) : null}
      <ExportCardModal visible={showExportCard} onClose={() => setShowExportCard(false)} />
    </>
  );
}
