export interface PixelBuffer {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface BackgroundRemovalOptions {
  /** Color distance tolerance (5..90, default 32) */
  tolerance?: number;
  /** Remove disconnected interior holes matching background color (default false) */
  removeInteriorHoles?: boolean;
  /** Skip removal automatically when image already has transparency (default true) */
  autoSkipIfTransparent?: boolean;
  /** Soft edge feathering range beyond tolerance (default derived from tolerance) */
  feather?: number;
  /** Optional explicit background color override */
  backgroundColor?: RgbColor;
}

export interface RemoveBackgroundResult {
  image: PixelBuffer;
  backgroundRemoved: boolean;
  skippedAlreadyTransparent: boolean;
  detectedColor: RgbColor;
}

export interface ProcessAssetImageOptions extends BackgroundRemovalOptions {
  /** Enable automatic background removal (default true) */
  enabled?: boolean;
  /** Crop transparent outer margins (default true) */
  trim?: boolean;
  /** Padding around trimmed content in pixels (default 4) */
  trimPadding?: number;
  /** Max width/height before processing (default 1024) */
  maxDim?: number;
  /** Max output file size in bytes (default 2 MB) */
  maxBytes?: number;
}

export interface ProcessedAssetResult {
  blob: Blob;
  dataUrl: string;
  originalDataUrl: string;
  width: number;
  height: number;
  mimeType: 'image/webp' | 'image/png';
  backgroundRemoved: boolean;
  skippedAlreadyTransparent: boolean;
}

const DEFAULT_TOLERANCE = 32;
const DEFAULT_MAX_DIM = 1024;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function colorDistance(data: Uint8ClampedArray, idx: number, bg: RgbColor): number {
  const dr = data[idx]! - bg.r;
  const dg = data[idx + 1]! - bg.g;
  const db = data[idx + 2]! - bg.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Returns true when at least 5% of pixels have alpha < 245.
 */
export function hasExistingTransparency(img: PixelBuffer): boolean {
  const total = img.width * img.height;
  if (total <= 0) return false;

  let transparentCount = 0;
  for (let i = 3; i < img.data.length; i += 4) {
    if (img.data[i]! < 245) {
      transparentCount++;
    }
  }
  return transparentCount / total >= 0.05;
}

/**
 * Estimates the dominant background color from border pixels using 8-unit quantized bins.
 */
export function detectBorderBackgroundColor(img: PixelBuffer): RgbColor {
  const { width, height, data } = img;
  if (width <= 0 || height <= 0) {
    return { r: 255, g: 255, b: 255 };
  }

  const bins = new Map<number, { count: number; sumR: number; sumG: number; sumB: number }>();

  const samplePixel = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if (data[idx + 3]! < 128) return;
    const r = data[idx]!;
    const g = data[idx + 1]!;
    const b = data[idx + 2]!;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const entry = bins.get(key);
    if (entry) {
      entry.count++;
      entry.sumR += r;
      entry.sumG += g;
      entry.sumB += b;
    } else {
      bins.set(key, { count: 1, sumR: r, sumG: g, sumB: b });
    }
  };

  for (let x = 0; x < width; x++) {
    samplePixel(x, 0);
    if (height > 1) samplePixel(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    samplePixel(0, y);
    if (width > 1) samplePixel(width - 1, y);
  }

  let best: { count: number; sumR: number; sumG: number; sumB: number } | null = null;
  for (const entry of bins.values()) {
    if (!best || entry.count > best.count) {
      best = entry;
    }
  }

  if (!best) return { r: 255, g: 255, b: 255 };
  return {
    r: Math.round(best.sumR / best.count),
    g: Math.round(best.sumG / best.count),
    b: Math.round(best.sumB / best.count),
  };
}

/**
 * Removes background pixels from a raw RGBA pixel buffer without mutating the input.
 */
export function removeBackgroundPixels(
  img: PixelBuffer,
  options: BackgroundRemovalOptions = {}
): RemoveBackgroundResult {
  const { width, height } = img;
  const data = new Uint8ClampedArray(img.data);
  const detectedColor = options.backgroundColor ?? detectBorderBackgroundColor(img);
  const autoSkipIfTransparent = options.autoSkipIfTransparent ?? true;

  if (width <= 0 || height <= 0) {
    return {
      image: { data, width, height },
      backgroundRemoved: false,
      skippedAlreadyTransparent: false,
      detectedColor,
    };
  }

  if (autoSkipIfTransparent && hasExistingTransparency(img)) {
    return {
      image: { data, width, height },
      backgroundRemoved: false,
      skippedAlreadyTransparent: true,
      detectedColor,
    };
  }

  const tolerance = options.tolerance ?? DEFAULT_TOLERANCE;
  const feather = options.feather ?? Math.max(12, Math.round(tolerance * 0.6));
  const removeInteriorHoles = options.removeInteriorHoles ?? false;
  const total = width * height;
  const removedMask = new Uint8Array(total);
  let removedCount = 0;

  if (!removeInteriorHoles) {
    // Border-connected flood fill protects interior white/bg details inside closed shapes
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const trySeed = (p: number) => {
      if (visited[p]) return;
      const idx = p * 4;
      if (data[idx + 3]! === 0 || colorDistance(data, idx, detectedColor) <= tolerance) {
        visited[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < width; x++) {
      trySeed(x);
      trySeed((height - 1) * width + x);
    }
    for (let y = 1; y < height - 1; y++) {
      trySeed(y * width);
      trySeed(y * width + (width - 1));
    }

    while (head < tail) {
      const p = queue[head++]!;
      const idx = p * 4;
      if (data[idx + 3]! > 0) {
        data[idx + 3] = 0;
        removedMask[p] = 1;
        removedCount++;
      }

      const x = p % width;
      const y = (p - x) / width;
      if (x > 0) trySeed(p - 1);
      if (x + 1 < width) trySeed(p + 1);
      if (y > 0) trySeed(p - width);
      if (y + 1 < height) trySeed(p + width);
    }
  } else {
    for (let p = 0; p < total; p++) {
      const idx = p * 4;
      if (data[idx + 3]! > 0 && colorDistance(data, idx, detectedColor) <= tolerance) {
        data[idx + 3] = 0;
        removedMask[p] = 1;
        removedCount++;
      }
    }
  }

  // Soft edge feathering & halo color decontamination on transition pixels adjacent to removed background
  if (feather > 0 && removedCount > 0) {
    for (let p = 0; p < total; p++) {
      if (removedMask[p]) continue;
      const idx = p * 4;
      const origAlpha = data[idx + 3]!;
      if (origAlpha === 0) continue;

      const x = p % width;
      const y = (p - x) / width;
      const touchesRemoved =
        (x > 0 && removedMask[p - 1] === 1) ||
        (x + 1 < width && removedMask[p + 1] === 1) ||
        (y > 0 && removedMask[p - width] === 1) ||
        (y + 1 < height && removedMask[p + width] === 1);

      if (!touchesRemoved) continue;

      const dist = colorDistance(data, idx, detectedColor);
      if (dist > tolerance + feather) continue;

      const t = Math.max(0, Math.min(1, (dist - tolerance) / feather));
      if (t <= 0.05) {
        data[idx + 3] = 0;
        removedCount++;
        continue;
      }

      data[idx] = clampByte((data[idx]! - (1 - t) * detectedColor.r) / t);
      data[idx + 1] = clampByte((data[idx + 1]! - (1 - t) * detectedColor.g) / t);
      data[idx + 2] = clampByte((data[idx + 2]! - (1 - t) * detectedColor.b) / t);
      data[idx + 3] = clampByte(origAlpha * t);
    }
  }

  return {
    image: { data, width, height },
    backgroundRemoved: removedCount > 0,
    skippedAlreadyTransparent: false,
    detectedColor,
  };
}

/**
 * Crops empty transparent outer margins around visible content with optional padding.
 */
export function trimTransparentBounds(img: PixelBuffer, padding = 0): PixelBuffer {
  const { width, height, data } = img;
  if (width <= 0 || height <= 0) {
    return { data: new Uint8ClampedArray(data), width, height };
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { data: new Uint8ClampedArray(data), width, height };
  }

  const x0 = Math.max(0, minX - padding);
  const y0 = Math.max(0, minY - padding);
  const x1 = Math.min(width - 1, maxX + padding);
  const y1 = Math.min(height - 1, maxY + padding);
  const newW = x1 - x0 + 1;
  const newH = y1 - y0 + 1;
  const out = new Uint8ClampedArray(newW * newH * 4);

  for (let y = 0; y < newH; y++) {
    const srcStart = ((y0 + y) * width + x0) * 4;
    const srcEnd = srcStart + newW * 4;
    out.set(data.subarray(srcStart, srcEnd), y * newW * 4);
  }

  return { data: out, width: newW, height: newH };
}

function parseHexRgb(hexColor: string, fallback = '111111'): RgbColor {
  const clean = /^#[0-9A-Fa-f]{6}$/.test(hexColor) ? hexColor.slice(1) : fallback;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

/**
 * Recolors non-transparent pixels to a target hex color ('solid' flat silhouette,
 * 'duotone' preserving shading, or 'gradient' multi-stop linear blend along angle).
 */
export function recolorImagePixels(
  img: PixelBuffer,
  hexColor: string,
  mode: 'solid' | 'duotone' | 'gradient',
  colors?: readonly string[],
  angle = 90
): PixelBuffer {
  const target = parseHexRgb(hexColor);
  const out = new Uint8ClampedArray(img.data);

  if (mode === 'gradient') {
    const stops = (colors && colors.length >= 2 ? colors : [hexColor, '#D97706'])
      .slice(0, 6)
      .map((c) => parseHexRgb(c));
    const rad = (angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const { width, height } = img;
    const halfSpan =
      (width > 1 ? Math.abs(cos) * 0.5 : 0) + (height > 1 ? Math.abs(sin) * 0.5 : 0);

    for (let y = 0; y < height; y++) {
      const v = height > 1 ? y / (height - 1) - 0.5 : 0;
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if (out[i + 3]! === 0) continue;

        const u = width > 1 ? x / (width - 1) - 0.5 : 0;
        const t =
          halfSpan > 1e-6
            ? Math.max(0, Math.min(1, ((u * cos + v * sin) / halfSpan + 1) * 0.5))
            : 0.5;
        const pos = t * (stops.length - 1);
        const i0 = Math.floor(pos);
        const i1 = Math.min(stops.length - 1, i0 + 1);
        const f = pos - i0;
        const c0 = stops[i0]!;
        const c1 = stops[i1]!;

        out[i] = clampByte(c0.r + (c1.r - c0.r) * f);
        out[i + 1] = clampByte(c0.g + (c1.g - c0.g) * f);
        out[i + 2] = clampByte(c0.b + (c1.b - c0.b) * f);
      }
    }
    return { data: out, width, height };
  }

  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3]! === 0) continue;
    if (mode === 'solid') {
      out[i] = target.r;
      out[i + 1] = target.g;
      out[i + 2] = target.b;
    } else {
      const lum = (0.299 * out[i]! + 0.587 * out[i + 1]! + 0.114 * out[i + 2]!) / 255;
      const factor = 0.25 + 0.95 * lum;
      out[i] = clampByte(target.r * factor);
      out[i + 1] = clampByte(target.g * factor);
      out[i + 2] = clampByte(target.b * factor);
    }
  }
  return { data: out, width: img.width, height: img.height };
}

/**
 * Renders a recolored copy of an HTMLImageElement onto an offscreen canvas.
 */
export function tintImageElement(
  img: HTMLImageElement,
  hexColor: string,
  mode: 'solid' | 'duotone' | 'gradient',
  colors?: readonly string[],
  angle?: number
): HTMLCanvasElement {
  const w = img.naturalWidth || img.width || 1;
  const h = img.naturalHeight || img.height || 1;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const recolored = recolorImagePixels(
    { data: imgData.data, width: w, height: h },
    hexColor,
    mode,
    colors,
    angle
  );
  imgData.data.set(recolored.data);
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

function loadHtmlImage(src: string, useCors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (useCors) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Bild konnte nicht geladen werden'));
    img.src = src;
  });
}

/**
 * Loads a File, Blob, or image URL (including SVG) onto a downscaled HTMLCanvasElement.
 */
export async function loadImageToCanvas(
  source: File | Blob | string,
  maxDim = DEFAULT_MAX_DIM
): Promise<HTMLCanvasElement> {
  let objectUrl: string | null = null;
  let src: string;
  let useCors = false;

  if (typeof source === 'string') {
    src = source;
    useCors = !source.startsWith('data:') && !source.startsWith('blob:');
  } else {
    objectUrl = URL.createObjectURL(source);
    src = objectUrl;
  }

  try {
    const img = await loadHtmlImage(src, useCors);
    const rawW = img.naturalWidth || img.width || maxDim;
    const rawH = img.naturalHeight || img.height || maxDim;
    const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
    const width = Math.max(1, Math.round(rawW * scale));
    const height = Math.max(1, Math.round(rawH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D-Canvas nicht verfügbar');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Data-URL-Konvertierung fehlgeschlagen'));
    };
    reader.onerror = () => reject(new Error('Data-URL-Konvertierung fehlgeschlagen'));
    reader.readAsDataURL(blob);
  });
}

