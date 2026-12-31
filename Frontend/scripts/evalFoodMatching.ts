/**
 * SCRUM-91: measures how well detected food names are matched to the food database.
 * Run from the Frontend folder:  npx tsx scripts/evalFoodMatching.ts
 *
 * "tuning" names were used while adding data and synonyms; "held-out" names were written
 * afterwards and never tuned on, so they are the fairer score.
 * expect = regex the matched name must satisfy; 'NONE' = no good entry exists, so no match is right.
 */
import fs from 'fs';
import path from 'path';
import { findDatabaseMatch } from '../src/services/aiTrustService';
import type { LocalFood } from '../src/services/localFoodSearch';

type Case = { name: string; portion?: string; expect: RegExp | 'NONE' };

const TUNING: Case[] = [
  { name: 'Nasi Lemak', expect: /nasi lemak/i },
  { name: 'Nasi Lemak with Fried Chicken', expect: /nasi lemak/i },
  { name: 'Chicken Rice', expect: /chicken rice/i },
  { name: 'Hainanese Chicken Rice', expect: /chicken rice/i },
  { name: 'Roasted Chicken Rice', expect: /chicken rice/i },
  { name: 'Nasi Goreng Kampung', expect: /nasi goreng kampung/i },
  { name: 'Fried Rice', expect: /nasi goreng|fried rice/i },
  { name: 'Mee Goreng Mamak', expect: /mee goreng/i },
  { name: 'Roti Canai', expect: /roti canai|prata/i },
  { name: 'Roti Canai with Dhal', expect: /roti canai|prata/i },
  { name: 'Roti Telur', expect: /roti telur/i },
  { name: 'Teh Tarik', expect: /teh tarik/i },
  { name: 'Kopi O', expect: /kopi o/i },
  { name: 'Iced Milo', expect: /milo/i },
  { name: 'Milo Ais', expect: /milo/i },
  { name: 'Char Kway Teow', expect: /kway teow|kuey teow/i },
  { name: 'Curry Laksa', expect: /curry laksa|curry mee/i },
  { name: 'Asam Laksa', expect: /asam laksa/i },
  { name: 'Chicken Satay', expect: /satay/i },
  { name: 'Wantan Mee', expect: /wantan|wonton/i },
  { name: 'Bak Kut Teh', expect: /bak kut teh/i },
  { name: 'Economy Rice', expect: /economy rice|mixed rice/i },
  { name: 'Nasi Campur', expect: /economy rice|mixed rice|nasi campur/i },
  { name: 'Nasi Ayam Penyet', expect: /penyet/i },
  { name: 'Ayam Penyet', expect: /penyet/i },
  { name: 'Nasi Briyani', expect: /briyani|biryani/i },
  { name: 'Murtabak', expect: /murtabak/i },
  { name: 'Maggi Goreng', expect: /maggi goreng/i },
  { name: 'Cendol', expect: /cendol|chendol/i },
  { name: 'Yong Tau Foo', expect: /yong tau foo/i },
  { name: 'Pan Mee', expect: /pan mee|ban mian/i },
  { name: 'Nasi Kerabu', expect: /nasi kerabu/i },
  { name: 'Mee Rebus', expect: /mee rebus/i },
  { name: 'Steamed White Rice', expect: /white rice|steamed rice/i },
  { name: 'Fried Chicken', expect: /fried chicken|ayam goreng/i },
  { name: 'Ayam Goreng', expect: /ayam goreng|fried chicken/i },
  { name: 'Spaghetti Bolognese', expect: /bolognese/i },
  { name: 'Chicken Chop', expect: /chicken chop/i },
  // Side dishes and items that were wrong or missing before
  { name: 'Fried Egg', expect: /fried egg|egg, whole, cooked, fried/i },
  { name: 'Sunny Side Up Egg', expect: /fried egg/i },
  { name: 'Telur Mata', expect: /fried egg/i },
  { name: 'Hard Boiled Egg', expect: /boiled egg/i },
  { name: 'Cucumber Slices', expect: /cucumber/i },
  { name: 'Roasted Peanuts', expect: /peanut/i },
  { name: 'Chicken Curry', expect: /chicken curry|kari ayam/i },
  { name: 'Kari Ayam', expect: /chicken curry|kari ayam/i },
  { name: 'Beef Rendang', expect: /rendang/i },
  { name: 'Mee Siam', expect: /mee siam/i },
  { name: 'Mee Soto', expect: /mee soto/i },
  { name: 'Pisang Goreng', expect: /pisang/i },
  { name: 'Chapati', expect: /chapati/i },
  { name: 'Naan', expect: /naan/i },
  { name: 'Roti John', expect: /roti john/i },
  { name: 'Char Siew Rice', expect: /char siew|char siu/i },
  { name: 'Roast Duck Rice', expect: /duck rice/i },
  { name: 'Fishball Noodle Soup', expect: /fishball noodle/i },
  { name: 'Ice Kacang', expect: /ice kacang|ais kacang/i },
  { name: 'Ais Kacang', expect: /ice kacang|ais kacang/i },
  { name: 'Iced Lemon Tea', expect: /lemon tea|tea.*lemon/i },
  { name: 'Fried Squid', expect: /squid|sotong/i },
  { name: 'Vegetable Samosa', expect: /samosa/i },
  // Things we have no reliable data for: no match is the right answer
  { name: 'Sambal', expect: /^sambal (kelapa|belacan|kicap|goreng jawa)/i },
  { name: 'Fried Anchovies', expect: 'NONE' },
  { name: 'Stir-fried Kangkung', expect: /kangkung/i },
];

