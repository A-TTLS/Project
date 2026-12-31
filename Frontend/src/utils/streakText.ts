// One wording for streaks everywhere. "0-day streak" reads oddly, so a streak of 0
// becomes an invitation for yourself and a plain note for other people.

export function streakText(days: number | null | undefined, isMe = false): string {
  const n = Math.max(0, Math.floor(days ?? 0));
  if (n === 0) return isMe ? 'Start a streak' : 'No streak yet';
  return `${n}-day streak`;
}
