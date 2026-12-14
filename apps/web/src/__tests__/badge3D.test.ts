import * as THREE from 'three';
import { DEFAULT_UV_ZONES, jerseyCutSchema } from '@trikot-bee/shared';
import { describe, expect, it } from 'vitest';
import { buildConformedBadgeGeometry, generateBadgeNormalData } from '../engine/badge3D';
import { sampleJerseySurfaceAtUv } from '../engine/proceduralJersey';

describe('badge3D — real extruded 3D conformed badges & Sobel normal relief', () => {
  it('samples finite outward unit normals across front, back, sleeve_left, and sleeve_right for every cut', () => {
    for (const cut of jerseyCutSchema.options) {
      const front = sampleJerseySurfaceAtUv(cut, 'front', 0.25, 0.36);
      expect(front.position.length()).toBeGreaterThan(0.1);
      expect(front.normal.length()).toBeCloseTo(1, 3);
      expect(front.normal.z).toBeGreaterThan(0.75);

      const back = sampleJerseySurfaceAtUv(cut, 'back', 0.75, 0.36);
      expect(back.normal.length()).toBeCloseTo(1, 3);
      expect(back.normal.z).toBeLessThan(-0.75);

      const sleeveLeft = sampleJerseySurfaceAtUv(cut, 'sleeve_left', 0.25, 0.87);
      expect(sleeveLeft.normal.length()).toBeCloseTo(1, 3);
      expect(sleeveLeft.position.x).toBeLessThan(-0.35);
      expect(sleeveLeft.normal.x).toBeLessThan(-0.2);

      const sleeveRight = sampleJerseySurfaceAtUv(cut, 'sleeve_right', 0.75, 0.87);
      expect(sleeveRight.normal.length()).toBeCloseTo(1, 3);
      expect(sleeveRight.position.x).toBeGreaterThan(0.35);
      expect(sleeveRight.normal.x).toBeGreaterThan(0.2);
    }
  });

  it('builds strictly outward-facing, non-clipping multi-layer 3D extruded badge shells on torso and sleeves', () => {
    const panels = [
      { panel: 'front' as const, zone: DEFAULT_UV_ZONES.chest_center! },
      { panel: 'back' as const, zone: DEFAULT_UV_ZONES.back_lower! },
      { panel: 'sleeve_left' as const, zone: DEFAULT_UV_ZONES.sleeve_left! },
      { panel: 'sleeve_right' as const, zone: DEFAULT_UV_ZONES.sleeve_right! },
    ];

    for (const { panel, zone } of panels) {
      const cu = zone.x + zone.width / 2;
      const cv = zone.y + zone.height / 2;
      const surface = sampleJerseySurfaceAtUv('set-in', panel, cu, cv);

      const bottomGeo = buildConformedBadgeGeometry({
        cut: 'set-in',
        panel,
        centerU: cu,
        centerV: cv,
        widthU: zone.width,
        heightV: zone.height,
        lift: 0.0008,
        segs: 8,
      });
      const topGeo = buildConformedBadgeGeometry({
        cut: 'set-in',
        panel,
        centerU: cu,
        centerV: cv,
        widthU: zone.width,
        heightV: zone.height,
        lift: 0.0054,
        segs: 8,
      });

      const topNorm = topGeo.getAttribute('normal') as THREE.BufferAttribute;
      const topPos = topGeo.getAttribute('position') as THREE.BufferAttribute;
      const botPos = bottomGeo.getAttribute('position') as THREE.BufferAttribute;
      const midIdx = Math.floor(topPos.count / 2);

      const vertexNormal = new THREE.Vector3(
        topNorm.getX(midIdx),
        topNorm.getY(midIdx),
        topNorm.getZ(midIdx)
      );
      expect(
        vertexNormal.dot(surface.normal),
        `Panel ${panel} FrontSide normal must face outward`
      ).toBeGreaterThan(0.8);

      // Physical 3D extrusion thickness between bottom shadow and raised top face >= 4mm (0.004)
      const pBot = new THREE.Vector3(botPos.getX(midIdx), botPos.getY(midIdx), botPos.getZ(midIdx));
      const pTop = new THREE.Vector3(topPos.getX(midIdx), topPos.getY(midIdx), topPos.getZ(midIdx));
      expect(pTop.distanceTo(pBot)).toBeGreaterThanOrEqual(0.004);
    }
  });

  it('generates strong tangent-space bevel normals along badge silhouettes while leaving background flat', () => {
    const size = 48;
    const rgba = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const inside = x >= 14 && x <= 33 && y >= 14 && y <= 33;
        const idx = (y * size + x) * 4;
        rgba[idx] = inside ? 230 : 0;
        rgba[idx + 1] = inside ? 190 : 0;
        rgba[idx + 2] = inside ? 60 : 0;
        rgba[idx + 3] = inside ? 255 : 0;
      }
    }

    const normals = generateBadgeNormalData(rgba, size, size);
    // Exterior transparent corner (1, 1) must be flat tangent neutral (128, 128, 255)
    const extIdx = (1 * size + 1) * 4;
    expect(normals[extIdx]).toBe(128);
    expect(normals[extIdx + 1]).toBe(128);
    expect(normals[extIdx + 2]).toBe(255);

    // Left silhouette bevel edge (x=14, y=24) must tilt noticeably in X
    const edgeIdx = (24 * size + 14) * 4;
    expect(Math.abs(normals[edgeIdx]! - 128)).toBeGreaterThan(25);
  });
});
