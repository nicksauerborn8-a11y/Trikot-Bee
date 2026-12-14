import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildProceduralJerseyGroup, getNeckRimPoint } from '../engine/proceduralJersey';
import { buildMannequinGroup } from '../engine/proceduralMannequin';

describe('buildMannequinGroup', () => {
  it('sculpts a realistic athletic sports mannequin inside the jersey torso without chest poke-through', () => {
    const outer = new THREE.MeshStandardMaterial({ side: THREE.FrontSide });
    const inner = new THREE.MeshStandardMaterial({ side: THREE.BackSide });

    for (const style of ['natural', 'dark', 'light'] as const) {
      const jersey = buildProceduralJerseyGroup('v-neck', outer, inner);
      const mannequin = buildMannequinGroup('v-neck', style);

      for (const name of [
        'mannequin_head',
        'mannequin_ears',
        'mannequin_hair',
        'mannequin_neck',
        'mannequin_torso',
        'mannequin_hips',
        'mannequin_legs',
        'mannequin_arm_left',
        'mannequin_arm_right',
      ]) {
        const part = mannequin.getObjectByName(name) as THREE.Mesh;
        expect(part).toBeDefined();
        const box = new THREE.Box3().setFromObject(part);
        expect(Number.isFinite(box.min.x)).toBe(true);
        expect(Number.isFinite(box.max.y)).toBe(true);
      }

      const fullBox = new THREE.Box3().setFromObject(mannequin);
      expect(fullBox.max.y).toBeGreaterThan(0.92);
      expect(fullBox.max.y).toBeLessThan(1.04);
      expect(fullBox.min.y).toBeLessThan(-0.98);

      // Mannequin torso core must remain strictly inside the jersey mid-chest envelope
      const jerseyTorso = jersey.getObjectByName('torso') as THREE.Mesh;
      const manTorso = mannequin.getObjectByName('mannequin_torso') as THREE.Mesh;
      const manHips = mannequin.getObjectByName('mannequin_hips') as THREE.Mesh;
      const jPos = jerseyTorso.geometry.getAttribute('position') as THREE.BufferAttribute;
      const mPos = manTorso.geometry.getAttribute('position') as THREE.BufferAttribute;
      const hPos = manHips.geometry.getAttribute('position') as THREE.BufferAttribute;

      let jerseyMidChestZ = -Infinity;
      let jerseyHemFrontZ = -Infinity;
      for (let i = 0; i < jPos.count; i++) {
        if (Math.abs(jPos.getX(i)) < 0.1 && Math.abs(jPos.getY(i)) < 0.2) {
          if (jPos.getZ(i) > jerseyMidChestZ) jerseyMidChestZ = jPos.getZ(i);
        }
        if (Math.abs(jPos.getX(i)) < 0.08 && jPos.getY(i) < -0.6) {
          if (jPos.getZ(i) > jerseyHemFrontZ) jerseyHemFrontZ = jPos.getZ(i);
        }
      }
      let manMidChestZ = -Infinity;
      for (let i = 0; i < mPos.count; i++) {
        if (Math.abs(mPos.getX(i)) < 0.1 && Math.abs(mPos.getY(i)) < 0.2) {
          if (mPos.getZ(i) > manMidChestZ) manMidChestZ = mPos.getZ(i);
        }
      }
      expect(manMidChestZ).toBeLessThan(jerseyMidChestZ - 0.008);

      // Shorts pelvis overlap band inside the jersey hem must stay strictly inside jersey Z
      let maxHipsOverlapZ = -Infinity;
      for (let i = 0; i < hPos.count; i++) {
        if (hPos.getY(i) > -0.605) {
          maxHipsOverlapZ = Math.max(maxHipsOverlapZ, Math.abs(hPos.getZ(i)));
        }
      }
      expect(maxHipsOverlapZ).toBeLessThan(jerseyHemFrontZ - 0.012);
    }
  });

  it('keeps long-sleeve mannequin arms tucked inside long sleeve length', () => {
    const shortM = buildMannequinGroup('set-in', 'dark');
    const longM = buildMannequinGroup('long-sleeve', 'dark');

    const shortArm = shortM.getObjectByName('mannequin_arm_right') as THREE.Mesh;
    const longArm = longM.getObjectByName('mannequin_arm_right') as THREE.Mesh;
    const shortBox = new THREE.Box3().setFromObject(shortArm);
    const longBox = new THREE.Box3().setFromObject(longArm);

    expect(longBox.max.x).toBeGreaterThan(0.6);
    expect(longBox.min.y).toBeLessThan(shortBox.min.y);
  });

  it('tapers mannequin_neck top ring cleanly inside the head jawline with natural athletic neck-to-head and collar-to-neck proportions', () => {
    const mannequin = buildMannequinGroup('set-in', 'dark');
    const neck = mannequin.getObjectByName('mannequin_neck') as THREE.Mesh;
    const head = mannequin.getObjectByName('mannequin_head') as THREE.Mesh;
    const nPos = neck.geometry.getAttribute('position') as THREE.BufferAttribute;
    const headBox = new THREE.Box3().setFromObject(head);
    const headWidth = headBox.max.x - headBox.min.x;
    const headHeight = headBox.max.y - headBox.min.y;

    // Realistic athletic head scale (no pinhead)
    expect(headWidth).toBeGreaterThanOrEqual(0.22);
    expect(headHeight).toBeGreaterThanOrEqual(0.3);

    let topMaxAbsX = 0;
    let midNeckHalfW = 0;
    let baseMaxAbsX = 0;
    for (let i = 0; i < nPos.count; i++) {
      const y = nPos.getY(i);
      const absX = Math.abs(nPos.getX(i));
      if (y > 0.70) topMaxAbsX = Math.max(topMaxAbsX, absX);
      if (y >= 0.56 && y <= 0.62) midNeckHalfW = Math.max(midNeckHalfW, absX);
      if (y < 0.46) baseMaxAbsX = Math.max(baseMaxAbsX, absX);
    }

    // Top ring stays tucked inside skull/jawline; base flares into trapezius
    expect(topMaxAbsX).toBeLessThan(headWidth * 0.38);
    expect(baseMaxAbsX).toBeGreaterThan(0.14);

    // Athletic male neck width is ~62-84% of head width (never a skinny pencil neck)
    const neckToHeadRatio = (midNeckHalfW * 2) / headWidth;
    expect(neckToHeadRatio).toBeGreaterThanOrEqual(0.62);
    expect(neckToHeadRatio).toBeLessThanOrEqual(0.84);

    // Tailored collar clearance around mid-neck: snug and natural without huge gaping void or clipping
    const collarHalfW = getNeckRimPoint(0, 'set-in').x;
    const clearance = collarHalfW - midNeckHalfW;
    expect(clearance).toBeGreaterThanOrEqual(0.015);
    expect(clearance).toBeLessThanOrEqual(0.048);
  });

  it('sculpts human facial contours (nose profile & chin), ears, hair, and realistic skin tone in natural mode', () => {
    const mannequin = buildMannequinGroup('set-in', 'natural');
    const head = mannequin.getObjectByName('mannequin_head') as THREE.Mesh;
    const hair = mannequin.getObjectByName('mannequin_hair') as THREE.Mesh;
    const ears = mannequin.getObjectByName('mannequin_ears') as THREE.Mesh;
    const legs = mannequin.getObjectByName('mannequin_legs') as THREE.Mesh;

    const headBox = new THREE.Box3().setFromObject(head);
    const headMidY = (headBox.min.y + headBox.max.y) / 2;
    const headPos = head.geometry.getAttribute('position') as THREE.BufferAttribute;
    // Nose bridge/tip projects slightly forward in +Z near face midline compared to eye socket region
    let noseMaxZ = -Infinity;
    let eyeSocketMinZ = Infinity;
    for (let i = 0; i < headPos.count; i++) {
      const x = headPos.getX(i);
      const y = headPos.getY(i);
      const z = headPos.getZ(i);
      if (z > 0.08 && Math.abs(x) < 0.022 && y > headMidY - 0.045 && y < headMidY + 0.02) {
        if (z > noseMaxZ) noseMaxZ = z;
      }
      if (z > 0.08 && Math.abs(x) > 0.028 && Math.abs(x) < 0.058 && y > headMidY && y < headMidY + 0.045) {
        if (z < eyeSocketMinZ) eyeSocketMinZ = z;
      }
    }
    expect(noseMaxZ).toBeGreaterThan(eyeSocketMinZ + 0.008);

    // Hair sits cleanly on upper cranium; ears sit bilaterally outside temples; legs extend below shorts
    const hairBox = new THREE.Box3().setFromObject(hair);
    const earsBox = new THREE.Box3().setFromObject(ears);
    const legsBox = new THREE.Box3().setFromObject(legs);

    expect(hairBox.max.y).toBeGreaterThanOrEqual(headBox.max.y - 0.005);
    expect(earsBox.max.x).toBeGreaterThan(headBox.max.x - 0.005);
    expect(earsBox.min.x).toBeLessThan(headBox.min.x + 0.005);
    expect(legsBox.min.y).toBeLessThan(-0.98);

    // Thigh normals must face strictly outward (not inverted)
    const legPos = legs.geometry.getAttribute('position') as THREE.BufferAttribute;
    const legNorm = legs.geometry.getAttribute('normal') as THREE.BufferAttribute;
    let outwardDotSum = 0;
    for (let i = 0; i < legPos.count; i++) {
      const lx = legPos.getX(i);
      const cx = lx >= 0 ? 0.159 : -0.159;
      outwardDotSum += (lx - cx) * legNorm.getX(i) + legPos.getZ(i) * legNorm.getZ(i);
    }
    expect(outwardDotSum / legPos.count).toBeGreaterThan(0.04);

    // Natural skin material is warm human skin tone (R > G > B), distinct from dark hair
    const skinColor = (head.material as THREE.MeshStandardMaterial).color;
    const hairColor = (hair.material as THREE.MeshStandardMaterial).color;
    expect(skinColor.r).toBeGreaterThan(skinColor.g);
    expect(skinColor.g).toBeGreaterThan(skinColor.b);
    expect(hairColor.r).toBeLessThan(skinColor.r * 0.5);
  });

  it('sculpts physical skin sheen, articulated multi-finger hands, and contoured athletic shorts', () => {
    const mannequin = buildMannequinGroup('set-in', 'natural');
    const head = mannequin.getObjectByName('mannequin_head') as THREE.Mesh;
    const rightArm = mannequin.getObjectByName('mannequin_arm_right') as THREE.Mesh;
    const hips = mannequin.getObjectByName('mannequin_hips') as THREE.Mesh;

    // Skin uses MeshPhysicalMaterial with soft organic sheen for natural light falloff
    expect(head.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect((head.material as THREE.MeshPhysicalMaterial).sheen).toBeGreaterThan(0.05);

    // Sculpted 5-finger hand adds distinct finger geometry at the bottom of each arm
    const armPos = rightArm.geometry.getAttribute('position') as THREE.BufferAttribute;
    expect(armPos.count).toBeGreaterThan(1000);

    // Contoured athletic shorts have smooth organic loft vertex resolution (not primitive boxes/cylinders)
    const hipsPos = hips.geometry.getAttribute('position') as THREE.BufferAttribute;
    expect(hipsPos.count).toBeGreaterThan(1200);
  });

  it('points both thumbs forward (+Z) symmetrically on short-sleeve and long-sleeve mannequins', () => {
    const maxHandZ = (mesh: THREE.Mesh) => {
      const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      let maxZ = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < -0.45) {
          if (pos.getZ(i) > maxZ) maxZ = pos.getZ(i);
        }
      }
      return maxZ;
    };

    for (const cut of ['set-in', 'long-sleeve'] as const) {
      const mannequin = buildMannequinGroup(cut, 'natural');
      const leftMesh = mannequin.getObjectByName('mannequin_arm_left') as THREE.Mesh;
      const rightMesh = mannequin.getObjectByName('mannequin_arm_right') as THREE.Mesh;
      const leftMaxZ = maxHandZ(leftMesh);
      const rightMaxZ = maxHandZ(rightMesh);

      expect(leftMaxZ).toBeGreaterThan(0.10);
      expect(rightMaxZ).toBeGreaterThan(0.10);
      expect(Math.abs(leftMaxZ - rightMaxZ)).toBeLessThan(0.005);
    }
  });

  it('applies custom shortsColor to mannequin_hips and preserves palette default when omitted', () => {
    const customM = buildMannequinGroup('set-in', 'natural', '#DC2626');
    const customHips = customM.getObjectByName('mannequin_hips') as THREE.Mesh;
    expect((customHips.material as THREE.MeshPhysicalMaterial).color.getHexString()).toBe('dc2626');

    const defaultM = buildMannequinGroup('set-in', 'natural');
    const defaultHips = defaultM.getObjectByName('mannequin_hips') as THREE.Mesh;
    expect((defaultHips.material as THREE.MeshPhysicalMaterial).color.getHexString()).toBe('17191f');
  });

  it('orients arm loft normals strictly outward on both left and right mannequin arms', () => {
    const mannequin = buildMannequinGroup('set-in', 'natural');
    for (const [name, dir] of [
      ['mannequin_arm_left', -1],
      ['mannequin_arm_right', 1],
    ] as const) {
      const arm = mannequin.getObjectByName(name) as THREE.Mesh;
      const pos = arm.geometry.getAttribute('position') as THREE.BufferAttribute;
      const norm = arm.geometry.getAttribute('normal') as THREE.BufferAttribute;
      let dotSum = 0;
      let count = 0;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        // Upper/forearm sleeve shaft where radial vector points away from centerline x ≈ dir * 0.48
        if (y > -0.4 && y < 0.2) {
          const cx = dir * 0.47;
          dotSum += (pos.getX(i) - cx) * norm.getX(i) + (pos.getZ(i) - 0.02) * norm.getZ(i);
          count++;
        }
      }
      expect(count).toBeGreaterThan(100);
      expect(dotSum / count).toBeGreaterThan(0.03);
    }
  });
});
