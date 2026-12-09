import * as THREE from 'three';
import type { JerseyCut } from '@trikot-bee/shared';

export type MannequinStyle = 'none' | 'natural' | 'dark' | 'light';

function mergeGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const mergedPos: number[] = [];
  const mergedIdx: number[] = [];
  let offset = 0;

  for (const g of parts) {
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const idx = g.getIndex();
    for (let i = 0; i < pos.count; i++) {
      mergedPos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        mergedIdx.push(idx.getX(i) + offset);
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        mergedIdx.push(i + offset);
      }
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

function buildInsetTorsoGeometry(): THREE.BufferGeometry {
  const segsR = 40;
  const segsY = 26;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segsY; iy++) {
    const u = iy / segsY;
    const y = THREE.MathUtils.lerp(-0.56, 0.49, u);
    // Stay strictly inside outer jersey shell while supporting broad athletic chest & shoulder silhouette
    const shoulderEase = Math.pow(Math.max(0, (u - 0.68) / 0.32), 1.55);
    const rx =
      (0.312 - 0.022 * Math.sin(u * Math.PI * 0.92) + Math.pow(u, 1.2) * 0.022) *
      THREE.MathUtils.lerp(1, 0.48, shoulderEase);
    const rz =
      (0.162 + 0.022 * Math.sin(u * Math.PI)) * THREE.MathUtils.lerp(1, 0.54, shoulderEase);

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

/**
 * Anatomical human neck with trapezius slope, clavicle ridges, suprasternal notch,
 * and subtle sternocleidomastoid contour tapering cleanly into the skull base.
 */
function buildNeckGeometry(): THREE.BufferGeometry {
  const segsR = 36;
  const segsY = 22;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segsY; iy++) {
    const t = iy / segsY;
    const y = THREE.MathUtils.lerp(0.41, 0.71, t);
    const trapWeight = Math.pow(Math.max(0, 1 - t / 0.44), 1.95);
    const skullTuck = Math.pow(Math.max(0, (t - 0.58) / 0.42), 1.38);
    const rx = THREE.MathUtils.lerp(0.066, 0.194, trapWeight) * THREE.MathUtils.lerp(1, 0.55, skullTuck);
    const rz = THREE.MathUtils.lerp(0.065, 0.104, trapWeight) * THREE.MathUtils.lerp(1, 0.55, skullTuck);
    const cz = THREE.MathUtils.lerp(0.012, 0.022, t);

    for (let ir = 0; ir <= segsR; ir++) {
      const theta = (ir / segsR) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Subtle suprasternal hollow at front throat base + gentle sternocleidomastoid V-muscles
      const throatHollow =
        sinT > 0.5 ? -Math.exp(-Math.pow((t - 0.28) / 0.11, 2)) * Math.pow(sinT, 4) * 0.008 : 0;
      const scmRidge =
        sinT > 0.15
          ? Math.exp(-Math.pow((Math.abs(cosT) - (0.35 + t * 0.25)) / 0.18, 2)) *
            Math.sin(t * Math.PI) *
            0.004
          : 0;
      // Subtle collarbone (clavicle) relief visible inside crew/V/polo necklines
      const clavicleRidge =
        sinT > 0.25 && Math.abs(cosT) > 0.2 && Math.abs(cosT) < 0.85
          ? Math.exp(-Math.pow((t - 0.22) / 0.075, 2)) * 0.006
          : 0;

      const x = cosT * (rx + scmRidge * 0.5);
      const z = cz + sinT * (rz + clavicleRidge + scmRidge) + throatHollow;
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

/**
 * Sculpted anatomical human head with natural cranial proportions, brow ridge,
 * orbital eye sockets, nose bridge/tip, cheekbones, subtle lips, and defined jawline/chin.
 */
function buildSculptedHumanHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.114, 48, 36);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;

  const headCenterY = 0.745;
  const headCenterZ = 0.024;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const len = Math.hypot(x, y, z) || 1;
    const ux = x / len;
    const uy = y / len;
    const uz = z / len;

    // Base human skull proportions: oval width, tall cranium, fuller occiput at back
    const lowerFace = Math.max(0, -uy);
    const jawTaper = 1 - Math.pow(lowerFace, 1.35) * 0.28;
    const templeNarrow = 1 - Math.exp(-Math.pow((uy - 0.25) / 0.35, 2)) * Math.pow(Math.abs(ux), 2) * 0.06;
    const occiputBulge = uz < -0.1 ? Math.exp(-Math.pow((uy - 0.12) / 0.55, 2)) * (-uz) * 0.01 : 0;

    let nx = x * 0.87 * jawTaper * templeNarrow;
    let ny = y * 1.18 + headCenterY;
    let nz = z * 0.99 - occiputBulge + headCenterZ;

    if (uz > 0.2) {
      const frontMask = Math.pow(Math.max(0, (uz - 0.2) / 0.8), 0.75);

      // Brow ridge arch
      const brow =
        Math.exp(-Math.pow((uy - 0.24) / 0.1, 2)) *
        Math.exp(-Math.pow(ux / 0.58, 2)) *
        0.0075;

      // Bilateral eye socket / orbital hollows
      const eyeSocket =
        -Math.exp(-Math.pow((Math.abs(ux) - 0.32) / 0.14, 2)) *
        Math.exp(-Math.pow((uy - 0.11) / 0.11, 2)) *
        0.0095;

      // Sculpted nose bridge & soft tip
      const noseBridge =
        Math.exp(-Math.pow(ux / 0.115, 2)) *
        Math.exp(-Math.pow((uy + 0.02) / 0.21, 2)) *
        0.011;
      const noseTip =
        Math.exp(-Math.pow(ux / 0.12, 2)) *
        Math.exp(-Math.pow((uy + 0.13) / 0.095, 2)) *
        0.0125;
      const noseWings =
        Math.exp(-Math.pow((Math.abs(ux) - 0.13) / 0.075, 2)) *
        Math.exp(-Math.pow((uy + 0.16) / 0.07, 2)) *
        0.0045;

      // Zygomatic cheekbones
      const cheek =
        Math.exp(-Math.pow((Math.abs(ux) - 0.48) / 0.2, 2)) *
        Math.exp(-Math.pow((uy + 0.07) / 0.18, 2)) *
        0.007;

      // Subtle sculpted lips & labiomental groove
      const upperLip =
        Math.exp(-Math.pow(ux / 0.24, 2)) *
        Math.exp(-Math.pow((uy + 0.34) / 0.055, 2)) *
        0.0065;
      const lowerLip =
        Math.exp(-Math.pow(ux / 0.21, 2)) *
        Math.exp(-Math.pow((uy + 0.44) / 0.055, 2)) *
        0.0055;
      const chinGroove =
        -Math.exp(-Math.pow(ux / 0.22, 2)) *
        Math.exp(-Math.pow((uy + 0.54) / 0.06, 2)) *
        0.004;

      // Defined athletic chin
      const chin =
        Math.exp(-Math.pow(ux / 0.26, 2)) *
        Math.exp(-Math.pow((uy + 0.72) / 0.16, 2)) *
        0.014;

      nz +=
        (brow + eyeSocket + noseBridge + noseTip + noseWings + cheek + upperLip + lowerLip + chinGroove + chin) *
        frontMask;
      // Subtle cheek/jawline side definition
      nx += Math.sign(ux) * cheek * 0.45 * frontMask;
      ny -= chin * 0.28 * frontMask;
    }

    pos.setXYZ(i, nx, ny, nz);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Bilateral sculpted anatomical ears attached cleanly at the sides of the head.
 */
function buildEarsGeometry(): THREE.BufferGeometry {
  const buildEar = (dir: -1 | 1) => {
    const ear = new THREE.SphereGeometry(0.022, 16, 14);
    const pos = ear.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // Flatten into vertical auricle with gentle outward helix angle and lobe taper
      const lobeTaper = y < 0 ? 1 + y * 9.5 : 1;
      const ex = x * 0.42 + (z < 0 ? dir * Math.abs(z) * 0.24 : 0);
      const ey = y * 1.48;
      const ez = z * 0.78 * Math.max(0.65, lobeTaper);
      pos.setXYZ(i, ex, ey, ez);
    }
    ear.rotateY(dir * -0.22);
    ear.rotateZ(dir * -0.1);
    ear.translate(dir * 0.097, 0.735, 0.01);
    return ear;
  };

  return mergeGeometries([buildEar(-1), buildEar(1)]);
}

/**
 * Modern short athletic sculpted hair cap following a realistic hairline, temples, and tapered nape.
 */
function buildAthleticHairGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.118, 44, 32);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const idx = geo.getIndex()!;

  const headCenterY = 0.746;
  const headCenterZ = 0.022;

  const keepVertex = new Uint8Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const ux = x / len;
    const uy = y / len;
    const uz = z / len;

    // Realistic hairline threshold: natural forehead line, lower at temples & back nape
    const foreheadCut = 0.34 + Math.pow(Math.abs(ux), 1.6) * 0.04;
    const sideCut = 0.05 + Math.max(0, uz) * 0.24;
    const backCut = -0.36;

    const frontWeight = Math.max(0, uz);
    const backWeight = Math.max(0, -uz);
    const minUy =
      foreheadCut * Math.pow(frontWeight, 1.35) +
      sideCut * (1 - Math.abs(uz)) +
      backCut * Math.pow(backWeight, 1.25);

    // Subtle sculpted volume on crown + slight organic wave texture, tapered neatly at temples/nape
    const crownVolume =
      Math.max(0, uy - 0.15) * 0.011 +
      Math.sin(ux * 11 + uz * 7) * Math.max(0, uy - 0.2) * 0.0018;
    const edgeFeather = THREE.MathUtils.clamp((uy - minUy) / 0.18, 0, 1);
    const shellOffset = THREE.MathUtils.lerp(-0.003, 0.0055 + crownVolume, edgeFeather);

    const occiputBulge = uz < -0.1 ? Math.exp(-Math.pow((uy - 0.12) / 0.55, 2)) * (-uz) * 0.01 : 0;
    const nx = (x * 0.885 + ux * shellOffset) * (1 - Math.max(0, -uy) * 0.16);
    const ny = y * 1.19 + uy * shellOffset + headCenterY;
    const nz = z * 1.0 - occiputBulge + uz * shellOffset + headCenterZ;

    pos.setXYZ(i, nx, ny, nz);
    keepVertex[i] = uy >= minUy - 0.04 ? 1 : 0;
  }

  const filteredIndices: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    const b = idx.getX(i + 1);
    const c = idx.getX(i + 2);
    if (keepVertex[a] && keepVertex[b] && keepVertex[c]) {
      filteredIndices.push(a, b, c);
    }
  }

  const hairGeo = new THREE.BufferGeometry();
  hairGeo.setAttribute('position', pos.clone());
  hairGeo.setIndex(filteredIndices);
  hairGeo.computeVertexNormals();
  geo.dispose();
  return hairGeo;
}

