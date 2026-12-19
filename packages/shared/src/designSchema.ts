import { z } from 'zod';

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid 6-digit hex color');

export const gradientColorsSchema = z.array(hexColorSchema).min(2).max(6);
export type GradientColors = z.infer<typeof gradientColorsSchema>;

export const gradientStyleSchema = z.enum(['bands', 'smooth']);
export type GradientStyle = z.infer<typeof gradientStyleSchema>;

export const textFillModeSchema = z.enum(['solid', 'gradient']);
export type TextFillMode = z.infer<typeof textFillModeSchema>;

export const jerseyCutSchema = z.enum([
  'set-in',
  'raglan',
  'polo',
  'v-neck',
  'overlap-v',
  'long-sleeve',
]);
export type JerseyCut = z.infer<typeof jerseyCutSchema>;

export const patternTypeSchema = z.enum([
  'solid',
  'vertical-stripes',
  'pinstripes',
  'hoops',
  'chest-band',
  'tricolor-band',
  'center-band',
  'half-and-half',
  'quarters',
  'sash',
  'diagonal-stripes',
  'chevron',
  'checkerboard',
  'gradient',
  'honeycomb',
  'camo-geo',
  'wave',
  'brush-strokes',
  'cross',
  'aztec',
  'radial-burst',
  'diamond-grid',
  'lightning',
  'double-sash',
  'fade-stripes',
  'topography',
  'tartan',
  'argyle',
  'pixel-fade',
  'flame',
  'soundwave',
  'sunset-hoops',
  'halftone-dots',
  'geometric-triangles',
  'marble-veins',
  'cyber-circuit',
  'art-deco',
  'herringbone',
  'zebra-organic',
  'color-block-yoke',
  'v-chest-insert',
  'diagonal-fade',
  'mosaic-tiles',
  'aurora-ribbons',
  'starburst-crest',
  'xmas-snowflakes',
  'xmas-nordic-knit',
  'xmas-pine-trees',
  'xmas-candy-cane',
  'xmas-starry-night',
  'xmas-gift-ribbon',
  'xmas-reindeer-knit',
  'xmas-holly-diamonds',
  'xmas-santa-belt',
  'xmas-nutcracker',
  'xmas-ugly-sweater',
  'xmas-baubles',
  'xmas-gingerbread',
  'xmas-tartan-festive',
  'xmas-aurora-winter',
  'xmas-snow-flurry',
  'xmas-bells-wreath',
  'xmas-winter-village',
]);
export type PatternType = z.infer<typeof patternTypeSchema>;

export const manufacturerIdSchema = z.enum([
  'none',
  'adidas',
  'adidas-originals',
  'nike',
  'jordan',
  'puma',
  'umbro',
  'new-balance',
  'kappa',
  'hummel',
  'macron',
  'joma',
  'jako',
  'erima',
  'under-armour',
  'castore',
  'reebok',
  'fila',
  'custom',
]);
export type ManufacturerId = z.infer<typeof manufacturerIdSchema>;

export const manufacturerLogoPositionSchema = z.enum([
  'chest_right',
  'chest_center',
  'chest_left',
  'hidden',
]);
export type ManufacturerLogoPosition = z.infer<typeof manufacturerLogoPositionSchema>;

export const shoulderTrimSchema = z.enum([
  'none',
  'three-stripes',
  'two-stripes',
  'chevrons',
  'banda',
  'dots',
  'formstrip',
  'piping',
]);
export type ShoulderTrim = z.infer<typeof shoulderTrimSchema>;

export const sidePanelSchema = z.enum(['none', 'solid', 'curved', 'mesh-vent']);
export type SidePanel = z.infer<typeof sidePanelSchema>;

export const collarTrimSchema = z.enum(['solid', 'tipped', 'half-split']);
export type CollarTrim = z.infer<typeof collarTrimSchema>;

export const cuffTrimSchema = z.enum(['solid', 'striped', 'diamond-tape']);
export type CuffTrim = z.infer<typeof cuffTrimSchema>;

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
  'Anton',
  'Teko',
  'Russo One',
  'Chakra Petch',
  'Barlow Condensed',
  'Montserrat',
  'Playfair Display',
  'Cinzel',
  'Bangers',
  'Permanent Marker',
  'Black Ops One',
]);
export type FontFamily = z.infer<typeof fontFamilySchema>;

export const textDecorationSchema = z.enum([
  'none',
  'shadow',
  'double-outline',
  'inline',
  'curved-arch',
  'banner',
  'underline-stars',
  'pro-stripe',
  'split-tone',
  '3d-extrude',
  'outline-only',
  'crest-badge',
]);
export type TextDecoration = z.infer<typeof textDecorationSchema>;

