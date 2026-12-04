import { describe, expect, it } from 'vitest';
import { DomainError } from '../domain/errors.js';
import {
  detectImageMagicBytes,
  validatePreviewDataUrl,
  validateUploadedLogo,
} from '../infrastructure/media/imageValidator.js';
import {
  makeJpegBytes,
  makePngBytes,
  makeWebpVp8Bytes,
  makeWebpVp8lBytes,
  makeWebpVp8xBytes,
  toDataUrl,
} from './testHelpers.js';

describe('imageValidator', () => {
  it('detects PNG, WebP, JPEG, and SVG magic bytes and rejects unknown bytes', () => {
    expect(detectImageMagicBytes(makePngBytes())).toBe('png');
    expect(detectImageMagicBytes(makeWebpVp8lBytes())).toBe('webp');
    expect(detectImageMagicBytes(makeJpegBytes())).toBe('jpeg');
    expect(detectImageMagicBytes(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe('svg');
    expect(detectImageMagicBytes(new TextEncoder().encode('<script>alert(1)</script>'))).toBeNull();
    expect(detectImageMagicBytes(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });

  it('validates PNG, WebP (VP8/VP8L/VP8X), and JPEG logos', () => {
    const pngRes = validateUploadedLogo(makePngBytes(512, 256));
    expect(pngRes.mimeType).toBe('image/png');
    expect(pngRes.width).toBe(512);
    expect(pngRes.height).toBe(256);

    const webpVp8 = validateUploadedLogo(makeWebpVp8Bytes(800, 600));
    expect(webpVp8.mimeType).toBe('image/webp');
    expect(webpVp8.width).toBe(800);
    expect(webpVp8.height).toBe(600);

    const webpVp8l = validateUploadedLogo(makeWebpVp8lBytes(400, 300));
    expect(webpVp8l.mimeType).toBe('image/webp');
    expect(webpVp8l.width).toBe(400);
    expect(webpVp8l.height).toBe(300);

    const webpVp8x = validateUploadedLogo(makeWebpVp8xBytes(1024, 1024));
    expect(webpVp8x.mimeType).toBe('image/webp');
    expect(webpVp8x.width).toBe(1024);
    expect(webpVp8x.height).toBe(1024);

    const jpegRes = validateUploadedLogo(makeJpegBytes(640, 480));
    expect(jpegRes.mimeType).toBe('image/jpeg');
    expect(jpegRes.width).toBe(640);
    expect(jpegRes.height).toBe(480);
  });

  it('rejects raw SVG, scripts, and random bytes on upload', () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>');
    expect(() => validateUploadedLogo(svg)).toThrow(DomainError);

    const script = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    expect(() => validateUploadedLogo(script)).toThrow(DomainError);

    const random = new Uint8Array(64).fill(0x42);
    expect(() => validateUploadedLogo(random)).toThrow(DomainError);
  });

  it('enforces 2MB logo limit and 3MB preview limit', () => {
    const oversizedLogo = new Uint8Array(2 * 1024 * 1024 + 1);
    oversizedLogo.set(makePngBytes(64, 64), 0);
    expect(() => validateUploadedLogo(oversizedLogo)).toThrow(DomainError);
    expect(() => validateUploadedLogo(new Uint8Array(0))).toThrow(DomainError);

    const oversizedPreviewPayload = new Uint8Array(3 * 1024 * 1024 + 1);
    oversizedPreviewPayload.set(makeWebpVp8lBytes(64, 64), 0);
    const oversizedDataUrl = toDataUrl('image/webp', oversizedPreviewPayload);
    expect(() => validatePreviewDataUrl(oversizedDataUrl)).toThrow(DomainError);
  });

  it('blocks pixel bombs (> 25M pixels) across PNG, WebP (VP8/VP8L/VP8X), and JPEG', () => {
    expect(() => validateUploadedLogo(makePngBytes(6000, 6000))).toThrow(DomainError);
    expect(() => validateUploadedLogo(makeWebpVp8Bytes(6000, 6000))).toThrow(DomainError);
    expect(() => validateUploadedLogo(makeWebpVp8lBytes(6000, 6000))).toThrow(DomainError);
    expect(() => validateUploadedLogo(makeWebpVp8xBytes(6000, 6000))).toThrow(DomainError);
    expect(() => validateUploadedLogo(makeJpegBytes(6000, 6000))).toThrow(DomainError);

    const bombPreview = toDataUrl('image/png', makePngBytes(5500, 5500));
    expect(() => validatePreviewDataUrl(bombPreview)).toThrow(DomainError);
  });

  it('validates preview data URLs and rejects spoofed payload magic bytes', () => {
    const valid = validatePreviewDataUrl(toDataUrl('image/webp', makeWebpVp8lBytes(500, 500)));
    expect(valid.mimeType).toBe('image/webp');
    expect(valid.bytes.byteLength).toBeGreaterThan(0);

    const spoofed = toDataUrl('image/png', new TextEncoder().encode('<svg><script>alert(1)</script></svg>'));
    expect(() => validatePreviewDataUrl(spoofed)).toThrow(DomainError);
  });
});
