import * as THREE from 'three';
import {
  DEFAULT_UV_ZONES,
  type DesignConfig,
  type JerseyCut,
  type LogoTintMode,
  type LogoZoneId,
  type UvZones,
} from '@trikot-bee/shared';
import { tintImageElement } from './backgroundRemoval';
import { getManufacturerDataUrl } from './manufacturerLogos';
import { sampleJerseySurfaceAtUv, type JerseySurfacePanel } from './proceduralJersey';

const TORSO_UV_ASPECT = 0.72;
const SLEEVE_UV_ASPECT = 0.94;
const BADGE_CANVAS_SIZE = 512;
const BADGE_NORMAL_SIZE = 256;

interface PreparedBadgeTextures {
  albedoTex: THREE.CanvasTexture;
  normalTex: THREE.CanvasTexture;
  sidewallTex: THREE.CanvasTexture;
  shadowTex: THREE.CanvasTexture;
  imgW: number;
  imgH: number;
}

/**
 * Generates a tangent-space Sobel bevel + embossed micro-relief normal map from a badge's RGBA bitmap.
 * Silhouette edges produce smooth outward-sloping 3D bevel normals while internal graphics catch satin light.
 */
export function generateBadgeNormalData(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 3.4
): Uint8ClampedArray {
  const total = width * height;
  const alpha = new Float32Array(total);
  const blurTmp = new Float32Array(total);
  const bevel = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    alpha[i] = rgba[i * 4 + 3]! / 255;
    bevel[i] = alpha[i]!;
  }

  // 3-pass separable box blur on alpha for smooth, wide 3D bevel slopes around complex silhouettes
  const r = 3;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        let sum = 0;
        let cnt = 0;
        for (let k = -r; k <= r; k++) {
          const sx = x + k;
          if (sx >= 0 && sx < width) {
            sum += bevel[rowOff + sx]!;
            cnt++;
          }
        }
        blurTmp[rowOff + x] = sum / cnt;
      }
    }
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        let sum = 0;
        let cnt = 0;
        for (let k = -r; k <= r; k++) {
          const sy = y + k;
          if (sy >= 0 && sy < height) {
            sum += blurTmp[sy * width + x]!;
            cnt++;
          }
        }
        bevel[rowOff + x] = sum / cnt;
      }
    }
  }

  // Combine silhouette bevel * mask + internal luminance relief + diagonal woven embroidery micro-grain
  const heightField = new Float32Array(total);
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const i = rowOff + x;
      const a = alpha[i]!;
      if (a <= 0.04) {
        heightField[i] = 0;
        continue;
      }
      const idx = i * 4;
      const luma =
        (0.299 * rgba[idx]! + 0.587 * rgba[idx + 1]! + 0.114 * rgba[idx + 2]!) / 255;
      const stitch = Math.sin((x + y) * 1.15) * 0.032;
      heightField[i] = (bevel[i]! * 0.72 + luma * 0.24 + stitch) * a;
    }
  }

  const out = new Uint8ClampedArray(total * 4);
  for (let y = 0; y < height; y++) {
    const yPrev = Math.max(0, y - 1);
    const yNext = Math.min(height - 1, y + 1);
    for (let x = 0; x < width; x++) {
      const xPrev = Math.max(0, x - 1);
      const xNext = Math.min(width - 1, x + 1);
      const i = y * width + x;
      const idx = i * 4;

      if (alpha[i]! <= 0.01 && bevel[i]! <= 0.01) {
        out[idx] = 128;
        out[idx + 1] = 128;
        out[idx + 2] = 255;
        out[idx + 3] = 255;
        continue;
      }

      const dX = (heightField[y * width + xNext]! - heightField[y * width + xPrev]!) * strength;
      const dY = (heightField[yNext * width + x]! - heightField[yPrev * width + x]!) * strength;

      const invLen = 1 / Math.hypot(-dX, -dY, 1);
      const nx = (-dX * invLen) * 0.5 + 0.5;
      const ny = (-dY * invLen) * 0.5 + 0.5;
      const nz = invLen * 0.5 + 0.5;

      out[idx] = Math.max(0, Math.min(255, Math.round(nx * 255)));
      out[idx + 1] = Math.max(0, Math.min(255, Math.round(ny * 255)));
      out[idx + 2] = Math.max(0, Math.min(255, Math.round(nz * 255)));
      out[idx + 3] = 255;
    }
  }

  return out;
}

