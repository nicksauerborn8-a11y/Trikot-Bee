import * as fabric from 'fabric';
import * as THREE from 'three';
import {
  DEFAULT_UV_ZONES,
  type DesignConfig,
  type UvZones,
} from '@trikot-bee/shared';
import { getManufacturerDataUrl } from './manufacturerLogos';

const TEXTURE_SIZE = 2048;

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
  private rafId: number | null = null;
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
    const shoulderTop = TEXTURE_SIZE * 0.072;
    const shoulderLen = TEXTURE_SIZE * 0.205;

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
      const sw = 18;
      const gap = 14;
      for (const seam of shoulderSeams) {
        // Center stripe straddles the seam (half on front edge, half on back edge)
        addEdgeBand(seam.frontU * TEXTURE_SIZE, seam.frontInwardDir, -4, sw / 2 + 4);
        addEdgeBand(seam.backU * TEXTURE_SIZE, seam.backInwardDir, -4, sw / 2 + 4);
        // 2nd & 3rd stripes sit symmetrically inward on front and back
        addEdgeBand(seam.frontU * TEXTURE_SIZE, seam.frontInwardDir, sw / 2 + gap, sw);
        addEdgeBand(seam.backU * TEXTURE_SIZE, seam.backInwardDir, sw / 2 + gap, sw);
      }
    } else if (shoulderTrim === 'two-stripes') {
      for (const cx of sleeveCenters) drawSleeveParallelStripes(cx, 2, 26, 18);
      const sw = 24;
      const halfGap = 9;
      for (const seam of shoulderSeams) {
        addEdgeBand(seam.frontU * TEXTURE_SIZE, seam.frontInwardDir, halfGap, sw);
        addEdgeBand(seam.backU * TEXTURE_SIZE, seam.backInwardDir, halfGap, sw);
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

  public async render(
    config: DesignConfig,
    zones: UvZones = DEFAULT_UV_ZONES
  ): Promise<void> {
    if (this.disposed) return;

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
      this.fabricCanvas.add(
        new fabric.FabricText(config.back.playerNumber.trim(), {
          left: TEXTURE_SIZE * 0.25,
          top: TEXTURE_SIZE * 0.305,
          originX: 'center',
          originY: 'center',
          fontFamily: config.back.fontFamily,
          fontSize: 96,
          fontWeight: '700',
          fill: config.back.textColor,
          stroke: config.back.strokeWidth > 0 ? config.back.strokeColor : undefined,
          strokeWidth: config.back.strokeWidth * 0.6,
        })
      );
    }

    if (config.collarText.trim()) {
      this.fabricCanvas.add(
        new fabric.FabricText(config.collarText.trim().toUpperCase(), {
          left: TEXTURE_SIZE * 0.75,
          top: TEXTURE_SIZE * 0.112,
          originX: 'center',
          originY: 'center',
          fontFamily: config.back.fontFamily,
          fontSize: 28,
          fontWeight: '700',
          charSpacing: 140,
          fill: config.back.textColor,
        })
      );
    }

    // 5. Back typography (Player Name & Back Number on back panel u in [0.52..0.98])
    const backCenterX = TEXTURE_SIZE * 0.75;
    if (config.back.playerName.trim()) {
      this.fabricCanvas.add(
        new fabric.FabricText(config.back.playerName.trim().toUpperCase(), {
          left: backCenterX,
          top: TEXTURE_SIZE * 0.22,
          originX: 'center',
          originY: 'center',
          fontFamily: config.back.fontFamily,
          fontSize: 76,
          fontWeight: '700',
          charSpacing: 80,
          fill: config.back.textColor,
          stroke: config.back.strokeWidth > 0 ? config.back.strokeColor : undefined,
          strokeWidth: config.back.strokeWidth * 1.2,
        })
      );
    }

    if (config.back.playerNumber.trim()) {
      this.fabricCanvas.add(
        new fabric.FabricText(config.back.playerNumber.trim(), {
          left: backCenterX,
          top: TEXTURE_SIZE * 0.41,
          originX: 'center',
          originY: 'center',
          fontFamily: config.back.fontFamily,
          fontSize: Math.round(350 * config.back.numberScale),
          fontWeight: '700',
          fill: config.back.textColor,
          stroke: config.back.strokeWidth > 0 ? config.back.strokeColor : undefined,
          strokeWidth: config.back.strokeWidth * 2,
        })
      );
    }

    // 6. Manufacturer mark (built-in SVG or custom uploaded HST logo) + user placed logos
    const mfgUrl =
      config.manufacturer === 'custom'
        ? config.customManufacturerLogoUrl ?? null
        : getManufacturerDataUrl(config.manufacturer, config.manufacturerLogoColor);

    const [mfgImg, ...loadedLogos] = await Promise.all([
      mfgUrl && config.manufacturerLogoPosition !== 'hidden'
        ? this.loadImage(mfgUrl)
        : Promise.resolve(null),
      ...config.logos.map(async (logo) => ({
        logo,
        img: await this.loadImage(logo.assetUrl),
      })),
    ]);

    if (this.disposed) return;

    if (mfgImg && config.manufacturerLogoPosition !== 'hidden') {
      const mfgZone =
        config.manufacturerLogoPosition === 'chest_center'
          ? { x: 0.215, y: 0.205, width: 0.07, height: 0.055 }
          : (zones.chest_right ?? DEFAULT_UV_ZONES.chest_right);
      const imgW = mfgImg.naturalWidth || mfgImg.width;
      const imgH = mfgImg.naturalHeight || mfgImg.height;
      if (mfgZone && imgW && imgH) {
        const maxW = mfgZone.width * TEXTURE_SIZE * 0.92;
        const maxH = mfgZone.height * TEXTURE_SIZE * 0.92;
        const fitScale = Math.min(maxW / imgW, maxH / imgH);
        this.fabricCanvas.add(
          new fabric.FabricImage(mfgImg, {
            left: (mfgZone.x + mfgZone.width / 2) * TEXTURE_SIZE,
            top: (mfgZone.y + mfgZone.height / 2) * TEXTURE_SIZE,
            originX: 'center',
            originY: 'center',
            scaleX: fitScale,
            scaleY: fitScale,
          })
        );
      }
    }

    for (const { logo, img } of loadedLogos) {
      if (!img) continue;
      const zone = zones[logo.zone] ?? DEFAULT_UV_ZONES[logo.zone];
      if (!zone) continue;
      const imgW = img.naturalWidth || img.width;
      const imgH = img.naturalHeight || img.height;
      if (!imgW || !imgH) continue;

      const zoneCenterX = (zone.x + zone.width / 2 + logo.offsetX * zone.width) * TEXTURE_SIZE;
      const zoneCenterY = (zone.y + zone.height / 2 + logo.offsetY * zone.height) * TEXTURE_SIZE;

      const maxW = zone.width * TEXTURE_SIZE * logo.scale;
      const maxH = zone.height * TEXTURE_SIZE * logo.scale;
      const fitScale = Math.min(maxW / imgW, maxH / imgH);

      this.fabricCanvas.add(
        new fabric.FabricImage(img, {
          left: zoneCenterX,
          top: zoneCenterY,
          originX: 'center',
          originY: 'center',
          scaleX: fitScale,
          scaleY: fitScale,
          angle: logo.rotation,
          opacity: logo.opacity,
        })
      );
    }

    this.fabricCanvas.renderAll();
    syncCanvasToTexture(this.texture);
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
  }
}
