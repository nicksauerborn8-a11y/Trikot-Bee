import { z } from 'zod';

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid 6-digit hex color');

export const jerseyCutSchema = z.enum([
  'set-in',
  'raglan',
  'polo',
  'v-neck',
  'long-sleeve',
]);
export type JerseyCut = z.infer<typeof jerseyCutSchema>;

export const patternTypeSchema = z.enum([
  'solid',
  'vertical-stripes',
  'hoops',
  'sash',
  'gradient',
  'chevron',
  'honeycomb',
  'half-and-half',
]);
export type PatternType = z.infer<typeof patternTypeSchema>;

export const logoZoneIdSchema = z.enum([
  'chest_left',
  'chest_center',
  'chest_right',
  'sleeve_left',
  'sleeve_right',
  'neck_back',
  'back_lower',
]);
export type LogoZoneId = z.infer<typeof logoZoneIdSchema>;

export const fontFamilySchema = z.enum([
  'Inter',
  'Oswald',
  'Bebas Neue',
  'Space Grotesk',
  'JetBrains Mono',
]);
export type FontFamily = z.infer<typeof fontFamilySchema>;

export const logoPlacementSchema = z.object({
  id: z.string().min(1).max(64),
  zone: logoZoneIdSchema,
  assetId: z.string().uuid().optional(),
  assetUrl: z.string().min(1).max(2048),
  name: z.string().max(120).optional(),
  backgroundRemoved: z.boolean().optional(),
  offsetX: z.number().min(-1).max(1).default(0),
  offsetY: z.number().min(-1).max(1).default(0),
  scale: z.number().min(0.2).max(2.5).default(1),
  rotation: z.number().min(-180).max(180).default(0),
  opacity: z.number().min(0.1).max(1).default(1),
});
export type LogoPlacement = z.infer<typeof logoPlacementSchema>;

export const backTypographySchema = z.object({
  playerName: z.string().max(18).default(''),
  playerNumber: z
    .string()
    .regex(/^(\d{1,2})?$/, 'Number must be 0-99 or empty')
    .default('10'),
  fontFamily: fontFamilySchema.default('Oswald'),
  textColor: hexColorSchema.default('#111111'),
  strokeColor: hexColorSchema.default('#FFFFFF'),
  strokeWidth: z.number().min(0).max(8).default(0),
  numberScale: z.number().min(0.6).max(1.4).default(1),
});
export type BackTypography = z.infer<typeof backTypographySchema>;

export const designConfigSchema = z.object({
  cut: jerseyCutSchema.default('set-in'),
  baseColor: hexColorSchema.default('#F8F9FA'),
  accentColor: hexColorSchema.default('#111111'),
  secondaryAccentColor: hexColorSchema.default('#D97706'),
  collarColor: hexColorSchema.default('#111111'),
  cuffColor: hexColorSchema.default('#111111'),
  sleeveColor: hexColorSchema.default('#F8F9FA'),
  pattern: patternTypeSchema.default('solid'),
  patternScale: z.number().min(0.5).max(2.5).default(1),
  patternOpacity: z.number().min(0).max(1).default(0.95),
  fabricFinish: z.enum(['matte', 'satin', 'pro-mesh']).default('matte'),
  logos: z.array(logoPlacementSchema).max(10).default([]),
  back: backTypographySchema.default({
    playerName: 'MUELLER',
    playerNumber: '10',
    fontFamily: 'Oswald',
    textColor: '#111111',
    strokeColor: '#FFFFFF',
    strokeWidth: 0,
    numberScale: 1,
  }),
});
export type DesignConfig = z.infer<typeof designConfigSchema>;

export const uvZoneRectSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().min(0).max(1),
  height: z.number().min(0).max(1),
  label: z.string(),
});

export const uvZonesSchema = z.record(logoZoneIdSchema, uvZoneRectSchema);
export type UvZones = z.infer<typeof uvZonesSchema>;

export const DEFAULT_UV_ZONES: UvZones = {
  chest_left: {
    x: 0.27,
    y: 0.24,
    width: 0.085,
    height: 0.085,
    label: 'Brust links',
  },
  chest_center: {
    x: 0.14,
    y: 0.36,
    width: 0.22,
    height: 0.12,
    label: 'Brust Mitte',
  },
  chest_right: {
    x: 0.145,
    y: 0.24,
    width: 0.085,
    height: 0.085,
    label: 'Brust rechts',
  },
  sleeve_left: {
    x: 0.11,
    y: 0.77,
    width: 0.1,
    height: 0.1,
    label: 'Ärmel links',
  },
  sleeve_right: {
    x: 0.61,
    y: 0.77,
    width: 0.1,
    height: 0.1,
    label: 'Ärmel rechts',
  },
  neck_back: {
    x: 0.7,
    y: 0.14,
    width: 0.1,
    height: 0.06,
    label: 'Nacken',
  },
  back_lower: {
    x: 0.64,
    y: 0.55,
    width: 0.22,
    height: 0.10,
    label: 'Rücken unten',
  },
};

export const DEFAULT_DESIGN_CONFIG: DesignConfig = designConfigSchema.parse({});

export const MINIMAL_COLOR_PRESETS = [
  '#FFFFFF',
  '#F4F4F5',
  '#111111',
  '#27272A',
  '#0F766E',
  '#00893D',
  '#1D4ED8',
  '#1E3A5F',
  '#DC2626',
  '#D97706',
  '#EAB308',
  '#7C3AED',
] as const;