export const logoTintModeSchema = z.enum(['none', 'solid', 'duotone', 'gradient']);
export type LogoTintMode = z.infer<typeof logoTintModeSchema>;

export const textZoneIdSchema = z.enum([
  'chest_left',
  'chest_center',
  'chest_right',
  'sleeve_left',
  'sleeve_right',
  'neck_back',
  'back_lower',
  'front_free',
  'back_free',
]);
export type TextZoneId = z.infer<typeof textZoneIdSchema>;

export const customTextSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().min(1).max(40),
  zone: textZoneIdSchema.default('front_free'),
  offsetX: z.number().min(-1).max(1).default(0),
  offsetY: z.number().min(-1).max(1).default(0),
  fontSize: z.number().min(14).max(140).default(38),
  fontFamily: fontFamilySchema.default('Oswald'),
  color: hexColorSchema.default('#111111'),
  strokeColor: hexColorSchema.default('#FFFFFF'),
  strokeWidth: z.number().min(0).max(8).default(0),
  rotation: z.number().min(-180).max(180).default(0),
  opacity: z.number().min(0.1).max(1).default(1),
  letterSpacing: z.number().min(0).max(300).default(40),
  decoration: textDecorationSchema.default('none'),
  fillMode: textFillModeSchema.default('solid'),
  gradientColors: gradientColorsSchema.default(['#111111', '#D97706']),
  gradientAngle: z.number().min(0).max(360).default(90),
});
export type CustomText = z.infer<typeof customTextSchema>;

const ALLOWED_DATA_IMAGE_RE = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/;

export function isAllowedAssetUrl(url: string): boolean {
  if (url.includes('..') || url.includes('\\')) return false;
  if (url.startsWith('/api/v1/media/') || url.startsWith('/patches/')) return true;
  return ALLOWED_DATA_IMAGE_RE.test(url);
}

const safeAssetUrlSchema = z.string().min(1).max(2048).refine(isAllowedAssetUrl, 'Ungültige Asset-URL');

export const logoPlacementSchema = z.object({
  id: z.string().min(1).max(64),
  zone: logoZoneIdSchema,
  assetId: z.string().uuid().optional(),
  assetUrl: safeAssetUrlSchema,
  name: z.string().max(120).optional(),
  backgroundRemoved: z.boolean().optional(),
  offsetX: z.number().min(-1).max(1).default(0),
  offsetY: z.number().min(-1).max(1).default(0),
  scale: z.number().min(0.2).max(2.5).default(1),
  rotation: z.number().min(-180).max(180).default(0),
  opacity: z.number().min(0.1).max(1).default(1),
  tintMode: logoTintModeSchema.default('none'),
  tintColor: hexColorSchema.optional(),
  tintColors: gradientColorsSchema.optional(),
  tintGradientAngle: z.number().min(0).max(360).default(90),
});
export type LogoPlacement = z.infer<typeof logoPlacementSchema>;

export const backNumberZoneSchema = z.enum(['number-box', 'plain-back', 'none']);
export type BackNumberZone = z.infer<typeof backNumberZoneSchema>;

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
  nameScale: z.number().min(0.6).max(1.6).default(1),
  numberScale: z.number().min(0.6).max(1.4).default(1),
  decoration: textDecorationSchema.default('none'),
  numberZone: backNumberZoneSchema.default('number-box'),
  fillMode: textFillModeSchema.default('solid'),
  gradientColors: gradientColorsSchema.default(['#111111', '#D97706']),
  gradientAngle: z.number().min(0).max(360).default(90),
});
export type BackTypography = z.infer<typeof backTypographySchema>;

export const fabricFinishSchema = z.enum(['matte', 'satin', 'pro-mesh']);

export const mannequinStyleSchema = z.enum(['none', 'natural', 'dark', 'light']);
export type MannequinStyle = z.infer<typeof mannequinStyleSchema>;

export const studioBackgroundIdSchema = z.enum([
  'studio-light',
  'studio-dark',
  'stadium-day',
  'stadium-night',
  'locker-room',
  'bee-gold',
  'christmas-studio',
]);
export type StudioBackgroundId = z.infer<typeof studioBackgroundIdSchema>;

export const overlayTargetSchema = z.enum(['front', 'back', 'all']);
export type OverlayTarget = z.infer<typeof overlayTargetSchema>;

