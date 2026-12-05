import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { JerseyCut } from '@trikot-bee/shared';
import {
  buildProceduralJerseyGroup,
  getNeckRimPoint,
} from '../engine/proceduralJersey';

const ALL_CUTS: JerseyCut[] = ['set-in', 'raglan', 'polo', 'v-neck', 'long-sleeve'];

function makeTestMaterials() {
  const outer = new THREE.MeshStandardMaterial({ side: THREE.FrontSide });
  const inner = new THREE.MeshStandardMaterial({ side: THREE.BackSide });
  return { outer, inner };
}

function measureAverageOutwardRadialDot(mesh: THREE.Mesh, center?: THREE.Vector3): number {
  const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  const norm = mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
  const c = center ?? new THREE.Vector3(0, 0, 0);
  if (!center) {
    const box = new THREE.Box3().setFromBufferAttribute(pos);
    box.getCenter(c);
  }
  let sum = 0;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i) - c.x;
    const py = pos.getY(i) - c.y;
    const pz = pos.getZ(i) - c.z;
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    sum += px * nx + py * ny + pz * nz;
  }
  return sum / pos.count;
}

describe('buildProceduralJerseyGroup — watertight natural mesh', () => {
  it('closes the torso shoulder yoke seamlessly onto the neck rim with zero gap', () => {
    const { outer, inner } = makeTestMaterials();

    for (const cut of ALL_CUTS) {
      const group = buildProceduralJerseyGroup(cut, outer, inner);
      const torso = group.getObjectByName('torso') as THREE.Mesh;
      expect(torso).toBeDefined();

      const pos = torso.geometry.getAttribute('position') as THREE.BufferAttribute;
      const box = new THREE.Box3().setFromBufferAttribute(pos);
      const maxY = box.max.y;

      // Top ring of torso (vertices near neck rim) should sit close to getNeckRimPoint
      let minTopDist = Infinity;
      const expectedNeck = getNeckRimPoint(Math.PI / 2, cut);
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const x = pos.getX(i);
        if (Math.abs(x) < 0.05 && z > 0 && y > maxY - 0.25) {
          const d = Math.hypot(x - expectedNeck.x, y - expectedNeck.y, z - expectedNeck.z);
          if (d < minTopDist) minTopDist = d;
        }
      }
      expect(minTopDist).toBeLessThan(0.035);
    }
  });

  it('has outward-facing normals on torso and both sleeves (FrontSide compatible)', () => {
    const { outer, inner } = makeTestMaterials();
    const group = buildProceduralJerseyGroup('set-in', outer, inner);

    const torso = group.getObjectByName('torso') as THREE.Mesh;
    const leftSleeve = group.getObjectByName('sleeve_left') as THREE.Mesh;
    const rightSleeve = group.getObjectByName('sleeve_right') as THREE.Mesh;

    expect(measureAverageOutwardRadialDot(torso, new THREE.Vector3(0, 0, 0))).toBeGreaterThan(0.05);
    expect(measureAverageOutwardRadialDot(leftSleeve)).toBeGreaterThan(0.02);
    expect(measureAverageOutwardRadialDot(rightSleeve)).toBeGreaterThan(0.02);
  });

  it('renders an opaque BackSide inner_lining inside torso/sleeves so back text never bleeds through', () => {
    const { outer, inner } = makeTestMaterials();
    const group = buildProceduralJerseyGroup('set-in', outer, inner);

    const lining = group.getObjectByName('inner_lining') as THREE.Mesh;
    expect(lining).toBeDefined();
    expect(lining.material).toBe(inner);
    expect((lining.material as THREE.MeshStandardMaterial).side).toBe(THREE.BackSide);
  });

  it('keeps sleeve tops naturally tucked below the shoulder ridge without boxy protrusion', () => {
    const { outer, inner } = makeTestMaterials();
    for (const cut of ALL_CUTS) {
      const group = buildProceduralJerseyGroup(cut, outer, inner);
      const torso = group.getObjectByName('torso') as THREE.Mesh;
      const leftSleeve = group.getObjectByName('sleeve_left') as THREE.Mesh;
      const rightSleeve = group.getObjectByName('sleeve_right') as THREE.Mesh;

      const torsoBox = new THREE.Box3().setFromObject(torso);
      const leftBox = new THREE.Box3().setFromObject(leftSleeve);
      const rightBox = new THREE.Box3().setFromObject(rightSleeve);

      expect(leftBox.max.y).toBeLessThanOrEqual(torsoBox.max.y + 0.005);
      expect(rightBox.max.y).toBeLessThanOrEqual(torsoBox.max.y + 0.005);
    }
  });

  it('adds polo placket and buttons cleanly on the outer front chest surface for polo cut', () => {
    const { outer, inner } = makeTestMaterials();
    const poloGroup = buildProceduralJerseyGroup('polo', outer, inner);
    const placket = poloGroup.getObjectByName('polo_placket');
    const torso = poloGroup.getObjectByName('torso') as THREE.Mesh;
    expect(placket).toBeDefined();

    const placketBox = new THREE.Box3().setFromObject(placket!);
    const tPos = torso.geometry.getAttribute('position') as THREE.BufferAttribute;
    let upperChestMaxZ = -Infinity;
    for (let i = 0; i < tPos.count; i++) {
      if (tPos.getY(i) >= placketBox.min.y && Math.abs(tPos.getX(i)) <= 0.04) {
        if (tPos.getZ(i) > upperChestMaxZ) upperChestMaxZ = tPos.getZ(i);
      }
    }
    expect(placketBox.max.z).toBeGreaterThan(upperChestMaxZ);
    expect(placketBox.max.y).toBeGreaterThanOrEqual(getNeckRimPoint(Math.PI / 2, 'polo').y - 0.01);
  });

  it('tucks sleeve root cleanly inside torso shoulder silhouette without V-notch gaps', () => {
    const { outer, inner } = makeTestMaterials();
    for (const cut of ALL_CUTS) {
      const group = buildProceduralJerseyGroup(cut, outer, inner);
      const torso = group.getObjectByName('torso') as THREE.Mesh;
      const leftSleeve = group.getObjectByName('sleeve_left') as THREE.Mesh;
      const rightSleeve = group.getObjectByName('sleeve_right') as THREE.Mesh;

      const tPos = torso.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (const sleeve of [leftSleeve, rightSleeve]) {
        const sPos = sleeve.geometry.getAttribute('position') as THREE.BufferAttribute;
        // Check outer-top shoulder ridge vertex at sleeve root (maximum y among root ring vertices)
        let rootMaxY = -Infinity;
        let rootTopX = 0;
        for (let i = 0; i < 29 && i < sPos.count; i++) {
          if (sPos.getY(i) > rootMaxY) {
            rootMaxY = sPos.getY(i);
            rootTopX = sPos.getX(i);
          }
        }
        // Torso must reach at least as high as rootMaxY at |x| >= |rootTopX|
        let torsoHeightAtRootX = -Infinity;
        for (let i = 0; i < tPos.count; i++) {
          if (
            Math.sign(tPos.getX(i)) === Math.sign(rootTopX) &&
            Math.abs(tPos.getX(i)) >= Math.abs(rootTopX) - 0.015
          ) {
            if (tPos.getY(i) > torsoHeightAtRootX) {
              torsoHeightAtRootX = tPos.getY(i);
            }
          }
        }
        expect(rootMaxY).toBeLessThanOrEqual(torsoHeightAtRootX + 0.005);
      }
    }
  });

  it('never stretches torso UVs across the front-back seam (max triangle delta U <= 0.1)', () => {
    const { outer, inner } = makeTestMaterials();
    const group = buildProceduralJerseyGroup('set-in', outer, inner);
    const torso = group.getObjectByName('torso') as THREE.Mesh;
    const uv = torso.geometry.getAttribute('uv') as THREE.BufferAttribute;
    const idx = torso.geometry.getIndex()!;

    for (let i = 0; i < idx.count; i += 3) {
      const u0 = uv.getX(idx.getX(i));
      const u1 = uv.getX(idx.getX(i + 1));
      const u2 = uv.getX(idx.getX(i + 2));
      const maxDu = Math.max(Math.abs(u0 - u1), Math.abs(u1 - u2), Math.abs(u2 - u0));
      expect(maxDu).toBeLessThan(0.1);
    }
  });

  it('maps sleeve outer-top ridge onto u=0.25 (left) and u=0.75 (right) for aligned shoulder stripes', () => {
    const { outer, inner } = makeTestMaterials();
    const group = buildProceduralJerseyGroup('set-in', outer, inner);
    const leftSleeve = group.getObjectByName('sleeve_left') as THREE.Mesh;
    const pos = leftSleeve.geometry.getAttribute('position') as THREE.BufferAttribute;
    const uv = leftSleeve.geometry.getAttribute('uv') as THREE.BufferAttribute;

    // Find vertex with highest Y at armhole/mid-sleeve -> should have u near 0.25
    let bestY = -Infinity;
    let bestU = 0;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > bestY) {
        bestY = pos.getY(i);
        bestU = uv.getX(i);
      }
    }
    expect(Math.abs(bestU - 0.25)).toBeLessThan(0.06);
  });
});
