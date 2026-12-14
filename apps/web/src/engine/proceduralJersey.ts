import * as THREE from 'three';
import type { JerseyCut, ShoulderTrim } from '@trikot-bee/shared';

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

  const neckRx = 0.118;
  const neckRz = 0.102;
  const baseNeckY = 0.556;

  let drop = 0;
  if (sinT > 0) {
    if (cut === 'v-neck') {
      const d = Math.min(1, Math.abs(theta - Math.PI / 2) / (Math.PI / 2));
      const vShape = Math.max(0, 1 - d * 1.15);
      drop = vShape * 0.148;
    } else if (cut === 'overlap-v') {
      const d = Math.min(1, Math.abs(theta - Math.PI / 2) / (Math.PI / 2));
      const vShape = Math.max(0, 1 - d * 1.05);
      drop = Math.pow(vShape, 1.1) * 0.122;
    } else {
      const frontDropMax = cut === 'polo' ? 0.088 : 0.068;
      const frontPow = cut === 'polo' ? 1.38 : 1.65;
      drop = Math.pow(sinT, frontPow) * frontDropMax;
    }
  } else {
    drop = Math.pow(-sinT, 1.9) * 0.018;
  }

  // Subtle lateral trapezius & nape contour so side collar hugs neck without upward "horns"
  const sideDrop = 0.018 * Math.pow(Math.abs(cosT), 1.6);
  const backDip = sinT < 0 ? Math.pow(-sinT, 2.0) * 0.008 : 0;

  return new THREE.Vector3(cosT * neckRx, baseNeckY - drop - sideDrop - backDip, 0.015 + sinT * neckRz);
}

/**
 * Computes a point on the torso shell for normalized height t in [0, 1] and angle theta.
 * For t in [0, 0.68]: contoured athletic torso (hem -> waist taper -> chest/armpit at y=0.34).
 * For t in [0.68, 1]: anatomical Bezier shoulder contour across acromion & clavicle into getNeckRimPoint.
 */
