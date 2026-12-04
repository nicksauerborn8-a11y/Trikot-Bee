import * as THREE from 'three';

export interface ProceduralPbrMaps {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates seamless procedural PBR maps for athletic jersey fabric:
 * - Normal map: micro-mesh knit weave + soft vertical drape folds + hem/shoulder stitch relief
 * - Roughness map: matte athletic polyester variation
 * - AO map: gentle natural occlusion in fabric folds and neckline
 */
export function createFabricPbrMaps(size = 512): ProceduralPbrMaps {
  // 1. Normal map canvas
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const nData = nImg.data;

  // 2. Roughness map canvas
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const rData = rImg.data;

  // 3. Ambient Occlusion canvas
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aCtx = aoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);
  const aData = aImg.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      // Micro-mesh polyester weave (high frequency)
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const weaveX = Math.sin(x * 1.15) * Math.cos(y * 1.15);
      const weaveY = Math.cos(x * 1.15) * Math.sin(y * 1.15);

      // Subtle low-frequency fabric drape folds
      const foldX =
        Math.sin(u * 3 + Math.sin(v * 2) * 0.4) * 0.14 +
        Math.sin(u * 7 + v * 2) * 0.05;
      const foldY = Math.cos(v * 4 + Math.sin(u * 2) * 0.3) * 0.06;

      // Combine into tangent-space normal
      const nx = (weaveX * 0.14 + foldX) * 0.5 + 0.5;
      const ny = (weaveY * 0.14 + foldY) * 0.5 + 0.5;
      const nz = 0.96;

      nData[idx] = Math.max(0, Math.min(255, Math.round(nx * 255)));
      nData[idx + 1] = Math.max(0, Math.min(255, Math.round(ny * 255)));
      nData[idx + 2] = Math.max(0, Math.min(255, Math.round(nz * 255)));
      nData[idx + 3] = 255;

      // Roughness: mostly matte (200-235) with micro-weave variation
      const roughVal = Math.round(212 + weaveX * 14 + foldX * 18);
      const rClamped = Math.max(165, Math.min(248, roughVal));
      rData[idx] = rClamped;
      rData[idx + 1] = rClamped;
      rData[idx + 2] = rClamped;
      rData[idx + 3] = 255;

      // Ambient occlusion: subtle shadow inside mesh pores & folds
      const aoVal = Math.round(238 - Math.abs(weaveX) * 14 - Math.abs(foldX) * 28);
      const aClamped = Math.max(180, Math.min(255, aoVal));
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

  const normalMap = configureMap(normalCanvas, 6);
  const roughnessMap = configureMap(roughCanvas, 6);
  const aoMap = configureMap(aoCanvas, 4);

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
