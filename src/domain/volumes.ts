export interface VolumeGroup<T> {
  key: string;
  label: string;
  sortKey: string;
  items: T[];
}

export interface PersonBundle<T> {
  key: string;
  label: string;
  items: T[];
}

export function normalizeEventTag(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, 40);
}

/**
 * Computes a plain calendar season + year bucket (e.g., "Winter 2026").
 */
export function getSeasonVolume(dateStr: string | null | undefined): {
  key: string;
  label: string;
  sortKey: string;
} {
  const parsed = dateStr
    ? new Date(dateStr.length === 10 ? `${dateStr}T12:00:00` : dateStr)
    : new Date();
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const year = date.getFullYear();
  const month = date.getMonth(); // 0-11

  let season = 'Winter';
  let rank = 4;
  // Dec belongs to Winter of that calendar year for clear grouping alongside Jan/Feb
  if (month >= 2 && month <= 4) {
    season = 'Spring';
    rank = 1;
  } else if (month >= 5 && month <= 7) {
    season = 'Summer';
    rank = 2;
  } else if (month >= 8 && month <= 10) {
    season = 'Autumn';
    rank = 3;
  } else {
    season = 'Winter';
    rank = month === 11 ? 4 : 0;
  }

  return {
    key: `${season.toLowerCase()}-${year}`,
    label: `${season} ${year}`,
    sortKey: `${year}-${String(rank).padStart(2, '0')}`,
  };
}

/**
 * Honest relative time label (no fake nostalgia prose).
 */
export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '';
  const diffDays = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 14) return `${diffDays} days ago`;
  const weeks = Math.floor(diffDays / 7);
  if (diffDays < 45) return weeks === 1 ? '1 week ago' : `${weeks} weeks ago`;
  const months = Math.floor(diffDays / 30);
  if (months < 12) return months === 1 ? '1 month ago' : `${months} months ago`;
  const years = Math.floor(diffDays / 365);
  return years === 1 ? '1 year ago' : `${years} years ago`;
}

export function groupBySeason<T>(
  items: T[],
  getDate: (item: T) => string | null | undefined,
): VolumeGroup<T>[] {
  const map = new Map<string, VolumeGroup<T>>();
  for (const item of items) {
    const vol = getSeasonVolume(getDate(item));
    const existing = map.get(vol.key);
    if (existing) {
      existing.items.push(item);
    } else {
      map.set(vol.key, { ...vol, items: [item] });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.sortKey.localeCompare(a.sortKey));
}

export function groupByEventTag<T>(
  items: T[],
  getTag: (item: T) => string | null | undefined,
): VolumeGroup<T>[] {
  const map = new Map<string, VolumeGroup<T>>();
  for (const item of items) {
    const normalized = normalizeEventTag(getTag(item));
    const key = normalized ? normalized.toLowerCase() : '__untagged__';
    const label = normalized || 'No occasion tag';
    const sortKey = normalized ? `0-${normalized.toLowerCase()}` : '1-untagged';
    const existing = map.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      map.set(key, { key, label, sortKey, items: [item] });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
}

export function groupByPerson<T>(
  items: T[],
  getName: (item: T) => string | null | undefined,
): PersonBundle<T>[] {
  const map = new Map<string, PersonBundle<T>>();
  for (const item of items) {
    const clean = (getName(item) ?? '').trim();
    const key = clean ? clean.toLowerCase() : '__unnamed__';
    const label = clean || 'Unnamed';
    const existing = map.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      map.set(key, { key, label, items: [item] });
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.key === '__unnamed__') return 1;
    if (b.key === '__unnamed__') return -1;
    return b.items.length - a.items.length || a.label.localeCompare(b.label);
  });
}
