import { describe, expect, it } from 'vitest';
import type { ManufacturerId } from '@trikot-bee/shared';
import { getManufacturerSvg, getManufacturerDataUrl } from '../engine/manufacturerLogos';

const BUILTIN_BRANDS: Exclude<ManufacturerId, 'none' | 'custom'>[] = [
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
];

describe('manufacturerLogos', () => {
  it('generates valid SVG strings with requested color for all 14 built-in manufacturers', () => {
    for (const id of BUILTIN_BRANDS) {
      const svg = getManufacturerSvg(id, '#DC2626');
      expect(svg).not.toBeNull();
      expect(svg).toContain('<svg');
      expect(svg).toContain('<path d="');
      expect(svg).toContain('</svg>');
      expect(svg).toContain('width="');
      expect(svg).toContain('height="');
      expect(svg).toContain('#DC2626');

      const dataUrl = getManufacturerDataUrl(id, '#DC2626');
      expect(dataUrl).toMatch(/^data:image\/svg\+xml/);
    }
  });

  it('returns null for none and custom (custom uses uploaded asset)', () => {
    expect(getManufacturerSvg('none', '#111111')).toBeNull();
    expect(getManufacturerSvg('custom', '#111111')).toBeNull();
    expect(getManufacturerDataUrl('none', '#111111')).toBeNull();
  });

  it('supports 2, 3, and 5 color multicolor mode with bands, smooth, and custom angles across all 17 brands', () => {
    const palettes = [
      ['#111111', '#D97706'],
      ['#00893D', '#FFFFFF', '#DC2626'],
      ['#111111', '#DC2626', '#EAB308', '#00893D', '#1D4ED8'],
    ] as const;

    for (const colors of palettes) {
      for (const style of ['bands', 'smooth'] as const) {
        for (const id of BUILTIN_BRANDS) {
          const svg = getManufacturerSvg(id, '#111111', {
            mode: 'multicolor',
            colors,
            style,
            angle: 45,
          });
          expect(svg).not.toBeNull();
          for (const c of colors) {
            expect(svg).toContain(c);
          }
          expect(svg).toContain('linearGradient');
          expect(svg).toContain('url(#mfg-grad)');
        }
      }
    }

    // Adidas uses crisp 3-bar path coloring ONLY when bands + 3 colors + angle 0
    const adidasThreeBar = getManufacturerSvg('adidas', '#111111', {
      mode: 'multicolor',
      colors: ['#00893D', '#FFFFFF', '#DC2626'],
      style: 'bands',
      angle: 0,
    });
    expect(adidasThreeBar).not.toContain('linearGradient');
    expect(adidasThreeBar).toContain('fill="#00893D"');
    expect(adidasThreeBar).toContain('fill="#FFFFFF"');
    expect(adidasThreeBar).toContain('fill="#DC2626"');
    const adidasPathDs = Array.from(adidasThreeBar!.matchAll(/<path d="([^"]+)"/g)).map(
      (m) => m[1]!
    );
    expect(adidasPathDs).toHaveLength(3);
    for (const d of adidasPathDs) {
      expect(d.startsWith('M')).toBe(true);
    }
    expect(adidasPathDs[0]).toMatch(/^M4\.658 /);
    expect(adidasPathDs[1]).toMatch(/^M15\.713 /);
    expect(adidasPathDs[2]).toMatch(/^M24 /);

    // Rotated gradient angle updates x1/y1/x2/y2 coordinates
    const angled = getManufacturerSvg('nike', '#111111', {
      mode: 'multicolor',
      colors: ['#111111', '#DC2626'],
      style: 'smooth',
      angle: 45,
    });
    expect(angled).toContain('linearGradient id="mfg-grad"');
    expect(angled).not.toContain('x1="0%" y1="0%" x2="100%" y2="0%"');
  });

  it('renders clean emblem-only / cropped viewBoxes for adidas-originals, hummel, joma, umbro, and castore', () => {
    const originals = getManufacturerSvg('adidas-originals', '#111111')!;
    expect(originals).toContain('viewBox="0 0 206.5 144"');
    expect(originals).not.toContain('M69.2 152.7');
    const origW = Number(originals.match(/width="(\d+)"/)?.[1]);
    const origH = Number(originals.match(/height="(\d+)"/)?.[1]);
    expect(origH).toBeLessThan(origW);
    expect(originals.match(/<path /g)?.length).toBe(8);

    const hummel = getManufacturerSvg('hummel', '#111111')!;
    expect(hummel).toContain('viewBox="0 0 120 120"');
    expect(hummel.match(/<path /g)?.length).toBe(2);

    const joma = getManufacturerSvg('joma', '#111111')!;
    const jomaVb = joma.match(/viewBox="([^"]+)"/)?.[1]?.split(/\s+/).map(Number);
    expect(jomaVb).toBeDefined();
    expect(jomaVb![2]).toBeLessThan(60);

    const umbro = getManufacturerSvg('umbro', '#111111')!;
    expect(umbro).toContain('viewBox="4 42 184 85"');
    expect(umbro.match(/<path /g)?.length).toBe(2);
    expect(umbro).not.toContain('M25.456');

    const castore = getManufacturerSvg('castore', '#111111')!;
    expect(castore.match(/<path /g)?.length).toBe(4);
  });
});
