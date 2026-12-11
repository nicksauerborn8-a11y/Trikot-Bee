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
  const segsR = 44;
  const segsY = 28;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segsY; iy++) {
    const u = iy / segsY;
    const y = THREE.MathUtils.lerp(-0.56, 0.49, u);
    // Stay strictly inside outer jersey shell while supporting broad athletic chest & shoulder silhouette
    const shoulderEase = Math.pow(Math.max(0, (u - 0.68) / 0.32), 1.55);
    const rx =
      (0.296 - 0.022 * Math.sin(u * Math.PI * 0.92) + Math.pow(u, 1.2) * 0.02) *
      THREE.MathUtils.lerp(1, 0.48, shoulderEase);
    const rz =
      (0.148 + 0.018 * Math.sin(u * Math.PI)) * THREE.MathUtils.lerp(1, 0.54, shoulderEase);

    for (let ir = 0; ir <= segsR; ir++) {
      const theta = (ir / segsR) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const chestShape = sinT > 0 ? Math.pow(sinT, 1.5) * Math.sin(u * Math.PI) * 0.013 : 0;
      // Mirror subtle lumbar curve so back torso never clips jersey lumbar contour
      const backLumbar = sinT < 0 ? Math.pow(-sinT, 1.5) * Math.exp(-Math.pow((u - 0.36) / 0.2, 2)) * 0.012 : 0;
      const x = Math.sign(cosT) * Math.pow(Math.abs(cosT), 0.9) * rx;
      const z = Math.sign(sinT) * Math.pow(Math.abs(sinT), 0.92) * rz + chestShape + backLumbar + u * 0.008;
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
 * Adam's apple prominence, and defined sternocleidomastoid V-muscles tapering cleanly into the skull base.
 */
function buildNeckGeometry(): THREE.BufferGeometry {
  const segsR = 44;
  const segsY = 28;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segsY; iy++) {
    const t = iy / segsY;
    const y = THREE.MathUtils.lerp(0.41, 0.745, t);
    // Muscular trapezius flare at base -> strong athletic mid-neck (~74% of head width) -> clean skull tuck
    const trapWeight = Math.pow(Math.max(0, 1 - t / 0.42), 1.85);
    const skullTuck = Math.pow(Math.max(0, (t - 0.68) / 0.32), 1.35);
    const rx = THREE.MathUtils.lerp(0.086, 0.188, trapWeight) * THREE.MathUtils.lerp(1, 0.68, skullTuck);
    const rz = THREE.MathUtils.lerp(0.082, 0.112, trapWeight) * THREE.MathUtils.lerp(1, 0.68, skullTuck);
    // Slight posterior tuck under the jaw at the top so neck never protrudes beneath chin
    const cz = THREE.MathUtils.lerp(0.012, 0.018, t) - skullTuck * 0.014;

    for (let ir = 0; ir <= segsR; ir++) {
      const theta = (ir / segsR) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Suprasternal notch (jugular hollow) at throat base + subtle Adam's apple higher up
      const throatHollow =
        sinT > 0.45 ? -Math.exp(-Math.pow((t - 0.24) / 0.095, 2)) * Math.pow(sinT, 4) * 0.0085 : 0;
      const larynx =
        sinT > 0.7 ? Math.exp(-Math.pow((t - 0.56) / 0.08, 2)) * Math.pow(sinT, 8) * 0.0038 : 0;
      // Sternocleidomastoid V-muscles descending from mastoid behind ears to sternum
      const scmTargetX = 0.22 + t * 0.4;
      const scmRidge =
        sinT > 0.1
          ? Math.exp(-Math.pow((Math.abs(cosT) - scmTargetX) / 0.16, 2)) *
            Math.sin(t * Math.PI * 0.9) *
            0.0042
          : 0;
      // Prominent collarbone (clavicle) relief visible inside crew/V/polo necklines
      const clavicleRidge =
        sinT > 0.2 && Math.abs(cosT) > 0.18 && Math.abs(cosT) < 0.88
          ? Math.exp(-Math.pow((t - 0.18) / 0.065, 2)) * 0.0068
          : 0;
      // Posterior nape tendon groove
      const napeGroove =
        sinT < -0.65 ? -Math.exp(-Math.pow(cosT / 0.22, 2)) * Math.sin(t * Math.PI) * 0.0032 : 0;

      const x = cosT * (rx + scmRidge * 0.45);
      const z = cz + sinT * (rz + clavicleRidge + scmRidge * 0.8) + throatHollow + larynx - napeGroove;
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
 * Sculpted anatomical human head with natural athletic proportions, clean brow arch, gentle eyelid planes,
 * refined nose bridge, balanced lips, cheekbones, strong jawline, and natural rounded chin.
 */
function buildSculptedHumanHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.136, 64, 48);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;

  const headCenterY = 0.788;
  const headCenterZ = 0.024;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const len = Math.hypot(x, y, z) || 1;
    const ux = x / len;
    const uy = y / len;
    const uz = z / len;

    // Balanced cranial vault, subtle temple narrowing, athletic strong jaw (never pinched/pointy)
    const lowerFace = Math.max(0, -uy);
    const jawTaper = 1 - Math.pow(lowerFace, 1.48) * 0.22;
    const templeNarrow = 1 - Math.exp(-Math.pow((uy - 0.25) / 0.34, 2)) * Math.pow(Math.abs(ux), 2) * 0.065;
    const occiputBulge = uz < -0.1 ? Math.exp(-Math.pow((uy - 0.14) / 0.52, 2)) * (-uz) * 0.014 : 0;
    // Defined masculine/athletic mandibular angle below ears
    const jawAngle =
      Math.exp(-Math.pow((Math.abs(ux) - 0.68) / 0.18, 2)) *
      Math.exp(-Math.pow((uy + 0.44) / 0.18, 2)) *
      Math.exp(-Math.pow((uz - 0.16) / 0.38, 2)) *
      0.0085;

    let nx = x * 0.875 * jawTaper * templeNarrow + Math.sign(ux) * jawAngle;
    let ny = y * 1.19 + headCenterY;
    let nz = z * 0.995 - occiputBulge + headCenterZ;

    if (uz > 0.18) {
      const frontMask = Math.pow(Math.max(0, (uz - 0.18) / 0.82), 0.75);

      // Supraorbital brow arch + glabella plane
      const brow =
        Math.exp(-Math.pow((uy - 0.23) / 0.09, 2)) *
        Math.exp(-Math.pow(ux / 0.58, 2)) *
        (0.0082 - 0.0014 * Math.exp(-Math.pow(ux / 0.12, 2)));

      // Softly recessed orbital eye sockets (refined fashion mannequin look, never harsh dark pits)
      const eyeSocket =
        -Math.exp(-Math.pow((Math.abs(ux) - 0.3) / 0.14, 2)) *
        Math.exp(-Math.pow((uy - 0.11) / 0.1, 2)) *
        0.0082;
      const upperLid =
        Math.exp(-Math.pow((Math.abs(ux) - 0.3) / 0.095, 2)) *
        Math.exp(-Math.pow((uy - 0.12) / 0.034, 2)) *
        0.0032;
      const lowerLid =
        Math.exp(-Math.pow((Math.abs(ux) - 0.3) / 0.09, 2)) *
        Math.exp(-Math.pow((uy - 0.068) / 0.026, 2)) *
        0.0018;

      // Refined straight nose bridge, nasal tip, alae (wings) & subtle underside shadow
      const noseBridge =
        Math.exp(-Math.pow(ux / 0.1, 2)) *
        Math.exp(-Math.pow((uy + 0.015) / 0.21, 2)) *
        0.0135;
      const noseTip =
        Math.exp(-Math.pow(ux / 0.11, 2)) *
        Math.exp(-Math.pow((uy + 0.135) / 0.085, 2)) *
        0.015;
      const noseWings =
        Math.exp(-Math.pow((Math.abs(ux) - 0.13) / 0.065, 2)) *
        Math.exp(-Math.pow((uy + 0.165) / 0.06, 2)) *
        0.0052;
      const nostrilRecess =
        -Math.exp(-Math.pow((Math.abs(ux) - 0.075) / 0.034, 2)) *
        Math.exp(-Math.pow((uy + 0.205) / 0.028, 2)) *
        0.0036;

      // Natural zygomatic cheekbones & subtle soft cheek plane
      const cheek =
        Math.exp(-Math.pow((Math.abs(ux) - 0.48) / 0.2, 2)) *
        Math.exp(-Math.pow((uy + 0.05) / 0.16, 2)) *
        0.0072;
      const buccalHollow =
        -Math.exp(-Math.pow((Math.abs(ux) - 0.44) / 0.16, 2)) *
        Math.exp(-Math.pow((uy + 0.3) / 0.14, 2)) *
        0.0022;

      // Subtle sculpted lips & chin groove
      const philtrum =
        -Math.exp(-Math.pow(ux / 0.044, 2)) *
        Math.exp(-Math.pow((uy + 0.265) / 0.045, 2)) *
        0.0016;
      const upperLip =
        Math.exp(-Math.pow(ux / 0.22, 2)) *
        Math.exp(-Math.pow((uy + 0.34) / 0.046, 2)) *
        (0.0068 - 0.0012 * Math.exp(-Math.pow(ux / 0.048, 2)));
      const lipPart =
        -Math.exp(-Math.pow(ux / 0.21, 2)) *
        Math.exp(-Math.pow((uy + 0.39) / 0.02, 2)) *
        0.0028;
      const lowerLip =
        Math.exp(-Math.pow(ux / 0.195, 2)) *
        Math.exp(-Math.pow((uy + 0.435) / 0.048, 2)) *
        0.0064;
      const chinGroove =
        -Math.exp(-Math.pow(ux / 0.22, 2)) *
        Math.exp(-Math.pow((uy + 0.535) / 0.058, 2)) *
        0.0036;

      // Balanced athletic chin
      const chin =
        Math.exp(-Math.pow(ux / 0.29, 2)) *
        Math.exp(-Math.pow((uy + 0.71) / 0.16, 2)) *
        0.0145;

      nz +=
        (brow +
          eyeSocket +
          upperLid +
          lowerLid +
          noseBridge +
          noseTip +
          noseWings +
          nostrilRecess +
          cheek +
          buccalHollow +
          philtrum +
          upperLip +
          lipPart +
          lowerLip +
          chinGroove +
          chin) *
        frontMask;
      nx += Math.sign(ux) * (cheek * 0.42 + buccalHollow * 0.25) * frontMask;
      ny -= chin * 0.2 * frontMask;
    }

    pos.setXYZ(i, nx, ny, nz);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Bilateral sculpted anatomical ears with outer helix rim, inner concha recess, and tapered earlobes.
 */
function buildEarsGeometry(): THREE.BufferGeometry {
  const buildEar = (dir: -1 | 1) => {
    const ear = new THREE.SphereGeometry(0.025, 22, 18);
    const pos = ear.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const rNorm = Math.hypot(y / 0.025, z / 0.025);
      // Concha depression on outer lateral face + raised helix rim around edge
      const isOuterFace = dir * x > 0;
      const concha = isOuterFace ? -Math.exp(-Math.pow(rNorm / 0.55, 2)) * 0.0046 * dir : 0;
      const helix = isOuterFace ? Math.exp(-Math.pow((rNorm - 0.85) / 0.18, 2)) * 0.003 * dir : 0;
      const lobeTaper = y < 0 ? 1 + y * 8.2 : 1;
      const ex = x * 0.4 + (z < 0 ? dir * Math.abs(z) * 0.26 : 0) + concha + helix;
      const ey = y * 1.48;
      const ez = z * 0.78 * Math.max(0.64, lobeTaper);
      pos.setXYZ(i, ex, ey, ez);
    }
    ear.rotateY(dir * -0.24);
    ear.rotateZ(dir * -0.09);
    ear.translate(dir * 0.117, 0.778, 0.01);
    return ear;
  };

  return mergeGeometries([buildEar(-1), buildEar(1)]);
}

/**
 * Modern sculpted athletic short-crop hair cap with natural curved hairline (no flat bowl-cut bangs),
 * clean side-fade taper above the ears, and subtle bilateral eyebrows framing the supraorbital ridge.
 */
function buildAthleticHairGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.14, 52, 36);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const idx = geo.getIndex()!;

  const headCenterY = 0.79;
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

    // Natural athletic hairline: higher gently arched forehead + slight temple corners + clean nape fade
    const foreheadCut = 0.42 + Math.pow(Math.abs(ux), 1.35) * 0.11;
    const sideCut = 0.08 + Math.max(0, uz) * 0.3;
    const backCut = -0.34;

    const frontWeight = Math.max(0, uz);
    const backWeight = Math.max(0, -uz);
    const minUy =
      foreheadCut * Math.pow(frontWeight, 1.3) +
      sideCut * (1 - Math.abs(uz)) +
      backCut * Math.pow(backWeight, 1.25);

    // Swept athletic crop volume + soft directional texture + close taper along temples & nape
    const crownMask = Math.max(0, uy - 0.22);
    const frontQuiff = Math.max(0, uz) * Math.exp(-Math.pow((uy - 0.62) / 0.26, 2)) * 0.011;
    const strandTexture =
      (Math.sin(ux * 22 + uz * 9) * 0.0018 + Math.cos(ux * 36 - uz * 14) * 0.001) * crownMask;
    const crownVolume = crownMask * 0.013 + frontQuiff + strandTexture;
    const edgeFeather = THREE.MathUtils.clamp((uy - minUy) / 0.18, 0, 1);
    const shellOffset = THREE.MathUtils.lerp(-0.0035, 0.0045 + crownVolume, edgeFeather);

    const occiputBulge = uz < -0.1 ? Math.exp(-Math.pow((uy - 0.14) / 0.52, 2)) * (-uz) * 0.014 : 0;
    const nx = (x * 0.885 + ux * shellOffset) * (1 - Math.max(0, -uy) * 0.14);
    const ny = y * 1.198 + uy * shellOffset + headCenterY;
    const nz = z * 1.005 - occiputBulge + uz * shellOffset + headCenterZ;

    pos.setXYZ(i, nx, ny, nz);
    keepVertex[i] = uy >= minUy - 0.03 ? 1 : 0;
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

  const hairCap = new THREE.BufferGeometry();
  hairCap.setAttribute('position', pos.clone());
  hairCap.setIndex(filteredIndices);
  geo.dispose();

  // Subtle sculpted athletic eyebrows hugging the supraorbital brow arch
  const buildEyebrow = (dir: -1 | 1) => {
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dir * 0.013, 0.824, 0.155),
      new THREE.Vector3(dir * 0.032, 0.829, 0.151),
      new THREE.Vector3(dir * 0.052, 0.826, 0.139),
      new THREE.Vector3(dir * 0.066, 0.82, 0.125),
    ]);
    const tube = new THREE.TubeGeometry(browCurve, 10, 0.0036, 6, false);
    const bPos = tube.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < bPos.count; i++) {
      bPos.setZ(i, bPos.getZ(i) - 0.0014);
    }
    return tube;
  };

  return mergeGeometries([hairCap, buildEyebrow(-1), buildEyebrow(1)]);
}

