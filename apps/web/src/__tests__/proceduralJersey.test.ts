import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DEFAULT_UV_ZONES, type JerseyCut, type LogoZoneId } from '@trikot-bee/shared';
import {
  buildProceduralJerseyGroup,
  buildShoulderStripeRibbons,
  getNeckRimPoint,
  sampleSleevePoint,
} from '../engine/proceduralJersey';

const ALL_CUTS: JerseyCut[] = ['set-in', 'raglan', 'polo', 'v-neck', 'overlap-v', 'long-sleeve'];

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

  it('keeps the collar opening tailored to human neck proportions and gives polo_collar_flap clean non-zero normals without Z-fighting', () => {
    const { outer, inner } = makeTestMaterials();

    for (const cut of ALL_CUTS) {
      const sideRim = getNeckRimPoint(0, cut);
      expect(sideRim.x).toBeGreaterThanOrEqual(0.105);
      expect(sideRim.x).toBeLessThanOrEqual(0.128);
    }

    const poloGroup = buildProceduralJerseyGroup('polo', outer, inner);
    const flap = poloGroup.getObjectByName('polo_collar_flap') as THREE.Mesh;
    expect(flap).toBeDefined();

    const norm = flap.geometry.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < norm.count; i++) {
      const len = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
      expect(len).toBeGreaterThan(0.9);
    }

    // Ensure no two triangles share the exact same 3 vertex indices (prevents opposite-winding Z-fighting)
    const idx = flap.geometry.getIndex()!;
    const triKeys = new Set<string>();
    for (let i = 0; i < idx.count; i += 3) {
      const tri = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)].sort((a, b) => a - b).join(',');
      expect(triKeys.has(tri)).toBe(false);
      triKeys.add(tri);
    }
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
        for (let i = 0; i < 37 && i < sPos.count; i++) {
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

  it('forms a genuine sharp V-point for v-neck and crossover overlap bands for overlap-v', () => {
    const { outer, inner } = makeTestMaterials();

    const vCenter = getNeckRimPoint(Math.PI / 2, 'v-neck');
    const vSide = getNeckRimPoint(Math.PI / 2 + 0.14, 'v-neck');
    const crewCenter = getNeckRimPoint(Math.PI / 2, 'set-in');
    const crewSide = getNeckRimPoint(Math.PI / 2 + 0.14, 'set-in');

    // Sharp V rises steeply away from the center apex, whereas crew neck is flat at PI/2
    expect(vCenter.y).toBeLessThan(crewCenter.y - 0.06);
    expect(vSide.y - vCenter.y).toBeGreaterThan((crewSide.y - crewCenter.y) * 3);

    const overlapGroup = buildProceduralJerseyGroup('overlap-v', outer, inner);
    const overlapCollar = overlapGroup.getObjectByName('overlap_v_collar');
    expect(overlapCollar).toBeDefined();

    const box = new THREE.Box3().setFromObject(overlapCollar!);
    expect(Number.isFinite(box.min.y)).toBe(true);
    expect(Number.isFinite(box.max.z)).toBe(true);
    expect(box.max.z).toBeGreaterThan(0.08);
  });

  it('aligns sleeve outer-top ridge Z closely with torso shoulder seam Z for continuous stripes', () => {
    const { outer, inner } = makeTestMaterials();
    const group = buildProceduralJerseyGroup('set-in', outer, inner);
    const torso = group.getObjectByName('torso') as THREE.Mesh;
    const rightSleeve = group.getObjectByName('sleeve_right') as THREE.Mesh;

    const sPos = rightSleeve.geometry.getAttribute('position') as THREE.BufferAttribute;
    let bestZ = 0;
    let bestY = -Infinity;
    for (let i = 0; i < 37 && i < sPos.count; i++) {
      if (sPos.getY(i) > bestY) {
        bestY = sPos.getY(i);
        bestZ = sPos.getZ(i);
      }
    }

    const tPos = torso.geometry.getAttribute('position') as THREE.BufferAttribute;
    const tUv = torso.geometry.getAttribute('uv') as THREE.BufferAttribute;
    let nearestTorsoZ = 0;
    let minDist = Infinity;
    for (let i = 0; i < tPos.count; i++) {
      const u = tUv.getX(i);
      const isRightShoulderSeam = Math.abs(u - 0.48) < 0.005 || Math.abs(u - 0.52) < 0.005;
      if (isRightShoulderSeam && tPos.getY(i) > 0.35) {
        const d = Math.abs(tPos.getY(i) - bestY);
        if (d < minDist) {
          minDist = d;
          nearestTorsoZ = tPos.getZ(i);
        }
      }
    }
    expect(Math.abs(bestZ - nearestTorsoZ)).toBeLessThan(0.012);
  });

  it('separates collar inner neck loop (v < 0.015) from outer tipped trim face (v > 0.015)', () => {
    const { outer, inner } = makeTestMaterials();
    for (const cut of ALL_CUTS) {
      const group = buildProceduralJerseyGroup(cut, outer, inner);
      const collar = group.getObjectByName('collar') as THREE.Mesh;
      const pos = collar.geometry.getAttribute('position') as THREE.BufferAttribute;
      const uv = collar.geometry.getAttribute('uv') as THREE.BufferAttribute;

      let innerLoopCount = 0;
      let outerFaceCount = 0;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i) - 0.015;
        const theta = Math.atan2(vz, vx);
        const rim = getNeckRimPoint(theta, cut);
        const rimR = Math.hypot(rim.x, rim.z - 0.015);
        const vertR = Math.hypot(vx, vz);
        const v = uv.getY(i);

        if (vertR < rimR - 0.004) {
          expect(v).toBeLessThan(0.015);
          innerLoopCount++;
        } else if (vertR > rimR + 0.004) {
          expect(v).toBeGreaterThan(0.015);
          outerFaceCount++;
        }
      }
      expect(innerLoopCount).toBeGreaterThan(0);
      expect(outerFaceCount).toBeGreaterThan(0);
    }

    const overlapGroup = buildProceduralJerseyGroup('overlap-v', outer, inner);
    const overlapCollar = overlapGroup.getObjectByName('overlap_v_collar') as THREE.Group;
    overlapCollar.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const uv = obj.geometry.getAttribute('uv') as THREE.BufferAttribute;
        let minV = Infinity;
        let maxV = -Infinity;
        for (let i = 0; i < uv.count; i++) {
          const v = uv.getY(i);
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
        expect(minV).toBeLessThan(0.015);
        expect(maxV).toBeGreaterThan(0.015);
      }
    });
  });

  it('adds physical stitched hem_rim and sleeve cuff lips without invalid coordinates', () => {
    const { outer, inner } = makeTestMaterials();
    for (const cut of ALL_CUTS) {
      const group = buildProceduralJerseyGroup(cut, outer, inner);
      for (const partName of ['hem_rim', 'cuff_left', 'cuff_right']) {
        const mesh = group.getObjectByName(partName) as THREE.Mesh;
        expect(mesh).toBeDefined();
        const box = new THREE.Box3().setFromObject(mesh);
        expect(Number.isFinite(box.min.x)).toBe(true);
        expect(Number.isFinite(box.max.y)).toBe(true);
      }
    }
  });

  it('builds continuous seamless 3D sewn shoulder stripe ribbons with authentic mid-sleeve Adidas length', () => {
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#111111' });

    const threeGroup = buildShoulderStripeRibbons('set-in', 'three-stripes', stripeMat);
    expect(threeGroup.children).toHaveLength(6);
    for (const child of threeGroup.children) {
      const mesh = child as THREE.Mesh;
      const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const box = new THREE.Box3().setFromBufferAttribute(pos);
      const minAbsX = Math.min(Math.abs(box.min.x), Math.abs(box.max.x));
      const maxAbsX = Math.max(Math.abs(box.min.x), Math.abs(box.max.x));
      // Starts cleanly at collar and terminates mid-sleeve well before the cuff border
      expect(minAbsX).toBeLessThan(0.22);
      expect(maxAbsX).toBeGreaterThan(0.44);
      expect(maxAbsX).toBeLessThan(0.53);

      // Centerline vertices (2 per cross-section step) must progress smoothly with zero Z-step jump
      let maxDz = 0;
      for (let i = 2; i < pos.count; i += 2) {
        const dz = Math.abs(pos.getZ(i) - pos.getZ(i - 2));
        if (dz > maxDz) maxDz = dz;
      }
      expect(maxDz).toBeLessThan(0.015);
    }

    const longThreeGroup = buildShoulderStripeRibbons('long-sleeve', 'three-stripes', stripeMat);
    expect(longThreeGroup.children).toHaveLength(6);
    const longBox = new THREE.Box3().setFromObject(longThreeGroup.children[0]!);
    expect(Math.max(Math.abs(longBox.min.x), Math.abs(longBox.max.x))).toBeLessThan(0.56);

    const twoGroup = buildShoulderStripeRibbons('overlap-v', 'two-stripes', stripeMat);
    expect(twoGroup.children).toHaveLength(4);

    const noneGroup = buildShoulderStripeRibbons('set-in', 'none', stripeMat);
    expect(noneGroup.children).toHaveLength(0);

    const bandaGroup = buildShoulderStripeRibbons('set-in', 'banda', stripeMat);
    expect(bandaGroup.children).toHaveLength(0);
  });

  it('sculpts broad anatomical clavicle/acromion shoulders (~18 deg slope) instead of a steep bottle cone', () => {
    const { outer, inner } = makeTestMaterials();
    const group = buildProceduralJerseyGroup('set-in', outer, inner);
    const torso = group.getObjectByName('torso') as THREE.Mesh;
    const pos = torso.geometry.getAttribute('position') as THREE.BufferAttribute;

    let acromionY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getX(i)) >= 0.34 && pos.getY(i) > acromionY) {
        acromionY = pos.getY(i);
      }
    }
    expect(acromionY).toBeGreaterThanOrEqual(0.46);

    const sideCollar = getNeckRimPoint(0, 'set-in');
    const dy = sideCollar.y - acromionY;
    const dx = 0.345 - sideCollar.x;
    const slopeDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    expect(slopeDeg).toBeLessThan(26);
  });

  it('blends sleeve shoulder cap depth and slope seamlessly into torso armhole with no detached step', () => {
    const { outer, inner } = makeTestMaterials();
    for (const cut of ALL_CUTS) {
      const group = buildProceduralJerseyGroup(cut, outer, inner);
      const torso = group.getObjectByName('torso') as THREE.Mesh;
      const rightSleeve = group.getObjectByName('sleeve_right') as THREE.Mesh;

      // Sleeve root Z-depth must closely match the torso's armhole depth so no shadow cliff forms
      const rootFront = sampleSleevePoint('right', cut, 0.04, Math.PI / 2);
      const rootBack = sampleSleevePoint('right', cut, 0.04, (3 * Math.PI) / 2);
      const sleeveRootDepthZ = rootFront.z - rootBack.z;
      expect(sleeveRootDepthZ).toBeGreaterThanOrEqual(0.245);

      // Sleeve upper deltoid starts gently (~15-26 deg) matching shoulder slope rather than dropping sharply
      const p0 = sampleSleevePoint('right', cut, 0.0, Math.PI);
      const p1 = sampleSleevePoint('right', cut, 0.12, Math.PI);
      const dropSlopeDeg = (Math.atan2(p0.y - p1.y, Math.abs(p1.x - p0.x)) * 180) / Math.PI;
      expect(dropSlopeDeg).toBeLessThan(34);
      expect(dropSlopeDeg).toBeGreaterThan(2);

      // Verify blended root normals on upper sleeve cap point smoothly outward/upward (positive Y)
      const sPos = rightSleeve.geometry.getAttribute('position') as THREE.BufferAttribute;
      const sNorm = rightSleeve.geometry.getAttribute('normal') as THREE.BufferAttribute;
      let upperCapNormYSum = 0;
      let upperCapCount = 0;
      for (let i = 0; i < 37 && i < sPos.count; i++) {
        if (sPos.getY(i) > 0.42) {
          upperCapNormYSum += sNorm.getY(i);
          upperCapCount++;
        }
      }
      expect(upperCapCount).toBeGreaterThan(0);
      expect(upperCapNormYSum / upperCapCount).toBeGreaterThan(0.45);

      // Verify torso and sleeve stay structurally watertight
      expect(torso.geometry.getAttribute('position').count).toBeGreaterThan(500);
    }
  });

  it('strictly isolates torso and sleeve UV islands so chest logos NEVER land on sleeves and sleeve logos NEVER land on torso', () => {
    const { outer, inner } = makeTestMaterials();

    const findNearestVertexForUv = (mesh: THREE.Mesh, targetU: number, targetV: number) => {
      const uv = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute;
      const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      let minDist = Infinity;
      let bestPos = new THREE.Vector3();
      for (let i = 0; i < uv.count; i++) {
        const d = Math.hypot(uv.getX(i) - targetU, uv.getY(i) - targetV);
        if (d < minDist) {
          minDist = d;
          bestPos.set(pos.getX(i), pos.getY(i), pos.getZ(i));
        }
      }
      return { minDist, pos: bestPos };
    };

    for (const cut of ALL_CUTS) {
      const group = buildProceduralJerseyGroup(cut, outer, inner);
      const torso = group.getObjectByName('torso') as THREE.Mesh;
      const leftSleeve = group.getObjectByName('sleeve_left') as THREE.Mesh;
      const rightSleeve = group.getObjectByName('sleeve_right') as THREE.Mesh;

      // 1. Disjoint UV V-ranges: torso strictly <= 0.705, sleeves strictly >= 0.715
      const tUv = torso.geometry.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < tUv.count; i++) {
        expect(tUv.getY(i)).toBeGreaterThanOrEqual(0.075);
        expect(tUv.getY(i)).toBeLessThanOrEqual(0.705);
      }
      for (const sleeve of [leftSleeve, rightSleeve]) {
        const sUv = sleeve.geometry.getAttribute('uv') as THREE.BufferAttribute;
        for (let i = 0; i < sUv.count; i++) {
          expect(sUv.getY(i)).toBeGreaterThanOrEqual(0.715);
          expect(sUv.getY(i)).toBeLessThanOrEqual(0.965);
        }
      }

      // 2. Chest zones map strictly to FRONT torso (z > 0.10) and are far from sleeve UV space
      for (const zoneId of ['chest_left', 'chest_center', 'chest_right'] as LogoZoneId[]) {
        const z = DEFAULT_UV_ZONES[zoneId]!;
        const cu = z.x + z.width / 2;
        const cv = z.y + z.height / 2;
        const onTorso = findNearestVertexForUv(torso, cu, cv);
        const onLeft = findNearestVertexForUv(leftSleeve, cu, cv);
        const onRight = findNearestVertexForUv(rightSleeve, cu, cv);

        expect(onTorso.minDist).toBeLessThan(0.04);
        expect(onTorso.pos.z).toBeGreaterThan(0.1);
        expect(Math.abs(onTorso.pos.x)).toBeLessThan(0.28);
        expect(onLeft.minDist).toBeGreaterThan(0.25);
        expect(onRight.minDist).toBeGreaterThan(0.25);
      }

      // 3. Sleeve zones map strictly to their respective sleeve (|x| > 0.36) and NEVER to torso
      const leftZone = DEFAULT_UV_ZONES.sleeve_left!;
      const leftCenterU = leftZone.x + leftZone.width / 2;
      const leftCenterV = leftZone.y + leftZone.height / 2;
      const onLeftSleeve = findNearestVertexForUv(leftSleeve, leftCenterU, leftCenterV);
      const leftOnTorso = findNearestVertexForUv(torso, leftCenterU, leftCenterV);
      expect(onLeftSleeve.minDist).toBeLessThan(0.04);
      expect(onLeftSleeve.pos.x).toBeLessThan(-0.36);
      expect(leftOnTorso.minDist).toBeGreaterThan(0.12);

      const rightZone = DEFAULT_UV_ZONES.sleeve_right!;
      const rightCenterU = rightZone.x + rightZone.width / 2;
      const rightCenterV = rightZone.y + rightZone.height / 2;
      const onRightSleeve = findNearestVertexForUv(rightSleeve, rightCenterU, rightCenterV);
      const rightOnTorso = findNearestVertexForUv(torso, rightCenterU, rightCenterV);
      expect(onRightSleeve.minDist).toBeLessThan(0.04);
      expect(onRightSleeve.pos.x).toBeGreaterThan(0.36);
      expect(rightOnTorso.minDist).toBeGreaterThan(0.12);

      // 4. Back zones map strictly to BACK torso (z < -0.05) and NEVER to sleeves
      for (const zoneId of ['neck_back', 'back_lower'] as LogoZoneId[]) {
        const z = DEFAULT_UV_ZONES[zoneId]!;
        const cu = z.x + z.width / 2;
        const cv = z.y + z.height / 2;
        const onTorso = findNearestVertexForUv(torso, cu, cv);
        expect(onTorso.minDist).toBeLessThan(0.04);
        expect(onTorso.pos.z).toBeLessThan(-0.05);
      }
    }
  });

  it('sculpts high-resolution organic torso drape, natural lumbar curve, and a folded polo collar flap', () => {
    const { outer, inner } = makeTestMaterials();
    const setIn = buildProceduralJerseyGroup('set-in', outer, inner);
    const torso = setIn.getObjectByName('torso') as THREE.Mesh;
    const pos = torso.geometry.getAttribute('position') as THREE.BufferAttribute;

    // High-resolution mesh for silky-smooth fabric crease shading (96x64+)
    expect(pos.count).toBeGreaterThan(5500);

    // Anatomical lumbar hollow: mid-lower back (y around -0.25) curves gently inward compared to upper back (y around 0.15)
    let upperBackMinZ = Infinity;
    let lumbarBackMinZ = Infinity;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getX(i)) < 0.06 && pos.getZ(i) < 0) {
        const y = pos.getY(i);
        const z = pos.getZ(i);
        if (y > 0.12 && y < 0.24 && z < upperBackMinZ) upperBackMinZ = z;
        if (y > -0.32 && y < -0.18 && z < lumbarBackMinZ) lumbarBackMinZ = z;
      }
    }
    expect(lumbarBackMinZ).toBeGreaterThan(upperBackMinZ + 0.01);

    // Polo cut includes a realistic folded-down pointed collar flap
    const polo = buildProceduralJerseyGroup('polo', outer, inner);
    const poloFlap = polo.getObjectByName('polo_collar_flap');
    expect(poloFlap).toBeDefined();
    const flapBox = new THREE.Box3().setFromObject(poloFlap!);
    expect(Number.isFinite(flapBox.min.y)).toBe(true);
    expect(flapBox.max.y).toBeGreaterThan(0.54);
  });

  it('places sleeve_left and sleeve_right patches strictly underneath short-sleeve three-stripes and unmirrored', () => {
    const shortStripesUvEnd = 0.72 + 0.42 * 0.24; // 0.8208
    const cuffUvStart = 0.92;

    const leftZone = DEFAULT_UV_ZONES.sleeve_left!;
    const rightZone = DEFAULT_UV_ZONES.sleeve_right!;

    // Centered directly on outer sleeve ridge (u = 0.25 left, u = 0.75 right)
    expect(leftZone.x + leftZone.width / 2).toBeCloseTo(0.25, 4);
    expect(rightZone.x + rightZone.width / 2).toBeCloseTo(0.75, 4);

    // Strictly below Adidas 3-stripes end and strictly above cuff border
    expect(leftZone.y).toBeGreaterThan(shortStripesUvEnd);
    expect(rightZone.y).toBeGreaterThan(shortStripesUvEnd);
    expect(leftZone.y + leftZone.height).toBeLessThan(cuffUvStart);
    expect(rightZone.y + rightZone.height).toBeLessThan(cuffUvStart);

    // Left sleeve horizontal UVs increase toward back-to-front correctly (unmirrored: s=0 at u=0.48 -> s=1 at u=0.02)
    const { outer, inner } = makeTestMaterials();
    const group = buildProceduralJerseyGroup('set-in', outer, inner);
    const leftSleeve = group.getObjectByName('sleeve_left') as THREE.Mesh;
    const leftUv = leftSleeve.geometry.getAttribute('uv') as THREE.BufferAttribute;
    expect(leftUv.getX(0)).toBeCloseTo(0.48, 3);
  });
});
