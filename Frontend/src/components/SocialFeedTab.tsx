import React, { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { View, TextInput, Pressable } from 'react-native-web';
import { useApp, type SocialPost } from '../context/AppContext';
import { useSocial } from '../hooks/useSocial';
import type { FeedFilter, FeedPost, FeedTab, Visibility } from '../services/socialService';
import { getFoodTags } from './FeedPostCard';
import { MasonryGrid, PostGridTile } from './PostGrid';
import { stripTranslatedChinese } from '../utils/textSanitizer';
import { ExportCardModal } from './ExportCardModal';
import { ProfileLink, useProfileViewer } from './ProfileViewer';
import { ShareDayButton } from './ShareDaySheet';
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

export default function SocialFeedTab({ tab, header, onFindPeople }: { tab: FeedTab; header?: ReactNode; onFindPeople?: () => void }) {
  const { showToast } = useApp();
  const feed = useSocial(tab);
  const [selectedChip, setSelectedChip] = useState<ExtendedFilter>('all');
  // SCRUM-84: filter by where the meal was eaten (SCRUM-83 adds the place).
  const [place, setPlace] = useState<string | null>(null);
  const [showPlaces, setShowPlaces] = useState(false);
  const places = useMemo(() => countPlaces(feed.posts), [feed.posts]);

  // A follow, like or comment made on someone's profile page shows here too.
  const { changes, openPost } = useProfileViewer();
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

  // The same filters on both tabs; search is on Discover only.
  const visiblePosts = feed.posts.filter((post) => {
    if (place && placeKey(post.location_name) !== placeKey(place)) return false;
    const q = isFollowing ? '' : feed.search.trim().toLowerCase();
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

  const filtering = selectedChip !== 'all' || place !== null;
  const clearFilters = () => {
    setSelectedChip('all');
    feed.setFilter('all');
    setPlace(null);
  };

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
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 18, marginInline: -4, padding: '2px 4px 6px', scrollbarWidth: 'none' }}>
          {feed.people.map((p) => (
            <ProfileLink key={p.user_id} userId={p.user_id} name={p.name} style={{ alignItems: 'center', width: 70, flexShrink: 0 }}>
              <Ring size={56} label={`${p.pct_today}%`} progress={Math.min(p.pct_today, 100) / 100} />
              <Txt s={12} w="700" style={{ marginTop: 6 }} numberOfLines={1}>{p.is_me ? 'You' : p.name}</Txt>
              <Txt s={10} color={c.mute}>today</Txt>
            </ProfileLink>
          ))}
        </div>
      ) : null}

      {/* Both feeds: Discover suggests Everyone, Following suggests Followers. */}
      <ShareDayButton
        defaultVisibility={isFollowing ? 'circle' : 'public'}
        onPost={async (caption, v, card) => notify(await feed.share(caption, v, card))}
      />

      {/* Discover: search */}
      {!isFollowing ? (
        <TextInput
          placeholder="Search food (e.g. Penang), people or spots..."
          placeholderTextColor="#94A3B8"
          value={feed.search}
          onChangeText={feed.setSearch}
          style={searchStyle}
        />
      ) : null}

      {/* SCRUM-84: one row of filters that scrolls sideways, on both tabs */}
      <div
        role="toolbar"
        aria-label="Filter posts"
        style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 14, marginInline: -4, padding: '2px 4px 4px', scrollbarWidth: 'none' }}
      >
        <div style={{ flexShrink: 0 }}>
          <Pill icon="pin" active={place !== null} onPress={() => setShowPlaces(true)}>
            {place ? `${shorten(place)} ▾` : 'Location ▾'}
          </Pill>
        </div>
        {FILTERS.map((f) => (
          <div key={f.key} style={{ flexShrink: 0 }}>
            <Pill
              active={selectedChip === f.key}
              onPress={() => {
                setSelectedChip(f.key);
                feed.setFilter(f.rpcFilter);
              }}
            >
              {f.label}
            </Pill>
          </div>
        ))}
      </div>

      {showPlaces ? (
        <PlaceSheet
          places={places}
          selected={place}
          onPick={(p) => {
            setPlace(p);
            setShowPlaces(false);
          }}
          onClose={() => setShowPlaces(false)}
        />
      ) : null}

      {feed.error ? (
        <Card bg={c.red} style={{ marginBottom: 16 }}>
          <Txt w="700">Couldn't load the feed</Txt>
          <Txt s={12} color={c.mute} style={{ marginVertical: 6 }}>{feed.error}</Txt>
          <Pill onPress={() => void feed.reload()}>Try again</Pill>
        </Card>
      ) : null}

      {feed.loading && visiblePosts.length === 0 ? <Txt color={c.mute}>Loading posts…</Txt> : null}

      {/* SCRUM-82: two-column grid; tap a tile for the full post */}
      {visiblePosts.length > 0 ? (
        <MasonryGrid>
          {visiblePosts.map((post) => (
            <PostGridTile
              key={post.post_id}
              post={post}
              onOpen={() => openPost(post)}
              onLike={() => void feed.toggleLike(post)}
            />
          ))}
        </MasonryGrid>
      ) : null}

      {!feed.loading && visiblePosts.length === 0 && !feed.error ? (
        <Card bg={c.green} style={{ marginBottom: 16 }}>
          {isFollowing && !filtering ? (
            <>
              <Txt w="800">Your feed is quiet.</Txt>
              <Txt s={12} color={c.mute} style={{ marginTop: 2 }}>
                Follow people from Discover, or join a squad in Groups, to see their meals here.
              </Txt>
              {onFindPeople ? (
                <View style={{ marginTop: 10, alignSelf: 'flex-start' }}>
                  <Pill icon="users" onPress={onFindPeople}>Find people</Pill>
                </View>
              ) : null}
            </>
          ) : (
            <>
              <Txt w="800">No posts match.</Txt>
              <Txt s={12} color={c.mute} style={{ marginTop: 2 }}>Try another search or filter.</Txt>
            </>
          )}
          {filtering ? (
            <View style={{ marginTop: 10, alignSelf: 'flex-start' }}>
              <Pill icon="close" onPress={clearFilters}>Clear filters</Pill>
            </View>
          ) : null}
        </Card>
      ) : null}

      {isFollowing && visiblePosts.length > 0 && !filtering ? (
        <View style={{ alignSelf: 'center', marginVertical: 16 }}>
          <Pill bg={c.green} icon="check">You're all caught up with your circle</Pill>
        </View>
      ) : null}

      {/* Room so the floating Share my day button never covers the last posts. */}
      <View style={{ height: 56 }} />

    </>
  );
}

