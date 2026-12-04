import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DESIGN_CONFIG,
  DEFAULT_UV_ZONES,
  designConfigSchema,
  logoPlacementSchema,
  logoZoneIdSchema,
  uvZonesSchema,
} from '../designSchema.js';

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
  assetUrl: 'https://example.com/logo.png',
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
    expect(parsed.logos).toEqual([]);
    expect(parsed.back.playerNumber).toBe('10');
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
});
