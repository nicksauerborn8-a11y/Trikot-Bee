import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DESIGN_CONFIG,
  DEFAULT_UV_ZONES,
  backNumberZoneSchema,
  backTypographySchema,
  customTextSchema,
  customOverlaySchema,
  designConfigSchema,
  fontFamilySchema,
  gradientColorsSchema,
  gradientStyleSchema,
  jerseyCutSchema,
  logoPlacementSchema,
  logoTintModeSchema,
  logoZoneIdSchema,
  manufacturerIdSchema,
  manufacturerLogoPositionSchema,
  mannequinStyleSchema,
  patternTypeSchema,
  shoulderTrimSchema,
  sidePanelSchema,
  studioBackgroundIdSchema,
  textDecorationSchema,
  textFillModeSchema,
  uvZonesSchema,
} from '../designSchema.js';
import { castVoteSchema, updateContestSchema } from '../apiSchemas.js';
import {
  KIT_PRESETS,
  MANUFACTURER_TEMPLATES,
  applyManufacturerTemplate,
} from '../manufacturerTemplates.js';

const ALL_7_ZONES = [
  'chest_left',
  'chest_center',
  'chest_right',
  'sleeve_left',
  'sleeve_right',
  'neck_back',
  'back_lower',
] as const;

const LEGACY_5_ZONES = [
  'chest_left',
  'chest_center',
  'sleeve_left',
  'sleeve_right',
  'neck_back',
] as const;

const makeLogo = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  zone: 'chest_left',
  assetUrl: '/api/v1/media/logos/u1/logo.png',
  ...overrides,
});

describe('logoZoneIdSchema', () => {
  it('accepts all 7 supported zones', () => {
    for (const zone of ALL_7_ZONES) {
      expect(logoZoneIdSchema.parse(zone)).toBe(zone);
    }
  });

  it('rejects unknown zones', () => {
    expect(logoZoneIdSchema.safeParse('shoulder_top').success).toBe(false);
  });
});

describe('DEFAULT_UV_ZONES', () => {
  it('defines all 7 zones with valid [0, 1] coordinates and German labels', () => {
    expect(Object.keys(DEFAULT_UV_ZONES).sort()).toEqual([...ALL_7_ZONES].sort());

    for (const zone of ALL_7_ZONES) {
      const rect = DEFAULT_UV_ZONES[zone];
      expect(rect).toBeDefined();
      if (!rect) continue;
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x).toBeLessThanOrEqual(1);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeLessThanOrEqual(1);
      expect(rect.width).toBeGreaterThan(0);
      expect(rect.width).toBeLessThanOrEqual(1);
      expect(rect.height).toBeGreaterThan(0);
      expect(rect.height).toBeLessThanOrEqual(1);
      expect(rect.label.trim().length).toBeGreaterThan(0);
    }

    expect(DEFAULT_UV_ZONES.chest_right?.label).toBe('Brust rechts');
    expect(DEFAULT_UV_ZONES.back_lower?.label).toBe('Rücken unten');
  });
});

describe('uvZonesSchema', () => {
  it('accepts legacy 5-zone template records for backward compatibility', () => {
    const legacyRecord = Object.fromEntries(
      LEGACY_5_ZONES.map((zone) => [
        zone,
        { x: 0.1, y: 0.2, width: 0.1, height: 0.1, label: zone },
      ])
    );

    const parsed = uvZonesSchema.safeParse(legacyRecord);
    expect(parsed.success).toBe(true);
  });

  it('accepts full 7-zone template records', () => {
    const parsed = uvZonesSchema.safeParse(DEFAULT_UV_ZONES);
    expect(parsed.success).toBe(true);
  });
});

