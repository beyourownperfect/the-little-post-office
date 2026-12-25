import { z } from 'zod';

export const ENVELOPE_THEME_IDS = [
  'par_avion_airmail',
  'traditional_cream',
  'aged_brown_kraft',
  'emerald_stationery',
  'royal_indigo',
  'registered_post',
] as const;
export type EnvelopeThemeId = (typeof ENVELOPE_THEME_IDS)[number];

export const STAMP_THEME_IDS = [
  'post_quill',
  'banyan_bird',
  'mountain_pass',
  'sunburst_lotus',
  'lighthouse_post',
  'vintage_compass',
] as const;
export type StampThemeId = (typeof STAMP_THEME_IDS)[number];

export const SEAL_THEME_IDS = [
  'oxblood_quill',
  'emerald_leaf',
  'brass_crown',
  'cobalt_anchor',
  'plum_heart',
  'amber_star',
] as const;
export type SealThemeId = (typeof SEAL_THEME_IDS)[number];

export const ATMOSPHERE_IDS = [
  'winter_hearth',
  'rainy_midnight',
  'golden_sunday',
  'monsoon_evening',
] as const;
export type AtmosphereId = (typeof ATMOSPHERE_IDS)[number];

export const KEEPSAKE_IDS = [
  'none',
  'pine_sprig',
  'dried_orange',
  'pressed_marigold',
  'pressed_rose',
  'lavender_sprig',
  'ps_slip',
] as const;
export type KeepsakeId = (typeof KEEPSAKE_IDS)[number];

export const LOCK_TYPES = ['none', 'dial_code', 'word_cipher', 'seal_jigsaw'] as const;
export type LockType = (typeof LOCK_TYPES)[number];

export const EnvelopeConfigSchema = z.object({
  envelopeTheme: z.enum(ENVELOPE_THEME_IDS).default('par_avion_airmail'),
  stampTheme: z.enum(STAMP_THEME_IDS).default('post_quill'),
  sealTheme: z.enum(SEAL_THEME_IDS).default('oxblood_quill'),
  atmosphere: z.enum(ATMOSPHERE_IDS).default('winter_hearth'),
  keepsake: z.enum(KEEPSAKE_IDS).default('dried_orange'),
  keepsakeNote: z.string().trim().max(80, 'Keepsake note must be 80 characters or fewer.').nullable().default(null),
  eventTag: z.string().trim().max(40, 'Occasion tag must be 40 characters or fewer.').nullable().default(null),
  allowEcho: z.boolean().default(true),
  psNote: z.string().trim().max(240, 'P.S. note must be 240 characters or fewer.').nullable().default(null),
  senderDisplayName: z.string().trim().max(80, 'Sender name must be 80 characters or fewer.').default(''),
  recipientDisplayName: z.string().trim().max(80, 'Recipient name must be 80 characters or fewer.').default(''),
  displayDate: z.string().trim().max(32).nullable().default(null),
});

export type EnvelopeConfig = z.infer<typeof EnvelopeConfigSchema>;

export interface EnvelopeThemeDef {
  id: EnvelopeThemeId;
  label: string;
  description: string;
  bgHex: string;
  paperEdgeHex: string;
  textHex: string;
  mutedTextHex: string;
  flapLineHex: string;
  hasAirmailStripe: boolean;
  isRegistered: boolean;
  isDark: boolean;
}

