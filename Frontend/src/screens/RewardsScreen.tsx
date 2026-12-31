import React, { useState } from 'react';
import { View, ScrollView, Pressable, TextInput } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { useRewards } from '../hooks/useRewards';
import type { MissionType, Voucher } from '../services/rewardsService';
import {
  Screen,
  Row,
  Txt,
  Card,
  IconBox,
  Icon,
  Btn,
  Ph,
  SectionHead,
  Pill,
  c,
  ModalOverlay,
} from '../ui';
import { streakText } from '../utils/streakText';

interface RewardsScreenProps {
  onNavigate: (screen: string) => void;
}

/**
 * Minimalist "Sketch-style" Vector SVG Icons for Brands / Vouchers
 * Rendered with clean neutral slate strokes and subtle backgrounds.
 */
function BrandSketchIcon({ brand, title }: { brand?: string; title?: string }) {
  const text = `${brand || ''} ${title || ''}`.toLowerCase();

  // Coffee (ZUS Coffee, Starbucks, Coffee Bean)
  if (text.includes('coffee') || text.includes('zus') || text.includes('starbucks') || text.includes('latte')) {
    return (
      <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E2E8F0' }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#475569" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
          <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
          <line x1="6" y1="1" x2="6" y2="4" />
          <line x1="10" y1="1" x2="10" y2="4" />
          <line x1="14" y1="1" x2="14" y2="4" />
        </svg>
      </View>
    );
  }

  // Tea, Boba, Juice, Drinks (Tealive, Boost Juice, CHAGEE)
  if (text.includes('tea') || text.includes('tealive') || text.includes('chagee') || text.includes('juice') || text.includes('boost') || text.includes('smoothie') || text.includes('drink') || text.includes('boba')) {
    return (
      <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: '#F0FDF4', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#DCFCE7' }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#047857" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 21h10" />
          <path d="M12 21a7 7 0 0 1-7-7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v9a7 7 0 0 1-7 7Z" />
          <path d="M6 1h12" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="10" y1="11" x2="14" y2="11" />
        </svg>
      </View>
    );
  }

  // Fruits & Groceries (Jaya Grocer, Village Grocer, MBG Fruit Shop)
  if (text.includes('grocer') || text.includes('mbg') || text.includes('fruit') || text.includes('berry') || text.includes('produce')) {
    return (
      <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: '#F0FDF4', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#BBF7D0' }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#15803D" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-3.2 1.5-5 1.5S9.22 5 7 5a4.91 4.91 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z" />
          <path d="M10 2c1 .5 2 2 2 5" />
        </svg>
      </View>
    );
  }

  // Nuts & Snacks (Signature Market, llaollao)
  if (text.includes('signature market') || text.includes('pistachio') || text.includes('walnut') || text.includes('nuts') || text.includes('granola') || text.includes('trail mix') || text.includes('llaollao') || text.includes('yogurt')) {
    return (
      <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: '#FDF2F8', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FBCFE8' }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#BE185D" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3a7 7 0 0 0-7 7c0 4.5 3.5 9 7 11 3.5-2 7-6.5 7-11a7 7 0 0 0-7-7Z" />
          <circle cx="12" cy="10" r="2.5" />
        </svg>
      </View>
    );
  }

  // Bread & Bakery (Tedboy, Lavender, Verbena, Verrona)
  if (text.includes('bakery') || text.includes('bread') || text.includes('verbena') || text.includes('verrona') || text.includes('tedboy') || text.includes('lavender') || text.includes('sourdough') || text.includes('loaf')) {
    return (
      <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: '#FEFCE8', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FEF08A' }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#B45309" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 11a4 4 0 0 1 2-7.5h12a4 4 0 0 1 2 7.5V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8Z" />
          <path d="M9 7v4" />
          <path d="M15 7v4" />
        </svg>
      </View>
    );
  }

  // Quick Meals (FamilyMart, CU Mart, Onigiri, Bento)
  if (text.includes('familymart') || text.includes('cu mart') || text.includes('onigiri') || text.includes('bento') || text.includes('oden')) {
    return (
      <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: '#FFF7ED', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FED7AA' }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#C2410C" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="3" />
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="12" y1="12" x2="21" y2="12" />
        </svg>
      </View>
    );
  }

  // Salad, Healthy Bowls (Salad Atelier, The Fish Bowl, La Juiceria, Subway, GrabFood)
  if (text.includes('salad') || text.includes('atelier') || text.includes('bowl') || text.includes('juiceria') || text.includes('subway') || text.includes('grabfood') || text.includes('poke') || text.includes('healthy')) {
    return (
      <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: '#ECFDF5', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#A7F3D0' }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 20A7 7 0 0 1 4 13h16a7 7 0 0 1-7 7Z" />
          <path d="M12 9c-1.5-2.5-4-3-6-3 0 2.5 1 5 3 6" />
          <path d="M12 9c1.5-2.5 4-3 6-3 0 2.5-1 5-3 6" />
        </svg>
      </View>
    );
  }

  // Generic Treat / Gift Voucher Fallback
  return (
    <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E2E8F0' }}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#64748B" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 12v10H4V12" />
        <path d="M2 7h20v5H2z" />
        <path d="M12 22V7" />
        <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
        <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
      </svg>
    </View>
  );
}