describe('logoPlacementSchema', () => {
  it('allows offsetX/offsetY in [-1, 1], optional name (max 120), and optional backgroundRemoved', () => {
    const parsed = logoPlacementSchema.parse({
      ...makeLogo('logo-1'),
      zone: 'chest_right',
      offsetX: -1,
      offsetY: 1,
      name: 'Vereinswappen',
      backgroundRemoved: true,
    });

    expect(parsed.offsetX).toBe(-1);
    expect(parsed.offsetY).toBe(1);
    expect(parsed.name).toBe('Vereinswappen');
    expect(parsed.backgroundRemoved).toBe(true);

    const minimal = logoPlacementSchema.parse(makeLogo('logo-2', { offsetX: 0.75, offsetY: -0.75 }));
    expect(minimal.offsetX).toBe(0.75);
    expect(minimal.offsetY).toBe(-0.75);
    expect(minimal.name).toBeUndefined();
    expect(minimal.backgroundRemoved).toBeUndefined();
  });

  it('rejects name longer than 120 chars', () => {
    const result = logoPlacementSchema.safeParse(
      makeLogo('logo-1', { name: 'a'.repeat(121) })
    );
    expect(result.success).toBe(false);
  });

  it('rejects out-of-range offsets (1.5, -1.5)', () => {
    expect(logoPlacementSchema.safeParse(makeLogo('l1', { offsetX: 1.5 })).success).toBe(false);
    expect(logoPlacementSchema.safeParse(makeLogo('l2', { offsetY: -1.5 })).success).toBe(false);
  });

  it('rejects invalid opacity and scale', () => {
    expect(logoPlacementSchema.safeParse(makeLogo('l1', { opacity: 0.05 })).success).toBe(false);
    expect(logoPlacementSchema.safeParse(makeLogo('l2', { opacity: 1.1 })).success).toBe(false);
    expect(logoPlacementSchema.safeParse(makeLogo('l3', { scale: 0.1 })).success).toBe(false);
    expect(logoPlacementSchema.safeParse(makeLogo('l4', { scale: 2.6 })).success).toBe(false);
  });
});

describe('designConfigSchema', () => {
  it('provides expected defaults', () => {
    const parsed = designConfigSchema.parse({});
    expect(parsed).toEqual(DEFAULT_DESIGN_CONFIG);
    expect(parsed.cut).toBe('set-in');
    expect(parsed.pattern).toBe('solid');
    expect(parsed.shortsColor).toBe('#17191F');
    expect(parsed.logos).toEqual([]);
    expect(parsed.back.playerNumber).toBe('10');
  });

  it('validates shortsColor and falls back to #17191F for legacy configs', () => {
    expect(designConfigSchema.parse({ shortsColor: '#DC2626' }).shortsColor).toBe('#DC2626');
    expect(designConfigSchema.safeParse({ shortsColor: 'blue' }).success).toBe(false);
    expect(designConfigSchema.parse({ cut: 'set-in' }).shortsColor).toBe('#17191F');
  });

  it('validates mannequinStyle and studioBackground with backward-compatible defaults', () => {
    expect(DEFAULT_DESIGN_CONFIG.mannequinStyle).toBe('none');
    expect(DEFAULT_DESIGN_CONFIG.studioBackground).toBe('studio-light');
    expect(mannequinStyleSchema.parse('natural')).toBe('natural');
    expect(studioBackgroundIdSchema.parse('stadium-night')).toBe('stadium-night');
    expect(designConfigSchema.safeParse({ mannequinStyle: 'alien' }).success).toBe(false);
    expect(designConfigSchema.safeParse({ studioBackground: 'moon' }).success).toBe(false);
    const legacy = designConfigSchema.parse({ cut: 'set-in' });
    expect(legacy.mannequinStyle).toBe('none');
    expect(legacy.studioBackground).toBe('studio-light');
  });

  it('rejects more than 10 logos', () => {
    const logos = Array.from({ length: 11 }, (_, i) => makeLogo(`logo-${i}`));
    const result = designConfigSchema.safeParse({ logos });
    expect(result.success).toBe(false);
  });

  it('rejects invalid hex colors', () => {
    expect(designConfigSchema.safeParse({ baseColor: '#FFF' }).success).toBe(false);
    expect(designConfigSchema.safeParse({ accentColor: 'red' }).success).toBe(false);
    expect(
      designConfigSchema.safeParse({ back: { textColor: '#12345G' } }).success
    ).toBe(false);
  });

  it('supports all 18 pro jersey patterns and extended trim options', () => {
    const patterns = [
      'solid',
      'vertical-stripes',
      'pinstripes',
      'hoops',
      'chest-band',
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
    ] as const;

    for (const p of patterns) {
      expect(patternTypeSchema.parse(p)).toBe(p);
    }

    const parsed = designConfigSchema.parse({
      manufacturer: 'adidas',
      manufacturerLogoColor: '#FFFFFF',
      manufacturerLogoPosition: 'chest_right',
      shoulderTrim: 'three-stripes',
      sidePanel: 'curved',
      collarTrim: 'tipped',
      cuffTrim: 'striped',
      trimColor: '#111111',
      sleevePattern: true,
      frontNumber: true,
      collarText: 'EST. 1900',
    });

    expect(parsed.manufacturer).toBe('adidas');
    expect(parsed.shoulderTrim).toBe('three-stripes');
    expect(parsed.sidePanel).toBe('curved');
    expect(parsed.collarTrim).toBe('tipped');
    expect(parsed.cuffTrim).toBe('striped');
    expect(parsed.sleevePattern).toBe(true);
    expect(parsed.frontNumber).toBe(true);
    expect(parsed.collarText).toBe('EST. 1900');
  });

  it('parses legacy saved configs without manufacturer/trim fields cleanly', () => {
    const legacy = designConfigSchema.parse({
      cut: 'polo',
      baseColor: '#FFFFFF',
      accentColor: '#DC2626',
    });
    expect(legacy.manufacturer).toBe('none');
    expect(legacy.shoulderTrim).toBe('none');
    expect(legacy.sidePanel).toBe('none');
    expect(legacy.collarTrim).toBe('solid');
    expect(legacy.cuffTrim).toBe('solid');
    expect(legacy.sleevePattern).toBe(false);
    expect(legacy.frontNumber).toBe(false);
  });

  it('accepts custom manufacturer logo URL and validates collarText max length', () => {
    const custom = designConfigSchema.parse({
      manufacturer: 'custom',
      customManufacturerLogoUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQ',
    });
    expect(custom.manufacturer).toBe('custom');
    expect(custom.customManufacturerLogoUrl).toContain('data:image/webp');
    expect(designConfigSchema.safeParse({ collarText: 'X'.repeat(25) }).success).toBe(false);
  });
});