export const ENVELOPE_THEMES: Record<EnvelopeThemeId, EnvelopeThemeDef> = {
  par_avion_airmail: {
    id: 'par_avion_airmail',
    label: 'Par Avion Airmail',
    description: 'Classic cobalt & oxblood diagonal airmail border.',
    bgHex: '#F5EBD7',
    paperEdgeHex: '#D8C299',
    textHex: '#1C1B18',
    mutedTextHex: '#5C4E3C',
    flapLineHex: '#C8B084',
    hasAirmailStripe: true,
    isRegistered: false,
    isDark: false,
  },
  traditional_cream: {
    id: 'traditional_cream',
    label: 'Cotton Vellum',
    description: 'Warm antique rag paper with delicate brass border.',
    bgHex: '#FBF3E2',
    paperEdgeHex: '#C89A3F',
    textHex: '#1C1B18',
    mutedTextHex: '#5C4E3C',
    flapLineHex: '#D4B982',
    hasAirmailStripe: false,
    isRegistered: false,
    isDark: false,
  },
  aged_brown_kraft: {
    id: 'aged_brown_kraft',
    label: 'Aged Kraft Parcel',
    description: 'Tactile brown wrapping paper like a winter keepsake packet.',
    bgHex: '#D8BE96',
    paperEdgeHex: '#9E7B4F',
    textHex: '#261B12',
    mutedTextHex: '#543D29',
    flapLineHex: '#B28F62',
    hasAirmailStripe: false,
    isRegistered: false,
    isDark: false,
  },
  emerald_stationery: {
    id: 'emerald_stationery',
    label: 'Evergreen Pine',
    description: 'Deep pine-baize envelope embossed in antique brass.',
    bgHex: '#16382B',
    paperEdgeHex: '#C89A3F',
    textHex: '#FBF3E2',
    mutedTextHex: '#D5C7A8',
    flapLineHex: '#2D604D',
    hasAirmailStripe: false,
    isRegistered: false,
    isDark: true,
  },
  royal_indigo: {
    id: 'royal_indigo',
    label: 'Midnight Indigo',
    description: 'Saturated fountain-pen blue with warm gold stamping.',
    bgHex: '#182C4F',
    paperEdgeHex: '#C89A3F',
    textHex: '#FBF3E2',
    mutedTextHex: '#CAD5E8',
    flapLineHex: '#2F4D7E',
    hasAirmailStripe: false,
    isRegistered: false,
    isDark: true,
  },
  registered_post: {
    id: 'registered_post',
    label: 'Registered Mail',
    description: 'Official registered label & cranberry border.',
    bgHex: '#F3E5C8',
    paperEdgeHex: '#961E26',
    textHex: '#1C1B18',
    mutedTextHex: '#5C4E3C',
    flapLineHex: '#C99B89',
    hasAirmailStripe: false,
    isRegistered: true,
    isDark: false,
  },
};

export const ENVELOPE_THEME_LIST = ENVELOPE_THEME_IDS.map((id) => ENVELOPE_THEMES[id]);

export interface StampThemeDef {
  id: StampThemeId;
  label: string;
  valueText: string;
  borderHex: string;
  bgHex: string;
  inkHex: string;
  caption: string;
}

export const STAMP_THEMES: Record<StampThemeId, StampThemeDef> = {
  post_quill: {
    id: 'post_quill',
    label: 'Writer’s Quill',
    valueText: '₹5',
    borderHex: '#961E26',
    bgHex: '#FBF3E2',
    inkHex: '#961E26',
    caption: 'POST',
  },
  banyan_bird: {
    id: 'banyan_bird',
    label: 'Songbird',
    valueText: '₹10',
    borderHex: '#1E3E6E',
    bgHex: '#EEF3FA',
    inkHex: '#1E3E6E',
    caption: 'AIR',
  },
  mountain_pass: {
    id: 'mountain_pass',
    label: 'Pine Ridge',
    valueText: '₹2',
    borderHex: '#1E5640',
    bgHex: '#ECF4EF',
    inkHex: '#1E5640',
    caption: 'HILL',
  },
  sunburst_lotus: {
    id: 'sunburst_lotus',
    label: 'Beeswax Sun',
    valueText: '₹5',
    borderHex: '#A66F1E',
    bgHex: '#FCF4E1',
    inkHex: '#8C5B12',
    caption: 'DAWN',
  },
  lighthouse_post: {
    id: 'lighthouse_post',
    label: 'Harbour Light',
    valueText: '₹15',
    borderHex: '#283F66',
    bgHex: '#EFF2F7',
    inkHex: '#283F66',
    caption: 'SEA',
  },
  vintage_compass: {
    id: 'vintage_compass',
    label: 'North Star',
    valueText: '₹20',
    borderHex: '#6F2A3A',
    bgHex: '#F8ECF0',
    inkHex: '#6F2A3A',
    caption: 'WORLD',
  },
};

export const STAMP_THEME_LIST = STAMP_THEME_IDS.map((id) => STAMP_THEMES[id]);

export interface SealThemeDef {
  id: SealThemeId;
  label: string;
  waxHex: string;
  rimHex: string;
  highlightHex: string;
  emblemHex: string;
}

export const SEAL_THEMES: Record<SealThemeId, SealThemeDef> = {
  oxblood_quill: {
    id: 'oxblood_quill',
    label: 'Cranberry Quill',
    waxHex: '#961E26',
    rimHex: '#5E0E13',
    highlightHex: '#C4454D',
    emblemHex: '#F6E6CE',
  },
  emerald_leaf: {
    id: 'emerald_leaf',
    label: 'Pine Leaf',
    waxHex: '#1D5E45',
    rimHex: '#103A2A',
    highlightHex: '#3B8A6B',
    emblemHex: '#F5E7C6',
  },
  brass_crown: {
    id: 'brass_crown',
    label: 'Antique Brass',
    waxHex: '#C89A3F',
    rimHex: '#7A5413',
    highlightHex: '#E5C06E',
    emblemHex: '#2A1D08',
  },
  cobalt_anchor: {
    id: 'cobalt_anchor',
    label: 'Cobalt Blue',
    waxHex: '#1E3E6E',
    rimHex: '#0F2544',
    highlightHex: '#436BA3',
    emblemHex: '#F7EFE0',
  },
  plum_heart: {
    id: 'plum_heart',
    label: 'Bordeaux Heart',
    waxHex: '#6E2240',
    rimHex: '#451226',
    highlightHex: '#9E4869',
    emblemHex: '#FBECE4',
  },
  amber_star: {
    id: 'amber_star',
    label: 'Spiced Citrus',
    waxHex: '#C96A29',
    rimHex: '#783B12',
    highlightHex: '#E39154',
    emblemHex: '#FFF1D9',
  },
};