export interface ConformedBadgeGeometryParams {
  cut: JerseyCut;
  panel: JerseySurfacePanel;
  centerU: number;
  centerV: number;
  widthU: number;
  heightV: number;
  rotationDeg?: number;
  lift: number;
  segs?: number;
}

/**
 * Builds a curved, outward-wound BufferGeometry patch conformed directly onto the underlying
 * 3D jersey mesh surface offset outward by `lift` along exact surface normals.
 */
export function buildConformedBadgeGeometry({
  cut,
  panel,
  centerU,
  centerV,
  widthU,
  heightV,
  rotationDeg = 0,
  lift,
  segs = 10,
}: ConformedBadgeGeometryParams): THREE.BufferGeometry {
  const isSleeve = panel === 'sleeve_left' || panel === 'sleeve_right';
  const aspectX = isSleeve ? SLEEVE_UV_ASPECT : TORSO_UV_ASPECT;
  const rad = (rotationDeg * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Aspect-normalized physical box extents matching uvCanvasManager.ts proportions
  const spanX = widthU / aspectX;
  const spanY = heightV;

  for (let iv = 0; iv <= segs; iv++) {
    const bv = iv / segs;
    const localY = (bv - 0.5) * spanY;
    for (let iu = 0; iu <= segs; iu++) {
      const bu = iu / segs;
      const localX = (bu - 0.5) * spanX;

      const rotX = localX * cosR - localY * sinR;
      const rotY = localX * sinR + localY * cosR;

      const u = centerU + rotX * aspectX;
      const v = centerV + rotY;

      const { position, normal } = sampleJerseySurfaceAtUv(cut, panel, u, v);
      const p = position.addScaledVector(normal, lift);
      positions.push(p.x, p.y, p.z);
      uvs.push(bu, bv);
    }
  }

  const stride = segs + 1;
  for (let iv = 0; iv < segs; iv++) {
    for (let iu = 0; iu < segs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Verified outward FrontSide winding across all 4 UV panels
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function resolveZonePanel(zone: LogoZoneId): JerseySurfacePanel {
  if (zone === 'sleeve_left') return 'sleeve_left';
  if (zone === 'sleeve_right') return 'sleeve_right';
  if (zone === 'neck_back' || zone === 'back_lower') return 'back';
  return 'front';
}

export function disposeBadgeGroupGeometryAndMaterials(group: THREE.Group): void {
  const disposedMats = new Set<THREE.Material>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && !disposedMats.has(m)) {
          disposedMats.add(m);
          m.dispose();
        }
      }
    }
  });
}

/**
 * Renders genuine multi-shell extruded 3D conformed badges, crests, official patches,
 * and manufacturer emblems with tangent-space bevel normal maps and contact shadows.
 */
export class Badge3DManager {
  private readonly imageCache = new Map<string, HTMLImageElement>();
  private readonly tintedCache = new Map<string, HTMLCanvasElement>();
  private readonly texCache = new Map<string, PreparedBadgeTextures>();
  private buildSeq = 0;