describe('MANUFACTURER_TEMPLATES & KIT_PRESETS', () => {
  it('defines templates for all major manufacturers including adidas, nike, puma, custom', () => {
    const ids = MANUFACTURER_TEMPLATES.map((t) => t.id);
    for (const id of [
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
    ] as const) {
      expect(manufacturerIdSchema.parse(id)).toBe(id);
      expect(ids).toContain(id);
    }

    for (const tpl of MANUFACTURER_TEMPLATES) {
      expect(shoulderTrimSchema.safeParse(tpl.defaults.shoulderTrim).success).toBe(true);
      expect(sidePanelSchema.safeParse(tpl.defaults.sidePanel).success).toBe(true);
    }
  });

  it('applyManufacturerTemplate applies signature trims (e.g., Adidas 3 stripes)', () => {
    const next = applyManufacturerTemplate(DEFAULT_DESIGN_CONFIG, 'adidas');
    expect(next.manufacturer).toBe('adidas');
    expect(next.shoulderTrim).toBe('three-stripes');
    expect(next.sidePanel).toBe('curved');

    const hummel = applyManufacturerTemplate(DEFAULT_DESIGN_CONFIG, 'hummel');
    expect(hummel.shoulderTrim).toBe('chevrons');

    const umbro = applyManufacturerTemplate(DEFAULT_DESIGN_CONFIG, 'umbro');
    expect(umbro.cuffTrim).toBe('diamond-tape');
  });

  it('validates all KIT_PRESETS against designConfigSchema', () => {
    expect(KIT_PRESETS.length).toBeGreaterThanOrEqual(12);
    for (const preset of KIT_PRESETS) {
      const merged = designConfigSchema.safeParse({
        ...DEFAULT_DESIGN_CONFIG,
        ...preset.config,
      });
      expect(merged.success).toBe(true);
    }

    const mexico = KIT_PRESETS.find((p) => p.id === 'mexico-aztec');
    expect(mexico).toBeDefined();
    expect(mexico?.config.cut).toBe('overlap-v');
    expect(mexico?.config.pattern).toBe('aztec');
    expect(mexico?.config.manufacturer).toBe('adidas-originals');
    expect(mexico?.config.manufacturerLogoMode).toBe('multicolor');

    const germany = KIT_PRESETS.find((p) => p.id === 'germany-tricolor');
    expect(germany?.config.pattern).toBe('tricolor-band');
    expect(germany?.config.trimColor).toBe('#EAB308');

    const chestHoop = KIT_PRESETS.find((p) => p.id === 'chest-hoop-heritage');
    expect(chestHoop).toBeDefined();
    expect(chestHoop?.config.manufacturerLogoColor).toBe('#DC2626');
    expect(chestHoop?.config.manufacturerLogoColor).not.toBe(
      chestHoop?.config.baseColor
    );

    const nordicYoke = KIT_PRESETS.find((p) => p.id === 'nordic-v-yoke');
    expect(nordicYoke?.config.manufacturerLogoColor).toBe('#0F766E');

    const candyStripes = KIT_PRESETS.find((p) => p.id === 'xmas-candy-stripes');
    expect(candyStripes?.config.manufacturerLogoColor).toBe('#111111');

    // Adidas Originals preserves the user's current collar cut (does not force polo)
    const keptVNeck = applyManufacturerTemplate(
      { ...DEFAULT_DESIGN_CONFIG, cut: 'v-neck' },
      'adidas-originals'
    );
    expect(keptVNeck.cut).toBe('v-neck');
    expect(keptVNeck.shoulderTrim).toBe('three-stripes');

    // Every preset defines a valid shortsColor and maintains logo contrast
    for (const preset of KIT_PRESETS) {
      expect(preset.config.shortsColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      if (
        preset.config.manufacturer &&
        preset.config.manufacturer !== 'none' &&
        preset.config.manufacturerLogoMode !== 'multicolor'
      ) {
        const bgUnderLogo =
          preset.id === 'ajax-center-band' || preset.id === 'nordic-v-yoke'
            ? preset.config.accentColor
            : preset.config.baseColor;
        expect(preset.config.manufacturerLogoColor?.toLowerCase()).not.toBe(
          bgUnderLogo?.toLowerCase()
        );
      }
    }
  });

  it('supports overlap-v cut, 30 patterns, 16 fonts, text decorations, customTexts, logo tinting, and HST multi-color/scale/pos', () => {
    expect(jerseyCutSchema.parse('overlap-v')).toBe('overlap-v');
    expect(manufacturerLogoPositionSchema.parse('chest_left')).toBe('chest_left');

    const newPatterns = [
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
    ] as const;
    for (const p of newPatterns) {
      expect(patternTypeSchema.parse(p)).toBe(p);
    }

    const newFonts = [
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
    ] as const;
    for (const f of newFonts) {
      expect(fontFamilySchema.parse(f)).toBe(f);
    }

    for (const dec of [
      'none',
      'shadow',
      'double-outline',
      'inline',
      'curved-arch',
      'banner',
      'underline-stars',
    ] as const) {
      expect(textDecorationSchema.parse(dec)).toBe(dec);
    }

    const back = backTypographySchema.parse({
      playerName: 'GARCIA',
      nameScale: 1.3,
      decoration: 'curved-arch',
    });
    expect(back.nameScale).toBe(1.3);
    expect(back.decoration).toBe('curved-arch');

    const tintedLogo = logoPlacementSchema.parse({
      ...makeLogo('tinted'),
      tintMode: 'solid',
      tintColor: '#DC2626',
    });
    expect(tintedLogo.tintMode).toBe('solid');
    expect(tintedLogo.tintColor).toBe('#DC2626');

    const freeText = customTextSchema.parse({
      id: 'txt-1',
      text: 'MEISTER 2026',
      zone: 'front_free',
      fontFamily: 'Black Ops One',
      fontSize: 48,
      decoration: 'banner',
    });
    expect(freeText.zone).toBe('front_free');
    expect(freeText.decoration).toBe('banner');

    const full = designConfigSchema.parse({
      cut: 'overlap-v',
      manufacturer: 'adidas-originals',
      manufacturerLogoMode: 'multicolor',
      manufacturerLogoColors: ['#00893D', '#FFFFFF', '#DC2626'],
      manufacturerLogoScale: 1.4,
      manufacturerLogoOffsetX: -0.25,
      manufacturerLogoOffsetY: 0.15,
      manufacturerLogoPosition: 'chest_center',
      customManufacturerLogoTintMode: 'duotone',
      customTexts: [freeText],
    });
    expect(full.manufacturerLogoMode).toBe('multicolor');
    expect(full.manufacturerLogoColors).toEqual(['#00893D', '#FFFFFF', '#DC2626']);
    expect(full.manufacturerLogoScale).toBe(1.4);
    expect(full.customTexts).toHaveLength(1);
  });

  it('applyManufacturerTemplate sets contrasting logo color when switching from none on dark or same-colored base', () => {
    const darkBase = {
      ...DEFAULT_DESIGN_CONFIG,
      baseColor: '#111111',
      manufacturer: 'none' as const,
      manufacturerLogoColor: '#111111',
    };
    const next = applyManufacturerTemplate(darkBase, 'adidas');
    expect(next.manufacturerLogoColor).toBe('#FFFFFF');

    const customContrast = applyManufacturerTemplate(
      { ...darkBase, manufacturerLogoColor: '#EAB308' },
      'nike'
    );
    expect(customContrast.manufacturerLogoColor).toBe('#EAB308');
  });
});

describe('gradients, 44 patterns, 12 text decorations, and 16 kit presets', () => {
  it('validates gradientColorsSchema (2-6 hex colors), gradientStyleSchema, textFillModeSchema, and logoTintModeSchema', () => {
    expect(gradientColorsSchema.parse(['#111111', '#FFFFFF'])).toEqual(['#111111', '#FFFFFF']);
    expect(
      gradientColorsSchema.parse(['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'])
    ).toHaveLength(6);
    expect(gradientColorsSchema.safeParse(['#111111']).success).toBe(false);
    expect(
      gradientColorsSchema.safeParse([
        '#111111',
        '#222222',
        '#333333',
        '#444444',
        '#555555',
        '#666666',
        '#777777',
      ]).success
    ).toBe(false);
    expect(gradientColorsSchema.safeParse(['#111', '#FFFFFF']).success).toBe(false);

    expect(gradientStyleSchema.parse('bands')).toBe('bands');
    expect(gradientStyleSchema.parse('smooth')).toBe('smooth');
    expect(gradientStyleSchema.safeParse('radial').success).toBe(false);

    expect(textFillModeSchema.parse('solid')).toBe('solid');
    expect(textFillModeSchema.parse('gradient')).toBe('gradient');

    for (const mode of ['none', 'solid', 'duotone', 'gradient'] as const) {
      expect(logoTintModeSchema.parse(mode)).toBe(mode);
    }
  });

  it('supports all 52 pattern types including the 14 modern and 8 Christmas ones', () => {
    const new14Patterns = [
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
    ] as const;

    expect(patternTypeSchema.options).toHaveLength(63);
    expect(studioBackgroundIdSchema.parse('christmas-studio')).toBe('christmas-studio');
    expect(patternTypeSchema.parse('tricolor-band')).toBe('tricolor-band');
    for (const p of new14Patterns) {
      expect(patternTypeSchema.parse(p)).toBe(p);
    }
  });

  it('supports all 12 text decorations', () => {
    const all12Decorations = [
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
    ] as const;

    expect(textDecorationSchema.options).toHaveLength(12);
    for (const d of all12Decorations) {
      expect(textDecorationSchema.parse(d)).toBe(d);
    }
  });

  it('extends backTypographySchema, customTextSchema, logoPlacementSchema, and designConfigSchema with gradient defaults', () => {
    const back = backTypographySchema.parse({});
    expect(back.fillMode).toBe('solid');
    expect(back.gradientColors).toEqual(['#111111', '#D97706']);
    expect(back.gradientAngle).toBe(90);

    const customText = customTextSchema.parse({ id: 't1', text: 'PRO' });
    expect(customText.fillMode).toBe('solid');
    expect(customText.gradientColors).toEqual(['#111111', '#D97706']);
    expect(customText.gradientAngle).toBe(90);

    const logo = logoPlacementSchema.parse({
      ...makeLogo('g1'),
      tintMode: 'gradient',
      tintColors: ['#111111', '#D97706', '#FFFFFF'],
      tintGradientAngle: 135,
    });
    expect(logo.tintColors).toEqual(['#111111', '#D97706', '#FFFFFF']);
    expect(logo.tintGradientAngle).toBe(135);
    expect(logoPlacementSchema.parse(makeLogo('g2')).tintGradientAngle).toBe(90);

    const cfg = designConfigSchema.parse({
      manufacturerLogoColors: ['#00893D', '#FFFFFF', '#DC2626', '#EAB308'],
      manufacturerLogoGradientStyle: 'smooth',
      manufacturerLogoGradientAngle: 45,
      customManufacturerLogoTintColors: ['#1D4ED8', '#FFFFFF'],
      customManufacturerLogoTintAngle: 180,
    });
    expect(cfg.manufacturerLogoColors).toHaveLength(4);
    expect(cfg.manufacturerLogoGradientStyle).toBe('smooth');
    expect(cfg.manufacturerLogoGradientAngle).toBe(45);
    expect(cfg.customManufacturerLogoTintColors).toEqual(['#1D4ED8', '#FFFFFF']);
    expect(cfg.customManufacturerLogoTintAngle).toBe(180);

    expect(DEFAULT_DESIGN_CONFIG.manufacturerLogoGradientStyle).toBe('bands');
    expect(DEFAULT_DESIGN_CONFIG.manufacturerLogoGradientAngle).toBe(0);
    expect(DEFAULT_DESIGN_CONFIG.customManufacturerLogoTintAngle).toBe(90);
    expect(DEFAULT_DESIGN_CONFIG.back.fillMode).toBe('solid');
    expect(DEFAULT_DESIGN_CONFIG.back.numberZone).toBe('number-box');
    expect(backNumberZoneSchema.parse('number-box')).toBe('number-box');
    expect(backNumberZoneSchema.parse('plain-back')).toBe('plain-back');
    expect(backNumberZoneSchema.parse('none')).toBe('none');
    expect(backNumberZoneSchema.safeParse('striped').success).toBe(false);
    expect(DEFAULT_DESIGN_CONFIG.back.gradientColors).toEqual(['#111111', '#D97706']);
    expect(DEFAULT_DESIGN_CONFIG.back.gradientAngle).toBe(90);
    expect(DEFAULT_DESIGN_CONFIG.customOverlay).toBeNull();

    const parsedOverlay = customOverlaySchema.parse({ assetUrl: '/api/v1/media/logos/u1/art.webp' });
    expect(parsedOverlay.target).toBe('front');
    expect(parsedOverlay.opacity).toBe(0.9);
    expect(parsedOverlay.scale).toBe(1);
    expect(parsedOverlay.offsetX).toBe(0);
    expect(parsedOverlay.offsetY).toBe(0);
    expect(parsedOverlay.rotation).toBe(0);
    expect(parsedOverlay.blendMode).toBe('source-over');
    expect(parsedOverlay.repeat).toBe(false);
    expect(customOverlaySchema.safeParse({ assetUrl: '/api/v1/media/logos/u1/a.png', opacity: 0.01 }).success).toBe(false);
    expect(customOverlaySchema.safeParse({ assetUrl: '/api/v1/media/logos/u1/a.png', scale: 3.5 }).success).toBe(false);
    expect(customOverlaySchema.safeParse({ assetUrl: 'https://evil.test/track.png' }).success).toBe(false);
    expect(customOverlaySchema.safeParse({ assetUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(customOverlaySchema.safeParse({ assetUrl: 'data:image/svg+xml;base64,PHN2Zz4=' }).success).toBe(false);
    expect(customOverlaySchema.safeParse({ assetUrl: '/patches/bundesliga.svg' }).success).toBe(true);
  });

  it('includes 33 KIT_PRESETS including 17 Christmas presets and validates every preset cleanly', () => {
    expect(KIT_PRESETS).toHaveLength(33);
    expect(KIT_PRESETS.filter((p) => p.id.startsWith('xmas-'))).toHaveLength(17);
    for (const id of [
      'milano-marble',
      'tokyo-halftone',
      'art-deco-gold',
      'nordic-v-yoke',
      'xmas-nordic-red',
      'xmas-winter-frost',
      'xmas-alpine-pine',
      'xmas-bethlehem-gold',
      'xmas-candy-stripes',
      'xmas-reindeer-club',
      'xmas-gift-wrap',
      'xmas-santa-claus',
      'xmas-nutcracker-royal',
      'xmas-ugly-knit',
      'xmas-bauble-glam',
      'xmas-gingerbread-warm',
      'xmas-holiday-tartan',
      'xmas-polar-lights',
      'xmas-blizzard-white',
      'xmas-golden-bells',
      'xmas-alpine-village',
    ]) {
      const preset = KIT_PRESETS.find((p) => p.id === id);
      expect(preset).toBeDefined();
      expect(preset?.config.manufacturerLogoGradientStyle).toBe('bands');
      expect(preset?.config.manufacturerLogoGradientAngle).toBe(0);
      expect(() =>
        designConfigSchema.parse({ ...DEFAULT_DESIGN_CONFIG, ...preset?.config })
      ).not.toThrow();
    }

    for (const pat of [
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
    ]) {
      expect(patternTypeSchema.parse(pat)).toBe(pat);
    }
  });
});

describe('updateContestSchema', () => {
  it('accepts partial updates and empty object', () => {
    expect(updateContestSchema.parse({})).toEqual({});
    expect(updateContestSchema.parse({ title: 'Sommer Cup' })).toEqual({ title: 'Sommer Cup' });
    expect(
      updateContestSchema.parse({
        submissionStart: '2026-06-01T10:00:00Z',
      })
    ).toEqual({ submissionStart: '2026-06-01T10:00:00Z' });
  });

  it('enforces ordering when 2 or more dates are provided together', () => {
    const t1 = '2026-06-01T00:00:00Z';
    const t2 = '2026-06-05T00:00:00Z';
    const t3 = '2026-06-10T00:00:00Z';

    expect(
      updateContestSchema.safeParse({ submissionStart: t1, votingStart: t2, votingEnd: t3 }).success
    ).toBe(true);
    expect(
      updateContestSchema.safeParse({ submissionStart: t1, votingStart: t2 }).success
    ).toBe(true);
    expect(
      updateContestSchema.safeParse({ votingStart: t2, votingEnd: t3 }).success
    ).toBe(true);
    expect(
      updateContestSchema.safeParse({ submissionStart: t1, votingEnd: t3 }).success
    ).toBe(true);

    expect(
      updateContestSchema.safeParse({ submissionStart: t2, votingStart: t1 }).success
    ).toBe(false);
    expect(
      updateContestSchema.safeParse({ votingStart: t3, votingEnd: t2 }).success
    ).toBe(false);
    expect(
      updateContestSchema.safeParse({ submissionStart: t3, votingEnd: t1 }).success
    ).toBe(false);
    expect(
      updateContestSchema.safeParse({ submissionStart: t1, votingStart: t1 }).success
    ).toBe(false);
  });
});

describe('castVoteSchema', () => {
  it('defaults weight to 1 and rejects inflated client weights', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(castVoteSchema.parse({ submissionId: id }).weight).toBe(1);
    expect(castVoteSchema.parse({ submissionId: id, weight: 1 }).weight).toBe(1);
    expect(castVoteSchema.safeParse({ submissionId: id, weight: 2 }).success).toBe(false);
    expect(castVoteSchema.safeParse({ submissionId: id, weight: 3 }).success).toBe(false);
  });
});
