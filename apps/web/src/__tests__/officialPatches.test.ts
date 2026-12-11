import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { logoZoneIdSchema } from '@trikot-bee/shared';
import { OFFICIAL_PATCHES, PATCH_CATEGORIES } from '../engine/officialPatches';

describe('officialPatches', () => {
  it('provides 17 unique competition, FIFA, and championship star patches with valid placement defaults', () => {
    expect(OFFICIAL_PATCHES).toHaveLength(17);
    expect(PATCH_CATEGORIES.map((c) => c.id)).toEqual(['all', 'league', 'europe', 'fifa', 'stars']);

    const ids = new Set(OFFICIAL_PATCHES.map((p) => p.id));
    expect(ids.size).toBe(OFFICIAL_PATCHES.length);

    for (const patch of OFFICIAL_PATCHES) {
      expect(patch.name.trim().length).toBeGreaterThan(0);
      expect(logoZoneIdSchema.safeParse(patch.defaultZone).success).toBe(true);
      expect(patch.defaultScale).toBeGreaterThanOrEqual(0.2);
      expect(patch.defaultScale).toBeLessThanOrEqual(2.5);
      if (patch.defaultOffsetY !== undefined) {
        expect(patch.defaultOffsetY).toBeGreaterThanOrEqual(-1);
        expect(patch.defaultOffsetY).toBeLessThanOrEqual(1);
      }
      expect(patch.assetUrl).toMatch(/^\/patches\/[a-z0-9-]+\.svg$/);
      expect(patch.assetUrl.length).toBeLessThanOrEqual(2048);
    }
  });

  it('bundles clean, self-contained vector SVGs with explicit viewBox and dimensions for every patch', () => {
    for (const patch of OFFICIAL_PATCHES) {
      const diskPath = resolve(__dirname, '../../public', patch.assetUrl.slice(1));
      expect(existsSync(diskPath), `Missing SVG file for ${patch.id}`).toBe(true);

      const svg = readFileSync(diskPath, 'utf8');
      expect(svg.length).toBeGreaterThan(80);
      expect(svg).toContain('<svg');
      expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(svg).toContain('width="');
      expect(svg).toContain('height="');
      expect(svg).toContain('viewBox="');
      expect(svg).toContain('</svg>');

      const lower = svg.toLowerCase();
      expect(lower).not.toContain('<script');
      expect(lower).not.toContain('javascript:');
      const nonXmlnsUrls = svg.match(/https?:\/\/[^\s"'<>]+/gi) ?? [];
      expect(nonXmlnsUrls.every((u) => u === 'http://www.w3.org/2000/svg')).toBe(true);
    }
  });
});
