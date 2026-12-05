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

  it('supports 3-color multicolor mode across all 17 built-in brands', () => {
    const tri: [string, string, string] = ['#00893D', '#FFFFFF', '#DC2626'];
    for (const id of BUILTIN_BRANDS) {
      const svg = getManufacturerSvg(id, '#111111', {
        mode: 'multicolor',
        colors: tri,
      });
      expect(svg).not.toBeNull();
      expect(svg).toContain('#00893D');
      expect(svg).toContain('#FFFFFF');
      expect(svg).toContain('#DC2626');
    }

    const adidasMulti = getManufacturerSvg('adidas', '#111111', {
      mode: 'multicolor',
      colors: tri,
    });
    expect(adidasMulti).toContain('fill="#00893D"');
    expect(adidasMulti).toContain('fill="#FFFFFF"');
    expect(adidasMulti).toContain('fill="#DC2626"');

    const trefoilMulti = getManufacturerSvg('adidas-originals', '#111111', {
      mode: 'multicolor',
      colors: tri,
    });
    expect(trefoilMulti).toContain('linearGradient');
    expect(trefoilMulti).toContain('url(#mfg-tri)');
  });
});