// One shape for both live (Supabase) and demo data, so the layout below
// does not care where the numbers came from.
interface MissionView {
  key: string;
  missionId: string | null;
  title: string;
  subtitle: string;
  reward: number;
  progress: number;
  done: boolean;
  claimed: boolean;
}

interface VoucherView {
  id: string;
  brand: string;
  title: string;
  discount: string;
  points: number;
  color: string;
  quantity?: number;
  live?: Voucher;
}

interface WalletView {
  id: string;
  brand: string;
  title: string;
  code: string;
  expiry: string;
  status: string;
}

interface GroupedWalletView {
  key: string;
  brand: string;
  title: string;
  status: string;
  latestCode: string;
  latestExpiry: string;
  count: number;
  items: WalletView[];
}

const MISSION_TITLES: Record<MissionType, string> = {
  snap_3_meals: 'Snap 3 meals',
  steps_8000: 'Hit 8,000 steps',
  water_2000: 'Drink 2L water',
};

function missionSubtitle(type: MissionType, current: number, target: number): string {
  if (type === 'snap_3_meals') return `${current} of ${target} logged`;
  if (type === 'steps_8000') return `${current.toLocaleString()} of ${target.toLocaleString()} steps`;
  return `${current.toLocaleString()} of ${target.toLocaleString()} ml`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const VOUCHER_CATEGORIES = [
  'All',
  'Coffee',
  'Drinks',
  'Salad & Bowls',
  'Quick Meals',
  'Bread',
  'Nuts & Snacks',
  'Fruits & Groceries',
] as const;

type VoucherCategory = (typeof VOUCHER_CATEGORIES)[number];

const EXCLUDED_GENERIC_BRANDS = new Set(['campus cafe', 'healthy bowls', 'green grocer']);

function isExcludedVoucher(brand: string, title: string): boolean {
  const b = (brand || '').trim().toLowerCase();
  const t = (title || '').trim().toLowerCase();
  if (EXCLUDED_GENERIC_BRANDS.has(b)) return true;
  if (b === 'tealive' && (t.includes('free upsize') || t.includes('unsweetened tea') || t.includes('matcha'))) {
    return true;
  }
  return false;
}

function getVoucherCategories(brand: string, title: string): Array<Exclude<VoucherCategory, 'All'>> {
  const b = (brand || '').toLowerCase();
  const t = `${b} ${(title || '').toLowerCase()}`;

  if (b.includes('subway')) return ['Quick Meals', 'Salad & Bowls'];
  if (b.includes('starbucks') || b.includes('coffee bean') || b.includes('zus')) return ['Coffee'];
  if (b.includes('boost') || b.includes('chagee') || b.includes('tealive')) return ['Drinks'];
  if (b.includes('familymart') || b.includes('cu mart') || t.includes('onigiri') || t.includes('bento')) return ['Quick Meals'];
  if (b.includes('tedboy') || b.includes('lavender') || b.includes('verbena') || b.includes('verrona') || t.includes('bread') || t.includes('sourdough')) return ['Bread'];
  if (b.includes('signature market') || b.includes('llaollao') || t.includes('pistachio') || t.includes('granola') || t.includes('frozen yogurt')) return ['Nuts & Snacks'];
  if (b.includes('jaya grocer') || b.includes('village grocer') || b.includes('mbg') || t.includes('grocer') || t.includes('fruit shop')) return ['Fruits & Groceries'];
  if (b.includes('salad') || b.includes('fish bowl') || b.includes('juiceria') || b.includes('grabfood') || t.includes('salad') || t.includes('bowl')) return ['Salad & Bowls'];
  if (t.includes('coffee') || t.includes('brew')) return ['Coffee'];
  if (t.includes('tea') || t.includes('juice') || t.includes('smoothie')) return ['Drinks'];
  return ['Salad & Bowls'];
}

export default function RewardsScreen({ onNavigate }: RewardsScreenProps) {
  const demo = useApp();
  const rewards = useRewards();
  const [showWallet, setShowWallet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<VoucherCategory>('All');
  const [voucherSearch, setVoucherSearch] = useState('');
  const [showAllPartnerVouchers, setShowAllPartnerVouchers] = useState(false);
  const [showAllWallet, setShowAllWallet] = useState(false);
  const [expandedCodeGroups, setExpandedCodeGroups] = useState<Record<string, boolean>>({});

  const live = rewards.isLive;
  const snapPoints = live ? rewards.snapPoints : demo.snapPoints;
  const streakDays = live ? rewards.streakDays : demo.streakDays;
  const todayLabel = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  // ---- Missions -----------------------------------------------------------
  const demoMealsLogged = demo.todayMeals.filter((m) => m.logged).length;
  const missions: MissionView[] = live
    ? rewards.missions.map((m) => ({
      key: m.id,
      missionId: m.id,
      title: MISSION_TITLES[m.mission_type],
      subtitle: missionSubtitle(m.mission_type, m.current_progress, m.target_progress),
      reward: m.points_reward,
      progress: Math.min(1, m.current_progress / m.target_progress),
      done: m.is_completed,
      claimed: m.is_claimed,
    }))
    : [
      {
        key: 'demo-meals',
        missionId: null,
        title: MISSION_TITLES.snap_3_meals,
        subtitle: missionSubtitle('snap_3_meals', Math.min(3, demoMealsLogged), 3),
        reward: 50,
        progress: Math.min(1, demoMealsLogged / 3),
        done: demoMealsLogged >= 3,
        claimed: demoMealsLogged >= 3,
      },
      {
        key: 'demo-steps',
        missionId: null,
        title: MISSION_TITLES.steps_8000,
        subtitle: missionSubtitle('steps_8000', demo.stepsCount, 8000),
        reward: 30,
        progress: Math.min(1, demo.stepsCount / 8000),
        done: demo.stepsCount >= 8000,
        claimed: demo.stepsCount >= 8000,
      },
      {
        key: 'demo-water',
        missionId: null,
        title: MISSION_TITLES.water_2000,
        subtitle: missionSubtitle('water_2000', demo.waterMl, 2000),
        reward: 20,
        progress: Math.min(1, demo.waterMl / 2000),
        done: demo.waterMl >= 2000,
        claimed: demo.waterMl >= 2000,
      },
    ];

  // ---- Vouchers and wallet ---------------------------------------------------
  const SUBWAY_UPDATED_TITLE =
    'RM4 Off Any 6-Inch Sub Set (Chicken Teriyaki, Tuna, Roasted Chicken, Turkey Breast, Egg Mayo & Veggie Delite)';

  const liveVouchers: VoucherView[] = live
    ? rewards.vouchers
      .filter((v) => !isExcludedVoucher(v.brand, v.title))
      .map((v) => {
        const isSubway = (v.brand || '').trim().toLowerCase() === 'subway';
        return {
          id: v.id,
          brand: v.brand,
          title: isSubway ? SUBWAY_UPDATED_TITLE : v.title,
          discount: isSubway ? 'RM4 Off' : v.discount_label,
          points: isSubway ? 250 : v.points_cost,
          color: v.color_hex,
          live: v,
        };
      })
    : [];

  // Merge any newly curated catalog vouchers not yet seeded in Supabase so all real brands appear immediately
  const existingKeys = new Set(
    liveVouchers.map((v) => `${v.brand.trim().toLowerCase()}::${v.title.trim().toLowerCase()}`)
  );
  const hasLiveSubway = liveVouchers.some((v) => v.brand.trim().toLowerCase() === 'subway');
  const extraCatalogVouchers: VoucherView[] = demo.availableVouchers.filter((v) => {
    if (isExcludedVoucher(v.brand, v.title)) return false;
    if (hasLiveSubway && v.brand.trim().toLowerCase() === 'subway') return false;
    return !existingKeys.has(`${v.brand.trim().toLowerCase()}::${v.title.trim().toLowerCase()}`);
  });

      const rawVouchers: VoucherView[] = (live ? [...liveVouchers, ...extraCatalogVouchers] : demo.availableVouchers)
        .filter((v) => !isExcludedVoucher(v.brand, v.title));

      // Deduplicate by brand + title (case-insensitive) and track quantity
      const vouchers: VoucherView[] = (() => {
        const map = new Map<string, VoucherView>();
        for (const v of rawVouchers) {
          const key = `${v.brand.trim().toLowerCase()}::${v.title.trim().toLowerCase()}`;
          const existing = map.get(key);
          if (!existing) {
            map.set(key, { ...v, quantity: 1 });
          } else {
            existing.quantity = (existing.quantity || 1) + 1;
            if (!existing.live && v.live) existing.live = v.live;
          }
        }
        return Array.from(map.values()).sort((a, b) => {
          const byBrand = a.brand.localeCompare(b.brand, undefined, { sensitivity: 'base' });
          return byBrand !== 0 ? byBrand : a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
        });
      })();

      const searchQuery = voucherSearch.trim().toLowerCase();
      const filteredVouchers = vouchers.filter((v) => {
        const matchesCategory =
          selectedCategory === 'All' || getVoucherCategories(v.brand, v.title).includes(selectedCategory);
        if (!matchesCategory) return false;
        if (!searchQuery) return true;
        const haystack = `${v.brand} ${v.title} ${v.discount} ${v.live?.terms || ''}`.toLowerCase();
        return haystack.includes(searchQuery);
      });

      const visiblePartnerVouchers = showAllPartnerVouchers ? filteredVouchers : filteredVouchers.slice(0, 3);
      const hiddenPartnerCount = Math.max(0, filteredVouchers.length - 3);

      const wallet: WalletView[] = live
        ? rewards.wallet.map((w) => ({
          id: w.id,
          brand: w.brand || '',
          title: w.title,
          code: w.voucher_code,
          expiry: formatDate(w.expires_at),
          status: w.status,
        }))
        : demo.claimedVouchers.map((w) => ({ ...w, brand: w.brand || '', status: 'active' }));

      const activeWallet = wallet.filter((w) => w.status === 'active');

      const groupedWallet: GroupedWalletView[] = (() => {
        const map = new Map<string, GroupedWalletView>();
        for (const item of wallet) {
          const key = `${item.brand.trim().toLowerCase()}::${item.title.trim().toLowerCase()}`;
          const existing = map.get(key);
          if (!existing) {
            map.set(key, {
              key,
              brand: item.brand,
              title: item.title,
              status: item.status,
              latestCode: item.code,
              latestExpiry: item.expiry,
              count: 1,
              items: [item],
            });
          } else {
            existing.count += 1;
            existing.items.push(item);
            // Prefer an active code as the primary displayed code if the current primary isn't active
            if (existing.status !== 'active' && item.status === 'active') {
              existing.status = 'active';
              existing.latestCode = item.code;
              existing.latestExpiry = item.expiry;
            }
          }
        }
        return Array.from(map.values());
      })();

      const visibleGroupedWallet = showAllWallet ? groupedWallet : groupedWallet.slice(0, 3);
      const hiddenWalletCount = Math.max(0, groupedWallet.length - 3);

      // ---- Actions --------------------------------------------------------------
      const handleClaimMission = async (m: MissionView) => {
        if (!live || !m.missionId || !m.done || m.claimed || busy) return;
        setBusy(true);
        const res = await rewards.claim(m.missionId);
        setBusy(false);
        if (res.success) demo.showToast(`+${m.reward} SnapPoints · ${m.title}`);
        else demo.showToast(res.message);
      };

      const handleClaimVoucher = async (v: VoucherView) => {
        if (busy) return;
        if (live && v.live) {
          setBusy(true);
          const res = await rewards.redeem(v.live);
          setBusy(false);
          demo.showToast(res.message);
          return;
        }
        const res = demo.claimVoucher(v);
        if (!res.success) demo.showToast(res.message);
      };

      const missionPill = (m: MissionView) => {
        if (m.claimed) return <Pill active bg={c.mint}>Claimed</Pill>;
        if (m.done && live) {
          return (
            <Pill active bg={c.yellow} onPress={() => handleClaimMission(m)}>
              {`Claim +${m.reward}`}
            </Pill>
          );
        }
        return <Pill>{`+${m.reward} pts`}</Pill>;
      };

      return (
        <Screen hideTabBar onSelectTab={onNavigate}>
          {/* Top Header */}
          <Row style={{ alignItems: 'center', marginBottom: 12 }}>
            <IconBox size={40} label="arrowLeft" onPress={() => onNavigate('Home')} />
            <Txt s={22} w="800" style={{ flex: 1, marginHorizontal: 12 }}>
              Your feel-good perks.
            </Txt>
            <IconBox size={40} label="wallet" onPress={() => setShowWallet(true)} />
          </Row>

          <Txt s={12} color={c.mute} style={{ marginBottom: 14 }}>
            Turn your daily nutrition and activity consistency into real campus treats.
          </Txt>

          {!live && !rewards.loading && (
            <Txt s={11} color={c.mute} style={{ marginBottom: 10 }}>
              Showing demo data. Sign in to see your own rewards.
            </Txt>
          )}
          {rewards.error && (
            <Card bg="#fdecec" style={{ marginBottom: 16 }}>
              <Txt s={12} w="700">Could not load your rewards</Txt>
              <Txt s={11} color={c.mute} style={{ marginTop: 2 }}>{rewards.error}</Txt>
              <View style={{ marginTop: 8, alignSelf: 'flex-start' }}>
                <Pill onPress={() => void rewards.reload()}>Try again</Pill>
              </View>
            </Card>
          )}

          {/* SnapPoints Balance Card */}
          <Card bg={c.yellow} style={{ marginBottom: 16 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Txt s={12} w="700">Your SnapPoints</Txt>
            </Row>
            <Txt s={44} w="800" style={{ marginVertical: 8 }}>
              {rewards.loading && live ? '…' : snapPoints.toLocaleString()}
            </Txt>
            <Row style={{ alignItems: 'center', gap: 6, marginBottom: 14 }}>
              <Icon name="flame" size={14} color={c.ink} />
              <Txt s={12}>{streakText(streakDays, true)}</Txt>
            </Row>

            <Btn bg={c.card} onPress={() => setShowWallet(true)}>
              My Wallet · {activeWallet.length} active {activeWallet.length === 1 ? 'voucher' : 'vouchers'}
            </Btn>
          </Card>

          {/* Daily Missions */}
          <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 12 }}>
            <Txt s={18} w="800">Daily missions</Txt>
            <Txt s={11} color={c.mute}>Today · {todayLabel}</Txt>
          </Row>

          <Card style={{ marginBottom: 16 }}>
            {missions.map((m, i) => (
              <View key={m.key} style={{ marginBottom: i < missions.length - 1 ? 16 : 0 }}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Row style={{ flex: 1, alignItems: 'center' }}>
                    <IconBox size={32} label={m.done ? 'check' : 'target'} />
                    <View style={{ marginLeft: 10 }}>
                      <Txt w="700">{m.title}</Txt>
                      <Txt s={11} color={c.mute}>
                        {m.subtitle} · {m.claimed ? 'Claimed' : m.done ? 'Ready to claim!' : 'Keep going'}
                      </Txt>
                    </View>
                  </Row>
                  {missionPill(m)}
                </Row>

                <View style={{ height: 6, borderRadius: 3, backgroundColor: c.block, marginTop: 8, overflow: 'hidden' }}>
                  <View style={{ width: `${m.progress * 100}%`, height: 6, borderRadius: 3, backgroundColor: m.done ? c.dark : '#4ade80' }} />
                </View>
              </View>
            ))}
          </Card>

          {/* Partner Treats List */}
          <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 4 }}>
            <Txt s={18} w="800">Partner vouchers</Txt>
            <Txt s={11} color={c.mute}>{filteredVouchers.length} vouchers</Txt>
          </Row>
          <Txt s={11} color={c.mute} style={{ marginBottom: 10 }}>
            Turn your SnapPoints into realistic, fat-loss-friendly treats.
          </Txt>

          {/* Search Bar with Magnifying Glass Icon */}
          <Row
            style={{
              alignItems: 'center',
              backgroundColor: c.card,
              borderWidth: 1,
              borderColor: c.line,
              borderRadius: 14,
              paddingHorizontal: 12,
              paddingVertical: 8,
              marginBottom: 10,
              gap: 8,
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke={c.mute}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ flexShrink: 0 }}
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <TextInput
              value={voucherSearch}
              onChangeText={(text: string) => {
                setVoucherSearch(text);
                setShowAllPartnerVouchers(false);
              }}
              placeholder="Search brand or food (e.g. Subway, Tuna, Coffee)..."
              placeholderTextColor="#94A3B8"
              style={{
                flex: 1,
                fontSize: 13,
                color: c.ink,
                outlineStyle: 'none' as any,
              }}
            />
            {voucherSearch.length > 0 && (
              <Pressable
                accessibilityLabel="Clear search"
                onPress={() => {
                  setVoucherSearch('');
                  setShowAllPartnerVouchers(false);
                }}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: c.block,
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer' as any,
                }}
              >
                <Txt s={12} w="700" color={c.mute}>×</Txt>
              </Pressable>
            )}
          </Row>

          {/* Horizontal Category Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 14 }}
            contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
          >
            {VOUCHER_CATEGORIES.map((cat) => (
              <Pill
                key={cat}
                active={selectedCategory === cat}
                onPress={() => {
                  setSelectedCategory(cat);
                  setShowAllPartnerVouchers(false);
                }}
              >
                {cat}
              </Pill>
            ))}
          </ScrollView>

          {filteredVouchers.length === 0 ? (
            <Card style={{ marginBottom: 16, alignItems: 'center', paddingVertical: 24 }}>
              <Txt s={15} w="800">No vouchers found</Txt>
              <Txt s={12} color={c.mute} style={{ marginTop: 4, textAlign: 'center' }}>
                Try another keyword or switch back to the All category.
              </Txt>
              {(voucherSearch.length > 0 || selectedCategory !== 'All') && (
                <View style={{ marginTop: 10 }}>
                  <Pill
                    bg={c.yellow}
                    onPress={() => {
                      setVoucherSearch('');
                      setSelectedCategory('All');
                      setShowAllPartnerVouchers(false);
                    }}
                  >
                    Reset filters
                  </Pill>
                </View>
              )}
            </Card>
          ) : (
                      <>
                        {visiblePartnerVouchers.map((v) => {
                          const outOfStock = v.live?.stock === 0;
                          const affordable = snapPoints >= v.points;
                          return (
              <Card key={v.id} style={{ marginBottom: 16 }}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Row style={{ alignItems: 'center', flex: 1, marginRight: 8 }}>
                    <BrandSketchIcon brand={v.brand} title={v.title} />
                    <View style={{ marginLeft: 12, flex: 1 }}>
                      <Txt s={11} color={c.mute}>{v.brand}</Txt>
                      <Txt w="800" s={15}>{v.title}</Txt>
                    </View>
                  </Row>
                  <Row style={{ alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <View
                      style={{
                        backgroundColor: c.block,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 999,
                      }}
                    >
                      <Txt s={11} w="800" color={c.dark}>x{v.quantity || 1}</Txt>
                    </View>
                    <Pill bg={c.yellow}>{v.points} pts</Pill>
                  </Row>
                </Row>

                <Row style={{ justifyContent: 'space-between', marginVertical: 10 }}>
                  <Txt s={11} color={c.mute}>
                    {v.live?.stock != null ? `${v.live.stock} left` : 'In-store · Selected outlets'}
                  </Txt>
                  <Txt s={11} color={c.dark} w="600">Points available: {snapPoints}</Txt>
                </Row>

                <Btn
                  bg={affordable && !outOfStock ? c.yellow : c.block}
                  onPress={() => handleClaimVoucher(v)}
                >
                  {outOfStock
                    ? 'Out of stock'
                    : affordable
                      ? busy ? 'Claiming…' : 'Claim Voucher'
                      : `Need ${v.points - snapPoints} more pts`}
                </Btn>
              </Card>
                      );
          })}

                      {hiddenPartnerCount > 0 && (
                        <Pressable
                          onPress={() => setShowAllPartnerVouchers((prev) => !prev)}
                          style={({ pressed }: { pressed: boolean }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                            paddingVertical: 11,
                            marginBottom: 14,
                            borderRadius: 14,
                            backgroundColor: c.card,
                            borderWidth: 1,
                            borderColor: c.line,
                            opacity: pressed ? 0.78 : 1,
                            cursor: 'pointer' as any,
                          })}
                        >
                          <Txt s={12} w="700" color={c.ink}>
                            {showAllPartnerVouchers ? 'Show Less' : `Show More (${hiddenPartnerCount} more)`}
                          </Txt>
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke={c.ink}
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                      {showAllPartnerVouchers ? (
                        <polyline points="18 15 12 9 6 15" />
                      ) : (
                        <polyline points="6 9 12 15 18 9" />
                      )}
                    </svg>
                  </Pressable>
          )}
                </>
              )
            }

      <Txt s={10} color={c.mute} style={{ textAlign: 'center', marginTop: 8, marginBottom: 24 }}>
                Disclaimer: Partner vouchers shown are simulated rewards for academic demonstration purposes only. Partner terms apply; vouchers appear in My Wallet immediately after claiming.
              </Txt>

      {/* My Wallet Modal */ }
      { showWallet && (
                <ModalOverlay visible>
                  <View style={{ width: '100%', maxWidth: 440, maxHeight: '88%', backgroundColor: c.card, borderRadius: 24, padding: 24, gap: 14 }}>
                    <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                      <Txt s={20} w="800">My Redeemed Vouchers</Txt>
                      <Pressable onPress={() => setShowWallet(false)} accessibilityLabel="Close" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}>
                        <Icon name="close" size={20} color={c.mute} />
                      </Pressable>
                    </Row>

                    <Txt s={12} color={c.mute}>
                      Present voucher code to the cashier during checkout.
                    </Txt>

                    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 4 }}>
                      {groupedWallet.length === 0 ? (
                        <View style={{ padding: 24, alignItems: 'center' }}>
                          <Txt color={c.mute}>No redeemed vouchers yet. Complete daily missions to earn points!</Txt>
                        </View>
                      ) : (
                        <>
                          {visibleGroupedWallet.map((group) => {
                            const isCodesExpanded = Boolean(expandedCodeGroups[group.key]);
                            return (
                              <Card key={group.key} bg="#f8fafc" style={{ borderWidth: 1, borderColor: '#cbd5e1', gap: 6 }}>
                                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                                  <View style={{ flex: 1 }}>
                                    {group.brand ? (
                                      <Txt s={11} color={c.mute}>{group.brand}</Txt>
                                    ) : null}
                                    <Txt w="700">{group.title}</Txt>
                                  </View>
                                  <Row style={{ alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                    <View
                                      style={{
                                        backgroundColor: c.yellow,
                                        paddingHorizontal: 8,
                                        paddingVertical: 3,
                                        borderRadius: 999,
                                      }}
                                    >
                                      <Txt s={11} w="800" color={c.ink}>x{group.count}</Txt>
                                    </View>
                                    <Pill bg={group.status === 'active' ? c.mint : c.block}>
                                      {group.status === 'active' ? 'Active' : group.status === 'redeemed' ? 'Used' : 'Expired'}
                                    </Pill>
                                  </Row>
                                </Row>

                                <Row style={{ backgroundColor: '#fff', padding: 10, borderRadius: 10, justifyContent: 'space-between', alignItems: 'center', marginVertical: 4 }}>
                                  <Txt s={16} w="800" color={c.dark}>{group.latestCode}</Txt>
                                  <Pressable
                                    onPress={() => {
                                      void navigator.clipboard?.writeText(group.latestCode);
                                      demo.showToast(`Copied code: ${group.latestCode}`);
                                    }}
                                    style={{ cursor: 'pointer' as any }}
                                  >
                                    <Txt s={11} w="700" color={c.mute}>Copy</Txt>
                                  </Pressable>
                                </Row>

                                {group.count > 1 && (
                                  <View style={{ gap: 6 }}>
                                    <Pressable
                                      onPress={() =>
                                        setExpandedCodeGroups((prev) => ({
                                          ...prev,
                                          [group.key]: !prev[group.key],
                                        }))
                                      }
                                      style={{ alignSelf: 'flex-start', cursor: 'pointer' as any }}
                                    >
                                      <Txt s={11} w="700" color={c.dark}>
                                        {isCodesExpanded
                                          ? 'Hide extra codes'
                                          : `View all ${group.count} codes`}
                                      </Txt>
                                    </Pressable>

                                    {isCodesExpanded && (
                                      <View style={{ gap: 6 }}>
                                        {group.items
                                          .filter((extra) => extra.code !== group.latestCode)
                                          .map((extra) => (
                                            <Row
                                              key={extra.id}
                                              style={{
                                                backgroundColor: '#fff',
                                                paddingHorizontal: 10,
                                                paddingVertical: 8,
                                                borderRadius: 10,
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                borderWidth: 1,
                                                borderColor: '#e2e8f0',
                                              }}
                                            >
                                              <View>
                                                <Txt s={13} w="700" color={c.dark}>{extra.code}</Txt>
                                                <Txt s={10} color={c.mute}>Valid until: {extra.expiry}</Txt>
                                              </View>
                                              <Pressable
                                                onPress={() => {
                                                  void navigator.clipboard?.writeText(extra.code);
                                                  demo.showToast(`Copied code: ${extra.code}`);
                                                }}
                                                style={{ cursor: 'pointer' as any }}
                                              >
                                                <Txt s={11} w="700" color={c.mute}>Copy</Txt>
                                              </Pressable>
                                            </Row>
                                          ))}
                                      </View>
                                    )}
                                  </View>
                                )}

                                <Txt s={10} color={c.mute}>Valid until: {group.latestExpiry}</Txt>
                              </Card>
                            );
                          })}

                          {hiddenWalletCount > 0 && (
                            <Pressable
                              onPress={() => setShowAllWallet((prev) => !prev)}
                              style={({ pressed }: { pressed: boolean }) => ({
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                paddingVertical: 10,
                                borderRadius: 12,
                                backgroundColor: c.bg,
                                borderWidth: 1,
                                borderColor: c.line,
                                opacity: pressed ? 0.78 : 1,
                                cursor: 'pointer' as any,
                              })}
                            >
                              <Txt s={12} w="700" color={c.ink}>
                                {showAllWallet ? 'Show Less' : `Show More (${hiddenWalletCount} more)`}
                              </Txt>
                              <svg
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke={c.ink}
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                {showAllWallet ? (
                                  <polyline points="18 15 12 9 6 15" />
                                ) : (
                                  <polyline points="6 9 12 15 18 9" />
                                )}
                              </svg>
                            </Pressable>
                          )}
                        </>
                      )}
                    </ScrollView>

                    <Btn bg={c.yellow} onPress={() => setShowWallet(false)}>
                      Close Wallet
                    </Btn>
                  </View>
                </ModalOverlay>
              )}
        </Screen>
      );
    }