export const SEAL_THEME_LIST = SEAL_THEME_IDS.map((id) => SEAL_THEMES[id]);

export interface AtmosphereDef {
  id: AtmosphereId;
  label: string;
  description: string;
  swatchHex: string;
}

export const ATMOSPHERE_LIST: AtmosphereDef[] = [
  {
    id: 'winter_hearth',
    label: 'Winter Hearth',
    description: 'Candle amber warmth & faint drifting snow.',
    swatchHex: '#F0B95A',
  },
  {
    id: 'rainy_midnight',
    label: 'Rainy Midnight',
    description: 'Brass lamp glow with gentle window rain.',
    swatchHex: '#4A739B',
  },
  {
    id: 'golden_sunday',
    label: 'Golden Sunday',
    description: 'Sunlit shafts & floating afternoon dust motes.',
    swatchHex: '#D9A441',
  },
  {
    id: 'monsoon_evening',
    label: 'Monsoon Chai',
    description: 'Deep twilight teal with warm evening rain.',
    swatchHex: '#3A7B73',
  },
];

export const ATMOSPHERES: Record<AtmosphereId, AtmosphereDef> = {
  winter_hearth: ATMOSPHERE_LIST[0]!,
  rainy_midnight: ATMOSPHERE_LIST[1]!,
  golden_sunday: ATMOSPHERE_LIST[2]!,
  monsoon_evening: ATMOSPHERE_LIST[3]!,
};

export interface KeepsakeDef {
  id: KeepsakeId;
  label: string;
  accentHex: string;
  shortNote: string;
}

export const KEEPSAKE_LIST: KeepsakeDef[] = [
  { id: 'dried_orange', label: 'Dried Orange', accentHex: '#C96A29', shortNote: 'Dried orange' },
  { id: 'pine_sprig', label: 'Pine Sprig', accentHex: '#3C6E52', shortNote: 'Pine sprig' },
  { id: 'pressed_marigold', label: 'Marigold', accentHex: '#D99323', shortNote: 'Marigold' },
  { id: 'pressed_rose', label: 'Pressed Rose', accentHex: '#9E2A3B', shortNote: 'Pressed rose' },
  { id: 'lavender_sprig', label: 'Lavender', accentHex: '#7A639E', shortNote: 'Lavender' },
  { id: 'ps_slip', label: 'Note Slip', accentHex: '#8B6D52', shortNote: 'Extra slip' },
  { id: 'none', label: 'Nothing extra', accentHex: '#8C8170', shortNote: 'None' },
];

export const KEEPSAKES: Record<KeepsakeId, KeepsakeDef> = {
  none: KEEPSAKE_LIST[6]!,
  pine_sprig: KEEPSAKE_LIST[1]!,
  dried_orange: KEEPSAKE_LIST[0]!,
  pressed_marigold: KEEPSAKE_LIST[2]!,
  pressed_rose: KEEPSAKE_LIST[3]!,
  lavender_sprig: KEEPSAKE_LIST[4]!,
  ps_slip: KEEPSAKE_LIST[5]!,
};

export function createDefaultEnvelopeConfig(
  overrides?: Partial<EnvelopeConfig>,
): EnvelopeConfig {
  const today = new Date().toISOString().slice(0, 10);
  return {
    envelopeTheme: overrides?.envelopeTheme ?? 'par_avion_airmail',
    stampTheme: overrides?.stampTheme ?? 'post_quill',
    sealTheme: overrides?.sealTheme ?? 'oxblood_quill',
    atmosphere: overrides?.atmosphere ?? 'winter_hearth',
    keepsake: overrides?.keepsake ?? 'dried_orange',
    keepsakeNote: overrides?.keepsakeNote ?? null,
    eventTag: overrides?.eventTag ?? null,
    allowEcho: overrides?.allowEcho ?? true,
    psNote: overrides?.psNote ?? null,
    senderDisplayName: overrides?.senderDisplayName ?? '',
    recipientDisplayName: overrides?.recipientDisplayName ?? '',
    displayDate: overrides?.displayDate ?? today,
  };
}
