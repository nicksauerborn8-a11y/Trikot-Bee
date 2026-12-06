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
 * Shared neck rim curve used by BOTH the closed torso shoulder yoke AND the collar
 * so the torso-to-collar seam is mathematically watertight with zero gap.
 */
export function getNeckRimPoint(theta: number, cut: JerseyCut): THREE.Vector3 {
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const neckRx = 0.168;
  const neckRz = 0.142;
  const baseNeckY = 0.585;

  let drop = 0;
  if (sinT > 0) {
    if (cut === 'v-neck') {
      const d = Math.min(1, Math.abs(theta - Math.PI / 2) / (Math.PI / 2));
      const vShape = Math.max(0, 1 - d * 1.15);
      drop = vShape * 0.178;
    } else if (cut === 'overlap-v') {
      const d = Math.min(1, Math.abs(theta - Math.PI / 2) / (Math.PI / 2));
      const vShape = Math.max(0, 1 - d * 1.05);
      drop = Math.pow(vShape, 1.1) * 0.138;
    } else {
      const frontDropMax = cut === 'polo' ? 0.11 : 0.076;
      const frontPow = cut === 'polo' ? 1.35 : 1.8;
      drop = Math.pow(sinT, frontPow) * frontDropMax;
    }
  } else {
    drop = Math.pow(-sinT, 1.9) * 0.022;
  }

  return new THREE.Vector3(cosT * neckRx, baseNeckY - drop, 0.015 + sinT * neckRz);
}

/**
 * Computes a point on the torso shell for normalized height t in [0, 1] and angle theta.
 * For t in [0, 0.68]: contoured athletic torso (hem -> waist taper -> chest/armpit at y=0.30).
 * For t in [0.68, 1]: broad athletic shoulder contour rising smoothly into getNeckRimPoint.
 */
function sampleTorsoPoint(t: number, theta: number, cut: JerseyCut): THREE.Vector3 {
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const yMin = -0.64;
  const chestLineY = 0.30;
  const shoulderSplit = 0.68;

  const xSign = Math.sign(cosT);
  const zSign = Math.sign(sinT);

  if (t <= shoulderSplit) {
    const u = t / shoulderSplit;
    const y = yMin + u * (chestLineY - yMin);

    const rx = 0.382 - 0.026 * Math.sin(u * Math.PI * 0.85) + u * 0.016;
    const rz = 0.195 + 0.032 * Math.sin(u * Math.PI);

    const x = xSign * Math.pow(Math.abs(cosT), 0.9) * rx;
    const chestBulge = sinT > 0 ? Math.pow(sinT, 2) * Math.sin(u * Math.PI) * 0.028 : 0;
    const backHollow = sinT < 0 ? Math.pow(-sinT, 2) * Math.sin(u * Math.PI) * 0.008 : 0;
    const drape = Math.sin(theta * 6 + u * 2.5) * (1 - u) * 0.005;
    const z = zSign * Math.pow(Math.abs(sinT), 0.92) * rz + chestBulge - backHollow + drape;

    return new THREE.Vector3(x, y, z);
  }

  const k = (t - shoulderSplit) / (1 - shoulderSplit);
  // Broad shoulder profile: Y rises quickly along the armhole while X tapers smoothly toward the neck
  const yEase = Math.pow(k, 0.62);
  const xEase = Math.pow(k, 1.9);

  const chestRing = sampleTorsoPoint(shoulderSplit, theta, cut);
  const neckPoint = getNeckRimPoint(theta, cut);

  const x = THREE.MathUtils.lerp(chestRing.x, neckPoint.x, xEase);
  const z = THREE.MathUtils.lerp(chestRing.z, neckPoint.z, k * k * (3 - 2 * k));
  const y = THREE.MathUtils.lerp(chestRing.y, neckPoint.y, yEase);

  return new THREE.Vector3(x, y, z);
}

/**
 * Builds the contoured, watertight torso shell (front + back) with non-overlapping UV islands:
 * - Front panel: u in [0.02, 0.48], v in [0.08, 0.70]
 * - Back panel:  u in [0.52, 0.98], v in [0.08, 0.70]
 */
