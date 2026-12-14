import { DEFAULT_DESIGN_CONFIG, patternTypeSchema } from '@trikot-bee/shared';
import { describe, expect, it } from 'vitest';
import { buildPatternObjects, getOverlayPanelRects } from '../engine/uvCanvasManager';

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
});