// ─── SCRUM-84 · Location filter ─────────────────────────────────────────────

/** "Share my day" posts carry this instead of a real place. */
const NOT_A_PLACE = new Set(['daily progress']);

function placeKey(name: string | null | undefined): string {
  return (name ?? '').trim().toLowerCase();
}

function shorten(name: string, max = 18): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

/** Places in the loaded posts, most posts first. */
function countPlaces(posts: FeedPost[]): { name: string; count: number }[] {
  const byKey = new Map<string, { name: string; count: number }>();
  for (const post of posts) {
    const key = placeKey(post.location_name);
    if (!key || NOT_A_PLACE.has(key)) continue;
    const entry = byKey.get(key);
    if (entry) entry.count += 1;
    else byKey.set(key, { name: post.location_name!.trim(), count: 1 });
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function PlaceSheet({
  places,
  selected,
  onPick,
  onClose,
}: {
  places: { name: string; count: number }[];
  selected: string | null;
  onPick: (place: string | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q ? places.filter((p) => p.name.toLowerCase().includes(q)) : places;

  const row = (label: string, value: string | null, count?: number) => {
    const active = placeKey(selected) === placeKey(value);
    return (
      <Pressable
        key={label}
        onPress={() => onPick(value)}
        accessibilityRole="button"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderColor: c.line, cursor: 'pointer' } as any}
      >
        <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: active ? c.yellow : c.green, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={value ? 'pin' : 'globe'} size={17} color={c.dark} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt w={active ? '800' : '600'} numberOfLines={1}>{label}</Txt>
          {count != null ? <Txt s={11} color={c.mute}>{count} {count === 1 ? 'post' : 'posts'}</Txt> : null}
        </View>
        {active ? <Icon name="check" size={18} color={c.dark} /> : null}
      </Pressable>
    );
  };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Filter by location" style={{ position: 'fixed', inset: 0, zIndex: 9500 }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)' }} />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          maxWidth: 580,
          maxHeight: '75vh',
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
        <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <View>
            <Txt s={17} w="800">Where was it eaten?</Txt>
            <Txt s={12} color={c.mute}>Places from the posts in this feed.</Txt>
          </View>
          <Pressable onPress={onClose} accessibilityLabel="Close" style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', cursor: 'pointer' } as any}>
            <Icon name="close" size={18} color={c.ink} />
          </Pressable>
        </Row>
        {places.length > 6 ? (
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Find a place"
            placeholderTextColor="#94A3B8"
            style={{ ...searchStyle, height: 42, marginBottom: 6, width: '100%' }}
          />
        ) : null}
        <div style={{ overflowY: 'auto', overscrollBehavior: 'contain' }}>
          {q ? null : row('Anywhere', null)}
          {shown.map((p) => row(p.name, p.name, p.count))}
          {places.length === 0 ? (
            <View style={{ paddingVertical: 18 }}>
              <Txt s={12} color={c.mute}>No places yet. Add one when you log a meal and it will show up here.</Txt>
            </View>
          ) : q && shown.length === 0 ? (
            <View style={{ paddingVertical: 18 }}>
              <Txt s={12} color={c.mute}>No place matches "{query.trim()}".</Txt>
            </View>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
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
