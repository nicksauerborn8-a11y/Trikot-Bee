import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildProceduralJerseyGroup } from '../engine/proceduralJersey';
import { buildMannequinGroup } from '../engine/proceduralMannequin';

describe('buildMannequinGroup', () => {
  it('sculpts a realistic athletic sports mannequin inside the jersey torso without chest poke-through', () => {
    const outer = new THREE.MeshStandardMaterial({ side: THREE.FrontSide });
    const inner = new THREE.MeshStandardMaterial({ side: THREE.BackSide });

    for (const style of ['dark', 'light'] as const) {
      const jersey = buildProceduralJerseyGroup('v-neck', outer, inner);
      const mannequin = buildMannequinGroup('v-neck', style);

      for (const name of [
        'mannequin_head',
        'mannequin_neck',
        'mannequin_torso',
        'mannequin_hips',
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
      expect(fullBox.max.y).toBeGreaterThan(0.84);
      expect(fullBox.max.y).toBeLessThan(0.94);
      expect(fullBox.min.y).toBeLessThan(-0.95);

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

  it('tapers mannequin_neck top ring cleanly inward inside the head jawline with no protruding flat cylinder edge', () => {
    const mannequin = buildMannequinGroup('set-in', 'dark');
    const neck = mannequin.getObjectByName('mannequin_neck') as THREE.Mesh;
    const nPos = neck.geometry.getAttribute('position') as THREE.BufferAttribute;

    let topMaxAbsX = 0;
    let baseMaxAbsX = 0;
    for (let i = 0; i < nPos.count; i++) {
      const y = nPos.getY(i);
      const absX = Math.abs(nPos.getX(i));
      if (y > 0.66) topMaxAbsX = Math.max(topMaxAbsX, absX);
      if (y < 0.45) baseMaxAbsX = Math.max(baseMaxAbsX, absX);
    }

    expect(topMaxAbsX).toBeLessThan(0.055);
    expect(baseMaxAbsX).toBeGreaterThan(0.14);
  });
});
