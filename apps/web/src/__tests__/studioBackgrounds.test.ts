import { describe, expect, it } from 'vitest';
import {
  STUDIO_BACKGROUNDS,
  getStudioBackgroundPreset,
  type StudioBackgroundId,
} from '../engine/studioBackgrounds';

describe('studioBackgrounds', () => {
  it('provides at least 6 selectable studio and football environments with unique ids and valid lighting', () => {
    expect(STUDIO_BACKGROUNDS.length).toBeGreaterThanOrEqual(6);
    const ids = new Set(STUDIO_BACKGROUNDS.map((b) => b.id));
    expect(ids.size).toBe(STUDIO_BACKGROUNDS.length);

    for (const bg of STUDIO_BACKGROUNDS) {
      expect(bg.label.trim().length).toBeGreaterThan(0);
      expect(bg.swatch).toMatch(/^(#|linear-gradient|radial-gradient)/);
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
});
