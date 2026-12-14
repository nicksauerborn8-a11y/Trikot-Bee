import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  STUDIO_BACKGROUNDS,
  applyBackgroundCoverTransform,
  getStudioBackgroundPreset,
  type StudioBackgroundId,
} from '../engine/studioBackgrounds';

describe('studioBackgrounds', () => {
  it('provides at least 7 selectable studio and football environments including Bienenwaben and Weihnachten', () => {
    expect(STUDIO_BACKGROUNDS.length).toBeGreaterThanOrEqual(7);
    expect(getStudioBackgroundPreset('bee-gold').label).toBe('Bienenwaben');
    expect(getStudioBackgroundPreset('christmas-studio').label).toBe('Weihnachten');
    const ids = new Set(STUDIO_BACKGROUNDS.map((b) => b.id));
    expect(ids.size).toBe(STUDIO_BACKGROUNDS.length);

    for (const bg of STUDIO_BACKGROUNDS) {
      expect(bg.label.trim().length).toBeGreaterThan(0);
      expect(bg.swatch).toMatch(/^(#|linear-gradient|radial-gradient)/);
      expect(bg.imageUrl).toMatch(/^\/backgrounds\/[a-z0-9-]+\.(jpg|jpeg|webp|png)$/);
      const diskPath = resolve(__dirname, '../../public', bg.imageUrl.slice(1));
      expect(existsSync(diskPath)).toBe(true);
      expect(bg.lighting.ambientIntensity).toBeGreaterThan(0);
      expect(bg.lighting.keyIntensity).toBeGreaterThan(0);
      expect(bg.lighting.rimIntensity).toBeGreaterThan(0);
      expect(bg.shadowOpacity).toBeGreaterThanOrEqual(0.1);
      expect(bg.shadowOpacity).toBeLessThanOrEqual(0.8);
    }
  });

  it('resolves every valid background id and falls back cleanly to studio-light for unknown ids', () => {
    for (const bg of STUDIO_BACKGROUNDS) {
      expect(getStudioBackgroundPreset(bg.id).id).toBe(bg.id);
    }
    expect(getStudioBackgroundPreset('unknown-bg' as StudioBackgroundId).id).toBe('studio-light');
  });

  it('computes cover-fit texture repeat and offset without stretching across wide and portrait viewports', () => {
    const tex = new THREE.Texture();

    // Wide viewport (2:1) with 4:3 image -> crops vertically (repeat.y < 1, repeat.x === 1)
    applyBackgroundCoverTransform(tex, 2.0, 4 / 3);
    expect(tex.repeat.x).toBeCloseTo(1, 4);
    expect(tex.repeat.y).toBeCloseTo((4 / 3) / 2.0, 4);
    expect(tex.offset.x).toBeCloseTo(0, 4);
    expect(tex.offset.y).toBeCloseTo((1 - tex.repeat.y) / 2, 4);

    // Portrait viewport (0.6) with 16:9 image -> crops horizontally (repeat.x < 1, repeat.y === 1)
    applyBackgroundCoverTransform(tex, 0.6, 16 / 9);
    expect(tex.repeat.y).toBeCloseTo(1, 4);
    expect(tex.repeat.x).toBeCloseTo(0.6 / (16 / 9), 4);
    expect(tex.offset.y).toBeCloseTo(0, 4);
    expect(tex.offset.x).toBeCloseTo((1 - tex.repeat.x) / 2, 4);
  });
});
