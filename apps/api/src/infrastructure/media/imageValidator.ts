import { DomainError } from '../../domain/errors.js';

export const MAX_LOGO_BYTES = 6 * 1024 * 1024;
const MAX_PREVIEW_BYTES = 3 * 1024 * 1024;
const MAX_INPUT_PIXELS = 25_000_000;

export type DetectedImageFormat = 'png' | 'webp' | 'jpeg' | 'svg';

function readAscii(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let i = start; i < end && i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]!);
  }
  return out;
}

export function detectImageMagicBytes(bytes: Uint8Array): DetectedImageFormat | null {
  if (bytes.length < 12) return null;

  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }

  if (readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 12) === 'WEBP') {
    return 'webp';
  }

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }

  const headText = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(0, Math.min(bytes.length, 512)))
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith('<svg') ||
    (headText.startsWith('<?xml') && headText.includes('<svg'))
  ) {
    return 'svg';
  }

  return null;
}

function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24 || readAscii(bytes, 12, 16) !== 'IHDR') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  return width > 0 && height > 0 ? { width, height } : null;
}

function parseWebpDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  const chunk = readAscii(bytes, 12, 16);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (chunk === 'VP8 ') {
    if (bytes.length < 30) return null;
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    const width = view.getUint16(26, true) & 0x3fff;
    const height = view.getUint16(28, true) & 0x3fff;
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (chunk === 'VP8L') {
    if (bytes.length < 25 || bytes[20] !== 0x2f) return null;
    const bits = view.getUint32(21, true);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (chunk === 'VP8X') {
    if (bytes.length < 30) return null;
    const width = (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16)) + 1;
    const height = (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16)) + 1;
    return width > 0 && height > 0 ? { width, height } : null;
  }

  return null;
}

function isJpegSofMarker(marker: number): boolean {
  return (
    (marker >= 0xc0 && marker <= 0xc3) ||
    (marker >= 0xc5 && marker <= 0xc7) ||
    (marker >= 0xc9 && marker <= 0xcb) ||
    (marker >= 0xcd && marker <= 0xcf)
  );
}

function parseJpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;

  while (offset + 3 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset++;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset++;
    }
    if (offset >= bytes.length) break;

    const marker = bytes[offset]!;
    offset++;

    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      if (marker === 0xd9) break;
      continue;
    }

    if (offset + 1 >= bytes.length) break;
    const segLen = view.getUint16(offset, false);
    if (segLen < 2 || offset + segLen > bytes.length) break;

    if (isJpegSofMarker(marker)) {
      if (offset + 6 >= bytes.length) return null;
      const height = view.getUint16(offset + 3, false);
      const width = view.getUint16(offset + 5, false);
      return width > 0 && height > 0 ? { width, height } : null;
    }

    offset += segLen;
  }

  return null;
}

export function parseImageDimensions(
  bytes: Uint8Array,
  format: 'png' | 'webp' | 'jpeg'
): { width: number; height: number } | null {
  switch (format) {
    case 'png':
      return parsePngDimensions(bytes);
    case 'webp':
      return parseWebpDimensions(bytes);
    case 'jpeg':
      return parseJpegDimensions(bytes);
  }
}

function assertSafeDimensions(
  bytes: Uint8Array,
  format: 'png' | 'webp' | 'jpeg'
): { width: number; height: number } {
  const dims = parseImageDimensions(bytes, format);
  if (!dims) {
    throw new DomainError(
      'INVALID_IMAGE_DIMENSIONS',
      400,
      'Bildabmessungen konnten nicht sicher gelesen werden.'
    );
  }
  if (dims.width * dims.height > MAX_INPUT_PIXELS) {
    throw new DomainError(
      'IMAGE_TOO_MANY_PIXELS',
      400,
      'Bildauflösung überschreitet das Limit von 25 Megapixeln.'
    );
  }
  return dims;
}

export function validateUploadedLogo(bytes: Uint8Array): {
  mimeType: 'image/png' | 'image/webp' | 'image/jpeg';
  ext: 'png' | 'webp' | 'jpg';
  sizeBytes: number;
  width: number;
  height: number;
} {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_LOGO_BYTES) {
    throw new DomainError('INVALID_FILE_SIZE', 400, 'Datei darf maximal 6 MB groß sein.');
  }

  const format = detectImageMagicBytes(bytes);
  if (!format || format === 'svg') {
    throw new DomainError(
      'UNSUPPORTED_IMAGE_FORMAT',
      400,
      'Nur PNG, WebP und JPEG sind für den Server-Upload erlaubt.'
    );
  }

  const dims = assertSafeDimensions(bytes, format);
  const meta =
    format === 'png'
      ? ({ mimeType: 'image/png', ext: 'png' } as const)
      : format === 'webp'
        ? ({ mimeType: 'image/webp', ext: 'webp' } as const)
        : ({ mimeType: 'image/jpeg', ext: 'jpg' } as const);

  return {
    ...meta,
    sizeBytes: bytes.byteLength,
    width: dims.width,
    height: dims.height,
  };
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function validatePreviewDataUrl(dataUrl: string): {
  bytes: Uint8Array;
  mimeType: 'image/webp' | 'image/png';
  ext: 'webp' | 'png';
} {
  const match = dataUrl.match(/^data:image\/(webp|png);base64,([A-Za-z0-9+/=]+)$/);
  if (!match || !match[2]) {
    throw new DomainError('INVALID_PREVIEW_IMAGE', 400, 'Ungültiges Vorschaubild.');
  }

  const bytes = decodeBase64ToBytes(match[2]);
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_PREVIEW_BYTES) {
    throw new DomainError('PREVIEW_TOO_LARGE', 400, 'Vorschaubild ist zu groß.');
  }

  const format = detectImageMagicBytes(bytes);
  if (format !== 'webp' && format !== 'png') {
    throw new DomainError('INVALID_PREVIEW_IMAGE', 400, 'Vorschaubild muss PNG oder WebP sein.');
  }

  assertSafeDimensions(bytes, format);

  return {
    bytes,
    mimeType: format === 'webp' ? 'image/webp' : 'image/png',
    ext: format,
  };
}