function sampleTorsoPoint(t: number, theta: number, cut: JerseyCut): THREE.Vector3 {
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const yMin = -0.64;
  const chestLineY = 0.34;
  const shoulderSplit = 0.68;

  const xSign = Math.sign(cosT);
  const zSign = Math.sign(sinT);

  if (t <= shoulderSplit) {
    const u = t / shoulderSplit;
    // Subtle athletic drop-tail hem curve (back dips slightly lower than front, both lower than side vents)
    const hemDrop =
      (-0.012 * (sinT > 0 ? 1 : 1.35)) * (1 - u) * (1 - u) * (sinT * sinT);
    const y = yMin + u * (chestLineY - yMin) + hemDrop;

    // Athletic V-taper: natural hip drape at hem -> tailored waist -> sleek athletic chest/lats
    const rx =
      0.344 -
      0.031 * Math.sin(u * Math.PI * 0.9) +
      Math.pow(u, 1.38) * 0.029;
    const rz = 0.18 + 0.026 * Math.sin(u * Math.PI * 0.95);

    // Subtle side-seam tuck along theta = 0 / PI where front & back panels are stitched
    const sideSeamTuck = Math.exp(-Math.pow(sinT / 0.08, 2)) * 0.0022;
    const x = xSign * (Math.pow(Math.abs(cosT), 0.88) * rx - sideSeamTuck);

    // Bilateral pectoral fullness on upper front + subtle sternum channel + soft abdomen taper
    const pecEnvelope =
      sinT > 0 ? Math.pow(sinT, 1.65) * Math.sin(Math.pow(u, 0.82) * Math.PI) : 0;
    const sternumChannel = 1 - 0.14 * Math.cos(2 * (theta - Math.PI / 2));
    const chestBulge = pecEnvelope * 0.032 * sternumChannel;

    // Anatomical back contour: thoracic upper-back/scapulae fullness + natural lumbar inward lordosis hollow
    const backMask = sinT < 0 ? Math.pow(-sinT, 1.5) : 0;
    const thoracicFullness =
      backMask * Math.exp(-Math.pow((u - 0.78) / 0.24, 2)) * (0.017 - 0.006 * Math.pow(-sinT, 4));
    const lumbarHollow = backMask * Math.exp(-Math.pow((u - 0.36) / 0.2, 2)) * 0.015;

    // Diagonal armpit tension folds radiating downward-inward from underarms across side ribs
    const underarmProximity =
      Math.pow(Math.abs(cosT), 1.6) * Math.exp(-Math.pow((u - 0.62) / 0.26, 2));
    const tensionPhase = (u * 13.5 - Math.abs(sinT) * 7.2) + (cosT > 0 ? 0.35 : -0.2);
    const armpitFolds = Math.sin(tensionPhase) * underarmProximity * 0.0046;

    // Multi-harmonic natural asymmetric gravity drape folds hanging loosely toward the waist & hem
    const hemLooseness = Math.pow(1 - u, 1.15);
    const drape =
      (Math.sin(theta * 5 + u * 2.1 + 0.4) * 0.0052 +
        Math.sin(theta * 9 - u * 3.4 - 0.7) * 0.0028 +
        Math.cos(theta * 3 + u * 4.2 + 0.9) * 0.0032) *
      hemLooseness;

    const z =
      zSign * Math.pow(Math.abs(sinT), 0.9) * rz +
      chestBulge -
      thoracicFullness +
      lumbarHollow +
      zSign * (armpitFolds + drape);

    return new THREE.Vector3(x, y, z);
  }

  const k = (t - shoulderSplit) / (1 - shoulderSplit);
  const oneMinusK = 1 - k;
  const smoothK = k * k * (3 - 2 * k);

  const chestRing = sampleTorsoPoint(shoulderSplit, theta, cut);
  const neckPoint = getNeckRimPoint(theta, cut);

  // Anatomical cubic Bezier over smooth deltoid/acromion (~18 deg collarbone slope) into neck rim
  const sideWeight = cosT * cosT;
  const p1x = chestRing.x * 1.045;
  const p2x = THREE.MathUtils.lerp(chestRing.x, neckPoint.x, 0.14);
  const p1y = THREE.MathUtils.lerp(chestRing.y + 0.062, chestRing.y + 0.146, sideWeight);
  const p2y = THREE.MathUtils.lerp(neckPoint.y - 0.012, neckPoint.y - 0.022, sideWeight);

  const x =
    oneMinusK ** 3 * chestRing.x +
    3 * oneMinusK ** 2 * k * p1x +
    3 * oneMinusK * k ** 2 * p2x +
    k ** 3 * neckPoint.x;
  const y =
    oneMinusK ** 3 * chestRing.y +
    3 * oneMinusK ** 2 * k * p1y +
    3 * oneMinusK * k ** 2 * p2y +
    k ** 3 * neckPoint.y;
  const clavicleFullness = Math.max(0, sinT) * Math.sin(k * Math.PI) * 0.008;
  const z = THREE.MathUtils.lerp(chestRing.z, neckPoint.z, smoothK) + clavicleFullness;

  return new THREE.Vector3(x, y, z);
}

/**
 * Builds the contoured, watertight torso shell (front + back) with non-overlapping UV islands:
 * - Front panel: u in [0.02, 0.48], v in [0.08, 0.70]
 * - Back panel:  u in [0.52, 0.98], v in [0.08, 0.70]
 */
