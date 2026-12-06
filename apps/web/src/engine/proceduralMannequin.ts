import * as THREE from 'three';
import type { JerseyCut } from '@trikot-bee/shared';

export type MannequinStyle = 'none' | 'dark' | 'light';

function buildInsetTorsoGeometry(): THREE.BufferGeometry {
  const segsR = 40;
  const segsY = 26;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segsY; iy++) {
    const u = iy / segsY;
    const y = THREE.MathUtils.lerp(-0.56, 0.49, u);
    // Stay strictly inside outer jersey shell while supporting broad shoulder/chest silhouette
    const shoulderEase = Math.pow(Math.max(0, (u - 0.68) / 0.32), 1.55);
    const rx =
      (0.318 - 0.024 * Math.sin(u * Math.PI * 0.92) + Math.pow(u, 1.2) * 0.022) *
      THREE.MathUtils.lerp(1, 0.48, shoulderEase);
    const rz =
      (0.165 + 0.022 * Math.sin(u * Math.PI)) * THREE.MathUtils.lerp(1, 0.54, shoulderEase);

    for (let ir = 0; ir <= segsR; ir++) {
      const theta = (ir / segsR) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const chestShape = sinT > 0 ? Math.pow(sinT, 1.5) * Math.sin(u * Math.PI) * 0.014 : 0;
      const x = Math.sign(cosT) * Math.pow(Math.abs(cosT), 0.9) * rx;
      const z = Math.sign(sinT) * Math.pow(Math.abs(sinT), 0.92) * rz + chestShape + u * 0.01;
      positions.push(x, y, z);
    }
  }

  for (let iy = 0; iy < segsY; iy++) {
    for (let ir = 0; ir < segsR; ir++) {
      const a = iy * (segsR + 1) + ir;
      const b = a + 1;
      const c = a + (segsR + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildNeckGeometry(): THREE.BufferGeometry {
  const segsR = 32;
  const segsY = 18;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segsY; iy++) {
    const t = iy / segsY;
    const y = THREE.MathUtils.lerp(0.41, 0.71, t);
    // Broad elliptical trapezius base tapering organically through neck & tucking smoothly inside skull base
    const trapWeight = Math.pow(Math.max(0, 1 - t / 0.42), 2.0);
    const skullTuck = Math.pow(Math.max(0, (t - 0.58) / 0.42), 1.35);
    const rx = THREE.MathUtils.lerp(0.068, 0.195, trapWeight) * THREE.MathUtils.lerp(1, 0.56, skullTuck);
    const rz = THREE.MathUtils.lerp(0.066, 0.105, trapWeight) * THREE.MathUtils.lerp(1, 0.56, skullTuck);
    const cz = THREE.MathUtils.lerp(0.012, 0.022, t);

    for (let ir = 0; ir <= segsR; ir++) {
      const theta = (ir / segsR) * Math.PI * 2;
      positions.push(Math.cos(theta) * rx, y, cz + Math.sin(theta) * rz);
    }
  }

  for (let iy = 0; iy < segsY; iy++) {
    for (let ir = 0; ir < segsR; ir++) {
      const a = iy * (segsR + 1) + ir;
      const b = a + 1;
      const c = a + (segsR + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildStylizedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.115, 28, 24);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Natural athletic skull + fuller jawline cleanly covering tapered neck insertion
    const jawTaper = y < 0 ? 1 + y * 1.45 : 1;
    const nx = x * 0.9 * Math.max(0.72, jawTaper);
    const ny = y * 1.15 + 0.735;
    const nz = z * 0.98 + (y < 0 ? Math.max(0, z) * 0.14 : 0) + 0.022;
    pos.setXYZ(i, nx, ny, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildAthleticArmGeometry(side: 'left' | 'right', isLongSleeve: boolean): THREE.BufferGeometry {
  const dir = side === 'right' ? 1 : -1;
  const curve = new THREE.CatmullRomCurve3(
    isLongSleeve
      ? [
          new THREE.Vector3(dir * 0.305, 0.362, 0.008),
          new THREE.Vector3(dir * 0.495, 0.14, 0.018),
          new THREE.Vector3(dir * 0.575, -0.12, 0.032),
          new THREE.Vector3(dir * 0.585, -0.49, 0.048),
        ]
      : [
          new THREE.Vector3(dir * 0.305, 0.362, 0.008),
          new THREE.Vector3(dir * 0.44, 0.25, 0.008),
          new THREE.Vector3(dir * 0.52, 0.06, 0.014),
          new THREE.Vector3(dir * 0.53, -0.2, 0.032),
          new THREE.Vector3(dir * 0.5, -0.44, 0.052),
        ]
  );

  const lengthSegs = 24;
  const radialSegs = 18;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let il = 0; il <= lengthSegs; il++) {
    const t = il / lengthSegs;
    const center = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const up = new THREE.Vector3(-dir * tangent.y, dir * tangent.x, 0).normalize();
    const bi = new THREE.Vector3().crossVectors(tangent, up).normalize();

    const r =
      THREE.MathUtils.lerp(0.078, isLongSleeve ? 0.046 : 0.047, Math.pow(t, 0.85)) +
      Math.sin(t * Math.PI) * 0.004;

    for (let ir = 0; ir <= radialSegs; ir++) {
      const phi = (ir / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      positions.push(
        center.x + (up.x * cosP + bi.x * sinP) * r,
        center.y + (up.y * cosP + bi.y * sinP) * r,
        center.z + (up.z * cosP + bi.z * sinP) * r
      );
    }
  }

  for (let il = 0; il < lengthSegs; il++) {
    for (let ir = 0; ir < radialSegs; ir++) {
      const a = il * (radialSegs + 1) + ir;
      const b = a + 1;
      const c = a + (radialSegs + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Smooth multi-ring hemispherical cap at wrist/hand end instead of a pointed cone
  const tipCenter = curve.getPoint(1);
  const tipTangent = curve.getTangent(1).normalize();
  const capUp = new THREE.Vector3(-dir * tipTangent.y, dir * tipTangent.x, 0).normalize();
  const capBi = new THREE.Vector3().crossVectors(tipTangent, capUp).normalize();
  const endR = isLongSleeve ? 0.048 : 0.047;
  const capRings = 4;

  for (let cStep = 1; cStep <= capRings; cStep++) {
    const angle = (cStep / capRings) * (Math.PI * 0.48);
    const ringR = endR * Math.cos(angle);
    const forward = endR * 0.85 * Math.sin(angle);
    const ringCenter = tipCenter.clone().addScaledVector(tipTangent, forward);

    const prevRingStart = (lengthSegs + cStep - 1) * (radialSegs + 1);
    const currRingStart = (lengthSegs + cStep) * (radialSegs + 1);

    for (let ir = 0; ir <= radialSegs; ir++) {
      const phi = (ir / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      positions.push(
        ringCenter.x + (capUp.x * cosP + capBi.x * sinP) * ringR,
        ringCenter.y + (capUp.y * cosP + capBi.y * sinP) * ringR,
        ringCenter.z + (capUp.z * cosP + capBi.z * sinP) * ringR
      );
    }

    for (let ir = 0; ir < radialSegs; ir++) {
      const a = prevRingStart + ir;
      const b = a + 1;
      const c = currRingStart + ir;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildShortsPelvisGeometry(): THREE.BufferGeometry {
  // Elliptical pelvis/waistband scaled strictly inside jersey hem Z-depth so shorts never poke through
  const waistGeo = new THREE.CylinderGeometry(0.305, 0.325, 0.18, 36, 4);
  waistGeo.scale(1, 1, 0.5);
  waistGeo.translate(0, -0.66, 0.004);

  const buildLeg = (dir: -1 | 1) => {
    const leg = new THREE.CylinderGeometry(0.142, 0.118, 0.34, 28, 6);
    leg.scale(1, 1, 0.9);
    leg.translate(dir * 0.155, -0.84, 0.004);
    return leg;
  };

  const parts = [waistGeo, buildLeg(-1), buildLeg(1)];
  const mergedPos: number[] = [];
  const mergedIdx: number[] = [];
  let offset = 0;

  for (const g of parts) {
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const idx = g.getIndex()!;
    for (let i = 0; i < pos.count; i++) {
      mergedPos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    }
    for (let i = 0; i < idx.count; i++) {
      mergedIdx.push(idx.getX(i) + offset);
    }
    offset += pos.count;
    g.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(mergedPos, 3));
  geo.setIndex(mergedIdx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a minimalist museum/flagship athletic mannequin beneath the 3D jersey.
 */
export function buildMannequinGroup(
  cut: JerseyCut,
  style: Exclude<MannequinStyle, 'none'>
): THREE.Group {
  const group = new THREE.Group();
  group.name = `mannequin-${style}`;

  const skinMat = new THREE.MeshStandardMaterial({
    color: style === 'dark' ? '#232327' : '#E4E4E7',
    roughness: 0.72,
    metalness: 0.06,
  });

  const shortsMat = new THREE.MeshStandardMaterial({
    color: style === 'dark' ? '#111114' : '#3F3F46',
    roughness: 0.86,
    metalness: 0.02,
  });

  const addPart = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  const isLong = cut === 'long-sleeve';
  addPart('mannequin_torso', buildInsetTorsoGeometry(), skinMat);
  addPart('mannequin_neck', buildNeckGeometry(), skinMat);
  addPart('mannequin_head', buildStylizedHeadGeometry(), skinMat);
  addPart('mannequin_arm_left', buildAthleticArmGeometry('left', isLong), skinMat);
  addPart('mannequin_arm_right', buildAthleticArmGeometry('right', isLong), skinMat);
  addPart('mannequin_hips', buildShortsPelvisGeometry(), shortsMat);

  return group;
}
