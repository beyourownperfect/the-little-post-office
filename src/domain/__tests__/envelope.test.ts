import { describe, expect, it } from 'vitest';
import { DeskLayoutSchema, EnvelopeConfigSchema, createDefaultEnvelopeConfig } from '../envelope';

describe('envelope', () => {
  it('starts as a valid envelope with a plain layout', () => {
    const def = createDefaultEnvelopeConfig({ recipientDisplayName: 'Meera' });
    expect(EnvelopeConfigSchema.parse(def)).toEqual(def);
    expect(def).toMatchObject({ recipientDisplayName: 'Meera', stampTheme: 'peacock_mitrata' });
    expect(def.desk.keepsakes).toEqual([]);
  });

  it('refuses overly long names', () => {
    expect(EnvelopeConfigSchema.safeParse({ senderDisplayName: 'A'.repeat(81) }).success).toBe(false);
  });

  it('opens an envelope from before the desk with the first stamp and a plain layout', () => {
    const old = { stampTheme: 'banyan_bird', envelopeTheme: 'registered_post', desk: null };
    expect(EnvelopeConfigSchema.parse(old)).toMatchObject({
      stampTheme: 'peacock_mitrata',
      desk: { paper: 'parchment', keepsakes: [] },
    });
  });

  it('keeps a desk layout as it was packed, and rejects one that could not have been', () => {
    const layout = {
      paper: 'parchment',
      keepsakes: [{ id: 'monkey', x: 0.7, y: 0.1, r: -0.1 }],
      stamp: { x: 1, y: 0.4, r: 0 },
      puzzleLevel: 1,
    };
    expect(DeskLayoutSchema.parse(layout)).toEqual(layout);
    expect(DeskLayoutSchema.safeParse({ ...layout, paper: 'plastic' }).success).toBe(false);
    expect(DeskLayoutSchema.safeParse({ ...layout, keepsakes: [{ id: 'tea', x: 0, y: 0, r: 0 }] }).success).toBe(false);
  });
});