const HELD_OUT: Case[] = [
  { name: 'Nasi Lemak Ayam Goreng', expect: /nasi lemak/i },
  { name: 'Steamed Chicken Rice', expect: /chicken rice/i },
  { name: 'Kuey Teow Goreng', expect: /kway teow|kuey teow/i },
  { name: 'Roti Prata', expect: /prata|roti canai/i },
  { name: 'Teh O Ais', expect: /teh o|iced tea|teh ais/i },
  { name: 'Kopi Ais', expect: /kopi|coffee/i },
  { name: 'Mee Hoon Goreng', expect: /hoon|bihun|beehoon/i },
  { name: 'Nasi Goreng Ayam', expect: /nasi goreng|fried rice/i },
  { name: 'Ayam Bakar', expect: /ayam bakar|grilled chicken/i },
  { name: 'Ikan Bakar', expect: /ikan bakar|grilled fish/i },
  { name: 'Telur Goreng', expect: /fried egg/i },
  { name: 'Half Boiled Eggs', expect: /boiled egg/i },
  { name: 'Curry Puff', expect: /curry puff|karipap/i },
  { name: 'Dhal Curry', expect: /dhal|dal/i },
  { name: 'Tosai', expect: /tosai|thosai|dosa/i },
  { name: 'Mutton Curry', expect: /mutton|kambing/i },
  { name: 'Sotong Goreng Tepung', expect: /squid|sotong/i },
  { name: 'Prawn Mee', expect: /prawn mee|hokkien/i },
  { name: 'Laksa Johor', expect: /laksa/i },
  { name: 'Nasi Dagang', expect: /nasi dagang/i },
  { name: 'Kaya Toast', expect: /kaya/i },
  { name: 'Ais Krim', expect: 'NONE' },
  { name: 'Mango Lassi', expect: 'NONE' },
  { name: 'Fried Beehoon', expect: /hoon|bihun/i },
  { name: 'Chicken Wings', expect: /wing/i },
  { name: 'Begedil', expect: /begedil|bergedel/i },
];

const dir = path.resolve(process.cwd(), 'public/datasets');
const load = (file: string) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
const local: LocalFood[] = [
  ...load('ai_trust_extra_foods.json'),
  ...load('common_campus_foods.json'),
  ...load('malaysian_foods.json'),
].map((food: LocalFood) => ({ ...food, source: 'malaysian' }));
const usda: LocalFood[] = load('optimized_foods.json').map((food: LocalFood) => ({ ...food, source: 'usda' }));
const foods = [...local, ...usda];

function run(label: string, cases: Case[]) {
  let correct = 0;
  let wrong = 0;
  let missing = 0;
  let rough = 0;
  for (const c of cases) {
    const match = findDatabaseMatch(
      { name: c.name, portion_estimate: c.portion ?? '1 serving', calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
      foods,
    );
    if (match?.estimated) rough++;
    const verdict = c.expect === 'NONE' ? (match ? 'WRONG' : 'ok') : !match ? 'MISS' : c.expect.test(match.name) ? 'ok' : 'WRONG';
    if (verdict === 'ok') correct++;
    else if (verdict === 'WRONG') wrong++;
    else missing++;
    if (verdict !== 'ok') console.log(`  ${verdict.padEnd(5)} ${c.name} -> ${match?.name ?? '-'}`);
  }
  const pct = Math.round((correct / cases.length) * 100);
  console.log(`${label}: correct ${correct}/${cases.length} (${pct}%), wrong ${wrong}, missing ${missing}, category-average matches ${rough}\n`);
}

run('Tuning set', TUNING);
run('Held-out set', HELD_OUT);