/**
 * Builds an anatomical human arm (deltoid, bicep/tricep, elbow crease, muscular forearm, tapered wrist)
 * seamlessly transitioning into a sculpted 5-finger human hand (palm, 4 relaxed articulated fingers, thumb).
 */
function buildAthleticArmGeometry(side: 'left' | 'right', isLongSleeve: boolean): THREE.BufferGeometry {
  const dir = side === 'right' ? 1 : -1;
  const curve = new THREE.CatmullRomCurve3(
    isLongSleeve
      ? [
          new THREE.Vector3(dir * 0.296, 0.348, 0.008),
          new THREE.Vector3(dir * 0.478, 0.13, 0.016),
          new THREE.Vector3(dir * 0.556, -0.14, 0.032),
          new THREE.Vector3(dir * 0.562, -0.515, 0.05),
        ]
      : [
          new THREE.Vector3(dir * 0.296, 0.348, 0.008),
          new THREE.Vector3(dir * 0.422, 0.232, 0.008),
          new THREE.Vector3(dir * 0.486, 0.035, 0.016),
          new THREE.Vector3(dir * 0.486, -0.225, 0.036),
          new THREE.Vector3(dir * 0.452, -0.485, 0.058),
        ]
  );

  const lengthSegs = 36;
  const radialSegs = 22;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let il = 0; il <= lengthSegs; il++) {
    const t = il / lengthSegs;
    const center = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const up = new THREE.Vector3(-dir * tangent.y, dir * tangent.x, 0).normalize();
    const bi = new THREE.Vector3().crossVectors(tangent, up).normalize();

    // Anatomical arm muscle contour -> tapered wrist -> sculpted metacarpal palm (ends at knuckles t=1)
    let rx: number;
    let rz: number;
    if (t < 0.86) {
      const armT = t / 0.86;
      const baseR = THREE.MathUtils.lerp(0.084, isLongSleeve ? 0.043 : 0.043, Math.pow(armT, 0.86));
      const deltoid = Math.exp(-Math.pow((armT - 0.1) / 0.12, 2)) * 0.007;
      const bicep = Math.exp(-Math.pow((armT - 0.33) / 0.17, 2)) * 0.011;
      const elbow = -Math.exp(-Math.pow((armT - 0.56) / 0.075, 2)) * 0.0042;
      const forearm = Math.exp(-Math.pow((armT - 0.69) / 0.13, 2)) * 0.0088;
      const wristPinch = -Math.exp(-Math.pow((armT - 0.96) / 0.07, 2)) * 0.004;
      rx = baseR + deltoid + bicep * 0.72 + elbow + forearm * 0.9 + wristPinch;
      rz = baseR + deltoid * 0.9 + bicep * 1.18 + elbow + forearm * 1.0 + wristPinch * 0.4;
    } else {
      // Sculpted palm expanding cleanly across the metacarpals to the knuckle bridge
      const palmT = (t - 0.86) / 0.14;
      const knuckleFlare = Math.sin(palmT * Math.PI * 0.68);
      rx = THREE.MathUtils.lerp(0.032, 0.0195, Math.pow(palmT, 0.75));
      rz = THREE.MathUtils.lerp(0.039, 0.052, knuckleFlare);
    }

    for (let ir = 0; ir <= radialSegs; ir++) {
      const phi = (ir / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      // Slight anterior bicep/brachioradialis definition + dorsal tricep flatness
      const anteriorSin = sinP * dir;
      const muscleShift = t < 0.86 && anteriorSin > 0 ? Math.sin(t * Math.PI * 1.1) * 0.003 * sinP : 0;
      positions.push(
        center.x + up.x * cosP * rx + bi.x * (sinP * rz + muscleShift),
        center.y + up.y * cosP * rx + bi.y * (sinP * rz + muscleShift),
        center.z + up.z * cosP * rx + bi.z * (sinP * rz + muscleShift)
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

  // Smooth rounded knuckle bridge cap sealing the palm cleanly behind the 4 articulated fingers
  const palmTip = curve.getPoint(1);
  const palmDir = curve.getTangent(1).normalize();
  const palmOut = new THREE.Vector3(-dir * palmDir.y, dir * palmDir.x, 0).normalize();
  const palmBi = new THREE.Vector3().crossVectors(palmDir, palmOut).normalize();
  // Anatomical anterior (+Z) vector for both left (-X) and right (+X) hands
  const palmFwd = palmBi.clone().multiplyScalar(dir);

  const capRings = 3;
  for (let cStep = 1; cStep <= capRings; cStep++) {
    const angle = (cStep / capRings) * (Math.PI * 0.48);
    const scale = Math.cos(angle);
    const forward = 0.01 * Math.sin(angle);
    const ringCenter = palmTip.clone().addScaledVector(palmDir, forward);
    const prevRingStart = (lengthSegs + cStep - 1) * (radialSegs + 1);
    const currRingStart = (lengthSegs + cStep) * (radialSegs + 1);

    for (let ir = 0; ir <= radialSegs; ir++) {
      const phi = (ir / radialSegs) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      positions.push(
        ringCenter.x + palmOut.x * cosP * 0.0185 * scale + palmBi.x * sinP * 0.048 * scale,
        ringCenter.y + palmOut.y * cosP * 0.0185 * scale + palmBi.y * sinP * 0.048 * scale,
        ringCenter.z + palmOut.z * cosP * 0.0185 * scale + palmBi.z * sinP * 0.048 * scale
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

  // Build 4 individual relaxed articulated fingers (index, middle, ring, pinky) curving naturally inward
  const fingerSpecs = [
    { fwdOffset: 0.032, length: 0.068, radius: 0.0086, curl: 0.017, splay: 0.004 }, // Index
    { fwdOffset: 0.011, length: 0.075, radius: 0.0088, curl: 0.021, splay: 0.001 }, // Middle
    { fwdOffset: -0.011, length: 0.07, radius: 0.0083, curl: 0.024, splay: -0.002 }, // Ring
    { fwdOffset: -0.032, length: 0.056, radius: 0.0074, curl: 0.026, splay: -0.006 }, // Pinky
  ];

  const fingerParts: THREE.BufferGeometry[] = [armGeo];
  const inward = palmOut.clone().multiplyScalar(-1); // points toward thigh/palm interior

  for (const f of fingerSpecs) {
    const p0 = palmTip
      .clone()
      .addScaledVector(palmFwd, f.fwdOffset)
      .addScaledVector(palmDir, -0.005);
    const p1 = p0
      .clone()
      .addScaledVector(palmDir, f.length * 0.44)
      .addScaledVector(inward, f.curl * 0.35)
      .addScaledVector(palmFwd, f.splay * 0.5);
    const p2 = p0
      .clone()
      .addScaledVector(palmDir, f.length * 0.78)
      .addScaledVector(inward, f.curl * 0.88)
      .addScaledVector(palmFwd, f.splay);
    const p3 = p0
      .clone()
      .addScaledVector(palmDir, f.length)
      .addScaledVector(inward, f.curl * 1.45)
      .addScaledVector(palmFwd, f.splay * 1.1);

    const fCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
    const fTube = new THREE.TubeGeometry(fCurve, 9, f.radius, 10, false);
    // Taper distal phalanx toward fingertip cleanly
    const fPos = fTube.getAttribute('position') as THREE.BufferAttribute;
    const fRad = 11;
    for (let seg = 0; seg <= 9; seg++) {
      const st = seg / 9;
      const cPt = fCurve.getPoint(st);
      const scale = THREE.MathUtils.lerp(1.04, 0.72, Math.pow(st, 1.25));
      for (let r = 0; r < fRad; r++) {
        const vi = seg * fRad + r;
        fPos.setXYZ(
          vi,
          cPt.x + (fPos.getX(vi) - cPt.x) * scale,
          cPt.y + (fPos.getY(vi) - cPt.y) * scale,
          cPt.z + (fPos.getZ(vi) - cPt.z) * scale
        );
      }
    }
    const tipBall = new THREE.SphereGeometry(f.radius * 0.72, 8, 6);
    tipBall.translate(p3.x, p3.y, p3.z);
    fingerParts.push(fTube, tipBall);
  }

  // Sculpted anatomical opposable thumb curving naturally forward-inward on anterior edge of palm
  const wristPt = curve.getPoint(0.87);
  const thumbCurve = new THREE.CatmullRomCurve3([
    wristPt.clone().addScaledVector(palmFwd, 0.022).addScaledVector(inward, 0.004),
    wristPt.clone().addScaledVector(palmDir, 0.028).addScaledVector(palmFwd, 0.044).addScaledVector(inward, 0.012),
    wristPt.clone().addScaledVector(palmDir, 0.056).addScaledVector(palmFwd, 0.056).addScaledVector(inward, 0.022),
    wristPt.clone().addScaledVector(palmDir, 0.08).addScaledVector(palmFwd, 0.054).addScaledVector(inward, 0.032),
  ]);
  const thumbTube = new THREE.TubeGeometry(thumbCurve, 9, 0.0102, 10, false);
  const thumbTip = new THREE.SphereGeometry(0.0085, 8, 6);
  const thumbEnd = thumbCurve.getPoint(1);
  thumbTip.translate(thumbEnd.x, thumbEnd.y, thumbEnd.z);
  fingerParts.push(thumbTube, thumbTip);

  return mergeGeometries(fingerParts);
}

/**
 * Tailored athletic football shorts with smooth organic hip/glute contour, natural fabric folds,
 * and stitched hem cuffs, tucked cleanly inside the jersey hem Z-depth.
 */
function buildShortsPelvisGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Contoured waist/hip saddle staying strictly inside jersey hem Z-depth (zero poke-through)
  const buildHipSaddle = () => {
    const segsR = 48;
    const segsY = 14;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let iy = 0; iy <= segsY; iy++) {
      const t = iy / segsY; // 0 = tucked waistband (y=-0.565), 1 = lower pelvis/crotch seam (y=-0.77)
      const y = THREE.MathUtils.lerp(-0.565, -0.77, t);
      const rx = THREE.MathUtils.lerp(0.295, 0.33, Math.pow(t, 0.75));
      const rz = THREE.MathUtils.lerp(0.148, 0.168, Math.pow(t, 0.7));

      for (let ir = 0; ir <= segsR; ir++) {
        const theta = (ir / segsR) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        // Subtle anatomical glute fullness on back below jersey hem
        const glute = sinT < 0 ? Math.pow(-sinT, 1.6) * Math.pow(t, 1.4) * 0.016 : 0;
        const fold = Math.sin(theta * 6 + t * 2.4) * t * 0.0022;
        const x = Math.sign(cosT) * Math.pow(Math.abs(cosT), 0.9) * (rx + fold);
        const z = Math.sign(sinT) * Math.pow(Math.abs(sinT), 0.92) * rz - glute + 0.004;
        positions.push(x, y, z);
      }
    }

    for (let iy = 0; iy < segsY; iy++) {
      for (let ir = 0; ir < segsR; ir++) {
        const a = iy * (segsR + 1) + ir;
        const b = a + 1;
        const c = a + (segsR + 1);
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    return g;
  };

  // 2. Contoured draped athletic short legs with subtle fabric pleats and tailored hem lip
  const buildShortLeg = (dir: -1 | 1) => {
    const segsR = 36;
    const segsY = 16;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let iy = 0; iy <= segsY; iy++) {
      const t = iy / segsY; // 0 = hip join (-0.675), 1 = shorts hem (-0.965)
      const y = THREE.MathUtils.lerp(-0.675, -0.965, t);
      const flare = Math.sin(t * Math.PI * 0.7) * 0.005;
      const rx = THREE.MathUtils.lerp(0.15, 0.133, Math.pow(t, 0.85)) + flare;
      const rz = THREE.MathUtils.lerp(0.144, 0.126, Math.pow(t, 0.85)) + flare;
      const cx = dir * THREE.MathUtils.lerp(0.152, 0.16, t);
      const cz = 0.004 - (1 - t) * 0.004;

      for (let ir = 0; ir <= segsR; ir++) {
        const theta = (ir / segsR) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        // Subtle cloth drape ripples & tiny outer-side athletic hem notch
        const clothWave =
          (Math.sin(theta * 5 + t * 3 + dir) * 0.0026 + Math.cos(theta * 3 - t * 2.2) * 0.0018) * t;
        const outerNotch =
          dir * cosT > 0.85 && t > 0.86 ? (t - 0.86) * 0.06 * Math.pow(dir * cosT, 3) : 0;
        positions.push(
          cx + cosT * (rx + clothWave),
          y + outerNotch,
          cz + sinT * (rz + clothWave)
        );
      }
    }

    for (let iy = 0; iy < segsY; iy++) {
      for (let ir = 0; ir < segsR; ir++) {
        const a = iy * (segsR + 1) + ir;
        const b = a + 1;
        const c = a + (segsR + 1);
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    // Subtle dark inner hem lip so shorts look hollow/real fabric rather than solid blocks
    const hemRingStart = segsY * (segsR + 1);
    const innerRingStart = positions.length / 3;
    for (let ir = 0; ir <= segsR; ir++) {
      const idx0 = hemRingStart + ir;
      const cx = dir * 0.16;
      const px = positions[idx0 * 3]!;
      const py = positions[idx0 * 3 + 1]!;
      const pz = positions[idx0 * 3 + 2]!;
      positions.push(
        THREE.MathUtils.lerp(px, cx, 0.12),
        py + 0.015,
        THREE.MathUtils.lerp(pz, 0.004, 0.12)
      );
    }
    for (let ir = 0; ir < segsR; ir++) {
      const a = hemRingStart + ir;
      const b = a + 1;
      const c = innerRingStart + ir;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    return g;
  };

  parts.push(buildHipSaddle(), buildShortLeg(-1), buildShortLeg(1));
  return mergeGeometries(parts);
}

/**
 * Sculpted anatomical human thighs with quadriceps (rectus femoris, vastus lateralis/medialis)
 * and hamstring contours emerging cleanly beneath the athletic shorts hem.
 */
function buildThighsGeometry(): THREE.BufferGeometry {
  const buildThigh = (dir: -1 | 1) => {
    const segsR = 32;
    const segsY = 18;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let iy = 0; iy <= segsY; iy++) {
      const t = iy / segsY; // 0 = upper thigh inside shorts, 1 = lower thigh/upper knee
      const y = THREE.MathUtils.lerp(-0.84, -1.07, t);
      const rx = THREE.MathUtils.lerp(0.118, 0.086, Math.pow(t, 0.85));
      const rz = THREE.MathUtils.lerp(0.114, 0.085, Math.pow(t, 0.85));
      const cx = dir * THREE.MathUtils.lerp(0.156, 0.162, t);
      const cz = 0.005;

      for (let ir = 0; ir <= segsR; ir++) {
        const theta = (ir / segsR) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // Rectus femoris (anterior sweep), vastus lateralis (outer curve), vastus medialis (inner teardrop near knee)
        const rectus = sinT > 0.2 ? Math.pow(sinT, 2.2) * Math.sin(t * Math.PI * 0.88) * 0.01 : 0;
        const vastusLat =
          dir * cosT > 0.25
            ? Math.pow(dir * cosT, 1.8) * Math.exp(-Math.pow((t - 0.42) / 0.32, 2)) * 0.0075
            : 0;
        const vastusMed =
          dir * cosT < -0.15 && sinT > 0
            ? Math.pow(-dir * cosT * sinT, 1.2) * Math.exp(-Math.pow((t - 0.78) / 0.2, 2)) * 0.007
            : 0;
        const hamstring =
          sinT < -0.2 ? Math.pow(-sinT, 1.8) * Math.sin(t * Math.PI * 0.85) * 0.006 : 0;

        positions.push(
          cx + cosT * (rx + vastusLat + vastusMed),
          y,
          cz + sinT * (rz + rectus + hamstring)
        );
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
  style: Exclude<MannequinStyle, 'none'>,
  shortsColor?: string
): THREE.Group {
  const group = new THREE.Group();
  group.name = `mannequin-${style}`;

  const palette =
    style === 'natural'
      ? {
          skin: '#D6A182',
          skinSheen: '#F4C6AA',
          skinRoughness: 0.58,
          skinMetalness: 0.01,
          hair: '#261D17',
          hairRoughness: 0.72,
          shorts: '#17191F',
        }
      : style === 'dark'
        ? {
            skin: '#25272E',
            skinSheen: '#454A59',
            skinRoughness: 0.64,
            skinMetalness: 0.05,
            hair: '#14161B',
            hairRoughness: 0.72,
            shorts: '#101115',
          }
        : {
            skin: '#E4E5EA',
            skinSheen: '#FFFFFF',
            skinRoughness: 0.64,
            skinMetalness: 0.04,
            hair: '#C7C9D1',
            hairRoughness: 0.7,
            shorts: '#3F414A',
          };

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: palette.skin,
    roughness: palette.skinRoughness,
    metalness: palette.skinMetalness,
    sheen: style === 'natural' ? 0.28 : 0.16,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(palette.skinSheen),
    clearcoat: style === 'natural' ? 0.04 : 0.06,
    clearcoatRoughness: 0.75,
  });

  const hairMat = new THREE.MeshPhysicalMaterial({
    color: palette.hair,
    roughness: palette.hairRoughness,
    metalness: 0.04,
    sheen: 0.24,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(style === 'natural' ? '#5C4436' : palette.skinSheen),
  });

  const resolvedShorts = shortsColor ?? palette.shorts;
  const shortsMat = new THREE.MeshPhysicalMaterial({
    color: resolvedShorts,
    roughness: 0.88,
    metalness: 0.01,
    sheen: 0.2,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(resolvedShorts).lerp(new THREE.Color('#FFFFFF'), 0.35),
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
