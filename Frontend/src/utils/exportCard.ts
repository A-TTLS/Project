import { getLocalYYYYMMDD } from '../context/AppContext';

export interface CardExportData {
  userName: string;
  userHandle: string;
  streakDays: number;
  consumedKcal: number;
  calorieGoal: number;
  proteinGrams: number;
  proteinGoal: number;
  carbsGrams: number;
  carbsGoal: number;
  fatsGrams: number;
  fatGoal: number;
  waterMl: number;
  stepsCount: number;
  mealsCount: number;
  caption?: string;
}

export function buildCardShareText(data: CardExportData): string {
  const goal = Math.max(1, data.calorieGoal || 1850);
  const pct = Math.round((data.consumedKcal / goal) * 100);
  const lines = [
    `🥗 ${data.userName}'s CalorieSnap Card (${getLocalYYYYMMDD()})`,
    `🔥 ${data.streakDays}-day streak · ${data.consumedKcal} / ${goal} kcal (${pct}%)`,
    `💪 Protein: ${Math.round(data.proteinGrams)}g · 🍚 Carbs: ${Math.round(data.carbsGrams)}g · 🥑 Fat: ${Math.round(data.fatsGrams)}g`,
    `💧 Water: ${data.waterMl} ml · 👟 Steps: ${data.stepsCount.toLocaleString()} · 🍽️ Meals: ${data.mealsCount}`,
  ];
  if (data.caption && data.caption.trim()) {
    lines.push(`"${data.caption.trim()}"`);
  }
  lines.push('#CalorieSnap');
  return lines.join('\n');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export async function renderProgressCardDataUrl(
  data: CardExportData
): Promise<{ dataUrl: string; blob: Blob | null }> {
  const W = 900;
  const H = 1120;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', blob: null };
  }

  // Background
  ctx.fillStyle = '#FAF8F2';
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 42);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ECE7DA';
  ctx.stroke();

  // Top dark header banner
  drawRoundedRect(ctx, 76, 76, W - 152, 168, 30);
  ctx.fillStyle = '#141414';
  ctx.fill();

  ctx.fillStyle = '#FFE44D';
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('CALORIESNAP DAILY CARD', 112, 130);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 38px system-ui, -apple-system, sans-serif';
  ctx.fillText(data.userName || 'CalorieSnap User', 112, 182);

  ctx.fillStyle = '#A3A3A3';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  const handle = data.userHandle ? `@${data.userHandle.replace(/^@/, '')}` : '@caloriesnap';
  ctx.fillText(`${handle}  ·  ${getLocalYYYYMMDD()}`, 112, 218);

  // Streak badge
  drawRoundedRect(ctx, W - 290, 114, 180, 56, 28);
  ctx.fillStyle = '#FFEFA0';
  ctx.fill();
  ctx.fillStyle = '#141414';
  ctx.font = '800 24px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`🔥 ${data.streakDays}d streak`, W - 200, 150);
  ctx.textAlign = 'left';

  // Calorie summary section
  const goal = Math.max(1, data.calorieGoal || 1850);
  const pct = Math.min(999, Math.round((data.consumedKcal / goal) * 100));
  const ratio = Math.min(1, Math.max(0, data.consumedKcal / goal));

  drawRoundedRect(ctx, 76, 276, W - 152, 260, 30);
  ctx.fillStyle = '#F7F5EE';
  ctx.fill();

  // Progress ring
  const cx = 205;
  const cy = 406;
  const radius = 82;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = '#E5E0D0';
  ctx.lineWidth = 22;
  ctx.stroke();

  if (ratio > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.strokeStyle = '#22C55E';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  ctx.fillStyle = '#141414';
  ctx.textAlign = 'center';
  ctx.font = '800 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${pct}%`, cx, cy + 10);
  ctx.fillStyle = '#71717A';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('OF GOAL', cx, cy + 36);
  ctx.textAlign = 'left';

  // Calorie numbers
  ctx.fillStyle = '#71717A';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('TODAY CALORIES', 340, 344);

  ctx.fillStyle = '#141414';
  ctx.font = '800 64px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${data.consumedKcal}`, 340, 418);

  ctx.fillStyle = '#71717A';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(`/ ${goal} kcal target`, 340, 464);

  ctx.fillStyle = '#16A34A';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  const remaining = Math.max(0, goal - data.consumedKcal);
  ctx.fillText(`${remaining} kcal remaining today`, 340, 502);

  // Macro cards row
  const macros = [
    { label: 'PROTEIN', val: Math.round(data.proteinGrams), goal: data.proteinGoal || 120, bg: '#DCFCE7', accent: '#16A34A' },
    { label: 'CARBS', val: Math.round(data.carbsGrams), goal: data.carbsGoal || 200, bg: '#FEF3C7', accent: '#D97706' },
    { label: 'FAT', val: Math.round(data.fatsGrams), goal: data.fatGoal || 60, bg: '#DBEAFE', accent: '#2563EB' },
  ];
  const cardW = (W - 152 - 32) / 3;
  macros.forEach((m, idx) => {
    const mx = 76 + idx * (cardW + 16);
    const my = 564;
    drawRoundedRect(ctx, mx, my, cardW, 172, 26);
    ctx.fillStyle = m.bg;
    ctx.fill();

    ctx.fillStyle = m.accent;
    ctx.font = '800 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(m.label, mx + 24, my + 44);

    ctx.fillStyle = '#141414';
    ctx.font = '800 44px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${m.val}g`, mx + 24, my + 102);

    ctx.fillStyle = '#52525B';
    ctx.font = '600 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(`of ${m.goal}g`, mx + 24, my + 140);
  });

  // Activity row
  const stats = [
    { emoji: '💧', label: 'Water', value: `${data.waterMl} ml` },
    { emoji: '👟', label: 'Steps', value: data.stepsCount.toLocaleString() },
    { emoji: '🍽️', label: 'Meals', value: `${data.mealsCount} logged` },
  ];
  stats.forEach((s, idx) => {
    const sx = 76 + idx * (cardW + 16);
    const sy = 764;
    drawRoundedRect(ctx, sx, sy, cardW, 130, 24);
    ctx.fillStyle = '#F7F5EE';
    ctx.fill();

    ctx.fillStyle = '#141414';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${s.emoji} ${s.label}`, sx + 22, sy + 48);

    ctx.font = '800 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(s.value, sx + 22, sy + 96);
  });

  // Caption / Footer
  if (data.caption && data.caption.trim()) {
    drawRoundedRect(ctx, 76, 920, W - 152, 86, 22);
    ctx.fillStyle = '#FFFBEB';
    ctx.fill();
    ctx.fillStyle = '#141414';
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    const wrapped = wrapText(ctx, `"${data.caption.trim()}"`, W - 200, 2);
    wrapped.forEach((line, i) => {
      ctx.fillText(line, 100, 958 + i * 32);
    });
  } else {
    ctx.fillStyle = '#71717A';
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillText('Tracked with CalorieSnap · Campus Nutrition & Wellness', 76, 972);
  }

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('caloriesnap.app', W - 76, 1036);
  ctx.textAlign = 'left';

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/png');
  });

  return { dataUrl, blob };
}

export function downloadCardPng(dataUrl: string, dateStr = getLocalYYYYMMDD()): void {
  if (!dataUrl || typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `caloriesnap-card-${dateStr}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function shareCardToOtherApps(
  data: CardExportData,
  blob: Blob | null
): Promise<'shared' | 'unsupported'> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (!nav || typeof nav.share !== 'function') {
    return 'unsupported';
  }

  const text = buildCardShareText(data);
  const title = `${data.userName}'s CalorieSnap Card`;

  try {
    if (blob && typeof File !== 'undefined') {
      const file = new File([blob], `caloriesnap-card-${getLocalYYYYMMDD()}.png`, {
        type: 'image/png',
      });
      if (typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
        await nav.share({ title, text, files: [file] });
        return 'shared';
      }
    }
    await nav.share({ title, text });
    return 'shared';
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return 'shared';
    }
    return 'unsupported';
  }
}
