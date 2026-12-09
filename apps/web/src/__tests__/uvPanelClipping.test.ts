import { describe, expect, it } from 'vitest';
import { getUvPanelClipRect } from '../engine/uvCanvasManager';

describe('getUvPanelClipRect — prevents logos & texts from bleeding onto sleeves or back', () => {
  it('clips front torso zones strictly above the sleeve UV strip (v <= 0.708) and left of back (u <= 0.49)', () => {
    for (const zone of ['chest_left', 'chest_center', 'chest_right', 'front_free'] as const) {
      const rect = getUvPanelClipRect(zone);
      expect(rect.x).toBeGreaterThanOrEqual(0.01);
      expect(rect.x + rect.width).toBeLessThanOrEqual(0.49);
      expect(rect.y).toBeGreaterThanOrEqual(0.065);
      expect(rect.y + rect.height).toBeLessThanOrEqual(0.708);
    }
  });

  it('clips back torso zones strictly within the back UV island and above sleeves', () => {
    for (const zone of ['neck_back', 'back_lower', 'back_free'] as const) {
      const rect = getUvPanelClipRect(zone);
      expect(rect.x).toBeGreaterThanOrEqual(0.51);
      expect(rect.x + rect.width).toBeLessThanOrEqual(0.99);
      expect(rect.y).toBeGreaterThanOrEqual(0.065);
      expect(rect.y + rect.height).toBeLessThanOrEqual(0.708);
    }
  });

  it('clips sleeve_left and sleeve_right strictly inside their respective sleeve UV islands', () => {
    const left = getUvPanelClipRect('sleeve_left');
    expect(left.x).toBeGreaterThanOrEqual(0.01);
    expect(left.x + left.width).toBeLessThanOrEqual(0.49);
    expect(left.y).toBeGreaterThanOrEqual(0.712);
    expect(left.y + left.height).toBeLessThanOrEqual(0.95);

    const right = getUvPanelClipRect('sleeve_right');
    expect(right.x).toBeGreaterThanOrEqual(0.51);
    expect(right.x + right.width).toBeLessThanOrEqual(0.99);
    expect(right.y).toBeGreaterThanOrEqual(0.712);
    expect(right.y + right.height).toBeLessThanOrEqual(0.95);
  });
});
