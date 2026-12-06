import { describe, expect, it } from 'vitest';
import {
  detectBorderBackgroundColor,
  hasExistingTransparency,
  recolorImagePixels,
  removeBackgroundPixels,
  trimTransparentBounds,
  type PixelBuffer,
} from '../engine/backgroundRemoval';

function createBuffer(
  width: number,
  height: number,
  fill: [number, number, number, number] = [255, 255, 255, 255]
): PixelBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = fill[0];
    data[i + 1] = fill[1];
    data[i + 2] = fill[2];
    data[i + 3] = fill[3];
  }
  return { data, width, height };
}

function setPixel(
  img: PixelBuffer,
  x: number,
  y: number,
  rgba: [number, number, number, number]
): void {
  const idx = (y * img.width + x) * 4;
  img.data[idx] = rgba[0];
  img.data[idx + 1] = rgba[1];
  img.data[idx + 2] = rgba[2];
  img.data[idx + 3] = rgba[3];
}

function getPixel(img: PixelBuffer, x: number, y: number): [number, number, number, number] {
  const idx = (y * img.width + x) * 4;
  return [img.data[idx]!, img.data[idx + 1]!, img.data[idx + 2]!, img.data[idx + 3]!];
}

describe('hasExistingTransparency', () => {
  it('returns false for fully opaque images', () => {
    const img = createBuffer(10, 10, [255, 255, 255, 255]);
    expect(hasExistingTransparency(img)).toBe(false);
  });

  it('returns false when less than 5% of pixels have alpha < 245', () => {
    const img = createBuffer(10, 10, [255, 255, 255, 255]); // 100 pixels
    for (let x = 0; x < 4; x++) {
      setPixel(img, x, 0, [0, 0, 0, 0]); // 4%
    }
    expect(hasExistingTransparency(img)).toBe(false);
  });

  it('returns true when >= 5% of pixels have alpha < 245', () => {
    const img = createBuffer(10, 10, [255, 255, 255, 255]); // 100 pixels
    for (let x = 0; x < 5; x++) {
      setPixel(img, x, 0, [0, 0, 0, 200]); // 5%
    }
    expect(hasExistingTransparency(img)).toBe(true);
  });
});

describe('detectBorderBackgroundColor', () => {
  it('detects white background from border pixels', () => {
    const img = createBuffer(10, 10, [255, 255, 255, 255]);
    setPixel(img, 5, 5, [200, 20, 20, 255]);
    expect(detectBorderBackgroundColor(img)).toEqual({ r: 255, g: 255, b: 255 });
  });

  it('detects colored background (green/blue) from border pixels', () => {
    const greenBg = createBuffer(12, 12, [0, 180, 70, 255]);
    for (let y = 4; y < 8; y++) {
      for (let x = 4; x < 8; x++) {
        setPixel(greenBg, x, y, [255, 255, 255, 255]);
      }
    }
    expect(detectBorderBackgroundColor(greenBg)).toEqual({ r: 0, g: 180, b: 70 });

    const blueBg = createBuffer(12, 12, [20, 90, 210, 255]);
    expect(detectBorderBackgroundColor(blueBg)).toEqual({ r: 20, g: 90, b: 210 });
  });
});

