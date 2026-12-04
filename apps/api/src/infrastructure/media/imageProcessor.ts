import sharp from 'sharp';
import { DomainError } from '../../domain/errors.js';

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_INPUT_PIXELS = 25_000_000; // Pixel-bomb protection

type DetectedFormat = 'png' | 'webp' | 'jpeg' | 'svg';

/**
 * Magic-byte verification before decoding with sharp.
 * Prevents polyglot / spoofed Content-Type payloads.
 */
export function detectImageMagicBytes(buf: Buffer): DetectedFormat | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpeg';
  }

  // SVG: XML/SVG header (never served raw; always rasterized via sharp)
  const headText = buf.subarray(0, 512).toString('utf-8').trimStart();
  if (
    headText.startsWith('<svg') ||
    (headText.startsWith('<?xml') && headText.includes('<svg'))
  ) {
    return 'svg';
  }

  return null;
}

/**
 * Strips any dangerous active content from SVG buffers before librsvg rasterization,
 * then rasterizes / re-encodes ALL uploads (PNG, WebP, JPEG, SVG) to safe WebP <= 1024x1024.
 * Never serves uploaded SVGs directly to prevent Stored XSS.
 */
function stripSvgScripts(inputBuffer: Buffer): Buffer {
  const raw = inputBuffer.toString('utf-8');
  if (/<script[\s>]/i.test(raw) || /on[a-z]+\s*=/i.test(raw) || /javascript:/i.test(raw)) {
    throw new DomainError(
      'UNSAFE_SVG_CONTENT',
      400,
      'SVG enthält nicht erlaubte Skripte oder Event-Handler.'
    );
  }
  return inputBuffer;
}

export async function sanitizeAndOptimizeLogo(inputBuffer: Buffer): Promise<{
  buffer: Buffer;
  mimeType: 'image/webp';
  sizeBytes: number;
}> {
  if (inputBuffer.length === 0 || inputBuffer.length > MAX_LOGO_BYTES) {
    throw new DomainError(
      'INVALID_FILE_SIZE',
      400,
      'Datei darf maximal 2 MB groß sein.'
    );
  }

  const format = detectImageMagicBytes(inputBuffer);
  if (!format) {
    throw new DomainError(
      'UNSUPPORTED_IMAGE_FORMAT',
      400,
      'Nur PNG, WebP, JPEG und bereinigte SVG-Dateien sind erlaubt.'
    );
  }

  const safeInput = format === 'svg' ? stripSvgScripts(inputBuffer) : inputBuffer;

  try {
    const output = await sharp(safeInput, {
      limitInputPixels: MAX_INPUT_PIXELS,
      density: format === 'svg' ? 300 : undefined,
    })
      .rotate() // auto-orient and strip EXIF metadata by default
      .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 90, alphaQuality: 100 })
      .toBuffer();

    if (output.length > MAX_LOGO_BYTES) {
      throw new DomainError(
        'PROCESSED_FILE_TOO_LARGE',
        400,
        'Optimiertes Bild überschreitet das 2-MB-Limit.'
      );
    }

    return {
      buffer: output,
      mimeType: 'image/webp',
      sizeBytes: output.length,
    };
  } catch (err) {
    if (err instanceof DomainError) throw err;
    throw new DomainError(
      'IMAGE_PROCESSING_FAILED',
      400,
      'Bilddatei konnte nicht sicher verarbeitet werden.'
    );
  }
}

export async function decodeAndOptimizePreview(dataUrl: string): Promise<Buffer> {
  const match = dataUrl.match(/^data:image\/(webp|png);base64,([A-Za-z0-9+/=]+)$/);
  if (!match || !match[2]) {
    throw new DomainError('INVALID_PREVIEW_IMAGE', 400, 'Ungültiges Vorschaubild.');
  }

  const rawBuffer = Buffer.from(match[2], 'base64');
  if (rawBuffer.length > 3 * 1024 * 1024) {
    throw new DomainError('PREVIEW_TOO_LARGE', 400, 'Vorschaubild ist zu groß.');
  }

  const format = detectImageMagicBytes(rawBuffer);
  if (format !== 'webp' && format !== 'png') {
    throw new DomainError('INVALID_PREVIEW_IMAGE', 400, 'Vorschaubild muss PNG oder WebP sein.');
  }

  return sharp(rawBuffer, { limitInputPixels: MAX_INPUT_PIXELS })
    .resize(900, 1125, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 86, alphaQuality: 95 })
    .toBuffer();
}
