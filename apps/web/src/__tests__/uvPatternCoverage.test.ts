import { DEFAULT_DESIGN_CONFIG, patternTypeSchema } from '@trikot-bee/shared';
import { describe, expect, it } from 'vitest';
import {
  buildPatternObjects,
  getBackNumberZoneRect,
  getOverlayPanelRects,
} from '../engine/uvCanvasManager';

describe('uvPatternCoverage — every pattern produces visible geometry', () => {
  it('generates at least one Fabric object for every non-solid pattern (all 62 patterns including all 18 Christmas patterns)', () => {
    const nonSolidPatterns = patternTypeSchema.options.filter((p) => p !== 'solid');
    expect(nonSolidPatterns.length).toBe(62);

    for (const pattern of nonSolidPatterns) {
      const objs = buildPatternObjects(
        {
          ...DEFAULT_DESIGN_CONFIG,
          pattern,
          patternOpacity: 0.95,
          patternScale: 1,
        },
        0,
        120,
        1024,
        1330
      );
      expect(objs.length, `Pattern "${pattern}" should render at least 1 object`).toBeGreaterThan(0);
    }

    expect(
      buildPatternObjects({ ...DEFAULT_DESIGN_CONFIG, pattern: 'solid' }, 0, 120, 1024, 1330)
    ).toHaveLength(0);
  });

  it('resolves overlay panel targets cleanly to front, back, or all 4 UV islands', () => {
    expect(getOverlayPanelRects('front')).toHaveLength(1);
    expect(getOverlayPanelRects('back')).toHaveLength(1);
    expect(getOverlayPanelRects('all')).toHaveLength(4);
  });

  it('computes a centered UEFA/DFL single-coloured back number zone inside the back UV panel', () => {
    const z1 = getBackNumberZoneRect(1);
    expect(z1.left + z1.width / 2).toBeCloseTo(2048 * 0.75, 1);
    expect(z1.left).toBeGreaterThanOrEqual(2048 * 0.52);
    expect(z1.left + z1.width).toBeLessThanOrEqual(2048 * 0.98);
    expect(z1.top).toBeGreaterThanOrEqual(2048 * 0.08);
    expect(z1.top + z1.height).toBeLessThanOrEqual(2048 * 0.70);

    // Encloses 2-digit number centered at y = 2048*0.41 with +2cm top / +3cm bottom statutory margins
    const numCenterY = 2048 * 0.41;
    expect(numCenterY - z1.top).toBeGreaterThan(142 + 30);
    expect(z1.top + z1.height - numCenterY).toBeGreaterThan(142 + 48);

    // Scales cleanly with playerNumber size
    const zSmall = getBackNumberZoneRect(0.8);
    const zLarge = getBackNumberZoneRect(1.2);
    expect(zLarge.width).toBeGreaterThan(z1.width);
    expect(z1.width).toBeGreaterThan(zSmall.width);
    expect(zLarge.height).toBeGreaterThan(zSmall.height);
  });
});