describe('removeBackgroundPixels', () => {
  it('removes uniform white background around a colored emblem', () => {
    const img = createBuffer(10, 10, [255, 255, 255, 255]);
    for (let y = 3; y <= 6; y++) {
      for (let x = 3; x <= 6; x++) {
        setPixel(img, x, y, [220, 30, 30, 255]);
      }
    }

    const res = removeBackgroundPixels(img, { tolerance: 32 });
    expect(res.backgroundRemoved).toBe(true);
    expect(res.skippedAlreadyTransparent).toBe(false);
    expect(getPixel(res.image, 0, 0)[3]).toBe(0);
    expect(getPixel(res.image, 9, 9)[3]).toBe(0);
    expect(getPixel(res.image, 4, 4)).toEqual([220, 30, 30, 255]);
  });

  it('removes noisy near-white background within tolerance (32)', () => {
    const img = createBuffer(8, 8, [255, 255, 255, 255]);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const noise = ((x + y) % 3) * 6; // up to 12 per channel => dist ~21 <= 32
        setPixel(img, x, y, [255 - noise, 253 - noise, 251 - noise, 255]);
      }
    }
    setPixel(img, 4, 4, [20, 20, 200, 255]);

    const res = removeBackgroundPixels(img, { tolerance: 32 });
    expect(getPixel(res.image, 0, 0)[3]).toBe(0);
    expect(getPixel(res.image, 1, 2)[3]).toBe(0);
    expect(getPixel(res.image, 7, 6)[3]).toBe(0);
    expect(getPixel(res.image, 4, 4)[3]).toBe(255);
  });

  it('protects interior white pixels inside a closed colored ring when removeInteriorHoles is false', () => {
    const img = createBuffer(11, 11, [255, 255, 255, 255]);
    // Draw closed dark-blue ring from x,y = 2..8
    for (let y = 2; y <= 8; y++) {
      for (let x = 2; x <= 8; x++) {
        const isRingBorder = x === 2 || x === 8 || y === 2 || y === 8;
        if (isRingBorder) {
          setPixel(img, x, y, [15, 35, 140, 255]);
        }
      }
    }

    const res = removeBackgroundPixels(img, {
      tolerance: 32,
      removeInteriorHoles: false,
    });
    // Outer corner removed
    expect(getPixel(res.image, 0, 0)[3]).toBe(0);
    // Ring intact
    expect(getPixel(res.image, 2, 5)[3]).toBe(255);
    // Interior white pixel at center (5, 5) protected
    expect(getPixel(res.image, 5, 5)).toEqual([255, 255, 255, 255]);
  });

  it('removes interior white holes matching background when removeInteriorHoles is true', () => {
    const img = createBuffer(11, 11, [255, 255, 255, 255]);
    for (let y = 2; y <= 8; y++) {
      for (let x = 2; x <= 8; x++) {
        const isRingBorder = x === 2 || x === 8 || y === 2 || y === 8;
        if (isRingBorder) {
          setPixel(img, x, y, [15, 35, 140, 255]);
        }
      }
    }

    const res = removeBackgroundPixels(img, {
      tolerance: 32,
      removeInteriorHoles: true,
    });
    expect(getPixel(res.image, 0, 0)[3]).toBe(0);
    expect(getPixel(res.image, 2, 5)[3]).toBe(255);
    expect(getPixel(res.image, 5, 5)[3]).toBe(0);
  });

  it('applies soft edge feathering and halo color decontamination on transition pixels', () => {
    const img = createBuffer(9, 9, [255, 255, 255, 255]);
    // Core red emblem at (4,4)
    setPixel(img, 4, 4, [220, 20, 20, 255]);
    // Transition halo pixel at (3,4): blended near-white + red (dist from white ~45)
    setPixel(img, 3, 4, [245, 222, 222, 255]);

    const res = removeBackgroundPixels(img, { tolerance: 30, feather: 30 });
    const [r, g, b, a] = getPixel(res.image, 3, 4);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(255);
    // Decontaminated away from white background (green/blue channels pushed down relative to red)
    expect(g).toBeLessThan(222);
    expect(b).toBeLessThan(222);
    expect(r).toBeGreaterThan(g);
  });

  it('skips processing cleanly when autoSkipIfTransparent is true and image already has transparency', () => {
    const img = createBuffer(10, 10, [255, 255, 255, 0]);
    for (let y = 3; y <= 6; y++) {
      for (let x = 3; x <= 6; x++) {
        setPixel(img, x, y, [255, 255, 255, 255]);
      }
    }

    const res = removeBackgroundPixels(img, { autoSkipIfTransparent: true });
    expect(res.skippedAlreadyTransparent).toBe(true);
    expect(res.backgroundRemoved).toBe(false);
    expect(getPixel(res.image, 4, 4)[3]).toBe(255);
    expect(getPixel(res.image, 0, 0)[3]).toBe(0);
  });
});