  private loadImage(url: string): Promise<HTMLImageElement | null> {
    const cached = this.imageCache.get(url);
    if (cached) return Promise.resolve(cached);

    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.imageCache.set(url, img);
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  private getOrPrepareTextures(
    img: HTMLImageElement,
    url: string,
    tintMode: LogoTintMode,
    tintColor: string,
    tintColors?: readonly string[],
    tintAngle = 90
  ): PreparedBadgeTextures {
    const tintKey =
      tintMode === 'none'
        ? 'none'
        : `${tintMode}|${tintColor}|${(tintColors ?? []).join(',')}|${tintAngle}`;
    const fullKey = `${url}::${tintKey}`;
    const cached = this.texCache.get(fullKey);
    if (cached) return cached;

    const imgW = img.naturalWidth || img.width || 128;
    const imgH = img.naturalHeight || img.height || 128;

    let sourceEl: HTMLImageElement | HTMLCanvasElement = img;
    if (tintMode !== 'none') {
      const tinted = this.tintedCache.get(fullKey);
      if (tinted) {
        sourceEl = tinted;
      } else {
        const res = tintImageElement(
          img,
          tintColor,
          tintMode,
          tintColors,
          tintAngle
        );
        if (this.tintedCache.size > 40) this.tintedCache.clear();
        this.tintedCache.set(fullKey, res);
        sourceEl = res;
      }
    }

    // 1. Padded high-res square albedo canvas so 3D UV edges always stay inside transparent margin
    const pad = 18;
    const innerMax = BADGE_CANVAS_SIZE - pad * 2;
    const fit = Math.min(innerMax / imgW, innerMax / imgH);
    const dw = imgW * fit;
    const dh = imgH * fit;
    const dx = (BADGE_CANVAS_SIZE - dw) / 2;
    const dy = (BADGE_CANVAS_SIZE - dh) / 2;

    const albedoCanvas = document.createElement('canvas');
    albedoCanvas.width = BADGE_CANVAS_SIZE;
    albedoCanvas.height = BADGE_CANVAS_SIZE;
    const aCtx = albedoCanvas.getContext('2d')!;
    aCtx.drawImage(sourceEl, dx, dy, dw, dh);

    // 2. Normal-map canvas (256x256 Sobel bevel + embossed detail relief)
    const nCanvas = document.createElement('canvas');
    nCanvas.width = BADGE_NORMAL_SIZE;
    nCanvas.height = BADGE_NORMAL_SIZE;
    const nCtx = nCanvas.getContext('2d')!;
    nCtx.drawImage(albedoCanvas, 0, 0, BADGE_NORMAL_SIZE, BADGE_NORMAL_SIZE);
    const nSrc = nCtx.getImageData(0, 0, BADGE_NORMAL_SIZE, BADGE_NORMAL_SIZE);
    const normalBytes = generateBadgeNormalData(nSrc.data, BADGE_NORMAL_SIZE, BADGE_NORMAL_SIZE);
    const nImg = nCtx.createImageData(BADGE_NORMAL_SIZE, BADGE_NORMAL_SIZE);
    nImg.data.set(normalBytes);
    nCtx.putImageData(nImg, 0, 0);

    // 3. Darkened sidewall canvas for extruded 3D side rims
    const sideCanvas = document.createElement('canvas');
    sideCanvas.width = BADGE_NORMAL_SIZE;
    sideCanvas.height = BADGE_NORMAL_SIZE;
    const sCtx = sideCanvas.getContext('2d')!;
    sCtx.drawImage(albedoCanvas, 0, 0, BADGE_NORMAL_SIZE, BADGE_NORMAL_SIZE);
    sCtx.globalCompositeOperation = 'source-atop';
    sCtx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    sCtx.fillRect(0, 0, BADGE_NORMAL_SIZE, BADGE_NORMAL_SIZE);

    // 4. Blurred contact shadow canvas
    const shCanvas = document.createElement('canvas');
    shCanvas.width = BADGE_NORMAL_SIZE;
    shCanvas.height = BADGE_NORMAL_SIZE;
    const shCtx = shCanvas.getContext('2d')!;
    shCtx.filter = 'blur(7px)';
    shCtx.drawImage(albedoCanvas, 0, 0, BADGE_NORMAL_SIZE, BADGE_NORMAL_SIZE);
    shCtx.filter = 'none';
    shCtx.globalCompositeOperation = 'source-in';
    shCtx.fillStyle = '#000000';
    shCtx.fillRect(0, 0, BADGE_NORMAL_SIZE, BADGE_NORMAL_SIZE);

    const makeTex = (canvas: HTMLCanvasElement, isColor: boolean, aniso = 4) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.flipY = false;
      tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.anisotropy = aniso;
      tex.needsUpdate = true;
      return tex;
    };

    const entry: PreparedBadgeTextures = {
      albedoTex: makeTex(albedoCanvas, true, 8),
      normalTex: makeTex(nCanvas, false, 8),
      sidewallTex: makeTex(sideCanvas, true, 4),
      shadowTex: makeTex(shCanvas, false, 2),
      imgW,
      imgH,
    };

    if (this.texCache.size > 48) {
      // Clear oldest entries carefully? Let dispose handle long-lived sessions; threshold keeps bounded RAM
      const firstKey = this.texCache.keys().next().value;
      if (firstKey) {
        const old = this.texCache.get(firstKey);
        if (old) {
          old.albedoTex.dispose();
          old.normalTex.dispose();
          old.sidewallTex.dispose();
          old.shadowTex.dispose();
        }
        this.texCache.delete(firstKey);
      }
    }
    this.texCache.set(fullKey, entry);
    return entry;
  }

