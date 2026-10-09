/** "just now", "5m ago", "3h ago", "2d ago", then the date: how long ago a post or reply was written. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '';
  const seconds = Math.max(0, Math.floor((now - then) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(then).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(days > 330 ? { year: 'numeric' } : {}) });
}

/** The two letters shown in an avatar circle: "Ada" -> "A", "Jean-Paul" -> "JP". */
export function initialsOf(name: string): string {
  const parts = name.split(/[\s-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts.slice(0, 2).map((p) => p[0]) : [parts[0]?.[0] ?? '?'];
  return letters.join('').toUpperCase();
}

/** Avatar colours, picked from the name so the same student always looks the same. */
const AVATARS = [
  { bg: '#e8deff', fg: '#20005f' },
  { bg: '#dde1ff', fg: '#001159' },
  { bg: '#ffdf9a', fg: '#251a00' },
  { bg: '#c9f2dc', fg: '#00391f' },
  { bg: '#ffd9e0', fg: '#40000f' },
] as const;

export function avatarFor(name: string): { bg: string; fg: string } {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATARS[hash % AVATARS.length];
}
