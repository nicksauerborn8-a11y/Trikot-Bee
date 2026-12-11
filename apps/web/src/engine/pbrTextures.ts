import * as THREE from 'three';

export interface ProceduralPbrMaps {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates seamless procedural PBR maps for authentic athletic polyester jersey fabric:
 * - Normal map: finite-difference tangent normals from interlaced micro-piqué knit + subtle diagonal weave + organic soft fabric micro-folds
 * - Roughness map: calibrated matte athletic polyester with fiber-level sheen variation
 * - AO map: subtle micro-pore and crease ambient occlusion
 */
export function createFabricPbrMaps(size = 512): ProceduralPbrMaps {
  const height = new Float32Array(size * size);

  // Build tileable height field (interlaced athletic piqué knit + micro-pores + gentle warp/weft grain)
  const knitFreq = 32; // integer frequency guarantees 100% seamless tiling
  const twoPi = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = (y / size) * twoPi;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * twoPi;
      const cellX = u * knitFreq;
      const cellY = v * knitFreq;

      // Interlaced athletic jersey micro-piqué / honeycomb knit
      const stitchA = Math.sin(cellX) * Math.cos(cellY);
      const stitchB = Math.sin(cellX + Math.PI * 0.5) * Math.sin(cellY * 0.5);
      // Breathable micro-pore dimples staggered in honeycomb rows
      const porePhase = Math.cos(cellX * 0.5 + (Math.floor((y / size) * knitFreq) % 2) * Math.PI);
      const pore = Math.max(0, porePhase * Math.cos(cellY * 0.5));
      const microPore = -Math.pow(pore, 3) * 0.35;

      // Subtle organic cloth tension micro-ripples (low frequency, strictly tileable)
      const drape =
        Math.sin(u * 3 + Math.sin(v * 2) * 0.45) * 0.22 +
        Math.cos(u * 5 - v * 2) * 0.09 +
        Math.sin(v * 3 + Math.cos(u * 2) * 0.35) * 0.1;

      height[y * size + x] = stitchA * 0.32 + stitchB * 0.18 + microPore + drape;
    }
  }

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const nData = nImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const rData = rImg.data;

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aCtx = aoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);
  const aData = aImg.data;

  const normalStrength = 1.85;

  for (let y = 0; y < size; y++) {
    const yPrev = (y - 1 + size) % size;
    const yNext = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xPrev = (x - 1 + size) % size;
      const xNext = (x + 1) % size;
      const i = y * size + x;
      const idx = i * 4;

      const h = height[i]!;
      const dX = (height[y * size + xNext]! - height[y * size + xPrev]!) * normalStrength;
      const dY = (height[yNext * size + x]! - height[yPrev * size + x]!) * normalStrength;

      const invLen = 1 / Math.hypot(-dX, -dY, 1);
      const nx = (-dX * invLen) * 0.5 + 0.5;
      const ny = (-dY * invLen) * 0.5 + 0.5;
      const nz = invLen * 0.5 + 0.5;

      nData[idx] = Math.max(0, Math.min(255, Math.round(nx * 255)));
      nData[idx + 1] = Math.max(0, Math.min(255, Math.round(ny * 255)));
      nData[idx + 2] = Math.max(0, Math.min(255, Math.round(nz * 255)));
      nData[idx + 3] = 255;

      // Roughness: yarn crowns slightly smoother (0.76), pores/creases rougher (0.95)
      const roughVal = Math.round(218 - h * 26);
      const rClamped = Math.max(175, Math.min(248, roughVal));
      rData[idx] = rClamped;
      rData[idx + 1] = rClamped;
      rData[idx + 2] = rClamped;
      rData[idx + 3] = 255;

      // Ambient occlusion: crisp subtle darkening inside knit pores and micro-folds
      const aoVal = Math.round(236 + h * 24);
      const aClamped = Math.max(188, Math.min(255, aoVal));
      aData[idx] = aClamped;
      aData[idx + 1] = aClamped;
      aData[idx + 2] = aClamped;
      aData[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);

  const configureMap = (canvas: HTMLCanvasElement, repeat: number) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
  };

  const normalMap = configureMap(normalCanvas, 8);
  const roughnessMap = configureMap(roughCanvas, 8);
  const aoMap = configureMap(aoCanvas, 6);

  return {
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}
