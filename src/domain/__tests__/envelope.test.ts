import { describe, expect, it } from 'vitest';
import {
  ENVELOPE_THEME_LIST,
  EnvelopeConfigSchema,
  SEAL_THEME_LIST,
  STAMP_THEME_LIST,
  createDefaultEnvelopeConfig,
} from '../envelope';

describe('envelope domain catalog & validation', () => {
  it('provides 6 envelope themes, 6 stamps, and 6 wax seals', () => {
    expect(ENVELOPE_THEME_LIST).toHaveLength(6);
    expect(STAMP_THEME_LIST).toHaveLength(6);
    expect(SEAL_THEME_LIST).toHaveLength(6);
  });

  it('creates a valid default envelope config', () => {
    const def = createDefaultEnvelopeConfig({ recipientDisplayName: 'Meera' });
    const parsed = EnvelopeConfigSchema.safeParse(def);
    expect(parsed.success).toBe(true);
    expect(def.envelopeTheme).toBe('par_avion_airmail');
    expect(def.sealTheme).toBe('oxblood_quill');
  });

  it('rejects unknown themes and overly long names', () => {
    expect(
      EnvelopeConfigSchema.safeParse({
        envelopeTheme: 'neon_cyberpunk',
      }).success,
    ).toBe(false);

    expect(
      EnvelopeConfigSchema.safeParse({
        senderDisplayName: 'A'.repeat(81),
      }).success,
    ).toBe(false);
  });
});