function resizeCanvas(source: HTMLCanvasElement, factor: number): HTMLCanvasElement {
  const next = document.createElement('canvas');
  next.width = Math.max(1, Math.round(source.width * factor));
  next.height = Math.max(1, Math.round(source.height * factor));
  const ctx = next.getContext('2d');
  if (ctx) {
    ctx.drawImage(source, 0, 0, next.width, next.height);
  }
  return next;
}

async function encodeWithinLimit(
  canvas: HTMLCanvasElement,
  maxBytes: number
): Promise<{ blob: Blob; mimeType: 'image/webp' | 'image/png'; width: number; height: number }> {
  let working = canvas;
  const qualities = [0.92, 0.8, 0.65, 0.5];

  for (let pass = 0; pass < 4; pass++) {
    for (const q of qualities) {
      const webpBlob = await canvasToBlob(working, 'image/webp', q);
      if (webpBlob && webpBlob.type === 'image/webp') {
        if (webpBlob.size <= maxBytes) {
          return { blob: webpBlob, mimeType: 'image/webp', width: working.width, height: working.height };
        }
        continue;
      }
      // Browser does not support WebP canvas encoding: fall back to PNG
      const pngBlob = await canvasToBlob(working, 'image/png');
      if (pngBlob && pngBlob.size <= maxBytes) {
        return { blob: pngBlob, mimeType: 'image/png', width: working.width, height: working.height };
      }
      break;
    }
    working = resizeCanvas(working, 0.75);
  }

  const fallbackBlob =
    (await canvasToBlob(working, 'image/webp', 0.5)) ??
    (await canvasToBlob(working, 'image/png'));
  if (!fallbackBlob) throw new Error('Bild-Export fehlgeschlagen');
  return {
    blob: fallbackBlob,
    mimeType: fallbackBlob.type === 'image/webp' ? 'image/webp' : 'image/png',
    width: working.width,
    height: working.height,
  };
}

