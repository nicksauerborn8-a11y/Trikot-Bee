import * as fabric from 'fabric';
import * as THREE from 'three';
import {
  DEFAULT_UV_ZONES,
  type DesignConfig,
  type FontFamily,
  type LogoTintMode,
  type TextDecoration,
  type TextZoneId,
  type UvZones,
} from '@trikot-bee/shared';
import { tintImageElement } from './backgroundRemoval';
import { getManufacturerDataUrl } from './manufacturerLogos';

const TEXTURE_SIZE = 2048;
// Pre-compensates torso UV-X circumferential stretch vs vertical UV-Y height (~1.98 / 2.67) for true 1:1 proportions
const TORSO_UV_ASPECT = 0.72;
const SLEEVE_UV_ASPECT = 0.94;

/**
 * Persistent texture update without reallocating GPU memory.
 */
export function syncCanvasToTexture(texture: THREE.CanvasTexture): void {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false; // Standard for glTF/GLB & procedural UV coordinates
  texture.needsUpdate = true;
}

/**
 * Manages an offscreen 2D HTML5 Canvas backed by Fabric.js StaticCanvas
 * feeding a single persistent THREE.CanvasTexture throttled via requestAnimationFrame.
 */
export class UvCanvasManager {
  private readonly canvasEl: HTMLCanvasElement;
  private readonly fabricCanvas: fabric.StaticCanvas;
  public readonly texture: THREE.CanvasTexture;
  private readonly imageCache = new Map<string, HTMLImageElement>();
  private readonly tintedCache = new Map<string, HTMLCanvasElement>();
  private rafId: number | null = null;
  private renderSeq = 0;
  private pendingRender: { config: DesignConfig; zones: UvZones } | null = null;
  private disposed = false;

  constructor() {
    this.canvasEl = document.createElement('canvas');
    this.canvasEl.width = TEXTURE_SIZE;
    this.canvasEl.height = TEXTURE_SIZE;

    this.fabricCanvas = new fabric.StaticCanvas(this.canvasEl, {
      width: TEXTURE_SIZE,
      height: TEXTURE_SIZE,
      renderOnAddRemove: false,
      enableRetinaScaling: false,
    });

    this.texture = new THREE.CanvasTexture(this.canvasEl);
    this.texture.anisotropy = 8;
    syncCanvasToTexture(this.texture);
  }

  public scheduleRender(
    config: DesignConfig,
    zones: UvZones = DEFAULT_UV_ZONES
  ): void {
    if (this.disposed) return;
    this.pendingRender = { config, zones };

    if (this.rafId !== null) return;
    this.rafId = window.requestAnimationFrame(() => {
      this.rafId = null;
      if (this.disposed || !this.pendingRender) return;
      const { config: nextConfig, zones: nextZones } = this.pendingRender;
      this.pendingRender = null;
      void this.render(nextConfig, nextZones);
    });
  }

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

