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

export const EnvelopeConfigSchema = z.object({
  envelopeTheme: z.enum(ENVELOPE_THEME_IDS).default('par_avion_airmail'),
  stampTheme: z.enum(STAMP_THEME_IDS).default('post_quill'),
  sealTheme: z.enum(SEAL_THEME_IDS).default('oxblood_quill'),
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
    bgHex: '#FBF4E4',
    paperEdgeHex: '#C49A48',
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
    description: 'Tactile brown wrapping paper like a keepsake packet.',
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
    label: 'Heritage Emerald',
    description: 'Deep banker’s-green envelope embossed in antique brass.',
    bgHex: '#16382C',
    paperEdgeHex: '#C49A48',
    textHex: '#FBF4E4',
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
    paperEdgeHex: '#C49A48',
    textHex: '#FBF4E4',
    mutedTextHex: '#CAD5E8',
    flapLineHex: '#2F4D7E',
    hasAirmailStripe: false,
    isRegistered: false,
    isDark: true,
  },
  registered_post: {
    id: 'registered_post',
    label: 'Registered Mail',
    description: 'Old-world official registered label & crimson border.',
    bgHex: '#F3E7CC',
    paperEdgeHex: '#8E1B22',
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
    borderHex: '#8E1B22',
    bgHex: '#FBF4E4',
    inkHex: '#8E1B22',
    caption: 'POST',
  },
  banyan_bird: {
    id: 'banyan_bird',
    label: 'Songbird',
    valueText: '₹10',
    borderHex: '#1B4B84',
    bgHex: '#EEF3FA',
    inkHex: '#1B4B84',
    caption: 'AIR',
  },
  mountain_pass: {
    id: 'mountain_pass',
    label: 'Highland Pass',
    valueText: '₹2',
    borderHex: '#1E5640',
    bgHex: '#ECF4EF',
    inkHex: '#1E5640',
    caption: 'HILL',
  },
  sunburst_lotus: {
    id: 'sunburst_lotus',
    label: 'Golden Sun',
    valueText: '₹5',
    borderHex: '#A66F1E',
    bgHex: '#FCF4E1',
    inkHex: '#8C5B12',
    caption: 'DAWN',
  },
  lighthouse_post: {
    id: 'lighthouse_post',
    label: 'Coastal Light',
    valueText: '₹15',
    borderHex: '#283F66',
    bgHex: '#EFF2F7',
    inkHex: '#283F66',
    caption: 'SEA',
  },
  vintage_compass: {
    id: 'vintage_compass',
    label: 'Compass Rose',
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
    label: 'Oxblood Quill',
    waxHex: '#8E1B22',
    rimHex: '#5E0E13',
    highlightHex: '#C2464D',
    emblemHex: '#F6E6CE',
  },
  emerald_leaf: {
    id: 'emerald_leaf',
    label: 'Emerald Leaf',
    waxHex: '#1D5E45',
    rimHex: '#103A2A',
    highlightHex: '#3B8A6B',
    emblemHex: '#F5E7C6',
  },
  brass_crown: {
    id: 'brass_crown',
    label: 'Antique Brass',
    waxHex: '#B6842D',
    rimHex: '#7A5413',
    highlightHex: '#DFB664',
    emblemHex: '#2A1D08',
  },
  cobalt_anchor: {
    id: 'cobalt_anchor',
    label: 'Cobalt Blue',
    waxHex: '#1B4B84',
    rimHex: '#0F2E54',
    highlightHex: '#4376B5',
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
    label: 'Burnt Amber',
    waxHex: '#A64B1C',
    rimHex: '#6E2E0D',
    highlightHex: '#D17A4A',
    emblemHex: '#FFF1D9',
  },
};

export const SEAL_THEME_LIST = SEAL_THEME_IDS.map((id) => SEAL_THEMES[id]);

export function createDefaultEnvelopeConfig(
  overrides?: Partial<EnvelopeConfig>,
): EnvelopeConfig {
  const today = new Date().toISOString().slice(0, 10);
  return {
    envelopeTheme: overrides?.envelopeTheme ?? 'par_avion_airmail',
    stampTheme: overrides?.stampTheme ?? 'post_quill',
    sealTheme: overrides?.sealTheme ?? 'oxblood_quill',
    senderDisplayName: overrides?.senderDisplayName ?? '',
    recipientDisplayName: overrides?.recipientDisplayName ?? '',
    displayDate: overrides?.displayDate ?? today,
  };
}
