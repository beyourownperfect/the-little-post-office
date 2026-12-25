import { describe, expect, it } from 'vitest';
import { EnvelopeConfigSchema } from '../envelope';
import {
  formatRelativeTime,
  getSeasonVolume,
  groupByEventTag,
  groupByPerson,
  groupBySeason,
  normalizeEventTag,
} from '../volumes';

describe('volumes and occasion tags', () => {
  it('groups dates into calendar season volumes', () => {
    expect(getSeasonVolume('2026-12-25').label).toBe('Winter 2026');
    expect(getSeasonVolume('2026-10-18').label).toBe('Autumn 2026');
    expect(getSeasonVolume('2026-07-04').label).toBe('Summer 2026');
    expect(getSeasonVolume('2026-04-02').label).toBe('Spring 2026');
  });

  it('normalizes and groups custom occasion tags case-insensitively with untagged last', () => {
    expect(normalizeEventTag('  Durga   Puja  ')).toBe('Durga Puja');
    const items = [
      { id: '1', tag: 'Durga Puja' },
      { id: '2', tag: null },
      { id: '3', tag: 'durga puja' },
      { id: '4', tag: 'Annual Fest' },
    ];
    const groups = groupByEventTag(items, (i) => i.tag);
    expect(groups.map((g) => g.label)).toEqual(['Annual Fest', 'Durga Puja', 'No occasion tag']);
    expect(groups[1]?.items).toHaveLength(2);
  });

  it('groups letters into person bundles sorted by bundle size', () => {
    const items = [
      { id: '1', who: 'Meera' },
      { id: '2', who: 'Aarav' },
      { id: '3', who: 'meera' },
      { id: '4', who: '' },
    ];
    const bundles = groupByPerson(items, (i) => i.who);
    expect(bundles.map((b) => [b.label, b.items.length])).toEqual([
      ['Meera', 2],
      ['Aarav', 1],
      ['Unnamed', 1],
    ]);
  });

  it('sorts season volumes newest first', () => {
    const items = [
      { id: 'old', date: '2025-10-01' },
      { id: 'new', date: '2026-12-25' },
    ];
    const groups = groupBySeason(items, (i) => i.date);
    expect(groups.map((g) => g.label)).toEqual(['Winter 2026', 'Autumn 2025']);
  });

  it('formats relative time plainly', () => {
    expect(formatRelativeTime(new Date().toISOString())).toBe('Today');
  });

  it('keeps keepsakeNote and eventTag blank by default and allowEcho true', () => {
    const parsed = EnvelopeConfigSchema.parse({});
    expect(parsed.keepsakeNote).toBeNull();
    expect(parsed.eventTag).toBeNull();
    expect(parsed.allowEcho).toBe(true);
  });
});