function buildTorsoGeometry(cut: JerseyCut, radialSegs = 64, heightSegs = 42): THREE.BufferGeometry {
  const halfSegs = Math.floor(radialSegs / 2);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Build front panel (s: 0..0.5, u: 0.48..0.02) and back panel (s: 0.5..1.0, u: 0.98..0.52)
  // as separate UV strips so seam vertices at s=0.5 never interpolate across [0.02 <-> 0.98].
  const appendHalf = (startIx: number, endIx: number, isFront: boolean) => {
    const baseVertex = positions.length / 3;
    const cols = endIx - startIx;
    for (let iy = 0; iy <= heightSegs; iy++) {
      const t = iy / heightSegs;
      const vCoord = 0.7 - t * 0.62;

      for (let ix = startIx; ix <= endIx; ix++) {
        const s = ix / radialSegs;
        const theta = s * Math.PI * 2;
        const p = sampleTorsoPoint(t, theta, cut);
        positions.push(p.x, p.y, p.z);

        const localT = (ix - startIx) / cols;
        const uCoord = isFront ? 0.48 - localT * 0.46 : 0.98 - localT * 0.46;
        uvs.push(uCoord, vCoord);
      }
    }

    const rowStride = cols + 1;
    for (let iy = 0; iy < heightSegs; iy++) {
      for (let ix = 0; ix < cols; ix++) {
        const a = baseVertex + iy * rowStride + ix;
        const b = a + 1;
        const c = a + rowStride;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }
  };

  appendHalf(0, halfSegs, true);
  appendHalf(halfSegs, halfSegs * 2, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return addUv2(geo);
}

/**
 * Builds a contoured sleeve whose armhole root sits cleanly inside the broad torso shoulder
 * so there is zero V-notch or gap from any viewing angle:
 * - Left sleeve:  u in [0.02, 0.48], v in [0.72, 0.96] (outer-top ridge at u = 0.25)
 * - Right sleeve: u in [0.52, 0.98], v in [0.72, 0.96] (outer-top ridge at u = 0.75)
 */
function buildSleeveGeometry(
  side: 'left' | 'right',
  cut: JerseyCut,
  radialSegs = 32,
  lengthSegs?: number
): THREE.BufferGeometry {
  const isLong = cut === 'long-sleeve';
  const segsL = lengthSegs ?? (isLong ? 22 : 14);
  const length = isLong ? 0.85 : 0.39;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const dir = side === 'right' ? 1 : -1;
  // Root center tucked neatly inside the broad torso shoulder so stripes flow seamlessly
  const shoulderX = dir * 0.272;
  const shoulderY = 0.382;

  for (let il = 0; il <= segsL; il++) {
    const t = il / segsL;
    const angleDown = isLong
      ? THREE.MathUtils.lerp(0.58, 1.08, Math.pow(t, 0.8))
      : THREE.MathUtils.lerp(0.56, 0.8, t);

    let rootEase = 1;
    let deltoidZ = 0;
    if (t < 0.22) {
      const k = t / 0.22;
      const smooth = k * k * (3 - 2 * k);
      rootEase = THREE.MathUtils.lerp(0.93, 1, smooth);
      deltoidZ = Math.sin(k * Math.PI) * 0.006;
    }
    const radiusY = THREE.MathUtils.lerp(0.116, isLong ? 0.08 : 0.106, Math.pow(t, 0.85)) * rootEase;
    const radiusZ =
      THREE.MathUtils.lerp(0.112, isLong ? 0.078 : 0.104, Math.pow(t, 0.85)) * rootEase + deltoidZ;

    const bend = isLong ? Math.sin(t * Math.PI) * 0.03 : Math.sin(t * Math.PI) * 0.004;
    const cx = shoulderX + dir * Math.cos(angleDown) * (t * length);
    const cy = shoulderY - Math.sin(angleDown) * (t * length);
    const cz = THREE.MathUtils.lerp(0.007, 0.005, t) + bend;

    const perp1X = dir * Math.sin(angleDown);
    const perp1Y = Math.cos(angleDown);

    for (let ir = 0; ir <= radialSegs; ir++) {
      const s = ir / radialSegs;
      const theta = s * Math.PI * 2;
      const localU = -Math.cos(theta) * radiusY;
      const localV = Math.sin(theta) * radiusZ;

      const x = cx + perp1X * localU;
      const y = cy + perp1Y * localU;
      const z = cz + localV;

      positions.push(x, y, z);

      const uBase = side === 'left' ? 0.02 : 0.52;
      const uCoord = uBase + s * 0.46;
      const vCoord = 0.72 + t * 0.24;
      uvs.push(uCoord, vCoord);
    }
  }

  for (let il = 0; il < segsL; il++) {
    for (let ir = 0; ir < radialSegs; ir++) {
      const a = il * (radialSegs + 1) + ir;
      const b = a + 1;
      const c = a + (radialSegs + 1);
      const d = c + 1;
      if (dir === 1) {
        indices.push(a, c, b);
        indices.push(b, c, d);
      } else {
        indices.push(a, b, c);
        indices.push(b, d, c);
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
 * Builds collar rib / polo fold-over collar mapped to the dedicated collar UV strip (v in [0.008, 0.056]).
 */
function buildCollarGeometry(cut: JerseyCut): THREE.BufferGeometry {
  const isPolo = cut === 'polo';
  const isSharpV = cut === 'v-neck';
  const tubeRadius = isPolo ? 0.025 : isSharpV ? 0.017 : 0.02;
  const segs = isSharpV ? 72 : 56;
  const tubeSegs = 12;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const s = i / segs;
    const theta = s * Math.PI * 2;
    const rim = getNeckRimPoint(theta, cut);

    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const len = Math.hypot(cosT, sinT) || 1;
    const rx = cosT / len;
    const rz = sinT / len;

    // Gentle outward fold-over collar lip for polo & smooth side taper near shoulder corners (theta = 0 / PI)
    const poloFlare = isPolo ? 0.009 * (0.6 + 0.4 * Math.max(0, -sinT)) : 0;
    const sideTaper = 1 - 0.22 * cosT * cosT;
    const baseLift = (isPolo ? 0.005 : 0.0005) * (1 - 0.6 * cosT * cosT);

    for (let j = 0; j <= tubeSegs; j++) {
      const tv = j / tubeSegs;
      const phi = tv * Math.PI * 2;
      const cosPhi = Math.cos(phi);
      const sinPhi = Math.sin(phi);
      const offsetR = cosPhi * tubeRadius * 0.92 + poloFlare * Math.max(0, cosPhi);
      const offsetY = sinPhi * (isPolo ? tubeRadius * 1.15 : tubeRadius * 0.72) * sideTaper;

      positions.push(rim.x + rx * offsetR, rim.y + offsetY + baseLift, rim.z + rz * offsetR);
      // Map inner neck wall (cosPhi < 0) to solid collar edge v=0.005 so tipped stripes never bleed inside
      const collarV = cosPhi < -1e-6 ? 0.005 : 0.016 + ((1 - sinPhi) * 0.5) * 0.04;
      uvs.push(0.05 + s * 0.9, collarV);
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
 * Builds an inset opaque inner lining geometry (torso + sleeves) rendered with BackSide
 * so looking into the neck or sleeve openings shows realistic shaded fabric interior.
 */
function buildInnerLiningGeometry(cut: JerseyCut): THREE.BufferGeometry {
  const torso = buildTorsoGeometry(cut, 40, 24);
  const left = buildSleeveGeometry('left', cut, 18, 8);
  const right = buildSleeveGeometry('right', cut, 18, 8);

  const geos = [torso, left, right];
  const mergedPositions: number[] = [];
  const mergedIndices: number[] = [];
  let vertexOffset = 0;

  for (const g of geos) {
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const idx = g.getIndex()!;
    for (let i = 0; i < pos.count; i++) {
      mergedPositions.push(pos.getX(i) * 0.99, pos.getY(i) - 0.002, pos.getZ(i) * 0.99);
    }
    for (let i = 0; i < idx.count; i++) {
      mergedIndices.push(idx.getX(i) + vertexOffset);
    }
    vertexOffset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(mergedPositions, 3));
  merged.setIndex(mergedIndices);
  merged.computeVertexNormals();
  return merged;
}

/**
 * Builds the complete procedural jersey group for a selected cut.
 */
export function buildProceduralJerseyGroup(
  cut: JerseyCut,
  material: THREE.MeshStandardMaterial,
  innerMaterial?: THREE.MeshStandardMaterial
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

  if (innerMaterial) {
    const liningMesh = new THREE.Mesh(buildInnerLiningGeometry(cut), innerMaterial);
    liningMesh.name = 'inner_lining';
    group.add(liningMesh);
  }

  if (cut === 'polo') {
    const placketGroup = new THREE.Group();
    placketGroup.name = 'polo_placket';

    // Curved placket strip hugging the chest profile from t=0.70 right up to the collar (t=1.0)
    const segs = 12;
    const halfW = 0.024;
    const zOffset = 0.007;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = THREE.MathUtils.lerp(0.7, 1.0, i / segs);
      const p = sampleTorsoPoint(t, Math.PI / 2, cut);
      positions.push(-halfW, p.y, p.z + zOffset);
      positions.push(halfW, p.y, p.z + zOffset);
      uvs.push(0.5, 0.032, 0.5, 0.032);
    }

    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    const placketGeo = new THREE.BufferGeometry();
    placketGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    placketGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    placketGeo.setIndex(indices);
    placketGeo.computeVertexNormals();

    const placketMesh = new THREE.Mesh(placketGeo, material);
    placketMesh.castShadow = true;
    placketGroup.add(placketMesh);

    const btnGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.006, 12);
    btnGeo.rotateX(Math.PI / 2);
    for (const bt of [0.76, 0.87]) {
      const bp = sampleTorsoPoint(bt, Math.PI / 2, cut);
      const btn = new THREE.Mesh(btnGeo, innerMaterial ?? material);
      btn.position.set(0, bp.y, bp.z + zOffset + 0.004);
      placketGroup.add(btn);
    }

    group.add(placketGroup);
  }

  if (cut === 'overlap-v') {
    const overlapGroup = new THREE.Group();
    overlapGroup.name = 'overlap_v_collar';

    const buildWing = (thetaStart: number, thetaEnd: number, zFrontOffset: number) => {
      const segs = 18;
      const tubeSegs = 10;
      const tubeRadius = 0.022;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let i = 0; i <= segs; i++) {
        const s = i / segs;
        const theta = THREE.MathUtils.lerp(thetaStart, thetaEnd, s);
        const rim = getNeckRimPoint(theta, 'overlap-v');
        const len = Math.hypot(Math.cos(theta), Math.sin(theta)) || 1;
        const rx = Math.cos(theta) / len;
        const rz = Math.sin(theta) / len;
        const tipFade = Math.sin(s * Math.PI * 0.78 + 0.08) * 0.95;

        for (let j = 0; j <= tubeSegs; j++) {
          const tv = j / tubeSegs;
          const phi = tv * Math.PI * 2;
          const cosPhi = Math.cos(phi);
          const sinPhi = Math.sin(phi);
          const offsetR = cosPhi * tubeRadius * tipFade;
          const offsetY = sinPhi * tubeRadius * 0.85 * tipFade;
          const zShift = zFrontOffset * Math.pow(s, 1.15);
          positions.push(
            rim.x + rx * offsetR,
            rim.y + offsetY - s * 0.004,
            rim.z + rz * offsetR + zShift
          );
          const collarV = cosPhi < -1e-6 ? 0.005 : 0.016 + ((1 - sinPhi) * 0.5) * 0.04;
          uvs.push(0.15 + s * 0.7, collarV);
        }
      }

      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < tubeSegs; j++) {
          const a = i * (tubeSegs + 1) + j;
          const b = a + 1;
          const c = a + (tubeSegs + 1);
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(addUv2(geo), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    // Under-wing from right shoulder across front apex; top-wing overlapping in front from left shoulder
    overlapGroup.add(
      buildWing(Math.PI * 0.78, Math.PI * 0.44, 0.002),
      buildWing(Math.PI * 0.22, Math.PI * 0.56, 0.009)
    );
    group.add(overlapGroup);
  }

  return group;
}