/**
 * Builds an anatomical human arm (deltoid, bicep/tricep, elbow, muscular forearm, tapered wrist)
 * seamlessly transitioning into a sculpted human hand with palm, relaxed fingers, and thumb.
 */
function buildAthleticArmGeometry(side: 'left' | 'right', isLongSleeve: boolean): THREE.BufferGeometry {
  const dir = side === 'right' ? 1 : -1;
  const curve = new THREE.CatmullRomCurve3(
    isLongSleeve
      ? [
          new THREE.Vector3(dir * 0.304, 0.352, 0.008),
          new THREE.Vector3(dir * 0.495, 0.135, 0.016),
          new THREE.Vector3(dir * 0.578, -0.125, 0.032),
          new THREE.Vector3(dir * 0.588, -0.495, 0.05),
        ]
      : [
          new THREE.Vector3(dir * 0.304, 0.352, 0.008),
          new THREE.Vector3(dir * 0.445, 0.245, 0.008),
          new THREE.Vector3(dir * 0.522, 0.055, 0.014),
          new THREE.Vector3(dir * 0.528, -0.205, 0.034),
          new THREE.Vector3(dir * 0.492, -0.45, 0.058),
        ]
  );

  const lengthSegs = 32;
  const radialSegs = 20;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let il = 0; il <= lengthSegs; il++) {
    const t = il / lengthSegs;
    const center = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const up = new THREE.Vector3(-dir * tangent.y, dir * tangent.x, 0).normalize();
    const bi = new THREE.Vector3().crossVectors(tangent, up).normalize();

    // Anatomical arm muscle contour: deltoid -> bicep/tricep -> elbow -> forearm -> tapered wrist -> sculpted palm/fingers
    let rx: number;
    let rz: number;
    if (t < 0.82) {
      const armT = t / 0.82;
      const baseR = THREE.MathUtils.lerp(0.082, isLongSleeve ? 0.043 : 0.042, Math.pow(armT, 0.88));
      const bicep = Math.exp(-Math.pow((armT - 0.32) / 0.18, 2)) * 0.009;
      const elbow = -Math.exp(-Math.pow((armT - 0.56) / 0.08, 2)) * 0.004;
      const forearm = Math.exp(-Math.pow((armT - 0.69) / 0.13, 2)) * 0.0065;
      rx = baseR + bicep * 0.7 + elbow + forearm * 0.85;
      rz = baseR + bicep * 1.15 + elbow + forearm * 0.95;
    } else {
      // Sculpted human hand (palm flare across knuckles -> slender tapering closed fingers)
      const handT = (t - 0.82) / 0.18;
      const palmWidth = Math.sin(Math.min(1, handT * 1.35) * Math.PI * 0.85);
      const fingerTaper = handT > 0.48 ? Math.pow((handT - 0.48) / 0.52, 1.35) : 0;
      // Hand blade lies roughly parallel to thigh (thin in lateral `up` axis, wider front-to-back `bi`)
      rx = THREE.MathUtils.lerp(0.032, 0.017, Math.pow(handT, 0.7)) * (1 - fingerTaper * 0.52);
      rz = (0.041 + palmWidth * 0.014) * (1 - fingerTaper * 0.46);
    }

    for (let ir = 0; ir <= radialSegs; ir++) {
      const phi = (ir / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      positions.push(
        center.x + up.x * cosP * rx + bi.x * sinP * rz,
        center.y + up.y * cosP * rx + bi.y * sinP * rz,
        center.z + up.z * cosP * rx + bi.z * sinP * rz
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

  // Smooth fingertip cap
  const tipCenter = curve.getPoint(1);
  const tipTangent = curve.getTangent(1).normalize();
  const capUp = new THREE.Vector3(-dir * tipTangent.y, dir * tipTangent.x, 0).normalize();
  const capBi = new THREE.Vector3().crossVectors(tipTangent, capUp).normalize();
  const capRx = 0.009;
  const capRz = 0.025;
  const capRings = 4;

  for (let cStep = 1; cStep <= capRings; cStep++) {
    const angle = (cStep / capRings) * (Math.PI * 0.49);
    const scale = Math.cos(angle);
    const forward = 0.022 * Math.sin(angle);
    const ringCenter = tipCenter.clone().addScaledVector(tipTangent, forward);

    const prevRingStart = (lengthSegs + cStep - 1) * (radialSegs + 1);
    const currRingStart = (lengthSegs + cStep) * (radialSegs + 1);

    for (let ir = 0; ir <= radialSegs; ir++) {
      const phi = (ir / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      positions.push(
        ringCenter.x + capUp.x * cosP * capRx * scale + capBi.x * sinP * capRz * scale,
        ringCenter.y + capUp.y * cosP * capRx * scale + capBi.y * sinP * capRz * scale,
        ringCenter.z + capUp.z * cosP * capRx * scale + capBi.z * sinP * capRz * scale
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

  const armGeo = new THREE.BufferGeometry();
  armGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  armGeo.setIndex(indices);

  // Add sculpted thumb angled forward-inward on anterior edge of palm
  const wristPt = curve.getPoint(0.86);
  const palmDir = curve.getTangent(0.9).normalize();
  const thumbGeo = new THREE.CapsuleGeometry(0.011, 0.036, 6, 12);
  thumbGeo.rotateX(0.45);
  thumbGeo.rotateZ(dir * 0.25);
  thumbGeo.translate(
    wristPt.x - dir * 0.012 + palmDir.x * 0.032,
    wristPt.y + palmDir.y * 0.036,
    wristPt.z + 0.036
  );

  return mergeGeometries([armGeo, thumbGeo]);
}

/**
 * Contoured athletic football shorts tucked cleanly inside the jersey hem Z-depth.
 */
function buildShortsPelvisGeometry(): THREE.BufferGeometry {
  // Pelvis/waistband strictly inside jersey hem Z-depth so shorts never poke through
  const waistGeo = new THREE.CylinderGeometry(0.298, 0.326, 0.2, 40, 6);
  waistGeo.scale(1, 1, 0.5);
  waistGeo.translate(0, -0.665, 0.004);

  const buildShortLeg = (dir: -1 | 1) => {
    const leg = new THREE.CylinderGeometry(0.146, 0.132, 0.3, 32, 8);
    leg.scale(1, 1, 0.92);
    leg.translate(dir * 0.156, -0.825, 0.004);
    return leg;
  };

  return mergeGeometries([waistGeo, buildShortLeg(-1), buildShortLeg(1)]);
}

/**
 * Sculpted anatomical human thighs emerging cleanly beneath the athletic shorts hem.
 */
function buildThighsGeometry(): THREE.BufferGeometry {
  const buildThigh = (dir: -1 | 1) => {
    const segsR = 28;
    const segsY = 14;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let iy = 0; iy <= segsY; iy++) {
      const t = iy / segsY; // 0 = upper thigh inside shorts, 1 = lower thigh/upper knee
      const y = THREE.MathUtils.lerp(-0.84, -1.07, t);
      const quadFullness = Math.sin(t * Math.PI * 0.85) * 0.008;
      const rx = THREE.MathUtils.lerp(0.118, 0.088, Math.pow(t, 0.85)) + quadFullness * 0.6;
      const rz = THREE.MathUtils.lerp(0.114, 0.086, Math.pow(t, 0.85)) + quadFullness;
      const cx = dir * THREE.MathUtils.lerp(0.156, 0.162, t);
      const cz = 0.005 + quadFullness * 0.4;

      for (let ir = 0; ir <= segsR; ir++) {
        const theta = (ir / segsR) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        positions.push(cx + cosT * rx, y, cz + sinT * rz);
      }
    }

    for (let iy = 0; iy < segsY; iy++) {
      for (let ir = 0; ir < segsR; ir++) {
        const a = iy * (segsR + 1) + ir;
        const b = a + 1;
        const c = a + (segsR + 1);
        const d = c + 1;
        // Outward-facing CCW winding for decreasing y and increasing theta
        indices.push(a, b, c, b, d, c);
      }
    }

    // Smooth bottom taper cap at lower thigh cut
    const bottomCenterIdx = positions.length / 3;
    positions.push(dir * 0.162, -1.078, 0.005);
    const lastRingStart = segsY * (segsR + 1);
    for (let ir = 0; ir < segsR; ir++) {
      indices.push(lastRingStart + ir, lastRingStart + ir + 1, bottomCenterIdx);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    return g;
  };

  return mergeGeometries([buildThigh(-1), buildThigh(1)]);
}

/**
 * Builds a realistic human-proportioned athletic sports mannequin beneath the 3D jersey.
 */
export function buildMannequinGroup(
  cut: JerseyCut,
  style: Exclude<MannequinStyle, 'none'>
): THREE.Group {
  const group = new THREE.Group();
  group.name = `mannequin-${style}`;

  const palette =
    style === 'natural'
      ? {
          skin: '#D9A686',
          skinRoughness: 0.62,
          skinMetalness: 0.02,
          hair: '#2B211B',
          hairRoughness: 0.78,
          shorts: '#181A20',
        }
      : style === 'dark'
        ? {
            skin: '#25272E',
            skinRoughness: 0.68,
            skinMetalness: 0.06,
            hair: '#14161B',
            hairRoughness: 0.76,
            shorts: '#111216',
          }
        : {
            skin: '#E4E5EA',
            skinRoughness: 0.68,
            skinMetalness: 0.05,
            hair: '#C7C9D1',
            hairRoughness: 0.74,
            shorts: '#3F414A',
          };

  const skinMat = new THREE.MeshStandardMaterial({
    color: palette.skin,
    roughness: palette.skinRoughness,
    metalness: palette.skinMetalness,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: palette.hair,
    roughness: palette.hairRoughness,
    metalness: 0.04,
  });

  const shortsMat = new THREE.MeshStandardMaterial({
    color: palette.shorts,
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
  addPart('mannequin_head', buildSculptedHumanHeadGeometry(), skinMat);
  addPart('mannequin_ears', buildEarsGeometry(), skinMat);
  addPart('mannequin_hair', buildAthleticHairGeometry(), hairMat);
  addPart('mannequin_arm_left', buildAthleticArmGeometry('left', isLong), skinMat);
  addPart('mannequin_arm_right', buildAthleticArmGeometry('right', isLong), skinMat);
  addPart('mannequin_hips', buildShortsPelvisGeometry(), shortsMat);
  addPart('mannequin_legs', buildThighsGeometry(), skinMat);

  return group;
}
