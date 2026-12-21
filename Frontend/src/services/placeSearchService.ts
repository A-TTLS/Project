export type FoodPlaceCategory = 'Food Court' | 'Kopitiam' | 'Restaurant' | 'Cafe' | 'Mamak' | 'Bakery' | 'Recent';

export interface FoodPlaceOption {
  id: string;
  name: string;
  category: FoodPlaceCategory;
  address: string;
  source: 'google' | 'map' | 'recent' | 'default';
  mapsUrl: string;
}

const RECENT_LOCATIONS_KEY = 'caloriesnap_recent_locations';

// Default bias around UTM Skudai / Johor Bahru when GPS is not granted
const DEFAULT_BIAS_LAT = 1.5586;
const DEFAULT_BIAS_LON = 103.6383;

export function buildGoogleMapsSearchUrl(name: string, address?: string): string {
  const q = address && !name.toLowerCase().includes(address.toLowerCase()) ? `${name} ${address}` : name;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q.trim())}`;
}

export const DEFAULT_FOOD_PLACES: FoodPlaceOption[] = [
  {
    id: 'def-meranti',
    name: 'Arked Meranti',
    category: 'Food Court',
    address: 'UTM Skudai, Johor',
    source: 'default',
    mapsUrl: buildGoogleMapsSearchUrl('Arked Meranti', 'UTM Skudai'),
  },
  {
    id: 'def-cengal',
    name: 'Arked Cengal',
    category: 'Food Court',
    address: 'UTM Skudai, Johor',
    source: 'default',
    mapsUrl: buildGoogleMapsSearchUrl('Arked Cengal', 'UTM Skudai'),
  },
  {
    id: 'def-angkasa',
    name: 'Arked Angkasa',
    category: 'Food Court',
    address: 'UTM Skudai, Johor',
    source: 'default',
    mapsUrl: buildGoogleMapsSearchUrl('Arked Angkasa', 'UTM Skudai'),
  },
  {
    id: 'def-merbau',
    name: 'Arked Merbau',
    category: 'Food Court',
    address: 'UTM Skudai, Johor',
    source: 'default',
    mapsUrl: buildGoogleMapsSearchUrl('Arked Merbau', 'UTM Skudai'),
  },
  {
    id: 'def-sub6',
    name: 'SUB6 Cafe',
    category: 'Cafe',
    address: 'UTM Skudai, Johor',
    source: 'default',
    mapsUrl: buildGoogleMapsSearchUrl('SUB6 Cafe', 'UTM Skudai'),
  },
  {
    id: 'def-kopitiam-tu',
    name: 'Kopitiam Taman Universiti',
    category: 'Kopitiam',
    address: 'Taman Universiti, Skudai',
    source: 'default',
    mapsUrl: buildGoogleMapsSearchUrl('Kopitiam Taman Universiti', 'Skudai'),
  },
  {
    id: 'def-habib',
    name: 'Restoran Habib',
    category: 'Mamak',
    address: 'Taman Universiti, Skudai',
    source: 'default',
    mapsUrl: buildGoogleMapsSearchUrl('Restoran Habib', 'Taman Universiti Skudai'),
  },
  {
    id: 'def-oriental-kopi',
    name: 'Oriental Kopi',
    category: 'Kopitiam',
    address: 'Malaysia',
    source: 'default',
    mapsUrl: buildGoogleMapsSearchUrl('Oriental Kopi', 'Malaysia'),
  },
  {
    id: 'def-oldtown',
    name: 'OldTown White Coffee',
    category: 'Kopitiam',
    address: 'Malaysia',
    source: 'default',
    mapsUrl: buildGoogleMapsSearchUrl('OldTown White Coffee', 'Malaysia'),
  },
  {
    id: 'def-pelita',
    name: 'Nasi Kandar Pelita',
    category: 'Mamak',
    address: 'Malaysia',
    source: 'default',
    mapsUrl: buildGoogleMapsSearchUrl('Nasi Kandar Pelita', 'Malaysia'),
  },
];

export function getRecentFoodPlaces(): FoodPlaceOption[] {
  try {
    const raw = localStorage.getItem(RECENT_LOCATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 5)
      .map((name, idx) => ({
        id: `recent-${idx}-${name}`,
        name: name.trim(),
        category: 'Recent' as const,
        address: 'Recently used spot',
        source: 'recent' as const,
        mapsUrl: buildGoogleMapsSearchUrl(name.trim()),
      }));
  } catch {
    return [];
  }
}

export function saveRecentLocation(location: string): void {
  const trimmed = location.trim();
  if (!trimmed) return;
  try {
    const existing = getRecentFoodPlaces().map((p) => p.name);
    const next = [trimmed, ...existing.filter((item) => item.toLowerCase() !== trimmed.toLowerCase())].slice(0, 6);
    localStorage.setItem(RECENT_LOCATIONS_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage errors */
  }
}

const FOOD_OSM_VALUES = new Set([
  'restaurant',
  'cafe',
  'fast_food',
  'food_court',
  'bakery',
  'coffee_shop',
  'ice_cream',
  'bar',
  'pub',
  'biergarten',
  'canteen',
  'pastry',
  'confectionery',
  'tea',
  'beverages',
  'deli',
]);

const FOOD_NAME_PATTERN =
  /\b(kopitiam|kopi|cafe|café|coffee|restoran|restaurant|kedai\s*makan|warung|mamak|nasi|mee|laksa|bak\s*kut\s*teh|dim\s*sum|food\s*court|medan\s*selera|arked|hawker|bistro|bakery|patisserie|tea|boba|grill|kitchen|eatery|dining|diner|canteen|steamboat|hotpot|bbq|burger|pizza|sushi|ramen|chicken|roti|satay|curry|ban\s*mian|wantan|pan\s*mee|mixed\s*rice|chap\s*fan|economy\s*rice|kfc|mcdonald|subway|starbucks|zus|chagee|tealive|mixue|oldtown|papparich|oriental|secret\s*recipe)\b/i;

function inferFoodCategory(name: string, rawType?: string): FoodPlaceCategory {
  const lowerName = name.toLowerCase();
  const lowerType = (rawType || '').toLowerCase();

  if (lowerType.includes('food_court') || /arked|food\s*court|medan\s*selera|hawker|canteen/.test(lowerName)) {
    return 'Food Court';
  }
  if (/kopitiam|kopi|hainam|hainanese|oldtown|oriental\s*kopi|toast/.test(lowerName)) {
    return 'Kopitiam';
  }
  if (/mamak|nasi\s*kandar|pelita|habib|al-mizan|al\s*mizan|bistro\s*24|roti\s*canai/.test(lowerName)) {
    return 'Mamak';
  }
  if (lowerType.includes('bakery') || /bakery|bread|pastry|cake|donut|croissant/.test(lowerName)) {
    return 'Bakery';
  }
  if (lowerType.includes('cafe') || lowerType.includes('coffee') || /cafe|café|coffee|zus|starbucks|tealive|chagee|boba|tea/.test(lowerName)) {
    return 'Cafe';
  }
  return 'Restaurant';
}

function dedupePlaces(places: FoodPlaceOption[]): FoodPlaceOption[] {
  const seen = new Set<string>();
  const out: FoodPlaceOption[] = [];
  for (const p of places) {
    const key = p.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

/* ─── Optional Google Maps Places JS SDK Loader (used automatically when VITE_GOOGLE_MAPS_API_KEY is set) ─── */

let googlePlacesLoadPromise: Promise<any> | null = null;

function loadGooglePlacesService(): Promise<any | null> {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim();
  if (!apiKey || typeof window === 'undefined') return Promise.resolve(null);

  const win = window as any;
  if (win.google?.maps?.places?.AutocompleteService) {
    return Promise.resolve(new win.google.maps.places.AutocompleteService());
  }

  if (!googlePlacesLoadPromise) {
    googlePlacesLoadPromise = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if (win.google?.maps?.places?.AutocompleteService) {
          resolve(new win.google.maps.places.AutocompleteService());
        } else {
          resolve(null);
        }
      };
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }
  return googlePlacesLoadPromise;
}

async function searchViaGooglePlaces(query: string): Promise<FoodPlaceOption[]> {
  const service = await loadGooglePlacesService();
  if (!service) return [];

  return new Promise((resolve) => {
    try {
      service.getPlacePredictions(
        {
          input: query,
          types: ['restaurant', 'cafe', 'bakery', 'meal_takeaway', 'food'],
          componentRestrictions: { country: 'my' },
        },
        (predictions: any[] | null, status: string) => {
          if (status !== 'OK' || !Array.isArray(predictions)) {
            resolve([]);
            return;
          }
          const mapped: FoodPlaceOption[] = predictions.slice(0, 8).map((pred, idx) => {
            const mainText = pred.structured_formatting?.main_text || pred.description || '';
            const secondaryText = pred.structured_formatting?.secondary_text || 'Google Maps';
            const typesStr = Array.isArray(pred.types) ? pred.types.join(' ') : '';
            return {
              id: `gmaps-${pred.place_id || idx}`,
              name: mainText,
              category: inferFoodCategory(mainText, typesStr),
              address: secondaryText,
              source: 'google',
              mapsUrl: buildGoogleMapsSearchUrl(mainText, secondaryText),
            };
          });
          resolve(mapped);
        }
      );
    } catch {
      resolve([]);
    }
  });
}

/* ─── Live Map Search via Photon (OpenStreetMap) — zero-key, CORS-friendly, filtered to food venues ─── */

async function searchViaPhotonMap(
  query: string,
  coords?: { lat: number; lon: number } | null,
  signal?: AbortSignal
): Promise<FoodPlaceOption[]> {
  const lat = coords?.lat ?? DEFAULT_BIAS_LAT;
  const lon = coords?.lon ?? DEFAULT_BIAS_LON;

  const url =
    `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}` +
    `&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&limit=14&lang=en`;

  const response = await fetch(url, { signal });
  if (!response.ok) return [];
  const data = (await response.json()) as {
    features?: Array<{
      properties?: {
        osm_id?: number;
        name?: string;
        osm_key?: string;
        osm_value?: string;
        street?: string;
        district?: string;
        city?: string;
        state?: string;
        country?: string;
      };
    }>;
  };

  const features = Array.isArray(data.features) ? data.features : [];
  const results: FoodPlaceOption[] = [];

  for (let i = 0; i < features.length; i++) {
    const props = features[i]?.properties;
    const name = props?.name?.trim();
    if (!name) continue;

    const osmVal = (props?.osm_value || '').toLowerCase();
    const isFoodVenue = FOOD_OSM_VALUES.has(osmVal) || FOOD_NAME_PATTERN.test(name);
    if (!isFoodVenue) continue;

    const addressParts = [props?.street, props?.district, props?.city || props?.state]
      .filter((v): v is string => Boolean(v && v.trim()))
      .slice(0, 2);
    const address = addressParts.join(', ') || props?.country || 'Map food spot';

    results.push({
      id: `photon-${props?.osm_id ?? i}-${name}`,
      name,
      category: inferFoodCategory(name, osmVal),
      address,
      source: 'map',
      mapsUrl: buildGoogleMapsSearchUrl(name, address),
    });
  }

  return dedupePlaces(results).slice(0, 8);
}

/**
 * Searches food-related places (restaurants, kopitiams, food courts, cafes, mamak)
 * using Google Maps Places API when configured, or live Photon OpenStreetMap food search,
 * merged with matching recent & default campus/Malaysian spots.
 */
export async function searchFoodPlaces(
  query: string,
  coords?: { lat: number; lon: number } | null,
  signal?: AbortSignal
): Promise<FoodPlaceOption[]> {
  const trimmed = query.trim();
  const recent = getRecentFoodPlaces();

  if (!trimmed) {
    return dedupePlaces([...recent, ...DEFAULT_FOOD_PLACES]);
  }

  const lower = trimmed.toLowerCase();
  const localMatches = dedupePlaces([...recent, ...DEFAULT_FOOD_PLACES]).filter(
    (p) => p.name.toLowerCase().includes(lower) || p.address.toLowerCase().includes(lower) || p.category.toLowerCase().includes(lower)
  );

  // Try Google Maps Places first if key is configured
  const googleResults = await searchViaGooglePlaces(trimmed);
  if (googleResults.length > 0) {
    return dedupePlaces([...googleResults, ...localMatches]).slice(0, 10);
  }

  // Otherwise run live map search via Photon (biased to user GPS or Skudai/Malaysia)
  try {
    let mapResults = await searchViaPhotonMap(trimmed, coords, signal);
    // If generic query like "Taman Universiti" returned few food-tagged POIs, retry with "restaurant" hint
    if (mapResults.length < 3 && !FOOD_NAME_PATTERN.test(trimmed)) {
      const foodHintResults = await searchViaPhotonMap(`${trimmed} restaurant`, coords, signal);
      mapResults = dedupePlaces([...mapResults, ...foodHintResults]);
    }
    return dedupePlaces([...localMatches, ...mapResults]).slice(0, 10);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return localMatches;
  }
}

/**
 * Finds real nearby restaurants, kopitiams, cafes, and food courts around the given GPS coordinates.
 */
export async function fetchNearbyFoodPlaces(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<FoodPlaceOption[]> {
  const overpassQuery = `[out:json][timeout:8];(node["amenity"~"restaurant|cafe|fast_food|food_court|bakery"]["name"](around:2200,${lat.toFixed(5)},${lon.toFixed(5)});way["amenity"~"restaurant|cafe|fast_food|food_court|bakery"]["name"](around:2200,${lat.toFixed(5)},${lon.toFixed(5)}););out center 18;`;

  try {
    const response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(overpassQuery)}`,
      signal,
    });
    if (response.ok) {
      const json = (await response.json()) as {
        elements?: Array<{
          id: number;
          tags?: {
            name?: string;
            amenity?: string;
            'addr:street'?: string;
            'addr:city'?: string;
            'addr:suburb'?: string;
          };
        }>;
      };
      const items = (json.elements || [])
        .map((el): FoodPlaceOption | null => {
          const name = el.tags?.name?.trim();
          if (!name) return null;
          const address =
            [el.tags?.['addr:street'], el.tags?.['addr:suburb'] || el.tags?.['addr:city']]
              .filter(Boolean)
              .join(', ') || 'Nearby food spot';
          return {
            id: `overpass-${el.id}`,
            name,
            category: inferFoodCategory(name, el.tags?.amenity),
            address,
            source: 'map',
            mapsUrl: buildGoogleMapsSearchUrl(name, address),
          };
        })
        .filter((x): x is FoodPlaceOption => x !== null);

      if (items.length > 0) {
        return dedupePlaces(items).slice(0, 12);
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
  }

  // Fallback to Photon near the user's coordinates
  try {
    const fallback = await searchViaPhotonMap('restaurant', { lat, lon }, signal);
    if (fallback.length > 0) return fallback;
  } catch {
    /* fall through to defaults */
  }

  return DEFAULT_FOOD_PLACES;
}