  private drawPatternOnPanel(
    config: DesignConfig,
    panelX: number,
    panelY: number,
    panelW: number,
    panelH: number
  ): void {
    const { pattern, accentColor, secondaryAccentColor, patternScale, patternOpacity } = config;
    if (pattern === 'solid' || patternOpacity <= 0) return;

    const clipPath = new fabric.Rect({
      left: panelX,
      top: panelY,
      width: panelW,
      height: panelH,
      absolutePositioned: true,
    });

    const objects: fabric.FabricObject[] = [];

    if (pattern === 'vertical-stripes') {
      const stripeCount = Math.max(3, Math.round(7 / patternScale));
      const stripeW = panelW / (stripeCount * 2);
      for (let i = 0; i < stripeCount; i++) {
        objects.push(
          new fabric.Rect({
            left: panelX + i * stripeW * 2 + stripeW * 0.5,
            top: panelY,
            width: stripeW,
            height: panelH,
            fill: accentColor,
            opacity: patternOpacity,
          })
        );
      }
    } else if (pattern === 'pinstripes') {
      const count = Math.max(8, Math.round(16 / patternScale));
      const step = panelW / count;
      const lineW = Math.max(3, step * 0.14);
      for (let i = 0; i < count; i++) {
        objects.push(
          new fabric.Rect({
            left: panelX + i * step + step * 0.43,
            top: panelY,
            width: lineW,
            height: panelH,
            fill: i % 2 === 0 ? accentColor : secondaryAccentColor,
            opacity: patternOpacity * 0.9,
          })
        );
      }
    } else if (pattern === 'hoops') {
      const hoopCount = Math.max(3, Math.round(6 / patternScale));
      const hoopH = panelH / (hoopCount * 2);
      for (let i = 0; i < hoopCount; i++) {
        objects.push(
          new fabric.Rect({
            left: panelX,
            top: panelY + i * hoopH * 2 + hoopH * 0.5,
            width: panelW,
            height: hoopH,
            fill: accentColor,
            opacity: patternOpacity,
          })
        );
      }
    } else if (pattern === 'chest-band') {
      const bandH = panelH * 0.16 * patternScale;
      const bandY = panelY + panelH * 0.31;
      objects.push(
        new fabric.Rect({
          left: panelX,
          top: bandY,
          width: panelW,
          height: bandH,
          fill: accentColor,
          opacity: patternOpacity,
        }),
        new fabric.Rect({
          left: panelX,
          top: bandY - 8,
          width: panelW,
          height: 5,
          fill: secondaryAccentColor,
          opacity: patternOpacity,
        }),
        new fabric.Rect({
          left: panelX,
          top: bandY + bandH + 3,
          width: panelW,
          height: 5,
          fill: secondaryAccentColor,
          opacity: patternOpacity,
        })
      );
    } else if (pattern === 'center-band') {
      const bandW = panelW * 0.28 * Math.min(1.5, patternScale);
      const bx = panelX + (panelW - bandW) / 2;
      objects.push(
        new fabric.Rect({
          left: bx,
          top: panelY,
          width: bandW,
          height: panelH,
          fill: accentColor,
          opacity: patternOpacity,
        }),
        new fabric.Rect({
          left: bx - 10,
          top: panelY,
          width: 6,
          height: panelH,
          fill: secondaryAccentColor,
          opacity: patternOpacity * 0.9,
        }),
        new fabric.Rect({
          left: bx + bandW + 4,
          top: panelY,
          width: 6,
          height: panelH,
          fill: secondaryAccentColor,
          opacity: patternOpacity * 0.9,
        })
      );
    } else if (pattern === 'half-and-half') {
      objects.push(
        new fabric.Rect({
          left: panelX + panelW / 2,
          top: panelY,
          width: panelW / 2,
          height: panelH,
          fill: accentColor,
          opacity: patternOpacity,
        })
      );
    } else if (pattern === 'quarters') {
      const hw = panelW / 2;
      const hh = panelH / 2;
      objects.push(
        new fabric.Rect({
          left: panelX + hw,
          top: panelY,
          width: hw,
          height: hh,
          fill: accentColor,
          opacity: patternOpacity,
        }),
        new fabric.Rect({
          left: panelX,
          top: panelY + hh,
          width: hw,
          height: hh,
          fill: accentColor,
          opacity: patternOpacity,
        })
      );
    } else if (pattern === 'sash') {
      const sashW = panelW * 0.22 * patternScale;
      objects.push(
        new fabric.Polygon(
          [
            { x: panelX - 40, y: panelY + panelH * 0.08 },
            { x: panelX + sashW, y: panelY + panelH * 0.08 },
            { x: panelX + panelW + 40, y: panelY + panelH * 0.92 },
            { x: panelX + panelW - sashW, y: panelY + panelH * 0.92 },
          ],
          { fill: accentColor, opacity: patternOpacity }
        ),
        new fabric.Polygon(
          [
            { x: panelX + sashW + 14, y: panelY + panelH * 0.08 },
            { x: panelX + sashW + 34, y: panelY + panelH * 0.08 },
            { x: panelX + panelW + 60, y: panelY + panelH * 0.92 },
            { x: panelX + panelW + 40, y: panelY + panelH * 0.92 },
          ],
          { fill: secondaryAccentColor, opacity: patternOpacity * 0.9 }
        )
      );
    } else if (pattern === 'diagonal-stripes') {
      const count = Math.max(4, Math.round(8 / patternScale));
      const step = (panelW + panelH) / count;
      const barW = step * 0.36;
      for (let i = -2; i <= count + 2; i++) {
        const x0 = panelX + i * step - panelH * 0.45;
        objects.push(
          new fabric.Polygon(
            [
              { x: x0, y: panelY },
              { x: x0 + barW, y: panelY },
              { x: x0 + barW + panelH * 0.65, y: panelY + panelH },
              { x: x0 + panelH * 0.65, y: panelY + panelH },
            ],
            {
              fill: i % 2 === 0 ? accentColor : secondaryAccentColor,
              opacity: patternOpacity * 0.88,
            }
          )
        );
      }
    } else if (pattern === 'checkerboard') {
      const cols = Math.max(4, Math.round(6 / patternScale));
      const cellW = panelW / cols;
      const rows = Math.ceil(panelH / cellW);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if ((r + c) % 2 === 0) {
            objects.push(
              new fabric.Rect({
                left: panelX + c * cellW,
                top: panelY + r * cellW,
                width: cellW + 1,
                height: cellW + 1,
                fill: accentColor,
                opacity: patternOpacity,
              })
            );
          }
        }
      }
    } else if (pattern === 'gradient') {
      const grad = new fabric.Gradient({
        type: 'linear',
        gradientUnits: 'pixels',
        coords: { x1: 0, y1: 0, x2: 0, y2: panelH },
        colorStops: [
          { offset: 0, color: config.baseColor },
          { offset: 0.55, color: accentColor },
          { offset: 1, color: secondaryAccentColor },
        ],
      });
      objects.push(
        new fabric.Rect({
          left: panelX,
          top: panelY,
          width: panelW,
          height: panelH,
          fill: grad,
          opacity: patternOpacity,
        })
      );
    } else if (pattern === 'chevron') {
      const bands = Math.max(2, Math.round(4 / patternScale));
      const bandH = (panelH * 0.65) / bands;
      for (let i = 0; i < bands; i++) {
        const topY = panelY + panelH * 0.16 + i * bandH * 1.1;
        const thickness = bandH * 0.55;
        objects.push(
          new fabric.Polygon(
            [
              { x: panelX, y: topY },
              { x: panelX + panelW / 2, y: topY + bandH * 0.65 },
              { x: panelX + panelW, y: topY },
              { x: panelX + panelW, y: topY + thickness },
              { x: panelX + panelW / 2, y: topY + bandH * 0.65 + thickness },
              { x: panelX, y: topY + thickness },
            ],
            {
              fill: i % 2 === 0 ? accentColor : secondaryAccentColor,
              opacity: patternOpacity,
            }
          )
        );
      }
    } else if (pattern === 'honeycomb') {
      const r = 46 * patternScale;
      const dx = r * 1.732;
      const dy = r * 1.5;
      const rows = Math.ceil(panelH / dy) + 1;
      const cols = Math.ceil(panelW / dx) + 1;

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const cx = panelX + col * dx + (row % 2 === 1 ? dx / 2 : 0);
          const cy = panelY + row * dy;
          const pts = Array.from({ length: 6 }, (_, k) => {
            const angle = (Math.PI / 3) * k - Math.PI / 6;
            return {
              x: cx + Math.cos(angle) * (r * 0.86),
              y: cy + Math.sin(angle) * (r * 0.86),
            };
          });
          const fade = Math.max(0.18, 1 - (cy - panelY) / (panelH * 1.15));
          objects.push(
            new fabric.Polygon(pts, {
              fill: 'transparent',
              stroke: (row + col) % 5 === 0 ? secondaryAccentColor : accentColor,
              strokeWidth: 4,
              opacity: patternOpacity * fade * 0.72,
            })
          );
        }
      }
    } else if (pattern === 'camo-geo') {
      const cols = Math.max(4, Math.round(7 / patternScale));
      const rows = Math.max(5, Math.round(9 / patternScale));
      const cw = panelW / cols;
      const ch = panelH / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const hash = ((r * 37 + c * 17) % 7);
          if (hash < 2) continue;
          const x = panelX + c * cw;
          const y = panelY + r * ch;
          objects.push(
            new fabric.Polygon(
              [
                { x, y },
                { x: x + cw * 1.15, y: y + (hash % 2 === 0 ? ch * 0.3 : 0) },
                { x: x + cw * 0.9, y: y + ch * 1.1 },
                { x: x - cw * 0.1, y: y + ch * 0.85 },
              ],
              {
                fill: hash % 3 === 0 ? secondaryAccentColor : accentColor,
                opacity: patternOpacity * (hash % 2 === 0 ? 0.55 : 0.32),
              }
            )
          );
        }
      }
    } else if (pattern === 'wave') {
      const waveCount = Math.max(4, Math.round(7 / patternScale));
      const dy = panelH / waveCount;
      for (let i = 0; i < waveCount; i++) {
        const yBase = panelY + i * dy + dy * 0.35;
        const pts: Array<{ x: number; y: number }> = [];
        for (let s = 0; s <= 12; s++) {
          const px = panelX + (s / 12) * panelW;
          const py = yBase + Math.sin((s / 12) * Math.PI * 3 + i * 0.9) * (dy * 0.32);
          pts.push({ x: px, y: py });
        }
        for (let s = 12; s >= 0; s--) {
          const px = panelX + (s / 12) * panelW;
          const py = yBase + dy * 0.42 + Math.sin((s / 12) * Math.PI * 3 + i * 0.9) * (dy * 0.32);
          pts.push({ x: px, y: py });
        }
        objects.push(
          new fabric.Polygon(pts, {
            fill: i % 2 === 0 ? accentColor : secondaryAccentColor,
            opacity: patternOpacity * 0.82,
          })
        );
      }
    } else if (pattern === 'brush-strokes') {
      const strokes = 6;
      for (let i = 0; i < strokes; i++) {
        const sy = panelY + panelH * (0.14 + i * 0.13);
        const angle = (i % 2 === 0 ? -1 : 1) * (4 + i * 1.5);
        objects.push(
          new fabric.Rect({
            left: panelX - 40,
            top: sy,
            width: panelW + 80,
            height: panelH * 0.065 * patternScale,
            angle,
            fill: i % 3 === 0 ? secondaryAccentColor : accentColor,
            opacity: patternOpacity * (0.68 + (i % 2) * 0.2),
          })
        );
      }
    } else if (pattern === 'cross') {
      const barW = panelW * 0.16 * patternScale;
      const barH = panelH * 0.12 * patternScale;
      objects.push(
        new fabric.Rect({
          left: panelX + panelW * 0.5 - barW / 2,
          top: panelY,
          width: barW,
          height: panelH,
          fill: accentColor,
          opacity: patternOpacity,
        }),
        new fabric.Rect({
          left: panelX,
          top: panelY + panelH * 0.32,
          width: panelW,
          height: barH,
          fill: accentColor,
          opacity: patternOpacity,
        })
      );
    } else if (pattern === 'aztec') {
      const cell = Math.max(85, 130 * patternScale);
      const cols = Math.ceil(panelW / cell) + 1;
      const rows = Math.ceil(panelH / cell) + 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = panelX + c * cell;
          const y = panelY + r * cell;
          const m = cell * 0.5;
          const s = cell * 0.24;
          const col = (r + c) % 3 === 0 ? secondaryAccentColor : accentColor;
          objects.push(
            new fabric.Polygon(
              [
                { x: x + m, y: y + 6 },
                { x: x + cell - 6, y: y + m },
                { x: x + m, y: y + cell - 6 },
                { x: x + 6, y: y + m },
              ],
              {
                fill: 'transparent',
                stroke: col,
                strokeWidth: 7,
                opacity: patternOpacity * 0.72,
              }
            ),
            new fabric.Polyline(
              [
                { x: x + s, y: y + s },
                { x: x + cell - s, y: y + s },
                { x: x + cell - s, y: y + cell - s },
                { x: x + s * 1.45, y: y + cell - s },
                { x: x + s * 1.45, y: y + m },
              ],
              {
                fill: 'transparent',
                stroke: accentColor,
                strokeWidth: 5,
                opacity: patternOpacity * 0.62,
              }
            )
          );
        }
      }
    } else if (pattern === 'radial-burst') {
      const cx = panelX + panelW * 0.5;
      const cy = panelY + panelH * 0.36;
      const rays = Math.max(12, Math.round(20 / patternScale));
      const radius = Math.max(panelW, panelH) * 1.1;
      for (let i = 0; i < rays; i++) {
        const a0 = (i / rays) * Math.PI * 2;
        const a1 = ((i + 0.42) / rays) * Math.PI * 2;
        objects.push(
          new fabric.Polygon(
            [
              { x: cx, y: cy },
              { x: cx + Math.cos(a0) * radius, y: cy + Math.sin(a0) * radius },
              { x: cx + Math.cos(a1) * radius, y: cy + Math.sin(a1) * radius },
            ],
            {
              fill: i % 2 === 0 ? accentColor : secondaryAccentColor,
              opacity: patternOpacity * 0.48,
            }
          )
        );
      }
    } else if (pattern === 'diamond-grid') {
      const step = 96 * patternScale;
      const cols = Math.ceil(panelW / step) + 2;
      const rows = Math.ceil(panelH / step) + 2;
      for (let r = -1; r < rows; r++) {
        for (let c = -1; c < cols; c++) {
          const cx = panelX + c * step + (r % 2 === 0 ? 0 : step / 2);
          const cy = panelY + r * (step * 0.65);
          objects.push(
            new fabric.Polygon(
              [
                { x: cx, y: cy - step * 0.42 },
                { x: cx + step * 0.46, y: cy },
                { x: cx, y: cy + step * 0.42 },
                { x: cx - step * 0.46, y: cy },
              ],
              {
                fill: (r + c) % 3 === 0 ? accentColor : 'transparent',
                stroke: (r + c) % 2 === 0 ? secondaryAccentColor : accentColor,
                strokeWidth: 4,
                opacity: patternOpacity * ((r + c) % 3 === 0 ? 0.35 : 0.72),
              }
            )
          );
        }
      }
    } else if (pattern === 'lightning') {
      const bolts = Math.max(3, Math.round(5 / patternScale));
      const bw = 22 * patternScale;
      for (let i = 0; i < bolts; i++) {
        const sx = panelX + ((i + 0.5) / bolts) * panelW;
        const pts = [
          { x: sx - 55, y: panelY },
          { x: sx + 35, y: panelY + panelH * 0.34 },
          { x: sx - 18, y: panelY + panelH * 0.48 },
          { x: sx + 78, y: panelY + panelH },
          { x: sx + 78 - bw, y: panelY + panelH },
          { x: sx - 42, y: panelY + panelH * 0.49 },
          { x: sx + 6, y: panelY + panelH * 0.35 },
          { x: sx - 55 - bw, y: panelY },
        ];
        objects.push(
          new fabric.Polygon(pts, {
            fill: i % 2 === 0 ? accentColor : secondaryAccentColor,
            opacity: patternOpacity * 0.85,
          })
        );
      }
    } else if (pattern === 'double-sash') {
      const w1 = panelW * 0.14 * patternScale;
      const w2 = w1 * 0.65;
      objects.push(
        new fabric.Polygon(
          [
            { x: panelX - 30, y: panelY + panelH * 0.06 },
            { x: panelX + w1, y: panelY + panelH * 0.06 },
            { x: panelX + panelW + 30, y: panelY + panelH * 0.88 },
            { x: panelX + panelW - w1, y: panelY + panelH * 0.88 },
          ],
          { fill: accentColor, opacity: patternOpacity }
        ),
        new fabric.Polygon(
          [
            { x: panelX + w1 + 22, y: panelY + panelH * 0.06 },
            { x: panelX + w1 + 22 + w2, y: panelY + panelH * 0.06 },
            { x: panelX + panelW + 52 + w2, y: panelY + panelH * 0.88 },
            { x: panelX + panelW + 52, y: panelY + panelH * 0.88 },
          ],
          { fill: secondaryAccentColor, opacity: patternOpacity * 0.94 }
        )
      );
    } else if (pattern === 'fade-stripes') {
      const count = Math.max(5, Math.round(9 / patternScale));
      const step = panelW / count;
      const grad = new fabric.Gradient({
        type: 'linear',
        gradientUnits: 'pixels',
        coords: { x1: 0, y1: 0, x2: 0, y2: panelH },
        colorStops: [
          { offset: 0, color: accentColor },
          { offset: 0.7, color: secondaryAccentColor },
          { offset: 1, color: config.baseColor },
        ],
      });
      for (let i = 0; i < count; i++) {
        const w = step * (0.25 + 0.45 * Math.sin((i / (count - 1 || 1)) * Math.PI));
        objects.push(
          new fabric.Rect({
            left: panelX + i * step + (step - w) / 2,
            top: panelY,
            width: w,
            height: panelH,
            fill: grad,
            opacity: patternOpacity * 0.88,
          })
        );
      }
    } else if (pattern === 'topography') {
      const cx = panelX + panelW * 0.42;
      const cy = panelY + panelH * 0.34;
      const rings = 9;
      for (let r = 1; r <= rings; r++) {
        const rx = r * 48 * patternScale;
        const ry = r * 62 * patternScale;
        const pts: Array<{ x: number; y: number }> = [];
        for (let k = 0; k < 28; k++) {
          const a = (k / 28) * Math.PI * 2;
          const wobble = 1 + 0.14 * Math.sin(a * 3 + r) + 0.08 * Math.cos(a * 5 - r);
          pts.push({
            x: cx + Math.cos(a) * rx * wobble,
            y: cy + Math.sin(a) * ry * wobble,
          });
        }
        objects.push(
          new fabric.Polygon(pts, {
            fill: 'transparent',
            stroke: r % 3 === 0 ? secondaryAccentColor : accentColor,
            strokeWidth: 4,
            opacity: patternOpacity * 0.65,
          })
        );
      }
    } else if (pattern === 'tartan') {
      const step = Math.max(80, 120 * patternScale);
      for (let x = panelX; x < panelX + panelW; x += step) {
        objects.push(
          new fabric.Rect({
            left: x,
            top: panelY,
            width: step * 0.36,
            height: panelH,
            fill: accentColor,
            opacity: patternOpacity * 0.45,
          }),
          new fabric.Rect({
            left: x + step * 0.56,
            top: panelY,
            width: 8,
            height: panelH,
            fill: secondaryAccentColor,
            opacity: patternOpacity * 0.65,
          })
        );
      }
      for (let y = panelY; y < panelY + panelH; y += step * 1.1) {
        objects.push(
          new fabric.Rect({
            left: panelX,
            top: y,
            width: panelW,
            height: step * 0.36,
            fill: accentColor,
            opacity: patternOpacity * 0.4,
          }),
          new fabric.Rect({
            left: panelX,
            top: y + step * 0.58,
            width: panelW,
            height: 8,
            fill: secondaryAccentColor,
            opacity: patternOpacity * 0.65,
          })
        );
      }
    } else if (pattern === 'argyle') {
      const dx = 110 * patternScale;
      const dy = 150 * patternScale;
      const cols = Math.ceil(panelW / dx) + 1;
      const rows = Math.ceil(panelH / dy) + 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = panelX + c * dx;
          const cy = panelY + r * dy;
          objects.push(
            new fabric.Polygon(
              [
                { x: cx, y: cy - dy / 2 },
                { x: cx + dx / 2, y: cy },
                { x: cx, y: cy + dy / 2 },
                { x: cx - dx / 2, y: cy },
              ],
              {
                fill: (r + c) % 2 === 0 ? accentColor : 'transparent',
                stroke: secondaryAccentColor,
                strokeWidth: 4,
                opacity: patternOpacity * ((r + c) % 2 === 0 ? 0.52 : 0.72),
              }
            )
          );
        }
      }
    } else if (pattern === 'pixel-fade') {
      const size = Math.max(24, 38 * patternScale);
      const cols = Math.ceil(panelW / size);
      const rows = Math.ceil(panelH / size);
      for (let r = 0; r < rows; r++) {
        const progress = r / Math.max(1, rows - 1);
        for (let c = 0; c < cols; c++) {
          const hash = ((r * 31 + c * 17) % 10) / 10;
          if (hash > 1.15 - progress * 0.9) continue;
          const dotSize = size * Math.max(0.28, 0.92 - progress * 0.6);
          objects.push(
            new fabric.Rect({
              left: panelX + c * size + (size - dotSize) / 2,
              top: panelY + r * size + (size - dotSize) / 2,
              width: dotSize,
              height: dotSize,
              fill: (r + c) % 4 === 0 ? secondaryAccentColor : accentColor,
              opacity: patternOpacity * Math.max(0.15, 0.85 - progress * 0.55),
            })
          );
        }
      }
    } else if (pattern === 'flame') {
      const tongues = Math.max(5, Math.round(7 / patternScale));
      const tw = panelW / tongues;
      for (let i = 0; i < tongues; i++) {
        const bx = panelX + i * tw;
        const h = panelH * (0.42 + ((i * 37) % 5) * 0.08);
        objects.push(
          new fabric.Polygon(
            [
              { x: bx, y: panelY + panelH },
              { x: bx + tw * 0.25, y: panelY + panelH - h * 0.55 },
              { x: bx + tw * 0.5, y: panelY + panelH - h },
              { x: bx + tw * 0.78, y: panelY + panelH - h * 0.48 },
              { x: bx + tw, y: panelY + panelH },
            ],
            {
              fill: i % 2 === 0 ? accentColor : secondaryAccentColor,
              opacity: patternOpacity * 0.8,
            }
          )
        );
      }
    } else if (pattern === 'soundwave') {
      const bars = Math.max(14, Math.round(24 / patternScale));
      const step = panelW / bars;
      const cy = panelY + panelH * 0.44;
      for (let i = 0; i < bars; i++) {
        const amp = Math.abs(Math.sin(i * 0.55) * 0.65 + Math.cos(i * 1.15) * 0.35);
        const h = Math.max(24, panelH * 0.46 * amp);
        objects.push(
          new fabric.Rect({
            left: panelX + i * step + step * 0.22,
            top: cy - h / 2,
            width: step * 0.56,
            height: h,
            rx: step * 0.25,
            ry: step * 0.25,
            fill: i % 3 === 0 ? secondaryAccentColor : accentColor,
            opacity: patternOpacity * 0.82,
          })
        );
      }
    }

    for (const obj of objects) {
      obj.clipPath = clipPath;
      this.fabricCanvas.add(obj);
    }
  }

  private drawSidePanels(config: DesignConfig): void {
    const { sidePanel, trimColor, secondaryAccentColor } = config;
    if (sidePanel === 'none') return;

    const edges = [
      { left: 0, width: TEXTURE_SIZE * 0.068, align: 'left' as const },
      { left: TEXTURE_SIZE * 0.432, width: TEXTURE_SIZE * 0.068, align: 'right' as const },
      { left: TEXTURE_SIZE * 0.5, width: TEXTURE_SIZE * 0.068, align: 'left' as const },
      { left: TEXTURE_SIZE * 0.932, width: TEXTURE_SIZE * 0.068, align: 'right' as const },
    ];

    const panelTop = TEXTURE_SIZE * 0.215;
    const panelH = TEXTURE_SIZE * 0.495;

    for (const edge of edges) {
      if (sidePanel === 'solid') {
        this.fabricCanvas.add(
          new fabric.Rect({
            left: edge.left,
            top: panelTop,
            width: edge.width,
            height: panelH,
            fill: trimColor,
            opacity: 0.92,
          })
        );
      } else if (sidePanel === 'curved') {
        const xOuter = edge.align === 'left' ? edge.left : edge.left + edge.width;
        const dir = edge.align === 'left' ? 1 : -1;
        this.fabricCanvas.add(
          new fabric.Polygon(
            [
              { x: xOuter, y: panelTop },
              { x: xOuter + dir * edge.width * 0.55, y: panelTop + panelH * 0.15 },
              { x: xOuter + dir * edge.width * 1.15, y: panelTop + panelH * 0.65 },
              { x: xOuter + dir * edge.width * 1.35, y: panelTop + panelH },
              { x: xOuter, y: panelTop + panelH },
            ],
            { fill: trimColor, opacity: 0.94 }
          )
        );
      } else if (sidePanel === 'mesh-vent') {
        this.fabricCanvas.add(
          new fabric.Rect({
            left: edge.left,
            top: panelTop,
            width: edge.width,
            height: panelH,
            fill: secondaryAccentColor,
            opacity: 0.28,
          })
        );
        const rows = 26;
        const dy = panelH / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < 3; c++) {
            this.fabricCanvas.add(
              new fabric.Circle({
                left: edge.left + edge.width * (0.2 + c * 0.3),
                top: panelTop + r * dy + dy * 0.35,
                radius: 4.5,
                fill: trimColor,
                opacity: 0.65,
              })
            );
          }
        }
      }
    }
  }

  private drawShoulderAndSleeveTrims(config: DesignConfig): void {
    const { shoulderTrim, trimColor, secondaryAccentColor } = config;
    if (shoulderTrim === 'none') return;

    // 1. Sleeve top-outer ridges sit at u=0.25 (left) and u=0.75 (right) for v in [0.71, 0.925]
    const sleeveCenters = [TEXTURE_SIZE * 0.25, TEXTURE_SIZE * 0.75];
    const sleeveTop = TEXTURE_SIZE * 0.715;
    const sleeveLen = TEXTURE_SIZE * 0.21;

    // 2. Torso shoulder ridges: front edge u=0.02 joins back u=0.98 (-X); front u=0.48 joins back u=0.52 (+X)
    const shoulderSeams = [
      { frontU: 0.02, frontInwardDir: 1, backU: 0.98, backInwardDir: -1 },
      { frontU: 0.48, frontInwardDir: -1, backU: 0.52, backInwardDir: 1 },
    ];
    const shoulderTop = TEXTURE_SIZE * 0.068;
    const shoulderBot = TEXTURE_SIZE * 0.285;
    const shoulderLen = shoulderBot - shoulderTop;

    const addEdgeBand = (edgeX: number, dir: number, offsetFromEdge: number, width: number) => {
      const left = dir > 0 ? edgeX + offsetFromEdge : edgeX - offsetFromEdge - width;
      this.fabricCanvas.add(
        new fabric.Rect({
          left,
          top: shoulderTop,
          width,
          height: shoulderLen,
          fill: trimColor,
        })
      );
    };

    const addTaperedEdgeBand = (
      edgeX: number,
      dir: number,
      offTop: number,
      wTop: number,
      offBot: number,
      wBot: number
    ) => {
      const x1T = dir > 0 ? edgeX + offTop : edgeX - offTop - wTop;
      const x2T = dir > 0 ? edgeX + offTop + wTop : edgeX - offTop;
      const x1B = dir > 0 ? edgeX + offBot : edgeX - offBot - wBot;
      const x2B = dir > 0 ? edgeX + offBot + wBot : edgeX - offBot;
      this.fabricCanvas.add(
        new fabric.Polygon(
          [
            { x: x1T, y: shoulderTop },
            { x: x2T, y: shoulderTop },
            { x: x2B, y: shoulderBot },
            { x: x1B, y: shoulderBot },
          ],
          { fill: trimColor }
        )
      );
    };

    const drawSleeveParallelStripes = (cx: number, count: number, stripeW: number, gap: number) => {
      const totalW = count * stripeW + (count - 1) * gap;
      const startX = cx - totalW / 2;
      for (let i = 0; i < count; i++) {
        this.fabricCanvas.add(
          new fabric.Rect({
            left: startX + i * (stripeW + gap),
            top: sleeveTop,
            width: stripeW,
            height: sleeveLen,
            fill: trimColor,
          })
        );
      }
    };

    if (shoulderTrim === 'three-stripes') {
      for (const cx of sleeveCenters) drawSleeveParallelStripes(cx, 3, 20, 14);
      // Calibrated tapered width matching 0.0150 world stripe + 0.0105 world gap continuously into sleeves
      const swTop = 32;
      const gapTop = 22;
      const swBot = 24;
      const gapBot = 16.5;
      for (const seam of shoulderSeams) {
        addTaperedEdgeBand(
          seam.frontU * TEXTURE_SIZE,
          seam.frontInwardDir,
          -4,
          swTop / 2 + 4,
          -4,
          swBot / 2 + 4
        );
        addTaperedEdgeBand(
          seam.backU * TEXTURE_SIZE,
          seam.backInwardDir,
          -4,
          swTop / 2 + 4,
          -4,
          swBot / 2 + 4
        );
        addTaperedEdgeBand(
          seam.frontU * TEXTURE_SIZE,
          seam.frontInwardDir,
          swTop / 2 + gapTop,
          swTop,
          swBot / 2 + gapBot,
          swBot
        );
        addTaperedEdgeBand(
          seam.backU * TEXTURE_SIZE,
          seam.backInwardDir,
          swTop / 2 + gapTop,
          swTop,
          swBot / 2 + gapBot,
          swBot
        );
      }
    } else if (shoulderTrim === 'two-stripes') {
      for (const cx of sleeveCenters) drawSleeveParallelStripes(cx, 2, 26, 18);
      for (const seam of shoulderSeams) {
        addTaperedEdgeBand(seam.frontU * TEXTURE_SIZE, seam.frontInwardDir, 14, 36, 10.5, 28);
        addTaperedEdgeBand(seam.backU * TEXTURE_SIZE, seam.backInwardDir, 14, 36, 10.5, 28);
      }
    } else if (shoulderTrim === 'chevrons') {
      for (const cx of sleeveCenters) {
        const count = 4;
        const step = sleeveLen / count;
        for (let i = 0; i < count; i++) {
          const y = sleeveTop + 26 + i * step;
          this.fabricCanvas.add(
            new fabric.Polygon(
              [
                { x: cx - 72, y: y - 24 },
                { x: cx, y: y + 18 },
                { x: cx + 72, y: y - 24 },
                { x: cx + 72, y: y + 2 },
                { x: cx, y: y + 44 },
                { x: cx - 72, y: y + 2 },
              ],
              { fill: trimColor }
            )
          );
        }
      }
    } else if (shoulderTrim === 'banda') {
      for (const cx of sleeveCenters) {
        this.fabricCanvas.add(
          new fabric.Rect({
            left: cx - 64,
            top: sleeveTop,
            width: 128,
            height: sleeveLen,
            fill: trimColor,
          })
        );
        const blocks = 6;
        const step = sleeveLen / blocks;
        for (let i = 0; i < blocks; i++) {
          this.fabricCanvas.add(
            new fabric.Rect({
              left: cx - 34,
              top: sleeveTop + i * step + 12,
              width: 68,
              height: step * 0.56,
              rx: 8,
              ry: 8,
              fill: config.baseColor,
              opacity: 0.9,
            })
          );
        }
      }
    } else if (shoulderTrim === 'dots') {
      for (const cx of sleeveCenters) {
        for (let i = 0; i < 6; i++) {
          this.fabricCanvas.add(
            new fabric.Circle({
              left: cx - 22,
              top: sleeveTop + 18 + i * 64,
              radius: 22,
              fill: trimColor,
            })
          );
        }
      }
    } else if (shoulderTrim === 'formstrip') {
      for (const cx of sleeveCenters) {
        this.fabricCanvas.add(
          new fabric.Polygon(
            [
              { x: cx - 64, y: sleeveTop },
              { x: cx + 64, y: sleeveTop },
              { x: cx + 22, y: sleeveTop + sleeveLen },
              { x: cx - 22, y: sleeveTop + sleeveLen },
            ],
            { fill: trimColor }
          )
        );
      }
      for (const seam of shoulderSeams) {
        addEdgeBand(seam.frontU * TEXTURE_SIZE, seam.frontInwardDir, -4, 34);
        addEdgeBand(seam.backU * TEXTURE_SIZE, seam.backInwardDir, -4, 34);
      }
    } else if (shoulderTrim === 'piping') {
      for (const cx of sleeveCenters) {
        this.fabricCanvas.add(
          new fabric.Rect({
            left: cx - 7,
            top: sleeveTop,
            width: 14,
            height: sleeveLen,
            fill: trimColor,
          })
        );
      }
      for (const seam of shoulderSeams) {
        addEdgeBand(seam.frontU * TEXTURE_SIZE, seam.frontInwardDir, -2, 8);
        addEdgeBand(seam.backU * TEXTURE_SIZE, seam.backInwardDir, -2, 8);
      }
    }
  }

  private drawCollarAndCuffs(config: DesignConfig): void {
    // Collar strip [v: 0..0.072]
    this.fabricCanvas.add(
      new fabric.Rect({
        left: 0,
        top: 0,
        width: TEXTURE_SIZE,
        height: TEXTURE_SIZE * 0.072,
        fill: config.collarColor,
      })
    );

    if (config.collarTrim === 'tipped') {
      this.fabricCanvas.add(
        new fabric.Rect({
          left: 0,
          top: TEXTURE_SIZE * 0.026,
          width: TEXTURE_SIZE,
          height: 18,
          fill: config.trimColor,
        }),
        new fabric.Rect({
          left: 0,
          top: TEXTURE_SIZE * 0.044,
          width: TEXTURE_SIZE,
          height: 10,
          fill: config.secondaryAccentColor,
        })
      );
    } else if (config.collarTrim === 'half-split') {
      this.fabricCanvas.add(
        new fabric.Rect({
          left: TEXTURE_SIZE * 0.5,
          top: 0,
          width: TEXTURE_SIZE * 0.5,
          height: TEXTURE_SIZE * 0.072,
          fill: config.trimColor,
        })
      );
    }

    // Sleeve cuff bands [v: 0.92..1.0]
    this.fabricCanvas.add(
      new fabric.Rect({
        left: 0,
        top: TEXTURE_SIZE * 0.92,
        width: TEXTURE_SIZE,
        height: TEXTURE_SIZE * 0.08,
        fill: config.cuffColor,
      })
    );

    if (config.cuffTrim === 'striped') {
      this.fabricCanvas.add(
        new fabric.Rect({
          left: 0,
          top: TEXTURE_SIZE * 0.935,
          width: TEXTURE_SIZE,
          height: 18,
          fill: config.trimColor,
        }),
        new fabric.Rect({
          left: 0,
          top: TEXTURE_SIZE * 0.955,
          width: TEXTURE_SIZE,
          height: 10,
          fill: config.baseColor,
        })
      );
    } else if (config.cuffTrim === 'diamond-tape') {
      const count = 24;
      const step = TEXTURE_SIZE / count;
      const cy = TEXTURE_SIZE * 0.945;
      for (let i = 0; i < count; i++) {
        const cx = i * step + step / 2;
        this.fabricCanvas.add(
          new fabric.Polygon(
            [
              { x: cx, y: cy - 22 },
              { x: cx + 26, y: cy },
              { x: cx, y: cy + 22 },
              { x: cx - 26, y: cy },
            ],
            {
              fill: 'transparent',
              stroke: config.trimColor,
              strokeWidth: 7,
            }
          )
        );
      }
    }
  }

  private getTintedSource(
    img: HTMLImageElement,
    keyUrl: string,
    color: string,
    mode: LogoTintMode
  ): HTMLImageElement | HTMLCanvasElement {
    if (mode === 'none') return img;
    const cacheKey = `${keyUrl}|${mode}|${color}`;
    const hit = this.tintedCache.get(cacheKey);
    if (hit) return hit;
    const canvas = tintImageElement(img, color, mode);
    if (this.tintedCache.size > 48) this.tintedCache.clear();
    this.tintedCache.set(cacheKey, canvas);
    return canvas;
  }

  private addDecoratedText(opts: {
    text: string;
    left: number;
    top: number;
    fontSize: number;
    fontFamily: FontFamily;
    color: string;
    strokeColor: string;
    strokeWidth: number;
    charSpacing?: number;
    angle?: number;
    opacity?: number;
    aspectX: number;
    decoration: TextDecoration;
  }): void {
    const {
      text,
      left,
      top,
      fontSize,
      fontFamily,
      color,
      strokeColor,
      strokeWidth,
      charSpacing = 0,
      angle = 0,
      opacity = 1,
      aspectX,
      decoration,
    } = opts;
    if (!text.trim()) return;

    if (decoration === 'curved-arch') {
      const chars = Array.from(text);
      const stepDeg = Math.min(11, Math.max(4.5, 96 / Math.max(4, chars.length)));
      const totalSpanDeg = (chars.length - 1) * stepDeg;
      const radius = Math.max(220, fontSize * 3.8);
      const group = new fabric.Group([], {
        left,
        top,
        originX: 'center',
        originY: 'center',
        scaleX: aspectX,
        angle,
        opacity,
      });

      chars.forEach((ch, idx) => {
        const thetaDeg = -totalSpanDeg / 2 + idx * stepDeg;
        const rad = (thetaDeg * Math.PI) / 180;
        const x = Math.sin(rad) * radius;
        const y = (1 - Math.cos(rad)) * radius - fontSize * 0.25;
        group.add(
          new fabric.FabricText(ch, {
            left: x,
            top: y,
            originX: 'center',
            originY: 'center',
            angle: thetaDeg,
            fontFamily,
            fontSize,
            fontWeight: '700',
            fill: color,
            stroke: strokeWidth > 0 ? strokeColor : undefined,
            strokeWidth,
          })
        );
      });
      this.fabricCanvas.add(group);
      return;
    }

    const baseProps = {
      left,
      top,
      originX: 'center' as const,
      originY: 'center' as const,
      fontFamily,
      fontSize,
      fontWeight: '700',
      charSpacing,
      scaleX: aspectX,
      angle,
      opacity,
    };

    if (decoration === 'banner') {
      const probe = new fabric.FabricText(text, { ...baseProps });
      const bw = Math.max(
        120,
        (probe.width ?? fontSize * text.length * 0.6) * aspectX + fontSize * 0.9
      );
      const bh = fontSize * 1.45;
      this.fabricCanvas.add(
        new fabric.Rect({
          left,
          top,
          originX: 'center',
          originY: 'center',
          width: bw,
          height: bh,
          rx: 12,
          ry: 12,
          fill: strokeColor,
          stroke: color,
          strokeWidth: Math.max(3, strokeWidth + 2),
          angle,
          opacity: opacity * 0.92,
        })
      );
    }

    if (decoration === 'double-outline') {
      this.fabricCanvas.add(
        new fabric.FabricText(text, {
          ...baseProps,
          fill: color,
          stroke: color,
          strokeWidth: strokeWidth * 2 + 8,
        }),
        new fabric.FabricText(text, {
          ...baseProps,
          fill: color,
          stroke: strokeColor,
          strokeWidth: strokeWidth + 4,
        })
      );
    }

    const mainText = new fabric.FabricText(text, {
      ...baseProps,
      fill: color,
      stroke: strokeWidth > 0 ? strokeColor : undefined,
      strokeWidth,
      shadow:
        decoration === 'shadow'
          ? new fabric.Shadow({
              color: strokeColor || '#000000',
              blur: 0,
              offsetX: Math.max(5, Math.round(fontSize * 0.08)),
              offsetY: Math.max(5, Math.round(fontSize * 0.08)),
            })
          : undefined,
    });
    this.fabricCanvas.add(mainText);

    if (decoration === 'inline') {
      this.fabricCanvas.add(
        new fabric.FabricText(text, {
          ...baseProps,
          fill: 'transparent',
          stroke: strokeColor,
          strokeWidth: Math.max(2, fontSize * 0.035),
        })
      );
    }

    if (decoration === 'underline-stars') {
      const approxW = Math.max(
        110,
        (mainText.width ?? fontSize * text.length * 0.55) * aspectX
      );
      const lineY = top + fontSize * 0.68;
      this.fabricCanvas.add(
        new fabric.Rect({
          left,
          top: lineY,
          originX: 'center',
          originY: 'center',
          width: approxW,
          height: Math.max(4, Math.round(fontSize * 0.09)),
          fill: color,
          angle,
          opacity,
        }),
        new fabric.FabricText('★  ★  ★', {
          left,
          top: lineY + fontSize * 0.42,
          originX: 'center',
          originY: 'center',
          fontSize: Math.max(16, Math.round(fontSize * 0.36)),
          fill: strokeColor === color ? color : strokeColor,
          scaleX: aspectX,
          angle,
          opacity,
        })
      );
    }
  }

  public async render(
    config: DesignConfig,
    zones: UvZones = DEFAULT_UV_ZONES
  ): Promise<void> {
    if (this.disposed) return;
    const seq = ++this.renderSeq;

    // Preload images & Google Fonts BEFORE clearing canvas to prevent async flicker & selection races
    const mfgUrl =
      config.manufacturer === 'custom'
        ? config.customManufacturerLogoUrl ?? null
        : getManufacturerDataUrl(config.manufacturer, config.manufacturerLogoColor, {
            mode: config.manufacturerLogoMode,
            colors: config.manufacturerLogoColors,
          });

    const fontsUsed = new Set<string>([
      config.back.fontFamily,
      ...(config.customTexts ?? []).map((t) => t.fontFamily),
    ]);
    const fontLoadPromise =
      typeof document !== 'undefined' && document.fonts?.load
        ? Promise.allSettled(
            Array.from(fontsUsed).map((f) => document.fonts.load(`700 48px "${f}"`))
          )
        : Promise.resolve();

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
      fontLoadPromise,
    ]);

    if (this.disposed || seq !== this.renderSeq) return;

    this.fabricCanvas.clear();
    this.fabricCanvas.backgroundColor = config.baseColor;

    // 1. Sleeve base fill [v: 0.71..1.0]
    const sleeveFill = config.sleeveColor || config.baseColor;
    this.fabricCanvas.add(
      new fabric.Rect({
        left: 0,
        top: TEXTURE_SIZE * 0.71,
        width: TEXTURE_SIZE,
        height: TEXTURE_SIZE * 0.29,
        fill: sleeveFill,
      })
    );

    // 2. Pattern overlays on front & back torso (and optionally sleeves)
    this.drawPatternOnPanel(
      config,
      0,
      TEXTURE_SIZE * 0.06,
      TEXTURE_SIZE * 0.5,
      TEXTURE_SIZE * 0.65
    );
    this.drawPatternOnPanel(
      config,
      TEXTURE_SIZE * 0.5,
      TEXTURE_SIZE * 0.06,
      TEXTURE_SIZE * 0.5,
      TEXTURE_SIZE * 0.65
    );

    if (config.sleevePattern) {
      this.drawPatternOnPanel(
        config,
        0,
        TEXTURE_SIZE * 0.71,
        TEXTURE_SIZE * 0.5,
        TEXTURE_SIZE * 0.22
      );
      this.drawPatternOnPanel(
        config,
        TEXTURE_SIZE * 0.5,
        TEXTURE_SIZE * 0.71,
        TEXTURE_SIZE * 0.5,
        TEXTURE_SIZE * 0.22
      );
    }

    // 3. Side panels, shoulder/sleeve trims, collar & cuffs
    this.drawSidePanels(config);
    this.drawShoulderAndSleeveTrims(config);
    this.drawCollarAndCuffs(config);

    // Subtle side seam stitch line (only when no side panel covers the seam)
    if (config.sidePanel === 'none') {
      this.fabricCanvas.add(
        new fabric.Rect({
          left: TEXTURE_SIZE * 0.498,
          top: TEXTURE_SIZE * 0.072,
          width: 4,
          height: TEXTURE_SIZE * 0.638,
          fill: config.accentColor,
          opacity: 0.18,
        })
      );
    }

    // 4. Optional front chest number & back collar motto
    if (config.frontNumber && config.back.playerNumber.trim()) {
      this.addDecoratedText({
        text: config.back.playerNumber.trim(),
        left: TEXTURE_SIZE * 0.25,
        top: TEXTURE_SIZE * 0.305,
        fontSize: 96,
        fontFamily: config.back.fontFamily,
        color: config.back.textColor,
        strokeColor: config.back.strokeColor,
        strokeWidth: config.back.strokeWidth * 0.6,
        aspectX: TORSO_UV_ASPECT,
        decoration: config.back.decoration === 'curved-arch' ? 'none' : config.back.decoration,
      });
    }

    if (config.collarText.trim()) {
      this.addDecoratedText({
        text: config.collarText.trim().toUpperCase(),
        left: TEXTURE_SIZE * 0.75,
        top: TEXTURE_SIZE * 0.112,
        fontSize: 28,
        fontFamily: config.back.fontFamily,
        color: config.back.textColor,
        strokeColor: config.back.strokeColor,
        strokeWidth: 0,
        charSpacing: 140,
        aspectX: TORSO_UV_ASPECT,
        decoration: 'none',
      });
    }

    // 5. Back typography (Player Name & Back Number on back panel u in [0.52..0.98])
    const backCenterX = TEXTURE_SIZE * 0.75;
    if (config.back.playerName.trim()) {
      this.addDecoratedText({
        text: config.back.playerName.trim().toUpperCase(),
        left: backCenterX,
        top: TEXTURE_SIZE * 0.22,
        fontSize: Math.round(76 * (config.back.nameScale ?? 1)),
        fontFamily: config.back.fontFamily,
        color: config.back.textColor,
        strokeColor: config.back.strokeColor,
        strokeWidth: config.back.strokeWidth * 1.2,
        charSpacing: 80,
        aspectX: TORSO_UV_ASPECT,
        decoration: config.back.decoration ?? 'none',
      });
    }

    if (config.back.playerNumber.trim()) {
      this.addDecoratedText({
        text: config.back.playerNumber.trim(),
        left: backCenterX,
        top: TEXTURE_SIZE * 0.41,
        fontSize: Math.round(350 * config.back.numberScale),
        fontFamily: config.back.fontFamily,
        color: config.back.textColor,
        strokeColor: config.back.strokeColor,
        strokeWidth: config.back.strokeWidth * 2,
        aspectX: TORSO_UV_ASPECT,
        decoration:
          config.back.decoration === 'curved-arch'
            ? 'none'
            : (config.back.decoration ?? 'none'),
      });
    }

    // 6. Manufacturer mark (with 1:1 proportions, positioning, scale & custom recoloring)
    if (mfgImg && mfgUrl && config.manufacturerLogoPosition !== 'hidden') {
      const mfgZone =
        config.manufacturerLogoPosition === 'chest_center'
          ? { x: 0.205, y: 0.225, width: 0.09, height: 0.075 }
          : config.manufacturerLogoPosition === 'chest_left'
            ? (zones.chest_left ?? DEFAULT_UV_ZONES.chest_left)
            : (zones.chest_right ?? DEFAULT_UV_ZONES.chest_right);

      const mfgSource =
        config.manufacturer === 'custom' &&
        (config.customManufacturerLogoTintMode ?? 'none') !== 'none'
          ? this.getTintedSource(
              mfgImg,
              mfgUrl,
              config.manufacturerLogoColor,
              config.customManufacturerLogoTintMode
            )
          : mfgImg;

      const imgW = mfgImg.naturalWidth || mfgImg.width;
      const imgH = mfgImg.naturalHeight || mfgImg.height;
      if (mfgZone && imgW && imgH) {
        const scaleMult = config.manufacturerLogoScale ?? 1;
        const maxW = mfgZone.width * TEXTURE_SIZE * 0.92 * scaleMult;
        const maxH = mfgZone.height * TEXTURE_SIZE * 0.92 * scaleMult;
        const fitScale = Math.min(maxW / (imgW * TORSO_UV_ASPECT), maxH / imgH);
        const posX =
          (mfgZone.x + mfgZone.width / 2 + (config.manufacturerLogoOffsetX ?? 0) * 0.14) *
          TEXTURE_SIZE;
        const posY =
          (mfgZone.y + mfgZone.height / 2 + (config.manufacturerLogoOffsetY ?? 0) * 0.14) *
          TEXTURE_SIZE;

        this.fabricCanvas.add(
          new fabric.FabricImage(mfgSource, {
            left: posX,
            top: posY,
            originX: 'center',
            originY: 'center',
            scaleX: fitScale * TORSO_UV_ASPECT,
            scaleY: fitScale,
          })
        );
      }
    }

    // 7. User placed logos (with 1:1 UV aspect correction & optional recoloring)
    for (const { logo, img } of loadedLogos) {
      if (!img) continue;
      const zone = zones[logo.zone] ?? DEFAULT_UV_ZONES[logo.zone];
      if (!zone) continue;
      const imgW = img.naturalWidth || img.width;
      const imgH = img.naturalHeight || img.height;
      if (!imgW || !imgH) continue;

      const isSleeve = logo.zone === 'sleeve_left' || logo.zone === 'sleeve_right';
      const aspectX = isSleeve ? SLEEVE_UV_ASPECT : TORSO_UV_ASPECT;
      const logoSource =
        (logo.tintMode ?? 'none') !== 'none'
          ? this.getTintedSource(
              img,
              logo.assetUrl,
              logo.tintColor ?? config.accentColor,
              logo.tintMode!
            )
          : img;

      const zoneCenterX = (zone.x + zone.width / 2 + logo.offsetX * zone.width) * TEXTURE_SIZE;
      const zoneCenterY = (zone.y + zone.height / 2 + logo.offsetY * zone.height) * TEXTURE_SIZE;

      const maxW = zone.width * TEXTURE_SIZE * logo.scale;
      const maxH = zone.height * TEXTURE_SIZE * logo.scale;
      const fitScale = Math.min(maxW / (imgW * aspectX), maxH / imgH);

      this.fabricCanvas.add(
        new fabric.FabricImage(logoSource, {
          left: zoneCenterX,
          top: zoneCenterY,
          originX: 'center',
          originY: 'center',
          scaleX: fitScale * aspectX,
          scaleY: fitScale,
          angle: logo.rotation,
          opacity: logo.opacity,
        })
      );
    }

    // 8. Free custom texts placed anywhere on the jersey
    for (const ct of config.customTexts ?? []) {
      const anchor = this.resolveTextZoneAnchor(ct.zone, zones);
      this.addDecoratedText({
        text: ct.text,
        left: (anchor.cx + ct.offsetX * anchor.travelX) * TEXTURE_SIZE,
        top: (anchor.cy + ct.offsetY * anchor.travelY) * TEXTURE_SIZE,
        fontSize: ct.fontSize,
        fontFamily: ct.fontFamily,
        color: ct.color,
        strokeColor: ct.strokeColor,
        strokeWidth: ct.strokeWidth,
        charSpacing: ct.letterSpacing,
        angle: ct.rotation,
        opacity: ct.opacity,
        aspectX: anchor.aspectX,
        decoration: ct.decoration,
      });
    }

    this.fabricCanvas.renderAll();
    syncCanvasToTexture(this.texture);
  }

  private resolveTextZoneAnchor(
    zoneId: TextZoneId,
    zones: UvZones
  ): { cx: number; cy: number; travelX: number; travelY: number; aspectX: number } {
    if (zoneId === 'front_free') {
      return { cx: 0.25, cy: 0.38, travelX: 0.19, travelY: 0.24, aspectX: TORSO_UV_ASPECT };
    }
    if (zoneId === 'back_free') {
      return { cx: 0.75, cy: 0.38, travelX: 0.19, travelY: 0.24, aspectX: TORSO_UV_ASPECT };
    }
    const z = zones[zoneId] ?? DEFAULT_UV_ZONES[zoneId] ?? DEFAULT_UV_ZONES.chest_center!;
    const isSleeve = zoneId === 'sleeve_left' || zoneId === 'sleeve_right';
    return {
      cx: z.x + z.width / 2,
      cy: z.y + z.height / 2,
      travelX: z.width * 1.4,
      travelY: z.height * 1.4,
      aspectX: isSleeve ? SLEEVE_UV_ASPECT : TORSO_UV_ASPECT,
    };
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.fabricCanvas.dispose();
    this.texture.dispose();
    this.imageCache.clear();
    this.tintedCache.clear();
  }
}