/**
 * Browser Canvas pipeline: loads an image, optionally removes background & trims margins,
 * and exports an optimized WebP (with PNG fallback) within the size limit.
 */
export async function processAssetImage(
  source: File | Blob | string,
  options: ProcessAssetImageOptions = {}
): Promise<ProcessedAssetResult> {
  const maxDim = options.maxDim ?? DEFAULT_MAX_DIM;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const enabled = options.enabled ?? true;
  const trim = options.trim ?? true;
  const trimPadding = options.trimPadding ?? 4;

  const sourceCanvas = await loadImageToCanvas(source, maxDim);
  const originalDataUrl = sourceCanvas.toDataURL('image/png');

  let outCanvas = sourceCanvas;
  let backgroundRemoved = false;
  let skippedAlreadyTransparent = false;

  if (enabled) {
    const ctx = sourceCanvas.getContext('2d');
    if (!ctx) throw new Error('2D-Canvas nicht verfügbar');
    const imageData = ctx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);

    const result = removeBackgroundPixels(
      { data: imageData.data, width: imageData.width, height: imageData.height },
      options
    );
    backgroundRemoved = result.backgroundRemoved;
    skippedAlreadyTransparent = result.skippedAlreadyTransparent;

    const finalPixels = trim ? trimTransparentBounds(result.image, trimPadding) : result.image;

    outCanvas = document.createElement('canvas');
    outCanvas.width = finalPixels.width;
    outCanvas.height = finalPixels.height;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) throw new Error('2D-Canvas nicht verfügbar');
    const outImageData = outCtx.createImageData(finalPixels.width, finalPixels.height);
    outImageData.data.set(finalPixels.data);
    outCtx.putImageData(outImageData, 0, 0);
  }

  const encoded = await encodeWithinLimit(outCanvas, maxBytes);
  const dataUrl = await blobToDataUrl(encoded.blob);

  return {
    blob: encoded.blob,
    dataUrl,
    originalDataUrl,
    width: encoded.width,
    height: encoded.height,
    mimeType: encoded.mimeType,
    backgroundRemoved,
    skippedAlreadyTransparent,
  };
}

/**
 * Converts any File, Blob, SVG, or data URL into a size-checked raster File (<= 4 MB, <= maxDim px)
 * suitable for direct R2 server upload via validateUploadedLogo.
 */
export async function prepareImageForUpload(
  source: File | Blob | string,
  filename: string,
  maxDim = 2048
): Promise<{ file: File; dataUrl: string }> {
  const canvas = await loadImageToCanvas(source, maxDim);
  const encoded = await encodeWithinLimit(canvas, 4 * 1024 * 1024);
  const ext = encoded.mimeType === 'image/png' ? 'png' : 'webp';
  const baseName = filename.replace(/\.[^.]+$/, '') || 'design';
  const file = new File([encoded.blob], `${baseName}.${ext}`, { type: encoded.mimeType });
  const dataUrl = await blobToDataUrl(encoded.blob);
  return { file, dataUrl };
}