describe('trimTransparentBounds', () => {
  it('crops empty transparent margins around content plus padding', () => {
    const img = createBuffer(10, 10, [0, 0, 0, 0]);
    setPixel(img, 4, 5, [200, 10, 10, 255]);
    setPixel(img, 5, 6, [200, 10, 10, 255]);

    const cropped = trimTransparentBounds(img, 1);
    expect(cropped.width).toBe(4); // x: 3..6
    expect(cropped.height).toBe(4); // y: 4..7
    expect(getPixel(cropped, 1, 1)).toEqual([200, 10, 10, 255]);
    expect(getPixel(cropped, 2, 2)).toEqual([200, 10, 10, 255]);
    expect(getPixel(cropped, 0, 0)[3]).toBe(0);
  });

  it('handles fully transparent images safely without throwing', () => {
    const img = createBuffer(6, 6, [0, 0, 0, 0]);
    const cropped = trimTransparentBounds(img, 2);
    expect(cropped.width).toBeGreaterThan(0);
    expect(cropped.height).toBeGreaterThan(0);
    expect(cropped.data.every((v, idx) => (idx % 4 === 3 ? v === 0 : true))).toBe(true);
  });
});

describe('recolorImagePixels', () => {
  it('recolors opaque pixels in solid monochrome mode while preserving transparency', () => {
    const img = createBuffer(4, 4, [0, 0, 0, 0]);
    setPixel(img, 1, 1, [20, 30, 40, 255]);
    setPixel(img, 2, 2, [200, 210, 220, 128]);

    const out = recolorImagePixels(img, '#DC2626', 'solid');
    expect(getPixel(out, 0, 0)).toEqual([0, 0, 0, 0]);
    expect(getPixel(out, 1, 1)).toEqual([220, 38, 38, 255]);
    expect(getPixel(out, 2, 2)).toEqual([220, 38, 38, 128]);
  });

  it('preserves shading intensity differences in duotone mode', () => {
    const img = createBuffer(3, 1, [0, 0, 0, 0]);
    setPixel(img, 0, 0, [30, 30, 30, 255]);
    setPixel(img, 1, 0, [240, 240, 240, 255]);

    const out = recolorImagePixels(img, '#00893D', 'duotone');
    const dark = getPixel(out, 0, 0);
    const light = getPixel(out, 1, 0);
    expect(light[1]).toBeGreaterThan(dark[1]);
    expect(light[0]).toBeLessThan(light[1]);
    expect(getPixel(out, 2, 0)[3]).toBe(0);
  });

  it('recolors opaque pixels smoothly in gradient mode with 2..5 colors and angle while preserving transparency', () => {
    const img = createBuffer(5, 3, [20, 20, 20, 255]);
    setPixel(img, 0, 0, [0, 0, 0, 0]);
    setPixel(img, 4, 2, [200, 200, 200, 128]);

    const twoStop = recolorImagePixels(img, '#FF0000', 'gradient', ['#FF0000', '#0000FF'], 0);
    expect(getPixel(twoStop, 0, 0)).toEqual([0, 0, 0, 0]);
    expect(getPixel(twoStop, 0, 1)[0]).toBeGreaterThan(220);
    expect(getPixel(twoStop, 0, 1)[2]).toBeLessThan(35);
    expect(getPixel(twoStop, 2, 1)[0]).toBeGreaterThan(100);
    expect(getPixel(twoStop, 2, 1)[2]).toBeGreaterThan(100);
    expect(getPixel(twoStop, 4, 1)[2]).toBeGreaterThan(220);
    expect(getPixel(twoStop, 4, 2)[3]).toBe(128);

    // Vertical 5-stop gradient (angle 90)
    const vImg = createBuffer(1, 5, [100, 100, 100, 255]);
    const fiveStop = recolorImagePixels(
      vImg,
      '#111111',
      'gradient',
      ['#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF'],
      90
    );
    expect(getPixel(fiveStop, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(getPixel(fiveStop, 0, 2)).toEqual([0, 255, 0, 255]);
    expect(getPixel(fiveStop, 0, 4)).toEqual([0, 0, 255, 255]);
  });
});
