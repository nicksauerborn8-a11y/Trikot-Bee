import * as THREE from 'three';
import type { JerseyCut } from '@trikot-bee/shared';

/**
 * Mandatory GPU resource cleanup on 3D scene unmount or template swap.
 */
export function disposeSceneResources(
  root: THREE.Object3D,
  texture?: THREE.CanvasTexture | null
): void {
  if (texture) {
    texture.dispose();
  }
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else if (obj.material) {
        obj.material.dispose();
      }
    }
  });
}

function addUv2(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const uv = geometry.getAttribute('uv');
  if (uv) {
    geometry.setAttribute('uv2', uv.clone());
  }
  return geometry;
}

/**
 * Builds the contoured torso shell (front + back) with clean non-overlapping UV islands:
 * - Front panel: u in [0.02, 0.48], v in [0.08, 0.70]
 * - Back panel:  u in [0.52, 0.98], v in [0.08, 0.70]
 */
function buildTorsoGeometry(cut: JerseyCut): THREE.BufferGeometry {
  const radialSegs = 64;
  const heightSegs = 36;
  const height = 1.24;
  const yMin = -0.62;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs; // 0 = waist hem, 1 = shoulder/neck line
    const y = yMin + t * height;

    // Athletic tapered silhouette (narrower waist, broader chest/shoulders)
    const waistToChest =
      0.405 +
      0.045 * Math.sin(t * Math.PI * 0.85) +
      (t > 0.72 ? (t - 0.72) * 0.14 : 0) -
      (t > 0.9 ? (t - 0.9) * 1.15 : 0);

    // Front/back depth (chest fullness + subtle lumbar curve)
    const depthScale =
      0.215 +
      0.035 * Math.sin(t * Math.PI) -
      (t > 0.88 ? (t - 0.88) * 0.45 : 0);

    // Organic fabric drape wave near bottom hem
    const drapeAmp = (1 - t) * 0.008;

    for (let ix = 0; ix <= radialSegs; ix++) {
      const s = ix / radialSegs; // 0..0.5 front, 0.5..1 back
      const theta = s * Math.PI * 2; // 0 = right side, PI/2 = front center, PI = left side, 3PI/2 = back center

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Slightly squircle cross-section for realistic torso anatomy
      const xSign = Math.sign(cosT);
      const zSign = Math.sign(sinT);
      const x = xSign * Math.pow(Math.abs(cosT), 0.88) * waistToChest;
      const chestBulge = sinT > 0 ? Math.pow(sinT, 2) * Math.sin(t * Math.PI) * 0.028 : 0;
      const drape = Math.sin(theta * 5 + t * 2) * drapeAmp;
      const z = zSign * Math.pow(Math.abs(sinT), 0.92) * depthScale + chestBulge + drape;

      // Neckline scoop at top center front (v-neck vs crew vs polo)
      let yAdjusted = y;
      if (t > 0.84 && sinT > 0.25) {
        const frontFactor = Math.pow(Math.max(0, sinT - 0.25) / 0.75, cut === 'v-neck' ? 1.15 : 1.7);
        const topFactor = (t - 0.84) / 0.16;
        const scoopDepth = cut === 'v-neck' ? 0.16 : cut === 'polo' ? 0.13 : 0.095;
        yAdjusted -= frontFactor * topFactor * scoopDepth;
      } else if (t > 0.9 && sinT < -0.2) {
        const backFactor = Math.pow(Math.max(0, -sinT - 0.2) / 0.8, 1.8);
        const topFactor = (t - 0.9) / 0.1;
        yAdjusted -= backFactor * topFactor * 0.035;
      }

      positions.push(x, yAdjusted, z);

      // UV mapping:
      // Front half (s in [0, 0.5]): map right-to-left onto u in [0.48, 0.02] so viewer sees left/right correctly
      // Back half  (s in [0.5, 1.0]): map onto u in [0.52, 0.98]
      const vCoord = 0.70 - t * 0.62; // v=0.08 at shoulders (top in canvas), v=0.70 at waist
      let uCoord: number;
      if (s <= 0.5) {
        const frontU = s / 0.5; // 0 (right/+X) -> 1 (left/-X)
        uCoord = 0.48 - frontU * 0.46;
      } else {
        const backU = (s - 0.5) / 0.5; // 0 (left/-X) -> 1 (right/+X)
        uCoord = 0.98 - backU * 0.46;
      }

      uvs.push(uCoord, vCoord);
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * (radialSegs + 1) + ix;
      const b = a + 1;
      const c = a + (radialSegs + 1);
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return addUv2(geo);
}

/**
 * Builds a realistic contoured sleeve mapped to:
 * - Left sleeve:  u in [0.02, 0.48], v in [0.72, 0.96]
 * - Right sleeve: u in [0.52, 0.98], v in [0.72, 0.96]
 */
function buildSleeveGeometry(
  side: 'left' | 'right',
  cut: JerseyCut
): THREE.BufferGeometry {
  const isLong = cut === 'long-sleeve';
  const length = isLong ? 0.86 : 0.39;
  const radialSegs = 28;
  const lengthSegs = isLong ? 22 : 12;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const dir = side === 'right' ? 1 : -1;
  const shoulderX = dir * 0.37;
  const shoulderY = 0.42;
  const angleDown = isLong ? 1.02 : 0.72; // radians downward from horizontal

  for (let il = 0; il <= lengthSegs; il++) {
    const t = il / lengthSegs; // 0 = armhole, 1 = cuff
    const radius = THREE.MathUtils.lerp(0.185, isLong ? 0.088 : 0.132, Math.pow(t, 0.85));

    // Slight natural elbow bend for long sleeves
    const bend = isLong ? Math.sin(t * Math.PI) * 0.035 : 0;
    const cx = shoulderX + dir * Math.cos(angleDown) * (t * length);
    const cy = shoulderY - Math.sin(angleDown) * (t * length);
    const cz = -0.01 + bend;

    const axisX = dir * Math.cos(angleDown);
    const axisY = -Math.sin(angleDown);
    // Perpendicular vectors in plane
    const perp1X = -axisY;
    const perp1Y = axisX;

    for (let ir = 0; ir <= radialSegs; ir++) {
      const s = ir / radialSegs;
      const theta = s * Math.PI * 2;
      const localU = Math.cos(theta) * radius;
      const localV = Math.sin(theta) * radius * 0.92;

      const x = cx + perp1X * localU;
      const y = cy + perp1Y * localU;
      const z = cz + localV;

      positions.push(x, y, z);

      // Map outer-facing sleeve center nicely onto UV zone
      const uBase = side === 'left' ? 0.02 : 0.52;
      const uCoord = uBase + s * 0.46;
      const vCoord = 0.72 + t * 0.24; // 0.72 shoulder -> 0.96 cuff
      uvs.push(uCoord, vCoord);
    }
  }

  for (let il = 0; il < lengthSegs; il++) {
    for (let ir = 0; ir < radialSegs; ir++) {
      const a = il * (radialSegs + 1) + ir;
      const b = a + 1;
      const c = a + (radialSegs + 1);
      const d = c + 1;
      if (side === 'right') {
        indices.push(a, b, c);
        indices.push(b, d, c);
      } else {
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return addUv2(geo);
}

/**
 * Builds collar rib / polo collar mapped to the dedicated collar UV strip (v in [0.005, 0.055]).
 */
function buildCollarGeometry(cut: JerseyCut): THREE.BufferGeometry {
  const tubeRadius = cut === 'polo' ? 0.036 : 0.022;
  const collarRadiusX = 0.19;
  const collarRadiusZ = 0.155;
  const segs = 48;
  const tubeSegs = 12;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const s = i / segs;
    const theta = s * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const dropFront =
      sinT > 0
        ? Math.pow(sinT, cut === 'v-neck' ? 1.15 : 1.7) *
          (cut === 'v-neck' ? 0.145 : cut === 'polo' ? 0.11 : 0.08)
        : Math.pow(-sinT, 1.8) * 0.025;

    const cx = cosT * collarRadiusX;
    const cy = 0.605 - dropFront;
    const cz = sinT * collarRadiusZ;

    // Outward radial vector
    const len = Math.hypot(cosT, sinT) || 1;
    const rx = cosT / len;
    const rz = sinT / len;

    for (let j = 0; j <= tubeSegs; j++) {
      const tv = j / tubeSegs;
      const phi = tv * Math.PI * 2;
      const offsetR = Math.cos(phi) * tubeRadius;
      const offsetY = Math.sin(phi) * (cut === 'polo' ? tubeRadius * 1.35 : tubeRadius * 0.9);

      positions.push(cx + rx * offsetR, cy + offsetY, cz + rz * offsetR);
      // Map all collar vertices to top collar color strip in UV atlas
      uvs.push(0.05 + s * 0.9, 0.015 + tv * 0.035);
    }
  }

  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < tubeSegs; j++) {
      const a = i * (tubeSegs + 1) + j;
      const b = a + 1;
      const c = a + (tubeSegs + 1);
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return addUv2(geo);
}

/**
 * Builds the complete procedural jersey group for a selected cut.
 */
export function buildProceduralJerseyGroup(
  cut: JerseyCut,
  material: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();
  group.name = `jersey-${cut}`;

  const torsoMesh = new THREE.Mesh(buildTorsoGeometry(cut), material);
  torsoMesh.name = 'torso';
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;

  const leftSleeve = new THREE.Mesh(buildSleeveGeometry('left', cut), material);
  leftSleeve.name = 'sleeve_left';
  leftSleeve.castShadow = true;
  leftSleeve.receiveShadow = true;

  const rightSleeve = new THREE.Mesh(buildSleeveGeometry('right', cut), material);
  rightSleeve.name = 'sleeve_right';
  rightSleeve.castShadow = true;
  rightSleeve.receiveShadow = true;

  const collarMesh = new THREE.Mesh(buildCollarGeometry(cut), material);
  collarMesh.name = 'collar';
  collarMesh.castShadow = true;
  collarMesh.receiveShadow = true;

  group.add(torsoMesh, leftSleeve, rightSleeve, collarMesh);
  return group;
}