  public async buildGroup(config: DesignConfig, zones: UvZones = DEFAULT_UV_ZONES): Promise<THREE.Group | null> {
    const seq = ++this.buildSeq;
    const root = new THREE.Group();
    root.name = 'badges-3d';

    const mfgUrl =
      config.manufacturer === 'custom'
        ? config.customManufacturerLogoUrl ?? null
        : getManufacturerDataUrl(config.manufacturer, config.manufacturerLogoColor, {
            mode: config.manufacturerLogoMode,
            colors: config.manufacturerLogoColors,
            style: config.manufacturerLogoGradientStyle,
            angle: config.manufacturerLogoGradientAngle,
          });

    const [mfgImg, loadedLogos] = await Promise.all([
      mfgUrl && config.manufacturerLogoPosition !== 'hidden'
        ? this.loadImage(mfgUrl)
        : Promise.resolve(null),
      Promise.all(
        config.logos.map(async (logo) => ({
          logo,
          img: await this.loadImage(logo.assetUrl),
        }))
      ),
    ]);

    if (seq !== this.buildSeq) return null;

    interface BadgeSpec {
      panel: JerseySurfacePanel;
      centerU: number;
      centerV: number;
      widthU: number;
      heightV: number;
      rotationDeg: number;
      opacity: number;
      isMetallic: boolean;
      textures: PreparedBadgeTextures;
    }

    const specs: BadgeSpec[] = [];

    // 1. Manufacturer emblem
    if (mfgImg && mfgUrl && config.manufacturerLogoPosition !== 'hidden') {
      const mfgZone =
        config.manufacturerLogoPosition === 'chest_center'
          ? { x: 0.205, y: 0.225, width: 0.09, height: 0.075 }
          : config.manufacturerLogoPosition === 'chest_left'
            ? (zones.chest_left ?? DEFAULT_UV_ZONES.chest_left)
            : (zones.chest_right ?? DEFAULT_UV_ZONES.chest_right);

      if (mfgZone) {
        const useCustomTint =
          config.manufacturer === 'custom' &&
          (config.customManufacturerLogoTintMode ?? 'none') !== 'none';
        const textures = this.getOrPrepareTextures(
          mfgImg,
          mfgUrl,
          useCustomTint ? config.customManufacturerLogoTintMode : 'none',
          config.manufacturerLogoColor,
          config.customManufacturerLogoTintColors ?? config.manufacturerLogoColors,
          config.customManufacturerLogoTintAngle
        );

        const scaleMult = config.manufacturerLogoScale ?? 1;
        const maxU = mfgZone.width * 0.92 * scaleMult;
        const maxV = mfgZone.height * 0.92 * scaleMult;
        const fitPxScale = Math.min(maxU / (textures.imgW * TORSO_UV_ASPECT), maxV / textures.imgH);
        const imgSpanU = textures.imgW * TORSO_UV_ASPECT * fitPxScale;
        const imgSpanV = textures.imgH * fitPxScale;
        const padFactor = BADGE_CANVAS_SIZE / (BADGE_CANVAS_SIZE - 36);
        const boxUvSize = Math.max(imgSpanU / TORSO_UV_ASPECT, imgSpanV) * padFactor;
        const rawU = mfgZone.x + mfgZone.width / 2 + (config.manufacturerLogoOffsetX ?? 0) * 0.14;
        const rawV = mfgZone.y + mfgZone.height / 2 + (config.manufacturerLogoOffsetY ?? 0) * 0.14;

        specs.push({
          panel: 'front',
          centerU: Math.max(0.075, Math.min(0.425, rawU)),
          centerV: Math.max(0.14, Math.min(0.56, rawV)),
          widthU: boxUvSize * TORSO_UV_ASPECT,
          heightV: boxUvSize,
          rotationDeg: 0,
          opacity: 1,
          isMetallic: false,
          textures,
        });
      }
    }

    // 2. User logos & official patches
    for (const { logo, img } of loadedLogos) {
      if (!img) continue;
      const zone = zones[logo.zone] ?? DEFAULT_UV_ZONES[logo.zone];
      if (!zone) continue;

      const panel = resolveZonePanel(logo.zone);
      const isSleeve = panel === 'sleeve_left' || panel === 'sleeve_right';
      const aspectX = isSleeve ? SLEEVE_UV_ASPECT : TORSO_UV_ASPECT;

      const textures = this.getOrPrepareTextures(
        img,
        logo.assetUrl,
        logo.tintMode ?? 'none',
        logo.tintColor ?? config.accentColor,
        logo.tintColors,
        logo.tintGradientAngle
      );

      // Compute uniform aspect-true UV square size matching uvCanvasManager.ts fitScale bounds
      const maxU = zone.width * logo.scale;
      const maxV = zone.height * logo.scale;
      const fitPxScale = Math.min(maxU / (textures.imgW * aspectX), maxV / textures.imgH);
      const imgSpanU = textures.imgW * aspectX * fitPxScale;
      const imgSpanV = textures.imgH * fitPxScale;
      // Compensate for the 18px transparent padding on BADGE_CANVAS_SIZE
      const padFactor = BADGE_CANVAS_SIZE / (BADGE_CANVAS_SIZE - 36);
      const boxV = Math.max(imgSpanU / aspectX, imgSpanV) * padFactor;

      specs.push({
        panel,
        centerU: zone.x + zone.width / 2 + logo.offsetX * zone.width,
        centerV: zone.y + zone.height / 2 + logo.offsetY * zone.height,
        widthU: boxV * aspectX,
        heightV: boxV,
        rotationDeg: logo.rotation,
        opacity: logo.opacity,
        isMetallic:
          logo.assetUrl.includes('fifa-') || logo.assetUrl.includes('/patches/stars-'),
        textures,
      });
    }

    // Build genuine extruded 6-layer 3D physical badge assembly per entry
    for (let idx = 0; idx < specs.length; idx++) {
      const s = specs[idx]!;
      const renderBias = idx * 0.00025; // slight layer separation if user stacks badges

      // Layer 0: Grounded ambient contact shadow beneath the 3D badge
      const shadowGeo = buildConformedBadgeGeometry({
        cut: config.cut,
        panel: s.panel,
        centerU: s.centerU + 0.0008,
        centerV: s.centerV + 0.0014,
        widthU: s.widthU * 1.03,
        heightV: s.heightV * 1.03,
        rotationDeg: s.rotationDeg,
        lift: 0.0008 + renderBias,
        segs: 8,
      });
      const shadowMat = new THREE.MeshBasicMaterial({
        map: s.textures.shadowTex,
        transparent: true,
        opacity: 0.44 * s.opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      root.add(new THREE.Mesh(shadowGeo, shadowMat));

      // Layers 1-4: Extruded physical 3D sidewalls giving genuine ~4.5mm raised thickness
      const sidewallMat = new THREE.MeshStandardMaterial({
        map: s.textures.sidewallTex,
        alphaTest: 0.36,
        roughness: 0.52,
        metalness: s.isMetallic ? 0.38 : 0.1,
        transparent: s.opacity < 0.99,
        opacity: s.opacity,
        side: THREE.FrontSide,
      });
      for (const wallLift of [0.0016, 0.0026, 0.0036, 0.0046]) {
        const wallGeo = buildConformedBadgeGeometry({
          cut: config.cut,
          panel: s.panel,
          centerU: s.centerU,
          centerV: s.centerV,
          widthU: s.widthU,
          heightV: s.heightV,
          rotationDeg: s.rotationDeg,
          lift: wallLift + renderBias,
          segs: 8,
        });
        root.add(new THREE.Mesh(wallGeo, sidewallMat));
      }

      // Layer 5: Raised beveled top face with real Sobel 3D normal map & satin/metallic clearcoat
      const topGeo = buildConformedBadgeGeometry({
        cut: config.cut,
        panel: s.panel,
        centerU: s.centerU,
        centerV: s.centerV,
        widthU: s.widthU,
        heightV: s.heightV,
        rotationDeg: s.rotationDeg,
        lift: 0.0054 + renderBias,
        segs: 10,
      });
      const nScale = s.isMetallic ? 2.0 : 1.75;
      const topMat = new THREE.MeshPhysicalMaterial({
        map: s.textures.albedoTex,
        normalMap: s.textures.normalTex,
        normalScale: new THREE.Vector2(nScale, nScale),
        alphaTest: 0.12,
        transparent: true,
        opacity: s.opacity,
        roughness: s.isMetallic ? 0.22 : 0.3,
        metalness: s.isMetallic ? 0.48 : 0.12,
        clearcoat: s.isMetallic ? 0.9 : 0.82,
        clearcoatRoughness: 0.16,
        sheen: 0,
        side: THREE.FrontSide,
      });
      const topMesh = new THREE.Mesh(topGeo, topMat);
      topMesh.castShadow = false;
      topMesh.receiveShadow = true;
      root.add(topMesh);
    }

    return root;
  }

  public dispose(): void {
    this.buildSeq++;
    for (const entry of this.texCache.values()) {
      entry.albedoTex.dispose();
      entry.normalTex.dispose();
      entry.sidewallTex.dispose();
      entry.shadowTex.dispose();
    }
    this.texCache.clear();
    this.imageCache.clear();
    this.tintedCache.clear();
  }
}