export const overlayBlendModeSchema = z.enum(['source-over', 'multiply', 'screen', 'overlay']);
export type OverlayBlendMode = z.infer<typeof overlayBlendModeSchema>;

export const customOverlaySchema = z.object({
  assetId: z.string().uuid().optional(),
  assetUrl: z.string().min(1).max(2_000_000).refine(isAllowedAssetUrl, 'Ungültige Asset-URL'),
  name: z.string().max(120).optional(),
  target: overlayTargetSchema.default('front'),
  opacity: z.number().min(0.05).max(1).default(0.9),
  scale: z.number().min(0.25).max(3).default(1),
  offsetX: z.number().min(-1).max(1).default(0),
  offsetY: z.number().min(-1).max(1).default(0),
  rotation: z.number().min(-180).max(180).default(0),
  blendMode: overlayBlendModeSchema.default('source-over'),
  repeat: z.boolean().default(false),
});
export type CustomOverlay = z.infer<typeof customOverlaySchema>;

export const designConfigSchema = z.object({
  cut: jerseyCutSchema.default('set-in'),
  baseColor: hexColorSchema.default('#F8F9FA'),
  accentColor: hexColorSchema.default('#111111'),
  secondaryAccentColor: hexColorSchema.default('#D97706'),
  collarColor: hexColorSchema.default('#111111'),
  cuffColor: hexColorSchema.default('#111111'),
  sleeveColor: hexColorSchema.default('#F8F9FA'),
  shortsColor: hexColorSchema.default('#17191F'),
  pattern: patternTypeSchema.default('solid'),
  patternScale: z.number().min(0.5).max(2.5).default(1),
  patternOpacity: z.number().min(0).max(1).default(0.95),
  fabricFinish: z.enum(['matte', 'satin', 'pro-mesh']).default('matte'),
  mannequinStyle: mannequinStyleSchema.default('none'),
  studioBackground: studioBackgroundIdSchema.default('studio-light'),
  manufacturer: manufacturerIdSchema.default('none'),
  manufacturerLogoColor: hexColorSchema.default('#111111'),
  manufacturerLogoMode: z.enum(['mono', 'multicolor']).default('mono'),
  manufacturerLogoColors: gradientColorsSchema.default(['#00893D', '#FFFFFF', '#DC2626']),
  manufacturerLogoGradientStyle: gradientStyleSchema.default('bands'),
  manufacturerLogoGradientAngle: z.number().min(0).max(360).default(0),
  manufacturerLogoScale: z.number().min(0.4).max(2.0).default(1),
  manufacturerLogoOffsetX: z.number().min(-1).max(1).default(0),
  manufacturerLogoOffsetY: z.number().min(-1).max(1).default(0),
  manufacturerLogoPosition: manufacturerLogoPositionSchema.default('chest_right'),
  customManufacturerLogoUrl: z
    .string()
    .max(500_000)
    .refine(isAllowedAssetUrl, 'Ungültige Asset-URL')
    .optional(),
  customManufacturerLogoTintMode: logoTintModeSchema.default('none'),
  customManufacturerLogoTintColors: gradientColorsSchema.optional(),
  customManufacturerLogoTintAngle: z.number().min(0).max(360).default(90),
  shoulderTrim: shoulderTrimSchema.default('none'),
  sidePanel: sidePanelSchema.default('none'),
  collarTrim: collarTrimSchema.default('solid'),
  cuffTrim: cuffTrimSchema.default('solid'),
  trimColor: hexColorSchema.default('#111111'),
  sleevePattern: z.boolean().default(false),
  frontNumber: z.boolean().default(false),
  collarText: z.string().max(24).default(''),
  logos: z.array(logoPlacementSchema).max(10).default([]),
  customTexts: z.array(customTextSchema).max(12).default([]),
  customOverlay: customOverlaySchema.nullable().default(null),
  back: backTypographySchema.default({
    playerName: 'MUELLER',
    playerNumber: '10',
    fontFamily: 'Oswald',
    textColor: '#111111',
    strokeColor: '#FFFFFF',
    strokeWidth: 0,
    nameScale: 1,
    numberScale: 1,
    decoration: 'none',
    numberZone: 'number-box',
    fillMode: 'solid',
    gradientColors: ['#111111', '#D97706'],
    gradientAngle: 90,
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
    x: 0.2,
    y: 0.832,
    width: 0.1,
    height: 0.082,
    label: 'Ärmel links',
  },
  sleeve_right: {
    x: 0.7,
    y: 0.832,
    width: 0.1,
    height: 0.082,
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
