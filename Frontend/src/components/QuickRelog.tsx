import React, { useState } from 'react';
import { View, Pressable, ScrollView } from 'react-native-web';
import { useApp } from '../context/AppContext';
import { useQuickRelog, type QuickRelogState } from '../hooks/useQuickRelog';
import { categoryForNow, type QuickFood } from '../services/favouritesService';
import { Row, Txt, Pill, c, Icon } from '../ui';

// Member 5 · SCRUM-16 Re-log from recent foods and favourites.
// Home → "Log again": tap a food to log it again now; tap ☆ to save it as a favourite.

type Tab = 'recent' | 'favourites';

/** Pass `quick` from the parent so the ☆ on logged meals and this row share one state. */
export default function QuickRelog({ quick: shared }: { quick?: QuickRelogState }) {
  const { todayMeals, logMeal, showToast } = useApp();
  const own = useQuickRelog(shared ? [] : (todayMeals as any));
  const quick = shared ?? own;
  const [tab, setTab] = useState<Tab>('recent');
  const [busy, setBusy] = useState<string | null>(null);

  const list = tab === 'recent' ? quick.recent : quick.favourites;

  const relog = async (food: QuickFood) => {
    if (busy) return;
    setBusy(food.name);
    try {
      const category = categoryForNow();
      await logMeal({
        name: food.name,
        category,
        meta: `${category} · Re-logged`,
        kcal: Math.round(food.kcal),
        protein: Math.round(food.protein),
        carbs: Math.round(food.carbs),
        fat: Math.round(food.fat),
      });
    } finally {
      setBusy(null);
    }
  };

  const star = async (food: QuickFood) => {
    const res = await quick.toggleFavourite(food);
    showToast(res.message);
  };

  return (
    <View style={{ marginBottom: 14 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Txt s={13} w="800">
          Log again
        </Txt>
        <Row style={{ gap: 6 }}>
          <Pill icon="clock" active={tab === 'recent'} onPress={() => setTab('recent')}>
            Recent
          </Pill>
          <Pill icon="star" active={tab === 'favourites'} onPress={() => setTab('favourites')}>
            Favourites{quick.favourites.length ? ` (${quick.favourites.length})` : ''}
          </Pill>
        </Row>
      </Row>

      {list.length === 0 ? (
        <View
          style={{
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: c.line,
            borderRadius: 14,
            padding: 12,
          }}
        >
          <Txt s={12} color={c.mute}>
            {quick.loading
              ? 'Loading…'
              : tab === 'recent'
                ? 'Foods you log will appear here so you can log them again in one tap.'
                : 'Tap the star on a recent food or a logged meal to keep it here.'}
          </Txt>
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {list.map((food) => {
            const fav = quick.isFavourite(food.name);
            const logging = busy === food.name;
            return (
              <View
                key={`${tab}-${food.name}`}
                style={{
                  width: 150,
                  backgroundColor: c.card,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: c.line,
                  padding: 10,
                }}
              >
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Txt s={13} w="700" numberOfLines={2} style={{ flex: 1, marginRight: 4 }}>
                    {food.name}
                  </Txt>
                  <Pressable
                    accessibilityLabel={fav ? `Remove ${food.name} from favourites` : `Add ${food.name} to favourites`}
                    onPress={() => void star(food)}
                    style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}
                  >
                    <Icon name={fav ? 'starFill' : 'star'} size={18} color={fav ? '#E0A100' : c.mute} />
                  </Pressable>
                </Row>
                <Txt s={11} color={c.mute} style={{ marginTop: 2 }}>
                  {Math.round(food.kcal)} kcal · P {Math.round(food.protein)}g
                </Txt>
                <Pressable
                  accessibilityLabel={`Log ${food.name} again`}
                  disabled={!!busy}
                  onPress={() => void relog(food)}
                  style={{
                    marginTop: 8,
                    paddingVertical: 6,
                    borderRadius: 10,
                    alignItems: 'center',
                    backgroundColor: c.yellow,
                    opacity: busy && !logging ? 0.5 : 1,
                  }}
                >
                  <Txt s={12} w="800">
                    {logging ? 'Logging…' : '+ Log'}
                  </Txt>
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
      )}

      {quick.error ? (
        <Txt s={11} color="#B42318" style={{ marginTop: 6 }}>
          {quick.error.includes('favourite_foods')
            ? 'Favourites table missing: run database/member5_favourites.sql in Supabase.'
            : quick.error}
        </Txt>
      ) : null}
    </View>
  );
}