function buildTorsoGeometry(cut: JerseyCut, radialSegs = 96, heightSegs = 64): THREE.BufferGeometry {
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
 * Computes exact outward surface normal on the torso shell via finite differences.
 */
function sampleTorsoNormal(t: number, theta: number, cut: JerseyCut): THREE.Vector3 {
  const epsT = 0.004;
  const epsA = 0.012;
  const pT0 = sampleTorsoPoint(Math.max(0, t - epsT), theta, cut);
  const pT1 = sampleTorsoPoint(Math.min(1, t + epsT), theta, cut);
  const pA0 = sampleTorsoPoint(t, theta - epsA, cut);
  const pA1 = sampleTorsoPoint(t, theta + epsA, cut);

  const dT = pT1.sub(pT0);
  const dA = pA1.sub(pA0);
  // Outward normal: dA x dT points outward (verified: at front theta=PI/2, dA=(-1,0,0), dT=(0,1,0) -> dA x dT = (0,0,-1), so dT x dA = (0,0,+1))
  return new THREE.Vector3().crossVectors(dT, dA).normalize();
}

/**
 * Maps a sleeve circumferential angle theta to its exact anatomical armscye (armhole)
 * coordinates on the torso shell so the sleeve grows seamlessly out of the torso shoulder.
 */
function getArmscyeTorsoCoords(
  side: 'left' | 'right',
  theta: number
): { armT: number; armPhi: number } {
  // theta = PI -> top shoulder/acromion (armT = 0.815), theta = 0 -> armpit (armT = 0.585)
  const armT = 0.7 - 0.115 * Math.cos(theta);
  const arcSpan = 0.7;
  const armPhi = side === 'right' ? Math.sin(theta) * arcSpan : Math.PI - Math.sin(theta) * arcSpan;
  return { armT, armPhi };
}

export function sampleSleevePoint(
  side: 'left' | 'right',
  cut: JerseyCut,
  t: number,
  theta: number
): THREE.Vector3 {
  const isLong = cut === 'long-sleeve';
  const length = isLong ? 0.85 : 0.4;
  const dir = side === 'right' ? 1 : -1;

  // 1. Exact point on the torso's anatomical armscye curve so torso-to-sleeve has zero cliff or step
  const { armT, armPhi } = getArmscyeTorsoCoords(side, theta);
  const armscyePt = sampleTorsoPoint(armT, armPhi, cut);
  const armscyeNorm = sampleTorsoNormal(armT, armPhi, cut);
  // Tuck root 1.5mm inside torso at t=0 so seam is watertight, then rise smoothly flush onto outer surface
  const rootLift = THREE.MathUtils.lerp(-0.0015, 0.003, Math.min(1, t / 0.12));
  const pRoot = armscyePt.clone().addScaledVector(armscyeNorm, rootLift);

  // 2. Contoured deltoid-to-cuff sleeve tube following a natural hanging arm curve
  const shoulderX = dir * 0.302;
  const shoulderY = 0.35;
  const angleDown = isLong
    ? THREE.MathUtils.lerp(0.36, 1.26, Math.pow(t, 0.72))
    : THREE.MathUtils.lerp(0.36, 1.12, Math.pow(t, 0.76));

  const taper = Math.pow(t, 0.8);
  const deltoidRound =
    Math.max(0, -Math.cos(theta)) * Math.sin(Math.min(1, t / 0.42) * Math.PI) * 0.0055;
  const radiusY = THREE.MathUtils.lerp(0.112, isLong ? 0.068 : 0.088, taper) + deltoidRound;
  const radiusZ = THREE.MathUtils.lerp(0.118, isLong ? 0.066 : 0.086, taper);

  const bend = isLong ? Math.sin(t * Math.PI) * 0.028 : Math.sin(t * Math.PI) * 0.004;
  const cx = shoulderX + dir * Math.cos(angleDown) * (t * length);
  const cy = shoulderY - Math.sin(angleDown) * (t * length);
  const cz = THREE.MathUtils.lerp(0.006, 0.005, t) + bend;

  const perp1X = dir * Math.sin(angleDown);
  const perp1Y = Math.cos(angleDown);
  // Natural fabric drape: gentle underarm fold creases + soft gravity hang on underside + cuff waves
  const underFold = Math.max(0, Math.cos(theta)) * Math.sin(t * Math.PI) * 0.0045;
  const gravitySag = Math.max(0, Math.cos(theta)) * Math.pow(t, 1.2) * 0.0065;
  const armpitCrease =
    Math.exp(-Math.pow((t - 0.24) / 0.16, 2)) *
    Math.max(0, Math.cos(theta - dir * 0.35)) *
    Math.sin(t * 24 + theta * 2) *
    0.0032;
  const clothRipple =
    (Math.sin(theta * 4 + t * 6.5 + dir * 0.4) * 0.0024 +
      Math.cos(theta * 7 - t * 4.2) * 0.0014) *
    Math.pow(t, 0.85);
  const localU = -Math.cos(theta) * (radiusY - underFold + gravitySag);
  const localV = Math.sin(theta) * (radiusZ + clothRipple + armpitCrease);
  const pTube = new THREE.Vector3(cx + perp1X * localU, cy + perp1Y * localU, cz + localV);

  // 3. Smooth cubic blend from anatomical torso armscye (t=0) into hanging sleeve tube (t>=0.34)
  const k = THREE.MathUtils.clamp(t / 0.34, 0, 1);
  const blend = k * k * (3 - 2 * k);
  return pRoot.lerp(pTube, blend);
}

/**
 * Computes exact outward surface normal on a sleeve via finite differences matching buildSleeveGeometry winding.
 */
export function sampleSleeveNormal(
  side: 'left' | 'right',
  cut: JerseyCut,
  t: number,
  theta: number
): THREE.Vector3 {
  const epsT = 0.005;
  const epsA = 0.015;
  const t0 = Math.max(0, t - epsT);
  const t1 = Math.min(1, t + epsT);
  const pT0 = sampleSleevePoint(side, cut, t0, theta);
  const pT1 = sampleSleevePoint(side, cut, t1, theta);
  const pA0 = sampleSleevePoint(side, cut, t, theta - epsA);
  const pA1 = sampleSleevePoint(side, cut, t, theta + epsA);

  const dT = pT1.sub(pT0);
  const dA = pA1.sub(pA0);
  const n = new THREE.Vector3();
  if (side === 'right') {
    n.crossVectors(dT, dA);
  } else {
    n.crossVectors(dA, dT);
  }
  return n.normalize();
}

export type JerseySurfacePanel = 'front' | 'back' | 'sleeve_left' | 'sleeve_right';

/**
 * Samples the exact 3D position and outward unit normal on any jersey UV island for a given cut & (u, v).
 */
export function sampleJerseySurfaceAtUv(
  cut: JerseyCut,
  panel: JerseySurfacePanel,
  u: number,
  v: number
): { position: THREE.Vector3; normal: THREE.Vector3 } {
  if (panel === 'front') {
    const cu = THREE.MathUtils.clamp(u, 0.025, 0.475);
    const cv = THREE.MathUtils.clamp(v, 0.085, 0.695);
    const localT = (0.48 - cu) / 0.46;
    const theta = localT * Math.PI;
    const t = THREE.MathUtils.clamp((0.7 - cv) / 0.62, 0.005, 0.99);
    return {
      position: sampleTorsoPoint(t, theta, cut),
      normal: sampleTorsoNormal(t, theta, cut),
    };
  }
  if (panel === 'back') {
    const cu = THREE.MathUtils.clamp(u, 0.525, 0.975);
    const cv = THREE.MathUtils.clamp(v, 0.085, 0.695);
    const localT = (0.98 - cu) / 0.46;
    const theta = Math.PI + localT * Math.PI;
    const t = THREE.MathUtils.clamp((0.7 - cv) / 0.62, 0.005, 0.99);
    return {
      position: sampleTorsoPoint(t, theta, cut),
      normal: sampleTorsoNormal(t, theta, cut),
    };
  }
  if (panel === 'sleeve_left') {
    const cu = THREE.MathUtils.clamp(u, 0.025, 0.475);
    const cv = THREE.MathUtils.clamp(v, 0.725, 0.955);
    const s = (0.48 - cu) / 0.46;
    const theta = s * Math.PI * 2;
    const t = THREE.MathUtils.clamp((cv - 0.72) / 0.24, 0.02, 0.98);
    return {
      position: sampleSleevePoint('left', cut, t, theta),
      normal: sampleSleeveNormal('left', cut, t, theta),
    };
  }
  const cu = THREE.MathUtils.clamp(u, 0.525, 0.975);
  const cv = THREE.MathUtils.clamp(v, 0.725, 0.955);
  const s = (cu - 0.52) / 0.46;
  const theta = s * Math.PI * 2;
  const t = THREE.MathUtils.clamp((cv - 0.72) / 0.24, 0.02, 0.98);
  return {
    position: sampleSleevePoint('right', cut, t, theta),
    normal: sampleSleeveNormal('right', cut, t, theta),
  };
}

/**
 * Builds a contoured sleeve conformed directly onto the torso's anatomical armscye
 * with exact torso-surface normal blending across the shoulder cap:
 * - Left sleeve:  u in [0.02, 0.48], v in [0.72, 0.96] (outer-top ridge at u = 0.25)
 * - Right sleeve: u in [0.52, 0.98], v in [0.72, 0.96] (outer-top ridge at u = 0.75)
 */
function buildSleeveGeometry(
  side: 'left' | 'right',
  cut: JerseyCut,
  radialSegs = 36,
  lengthSegs?: number
): THREE.BufferGeometry {
  const isLong = cut === 'long-sleeve';
  const segsL = lengthSegs ?? (isLong ? 34 : 24);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const dir = side === 'right' ? 1 : -1;

  for (let il = 0; il <= segsL; il++) {
    const t = il / segsL;
    for (let ir = 0; ir <= radialSegs; ir++) {
      const s = ir / radialSegs;
      const theta = s * Math.PI * 2;
      const p = sampleSleevePoint(side, cut, t, theta);
      positions.push(p.x, p.y, p.z);

      const uCoord = side === 'left' ? 0.48 - s * 0.46 : 0.52 + s * 0.46;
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

  // Blend sleeve root normals directly into the exact torso surface normal at the armscye
  // so lighting glides continuously across clavicle -> shoulder -> deltoid -> sleeve
  const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const currNorm = new THREE.Vector3();
  const rootTorsoNormals = Array.from({ length: radialSegs + 1 }, (_, ir) => {
    const theta = (ir / radialSegs) * Math.PI * 2;
    const { armT, armPhi } = getArmscyeTorsoCoords(side, theta);
    return sampleTorsoNormal(armT, armPhi, cut);
  });

  for (let il = 0; il <= segsL; il++) {
    const t = il / segsL;
    if (t >= 0.34) break;
    const k = 1 - t / 0.34;
    const w = k * k;
    for (let ir = 0; ir <= radialSegs; ir++) {
      const idx = il * (radialSegs + 1) + ir;
      currNorm.set(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
      currNorm.lerp(rootTorsoNormals[ir]!, w).normalize();
      norm.setXYZ(idx, currNorm.x, currNorm.y, currNorm.z);
    }
  }
  norm.needsUpdate = true;

  return addUv2(geo);
}

/**
 * Builds tailored flat-ribbed athletic collar band mapped to the dedicated collar UV strip (v in [0.008, 0.056]).
 * Uses a flat-beveled rib cross-section (slim wall, softly rounded top lip, flush seam taper) instead of a round O-ring.
 */
function buildCollarGeometry(cut: JerseyCut): THREE.BufferGeometry {
  const isPolo = cut === 'polo';
  const isSharpV = cut === 'v-neck';
  const bandThickness = isPolo ? 0.0095 : isSharpV ? 0.01 : 0.011;
  const bandHeight = isPolo ? 0.022 : isSharpV ? 0.016 : 0.0175;
  const segs = 72;
  const tubeSegs = 16;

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

    // Smooth side taper near shoulder corners (theta = 0 / PI) + subtle upward stand on back nape
    const sideTaper = 1 - 0.18 * cosT * cosT;
    const backStand = sinT < 0 ? Math.pow(-sinT, 1.4) * 0.005 : 0;
    const baseLift = (isPolo ? 0.006 : 0.002) * (1 - 0.45 * cosT * cosT) + backStand;

    for (let j = 0; j <= tubeSegs; j++) {
      const tv = j / tubeSegs;
      const phi = tv * Math.PI * 2;
      const cosPhi = Math.cos(phi);
      const sinPhi = Math.sin(phi);

      // Superellipse flat-rib cross-section (sleek tailored collar band with crisp rounded top & flush base)
      const flatCos = Math.sign(cosPhi) * Math.pow(Math.abs(cosPhi), 0.72);
      const flatSin = Math.sign(sinPhi) * Math.pow(Math.abs(sinPhi), 0.78);
      // Slight inward hug at top of rib collar so it sits snugly around neck
      const topHug = sinPhi > 0 ? -0.0035 * sinPhi : 0.002 * (-sinPhi);
      const offsetR = flatCos * bandThickness + topHug;
      const offsetY = flatSin * bandHeight * sideTaper;

      positions.push(rim.x + rx * offsetR, rim.y + offsetY + baseLift, rim.z + rz * offsetR);
      // Map inner neck wall (offsetR < 0) to solid collar edge v=0.005 so tipped stripes never bleed inside
      const collarV = offsetR < -1e-6 ? 0.005 : 0.016 + ((1 - sinPhi) * 0.5) * 0.04;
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
 * Builds a solid thin folded-down pointed shirt collar flap for polo jerseys,
 * with distinct outer and inset inner faces so normals are crisp and Z-fighting is impossible.
 */
function buildPoloCollarFlapGeometry(): THREE.BufferGeometry {
  const segsU = 56;
  const segsV = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Sweep around neck from right-front placket edge through back nape to left-front placket edge
  const thetaStart = Math.PI * 0.56;
  const thetaEnd = Math.PI * 2.44;
  const shellThickness = 0.0032;

  const appendLayer = (layerSign: 1 | -1) => {
    const baseVertex = positions.length / 3;
    const cols = segsV + 1;

    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU;
      const theta = THREE.MathUtils.lerp(thetaStart, thetaEnd, u);
      const rim = getNeckRimPoint(theta, 'polo');
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const len = Math.hypot(cosT, sinT) || 1;
      const rx = cosT / len;
      const rz = sinT / len;

      // Tailored collar leaf length: crisp twin front points (~4.8cm), neat ~3.6cm around back/sides
      const edgeDist = Math.min(u, 1 - u);
      const pointFlare = Math.exp(-Math.pow(edgeDist / 0.14, 2)) * 0.014;
      const flapLen = 0.036 + pointFlare;
      const standTopY = rim.y + 0.021 + (sinT < 0 ? Math.pow(-sinT, 1.3) * 0.006 : 0);

      for (let iv = 0; iv <= segsV; iv++) {
        const v = iv / segsV; // 0 = top fold crease, 1 = outer hem edge of folded collar
        const foldCurve = Math.sin(v * Math.PI * 0.5);
        const radialOut = 0.007 + foldCurve * (flapLen * 0.72) + pointFlare * v * 0.22;
        const dropY = Math.pow(v, 1.25) * flapLen * 0.85 - Math.sin(v * Math.PI) * 0.004;
        const leafWave = Math.sin(u * Math.PI * 6) * v * 0.0014;

        // Offset inner underside slightly inward/downward from outer leaf to form real fabric thickness
        const thickOffset = layerSign === 1 ? 0 : -shellThickness * Math.sin(Math.min(1, v * 2.2) * Math.PI * 0.5);
        const x = rim.x + rx * (radialOut + leafWave + thickOffset * 0.75);
        const y = standTopY - dropY + thickOffset * 0.65;
        const z = rim.z + rz * (radialOut + leafWave + thickOffset * 0.75);

        positions.push(x, y, z);
        uvs.push(0.08 + u * 0.84, layerSign === 1 ? 0.018 + v * 0.036 : 0.006);
      }
    }

    for (let iu = 0; iu < segsU; iu++) {
      for (let iv = 0; iv < segsV; iv++) {
        const a = baseVertex + iu * cols + iv;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        if (layerSign === 1) {
          indices.push(a, b, c, b, d, c);
        } else {
          indices.push(a, c, b, b, c, d);
        }
      }
    }

    return baseVertex;
  };

  const outerBase = appendLayer(1);
  const innerBase = appendLayer(-1);
  const cols = segsV + 1;

  // Close the outer collar hem edge cleanly between outer & inner leaf layers
  for (let iu = 0; iu < segsU; iu++) {
    const o0 = outerBase + iu * cols + segsV;
    const o1 = outerBase + (iu + 1) * cols + segsV;
    const i0 = innerBase + iu * cols + segsV;
    const i1 = innerBase + (iu + 1) * cols + segsV;
    indices.push(o0, i0, o1, o1, i0, i1);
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
 * Builds physical stitched fabric edge lips for torso hem and sleeve cuffs.
 */
function buildClosedLoopLip(
  samplePoint: (s: number) => THREE.Vector3,
  uvV: number,
  tubeRadius = 0.0055,
  segs = 56
): THREE.BufferGeometry {
  const ringPoints = Array.from({ length: segs }, (_, i) => samplePoint(i / segs));
  const curve = new THREE.CatmullRomCurve3(ringPoints, true);
  const center = new THREE.Vector3();
  ringPoints.forEach((p) => center.add(p));
  center.divideScalar(ringPoints.length);

  const tubeSegs = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const s = i / segs;
    const p = curve.getPointAt(s % 1);
    const tangent = curve.getTangentAt(s % 1);
    const radial = p.clone().sub(center);
    radial.sub(tangent.clone().multiplyScalar(radial.dot(tangent))).normalize();
    const bi = new THREE.Vector3().crossVectors(tangent, radial).normalize();

    for (let j = 0; j <= tubeSegs; j++) {
      const tv = j / tubeSegs;
      const phi = tv * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      // Flattened double-stitched hem/cuff band profile (slimmer radially, wider along fabric edge)
      const flatR = Math.sign(cosP) * Math.pow(Math.abs(cosP), 0.75) * tubeRadius * 0.78;
      const flatB = Math.sign(sinP) * Math.pow(Math.abs(sinP), 0.75) * tubeRadius * 1.45;
      positions.push(
        p.x + radial.x * flatR + bi.x * flatB,
        p.y + radial.y * flatR + bi.y * flatB,
        p.z + radial.z * flatR + bi.z * flatB
      );
      uvs.push(0.25 + (s % 1) * 0.2, uvV);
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
  return addUv2(geo);
}

/**
 * Builds continuous, 100% seamless 3D sewn fabric shoulder stripes running from neck collar
 * across the deltoid shoulder down onto the sleeve cuff with zero UV step or Z-jump.
 */
export function buildShoulderStripeRibbons(
  cut: JerseyCut,
  trim: ShoulderTrim,
  material: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();
  group.name = `shoulder-stripes-${trim}`;
  if (trim !== 'three-stripes' && trim !== 'two-stripes') {
    return group;
  }

  const offsets = trim === 'three-stripes' ? [-0.025, 0, 0.025] : [-0.016, 0.016];
  const halfW = trim === 'three-stripes' ? 0.0072 : 0.0092;

  for (const side of ['left', 'right'] as const) {
    const dir = side === 'right' ? 1 : -1;
    const torsoTheta = side === 'right' ? 0 : Math.PI;

    // Modern Adidas three-stripes stop mid-sleeve (~50% down short sleeve, upper arm on long-sleeve);
    // two-stripes continue to cuff border
    const tEnd = trim === 'three-stripes' ? (cut === 'long-sleeve' ? 0.24 : 0.42) : 0.833;

    // Continuous ridge spline: collar edge -> clavicle/acromion -> deltoid cap -> sleeve ridge
    const ridgeControls: THREE.Vector3[] = [
      sampleTorsoPoint(0.992, torsoTheta, cut),
      sampleTorsoPoint(0.91, torsoTheta, cut),
      sampleTorsoPoint(0.83, torsoTheta, cut),
      sampleSleevePoint(side, cut, 0.06, Math.PI),
      sampleSleevePoint(side, cut, tEnd * 0.45, Math.PI),
      sampleSleevePoint(side, cut, tEnd * 0.74, Math.PI),
      sampleSleevePoint(side, cut, tEnd, Math.PI),
    ];

    const ridgeCurve = new THREE.CatmullRomCurve3(ridgeControls);
    const steps = 42;

    for (const zCenter of offsets) {
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const p = ridgeCurve.getPoint(u);
        const tangent = ridgeCurve.getTangent(u);
        // Outward-upward normal in XY perpendicular to ridge tangent
        const lenXY = Math.hypot(tangent.x, tangent.y) || 1;
        const nx = (-dir * tangent.y) / lenXY;
        const ny = (dir * tangent.x) / lenXY;

        // Subtle Z curvature drop-off so outer stripes hug curved shoulder/sleeve smoothly
        const surfRadius = THREE.MathUtils.lerp(0.165, 0.106, u);
        const dropZ = (zCenter * zCenter) / (2 * surfRadius);
        const lift = 0.003 - dropZ * 0.42;

        const cx = p.x + nx * lift;
        const cy = p.y + ny * lift;
        const cz = p.z + zCenter;

        // Keep winding order consistent on both sides so FrontSide faces strictly outward
        const zA = dir === 1 ? cz - halfW : cz + halfW;
        const zB = dir === 1 ? cz + halfW : cz - halfW;
        positions.push(cx, cy, zA, cx, cy, zB);
        uvs.push(u, 0, u, 1);
      }

      for (let i = 0; i < steps; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const ribbon = new THREE.Mesh(addUv2(geo), material);
      ribbon.castShadow = true;
      ribbon.receiveShadow = true;
      group.add(ribbon);
    }
  }

  return group;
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

  const hemRim = new THREE.Mesh(
    buildClosedLoopLip((s) => sampleTorsoPoint(0, s * Math.PI * 2, cut), 0.692, 0.0055, 64),
    material
  );
  hemRim.name = 'hem_rim';
  hemRim.castShadow = true;

  const leftCuff = new THREE.Mesh(
    buildClosedLoopLip((s) => sampleSleevePoint('left', cut, 1, s * Math.PI * 2), 0.985, 0.0055, 32),
    material
  );
  leftCuff.name = 'cuff_left';

  const rightCuff = new THREE.Mesh(
    buildClosedLoopLip((s) => sampleSleevePoint('right', cut, 1, s * Math.PI * 2), 0.985, 0.0055, 32),
    material
  );
  rightCuff.name = 'cuff_right';

  group.add(torsoMesh, leftSleeve, rightSleeve, collarMesh, hemRim, leftCuff, rightCuff);

  if (innerMaterial) {
    const liningMesh = new THREE.Mesh(buildInnerLiningGeometry(cut), innerMaterial);
    liningMesh.name = 'inner_lining';
    group.add(liningMesh);
  }

  if (cut === 'polo') {
    const poloFlapMesh = new THREE.Mesh(buildPoloCollarFlapGeometry(), material);
    poloFlapMesh.name = 'polo_collar_flap';
    poloFlapMesh.castShadow = true;
    poloFlapMesh.receiveShadow = true;
    group.add(poloFlapMesh);

    const placketGroup = new THREE.Group();
    placketGroup.name = 'polo_placket';

    // Curved placket strip hugging the chest profile from t=0.70 right up to the collar (t=1.0)
    const segs = 14;
    const halfW = 0.019;
    const zOffset = 0.0065;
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

    const btnGeo = new THREE.CylinderGeometry(0.0065, 0.0072, 0.0048, 16);
    btnGeo.rotateX(Math.PI / 2);
    for (const bt of [0.76, 0.865]) {
      const bp = sampleTorsoPoint(bt, Math.PI / 2, cut);
      const btn = new THREE.Mesh(btnGeo, innerMaterial ?? material);
      btn.position.set(0, bp.y, bp.z + zOffset + 0.003);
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
