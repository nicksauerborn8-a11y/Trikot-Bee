import * as fabric from 'fabric';
import * as THREE from 'three';
import {
  DEFAULT_UV_ZONES,
  type DesignConfig,
  type FontFamily,
  type LogoTintMode,
  type TextDecoration,
  type TextFillMode,
  type TextZoneId,
  type UvZones,
} from '@trikot-bee/shared';
import { tintImageElement } from './backgroundRemoval';
import { getManufacturerDataUrl } from './manufacturerLogos';

const TEXTURE_SIZE = 2048;
const RELIEF_SIZE = 1024;
const RELIEF_SCALE = RELIEF_SIZE / TEXTURE_SIZE;
// Pre-compensates torso UV-X circumferential stretch vs vertical UV-Y height (~1.98 / 2.67) for true 1:1 proportions
const TORSO_UV_ASPECT = 0.72;
const SLEEVE_UV_ASPECT = 0.94;

/**
 * Returns the normalized UV panel clip rectangle for a logo or text zone so no graphic
 * can ever spill across UV island boundaries (e.g. from chest onto sleeves or back).
 */
export function getUvPanelClipRect(
  zone: TextZoneId
): { x: number; y: number; width: number; height: number } {
  if (zone === 'sleeve_left') {
    return { x: 0.015, y: 0.715, width: 0.47, height: 0.215 };
  }
  if (zone === 'sleeve_right') {
    return { x: 0.515, y: 0.715, width: 0.47, height: 0.215 };
  }
  if (zone === 'neck_back' || zone === 'back_lower' || zone === 'back_free') {
    return { x: 0.515, y: 0.068, width: 0.47, height: 0.638 };
  }
  return { x: 0.015, y: 0.068, width: 0.47, height: 0.638 };
}

export function getOverlayPanelRects(
  target: 'front' | 'back' | 'all'
): Array<{ x: number; y: number; width: number; height: number }> {
  const front = { x: 0.015, y: 0.068, width: 0.47, height: 0.638 };
  const back = { x: 0.515, y: 0.068, width: 0.47, height: 0.638 };
  const sleeveL = { x: 0.015, y: 0.715, width: 0.47, height: 0.215 };
  const sleeveR = { x: 0.515, y: 0.715, width: 0.47, height: 0.215 };
  if (target === 'front') return [front];
  if (target === 'back') return [back];
  return [front, back, sleeveL, sleeveR];
}

/**
 * Computes the UEFA/DFL-compliant single-coloured plain number zone rectangle on the back UV panel
 * (centred around the 2-digit number with +2 cm top and +3 cm bottom/left/right statutory clear margins).
 */
export function getBackNumberZoneRect(numberScale = 1): {
  left: number;
  top: number;
  width: number;
  height: number;
} {
  const scale = Math.max(0.6, Math.min(1.4, numberScale));
  const centerX = TEXTURE_SIZE * 0.75;
  const centerY = TEXTURE_SIZE * 0.41;
  const digitHalfH = 142 * scale;
  const digitW = 286 * scale;
  const top = Math.max(TEXTURE_SIZE * 0.14, centerY - digitHalfH - 36);
  const bottom = Math.min(TEXTURE_SIZE * 0.67, centerY + digitHalfH + 54);
  const width = Math.min(TEXTURE_SIZE * 0.36, digitW + 96);
  return {
    left: centerX - width / 2,
    top,
    width,
    height: bottom - top,
  };
}

/**
 * Persistent texture update without reallocating GPU memory.
 */
export function syncCanvasToTexture(texture: THREE.CanvasTexture): void {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false; // Standard for glTF/GLB & procedural UV coordinates
  texture.needsUpdate = true;
}

/**
 * Generates all Fabric objects representing the selected jersey pattern within a UV panel.
 * Extracted at module scope so unit tests can verify 100% pattern branch coverage without WebGL.
 */
export function buildPatternObjects(
  config: DesignConfig,
  panelX: number,
  panelY: number,
  panelW: number,
  panelH: number
): fabric.FabricObject[] {
  const { pattern, accentColor, secondaryAccentColor, patternScale, patternOpacity } = config;
  if (pattern === 'solid' || patternOpacity <= 0) return [];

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
    } else if (pattern === 'tricolor-band') {
      const bandH = panelH * 0.19 * Math.min(1.4, patternScale);
      const bandY = panelY + panelH * 0.34;
      const stripeH = bandH / 3;
      const bandColors = [accentColor, secondaryAccentColor, config.trimColor || '#EAB308'];
      bandColors.forEach((fill, idx) => {
        objects.push(
          new fabric.Rect({
            left: panelX,
            top: bandY + idx * stripeH,
            width: panelW,
            height: stripeH + 0.5,
            fill,
            opacity: patternOpacity,
          })
        );
      });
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
            { x: panelX - 40, y: panelY - 30 },
            { x: panelX + sashW, y: panelY - 30 },
            { x: panelX + panelW + 40, y: panelY + panelH + 30 },
            { x: panelX + panelW - sashW, y: panelY + panelH + 30 },
          ],
          { fill: accentColor, opacity: patternOpacity }
        ),
        new fabric.Polygon(
          [
            { x: panelX + sashW + 14, y: panelY - 30 },
            { x: panelX + sashW + 34, y: panelY - 30 },
            { x: panelX + panelW + 60, y: panelY + panelH + 30 },
            { x: panelX + panelW + 40, y: panelY + panelH + 30 },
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
            { x: panelX - 30, y: panelY - 30 },
            { x: panelX + w1, y: panelY - 30 },
            { x: panelX + panelW + 30, y: panelY + panelH + 30 },
            { x: panelX + panelW - w1, y: panelY + panelH + 30 },
          ],
          { fill: accentColor, opacity: patternOpacity }
        ),
        new fabric.Polygon(
          [
            { x: panelX + w1 + 22, y: panelY - 30 },
            { x: panelX + w1 + 22 + w2, y: panelY - 30 },
            { x: panelX + panelW + 52 + w2, y: panelY + panelH + 30 },
            { x: panelX + panelW + 52, y: panelY + panelH + 30 },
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
    } else if (pattern === 'sunset-hoops') {
      const bands = Math.max(5, Math.round(8 / patternScale));
      const step = panelH / bands;
      const hoopGrad = new fabric.Gradient({
        type: 'linear',
        gradientUnits: 'pixels',
        coords: { x1: 0, y1: 0, x2: panelW, y2: 0 },
        colorStops: [
          { offset: 0, color: accentColor },
          { offset: 1, color: secondaryAccentColor },
        ],
      });
      for (let i = 0; i < bands; i++) {
        const progress = i / Math.max(1, bands - 1);
        const h = step * (0.22 + progress * 0.52);
        objects.push(
          new fabric.Rect({
            left: panelX,
            top: panelY + i * step + (step - h) * 0.5,
            width: panelW,
            height: h,
            fill: hoopGrad,
            opacity: patternOpacity * (0.45 + progress * 0.5),
          })
        );
      }
    } else if (pattern === 'halftone-dots') {
      const cols = Math.max(10, Math.round(16 / patternScale));
      const step = panelW / cols;
      const rows = Math.ceil(panelH / step);
      for (let r = 0; r < rows; r++) {
        const prog = r / Math.max(1, rows - 1);
        const radius = step * 0.4 * Math.max(0.14, 1 - prog * 0.82);
        for (let c = 0; c < cols; c++) {
          const offsetX = r % 2 === 1 ? step * 0.5 : 0;
          const cx = panelX + c * step + step * 0.5 + offsetX;
          const cy = panelY + r * step + step * 0.5;
          objects.push(
            new fabric.Circle({
              left: cx - radius,
              top: cy - radius,
              radius,
              fill: (r + c) % 5 === 0 ? secondaryAccentColor : accentColor,
              opacity: patternOpacity * (0.92 - prog * 0.45),
            })
          );
        }
      }
    } else if (pattern === 'geometric-triangles') {
      const cols = Math.max(4, Math.round(6 / patternScale));
      const cellW = panelW / cols;
      const cellH = cellW * 0.92;
      const rows = Math.ceil(panelH / cellH) + 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = panelX + c * cellW;
          const y = panelY + r * cellH;
          const h1 = (r * 19 + c * 31) % 5;
          const h2 = (r * 23 + c * 13) % 5;
          if (h1 > 1) {
            objects.push(
              new fabric.Polygon(
                [
                  { x, y },
                  { x: x + cellW, y },
                  { x: x + cellW * 0.5, y: y + cellH },
                ],
                {
                  fill: h1 === 4 ? secondaryAccentColor : accentColor,
                  opacity: patternOpacity * (h1 === 2 ? 0.35 : 0.72),
                }
              )
            );
          }
          if (h2 > 1) {
            objects.push(
              new fabric.Polygon(
                [
                  { x: x + cellW * 0.5, y: y + cellH },
                  { x: x + cellW, y },
                  { x: x + cellW * 1.5, y: y + cellH },
                ],
                {
                  fill: h2 === 4 ? secondaryAccentColor : accentColor,
                  opacity: patternOpacity * (h2 === 2 ? 0.28 : 0.62),
                }
              )
            );
          }
        }
      }
    } else if (pattern === 'marble-veins') {
      const veins = 9;
      for (let i = 0; i < veins; i++) {
        const pts: Array<{ x: number; y: number }> = [];
        const baseX = panelX + (i / veins) * panelW;
        for (let s = 0; s <= 14; s++) {
          const t = s / 14;
          const x =
            baseX +
            Math.sin(t * Math.PI * 2.4 + i * 1.3) * 85 * patternScale +
            (t - 0.5) * panelW * 0.35;
          const y = panelY + t * panelH;
          pts.push({ x, y });
        }
        objects.push(
          new fabric.Polyline(pts, {
            fill: 'transparent',
            stroke: i % 3 === 0 ? secondaryAccentColor : accentColor,
            strokeWidth: i % 2 === 0 ? 7 : 3.5,
            opacity: patternOpacity * (i % 3 === 0 ? 0.68 : 0.42),
          })
        );
      }
    } else if (pattern === 'cyber-circuit') {
      const lanes = Math.max(5, Math.round(8 / patternScale));
      const stepX = panelW / lanes;
      for (let i = 0; i < lanes; i++) {
        const sx = panelX + i * stepX + stepX * 0.5;
        const jog = ((i % 2 === 0 ? 1 : -1) * stepX) * 0.45;
        const y1 = panelY + panelH * (0.18 + (i % 3) * 0.08);
        const y2 = panelY + panelH * (0.48 + ((i + 1) % 3) * 0.09);
        const y3 = panelY + panelH * (0.78 - (i % 2) * 0.12);
        const col = i % 3 === 0 ? secondaryAccentColor : accentColor;
        objects.push(
          new fabric.Polyline(
            [
              { x: sx, y: panelY },
              { x: sx, y: y1 },
              { x: sx + jog, y: y1 + Math.abs(jog) },
              { x: sx + jog, y: y2 },
              { x: sx, y: y2 + Math.abs(jog) },
              { x: sx, y: y3 },
            ],
            {
              fill: 'transparent',
              stroke: col,
              strokeWidth: 5,
              opacity: patternOpacity * 0.78,
            }
          ),
          new fabric.Circle({
            left: sx - 10,
            top: y3 - 10,
            radius: 10,
            fill: col,
            opacity: patternOpacity * 0.9,
          })
        );
      }
    } else if (pattern === 'art-deco') {
      const cell = Math.max(90, 140 * patternScale);
      const cols = Math.ceil(panelW / cell) + 1;
      const rows = Math.ceil(panelH / (cell * 0.7)) + 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = panelX + c * cell + (r % 2 === 1 ? cell * 0.5 : 0);
          const cy = panelY + r * cell * 0.7 + cell * 0.5;
          for (let ring = 1; ring <= 3; ring++) {
            const rad = (cell * 0.48 * ring) / 3;
            const pts: Array<{ x: number; y: number }> = [];
            for (let k = 0; k <= 10; k++) {
              const a = Math.PI + (k / 10) * Math.PI;
              pts.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad });
            }
            objects.push(
              new fabric.Polyline(pts, {
                fill: 'transparent',
                stroke: ring === 2 ? secondaryAccentColor : accentColor,
                strokeWidth: 4,
                opacity: patternOpacity * 0.74,
              })
            );
          }
        }
      }
    } else if (pattern === 'herringbone') {
      const cols = Math.max(6, Math.round(10 / patternScale));
      const colW = panelW / cols;
      const rowH = colW * 0.8;
      const rows = Math.ceil(panelH / rowH) + 2;
      for (let r = -1; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = panelX + c * colW;
          const y = panelY + r * rowH;
          const slope = c % 2 === 0 ? rowH * 0.65 : -rowH * 0.65;
          const yStart = c % 2 === 0 ? y : y + rowH * 0.65;
          objects.push(
            new fabric.Polygon(
              [
                { x, y: yStart },
                { x: x + colW, y: yStart + slope },
                { x: x + colW, y: yStart + slope + rowH * 0.45 },
                { x, y: yStart + rowH * 0.45 },
              ],
              {
                fill: (r + c) % 4 === 0 ? secondaryAccentColor : accentColor,
                opacity: patternOpacity * ((r + c) % 2 === 0 ? 0.72 : 0.36),
              }
            )
          );
        }
      }
    } else if (pattern === 'zebra-organic') {
      const stripes = Math.max(6, Math.round(10 / patternScale));
      const dy = panelH / stripes;
      for (let i = 0; i < stripes; i++) {
        const y0 = panelY + i * dy;
        const pts: Array<{ x: number; y: number }> = [];
        for (let s = 0; s <= 10; s++) {
          const t = s / 10;
          const x = panelX + t * panelW;
          const wave = Math.sin(t * Math.PI * 2.5 + i * 1.4) * dy * 0.35;
          pts.push({ x, y: y0 + wave });
        }
        for (let s = 10; s >= 0; s--) {
          const t = s / 10;
          const x = panelX + t * panelW;
          const wave = Math.sin(t * Math.PI * 2.5 + i * 1.4) * dy * 0.35;
          const pinch = dy * (0.28 + 0.25 * Math.abs(Math.cos(t * Math.PI * 1.8 + i)));
          pts.push({ x, y: y0 + wave + pinch });
        }
        objects.push(
          new fabric.Polygon(pts, {
            fill: i % 3 === 0 ? secondaryAccentColor : accentColor,
            opacity: patternOpacity * 0.78,
          })
        );
      }
    } else if (pattern === 'color-block-yoke') {
      const yokeH = panelH * 0.34 * Math.min(1.35, patternScale);
      objects.push(
        new fabric.Rect({
          left: panelX,
          top: panelY,
          width: panelW,
          height: yokeH,
          fill: accentColor,
          opacity: patternOpacity,
        }),
        new fabric.Rect({
          left: panelX,
          top: panelY + yokeH,
          width: panelW,
          height: 14,
          fill: secondaryAccentColor,
          opacity: patternOpacity,
        })
      );
    } else if (pattern === 'v-chest-insert') {
      const dropY = panelY + panelH * 0.42 * Math.min(1.25, patternScale);
      const midX = panelX + panelW * 0.5;
      objects.push(
        new fabric.Polygon(
          [
            { x: panelX, y: panelY },
            { x: panelX + panelW, y: panelY },
            { x: midX, y: dropY },
          ],
          { fill: accentColor, opacity: patternOpacity }
        ),
        new fabric.Polyline(
          [
            { x: panelX, y: panelY + 8 },
            { x: midX, y: dropY + 12 },
            { x: panelX + panelW, y: panelY + 8 },
          ],
          {
            fill: 'transparent',
            stroke: secondaryAccentColor,
            strokeWidth: 14,
            opacity: patternOpacity,
          }
        )
      );
    } else if (pattern === 'diagonal-fade') {
      const diagGrad = new fabric.Gradient({
        type: 'linear',
        gradientUnits: 'pixels',
        coords: { x1: 0, y1: 0, x2: panelW, y2: panelH },
        colorStops: [
          { offset: 0, color: config.baseColor },
          { offset: 0.5, color: accentColor },
          { offset: 1, color: secondaryAccentColor },
        ],
      });
      objects.push(
        new fabric.Rect({
          left: panelX,
          top: panelY,
          width: panelW,
          height: panelH,
          fill: diagGrad,
          opacity: patternOpacity,
        })
      );
    } else if (pattern === 'mosaic-tiles') {
      const size = Math.max(36, 56 * patternScale);
      const cols = Math.ceil(panelW / size);
      const rows = Math.ceil(panelH / size);
      const gap = 5;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const hash = (r * 29 + c * 43) % 7;
          if (hash < 2) continue;
          objects.push(
            new fabric.Rect({
              left: panelX + c * size + gap / 2,
              top: panelY + r * size + gap / 2,
              width: size - gap,
              height: size - gap,
              rx: 4,
              ry: 4,
              fill: hash >= 5 ? secondaryAccentColor : accentColor,
              opacity: patternOpacity * (hash % 2 === 0 ? 0.72 : 0.4),
            })
          );
        }
      }
    } else if (pattern === 'aurora-ribbons') {
      const ribbonGrad = new fabric.Gradient({
        type: 'linear',
        gradientUnits: 'pixels',
        coords: { x1: 0, y1: 0, x2: panelW, y2: panelH * 0.4 },
        colorStops: [
          { offset: 0, color: accentColor },
          { offset: 0.5, color: secondaryAccentColor },
          { offset: 1, color: accentColor },
        ],
      });
      for (let i = 0; i < 4; i++) {
        const yBase = panelY + panelH * (0.14 + i * 0.19);
        const h = panelH * 0.11 * patternScale;
        const pts: Array<{ x: number; y: number }> = [];
        for (let s = 0; s <= 10; s++) {
          const t = s / 10;
          pts.push({
            x: panelX + t * panelW,
            y: yBase + Math.sin(t * Math.PI * 1.8 + i) * 55,
          });
        }
        for (let s = 10; s >= 0; s--) {
          const t = s / 10;
          pts.push({
            x: panelX + t * panelW,
            y: yBase + h + Math.sin(t * Math.PI * 1.8 + i) * 55,
          });
        }
        objects.push(
          new fabric.Polygon(pts, {
            fill: ribbonGrad,
            opacity: patternOpacity * (0.42 + (i % 2) * 0.24),
          })
        );
      }
    } else if (pattern === 'starburst-crest') {
      const cx = panelX + panelW * 0.5;
      const cy = panelY + panelH * 0.34;
      const points = Math.max(10, Math.round(16 / patternScale));
      const outerR = Math.max(panelW, panelH) * 0.65;
      const innerR = outerR * 0.18;
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < points * 2; i++) {
        const a = (i / (points * 2)) * Math.PI * 2;
        const r = i % 2 === 0 ? outerR : innerR;
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      }
      objects.push(
        new fabric.Polygon(pts, {
          fill: accentColor,
          opacity: patternOpacity * 0.55,
        }),
        new fabric.Circle({
          left: cx - innerR * 0.7,
          top: cy - innerR * 0.7,
          radius: innerR * 0.7,
          fill: 'transparent',
          stroke: secondaryAccentColor,
          strokeWidth: 8,
          opacity: patternOpacity * 0.85,
        })
      );
    } else if (pattern.startsWith('xmas-')) {
      const addStar = (
        cx: number,
        cy: number,
        outerR: number,
        innerR: number,
        points: number,
        fill: string,
        opacity: number
      ) => {
        const pts: Array<{ x: number; y: number }> = [];
        for (let i = 0; i < points * 2; i++) {
          const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
          const r = i % 2 === 0 ? outerR : innerR;
          pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
        }
        objects.push(new fabric.Polygon(pts, { fill, opacity }));
      };

      const addSnowflake = (cx: number, cy: number, r: number, color: string, opacity: number) => {
        const strokeWidth = Math.max(2, r * 0.1);
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          const px = -sin;
          const py = cos;
          if (k < 3) {
            objects.push(
              new fabric.Line([cx - cos * r, cy - sin * r, cx + cos * r, cy + sin * r], {
                stroke: color,
                strokeWidth,
                strokeLineCap: 'round',
                opacity,
              })
            );
          }
          const bDist = r * 0.56;
          const bLen = r * 0.28;
          objects.push(
            new fabric.Polyline(
              [
                { x: cx + cos * (bDist - bLen * 0.5) + px * bLen * 0.6, y: cy + sin * (bDist - bLen * 0.5) + py * bLen * 0.6 },
                { x: cx + cos * (bDist + bLen * 0.35), y: cy + sin * (bDist + bLen * 0.35) },
                { x: cx + cos * (bDist - bLen * 0.5) - px * bLen * 0.6, y: cy + sin * (bDist - bLen * 0.5) - py * bLen * 0.6 },
              ],
              {
                fill: 'transparent',
                stroke: color,
                strokeWidth: Math.max(1.5, strokeWidth * 0.8),
                strokeLineCap: 'round',
                opacity,
              }
            )
          );
        }
      };

      const addStitchZigzag = (
        yTop: number,
        amp: number,
        stepX: number,
        stroke: string,
        strokeWidth: number,
        opacity: number
      ) => {
        const pts: Array<{ x: number; y: number }> = [];
        const steps = Math.ceil(panelW / stepX) + 1;
        for (let i = 0; i <= steps; i++) {
          pts.push({
            x: panelX + i * stepX,
            y: yTop + (i % 2 === 0 ? 0 : amp),
          });
        }
        objects.push(
          new fabric.Polyline(pts, {
            fill: 'transparent',
            stroke,
            strokeWidth,
            opacity,
          })
        );
      };

      if (pattern === 'xmas-snowflakes') {
        const step = Math.max(84, 128 * patternScale);
        const rows = Math.ceil(panelH / step) + 1;
        const cols = Math.ceil(panelW / step) + 1;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cx = panelX + (c + (r % 2 === 1 ? 0.5 : 0)) * step;
            const cy = panelY + (r + 0.45) * step;
            const big = (r + c) % 2 === 0;
            addSnowflake(
              cx,
              cy,
              step * (big ? 0.28 : 0.2),
              big ? accentColor : secondaryAccentColor,
              patternOpacity * (big ? 0.88 : 0.68)
            );
            objects.push(
              new fabric.Circle({
                left: cx + step * 0.42 - 4,
                top: cy + step * 0.38 - 4,
                radius: 4,
                fill: secondaryAccentColor,
                opacity: patternOpacity * 0.55,
              })
            );
          }
        }
      } else if (pattern === 'xmas-nordic-knit' || pattern === 'xmas-reindeer-knit') {
        const bandY = panelY + panelH * 0.32;
        const bandH = panelH * 0.34 * Math.min(1.3, Math.max(0.75, patternScale));
        const unit = Math.max(36, 48 * patternScale);

        // Top & bottom knitted framing bars + dotted stitch stripes
        for (const edgeY of [bandY, bandY + bandH]) {
          objects.push(
            new fabric.Rect({
              left: panelX,
              top: edgeY - 6,
              width: panelW,
              height: 10,
              fill: secondaryAccentColor,
              opacity: patternOpacity * 0.9,
            })
          );
          const stitches = Math.ceil(panelW / 24);
          for (let s = 0; s < stitches; s++) {
            objects.push(
              new fabric.Rect({
                left: panelX + s * 24 + 4,
                top: edgeY + (edgeY === bandY ? 10 : -22),
                width: 12,
                height: 8,
                fill: accentColor,
                opacity: patternOpacity * 0.85,
              })
            );
          }
        }

        // Upper & lower zigzag chevron stitch rows
        addStitchZigzag(bandY + bandH * 0.14, 24, unit * 0.7, accentColor, 9, patternOpacity * 0.88);
        addStitchZigzag(bandY + bandH * 0.78, 24, unit * 0.7, accentColor, 9, patternOpacity * 0.88);

        // Central motif row: Nordic knit snowflakes or geometric stag/reindeer diamonds
        const midY = bandY + bandH * 0.5;
        const count = Math.max(3, Math.round(panelW / (unit * 2.1)));
        const spacing = panelW / count;
        for (let i = 0; i < count; i++) {
          const cx = panelX + (i + 0.5) * spacing;
          if (pattern === 'xmas-nordic-knit') {
            addSnowflake(cx, midY, spacing * 0.28, accentColor, patternOpacity * 0.92);
            addStar(
              cx + spacing * 0.5,
              midY,
              spacing * 0.14,
              spacing * 0.06,
              4,
              secondaryAccentColor,
              patternOpacity * 0.88
            );
          } else {
            // Stylized geometric knit reindeer inside faceted diamond frame
            const r = spacing * 0.3;
            objects.push(
              new fabric.Polygon(
                [
                  { x: cx - r * 0.42, y: midY + r * 0.55 },
                  { x: cx - r * 0.42, y: midY + r * 0.05 },
                  { x: cx + r * 0.25, y: midY + r * 0.05 },
                  { x: cx + r * 0.25, y: midY - r * 0.3 },
                  { x: cx + r * 0.55, y: midY - r * 0.35 },
                  { x: cx + r * 0.48, y: midY - r * 0.18 },
                  { x: cx + r * 0.36, y: midY + r * 0.12 },
                  { x: cx + r * 0.36, y: midY + r * 0.55 },
                  { x: cx + r * 0.2, y: midY + r * 0.55 },
                  { x: cx + r * 0.2, y: midY + r * 0.24 },
                  { x: cx - r * 0.24, y: midY + r * 0.24 },
                  { x: cx - r * 0.24, y: midY + r * 0.55 },
                ],
                { fill: accentColor, opacity: patternOpacity * 0.92 }
              ),
              new fabric.Polyline(
                [
                  { x: cx + r * 0.15, y: midY - r * 0.65 },
                  { x: cx + r * 0.28, y: midY - r * 0.32 },
                  { x: cx + r * 0.48, y: midY - r * 0.68 },
                ],
                {
                  fill: 'transparent',
                  stroke: secondaryAccentColor,
                  strokeWidth: 7,
                  opacity: patternOpacity * 0.92,
                }
              )
            );
            addStar(
              cx + spacing * 0.5,
              midY,
              spacing * 0.15,
              spacing * 0.06,
              8,
              secondaryAccentColor,
              patternOpacity * 0.85
            );
          }
        }
      } else if (pattern === 'xmas-pine-trees') {
        // Silhouetted winter pine trees rising along the hem + starry sky sparks above
        const treeW = Math.max(85, 130 * patternScale);
        const count = Math.ceil(panelW / (treeW * 0.72)) + 1;
        const horizonY = panelY + panelH * 0.94;
        for (let i = 0; i < count; i++) {
          const cx = panelX + i * (treeW * 0.72);
          const h = panelH * (i % 2 === 0 ? 0.42 : 0.32);
          const w = treeW * (i % 2 === 0 ? 1 : 0.82);
          const baseY = horizonY;
          objects.push(
            new fabric.Polygon(
              [
                { x: cx, y: baseY - h },
                { x: cx + w * 0.24, y: baseY - h * 0.62 },
                { x: cx + w * 0.12, y: baseY - h * 0.62 },
                { x: cx + w * 0.38, y: baseY - h * 0.32 },
                { x: cx + w * 0.2, y: baseY - h * 0.32 },
                { x: cx + w * 0.5, y: baseY },
                { x: cx - w * 0.5, y: baseY },
                { x: cx - w * 0.2, y: baseY - h * 0.32 },
                { x: cx - w * 0.38, y: baseY - h * 0.32 },
                { x: cx - w * 0.12, y: baseY - h * 0.62 },
                { x: cx - w * 0.24, y: baseY - h * 0.62 },
              ],
              {
                fill: i % 2 === 0 ? accentColor : secondaryAccentColor,
                opacity: patternOpacity * (i % 2 === 0 ? 0.88 : 0.58),
              }
            )
          );
          if (i % 3 === 1) {
            addStar(
              cx,
              baseY - h - 22,
              14,
              5,
              4,
              secondaryAccentColor,
              patternOpacity * 0.85
            );
          }
        }
        // Soft snowdrift ridge along the lower hem
        objects.push(
          new fabric.Rect({
            left: panelX,
            top: horizonY - 12,
            width: panelW,
            height: panelH * 0.09,
            fill: secondaryAccentColor,
            opacity: patternOpacity * 0.25,
          })
        );
      } else if (pattern === 'xmas-candy-cane') {
        const pitch = Math.max(76, 118 * patternScale);
        const stripeW = pitch * 0.36;
        const trimW = Math.max(5, pitch * 0.06);
        for (let x = panelX - panelH; x < panelX + panelW + panelH; x += pitch) {
          objects.push(
            new fabric.Polygon(
              [
                { x, y: panelY },
                { x: x + stripeW, y: panelY },
                { x: x + stripeW + panelH * 0.72, y: panelY + panelH },
                { x: x + panelH * 0.72, y: panelY + panelH },
              ],
              { fill: accentColor, opacity: patternOpacity * 0.92 }
            ),
            new fabric.Polygon(
              [
                { x: x + stripeW + 8, y: panelY },
                { x: x + stripeW + 8 + trimW, y: panelY },
                { x: x + stripeW + 8 + trimW + panelH * 0.72, y: panelY + panelH },
                { x: x + stripeW + 8 + panelH * 0.72, y: panelY + panelH },
              ],
              { fill: secondaryAccentColor, opacity: patternOpacity * 0.85 }
            )
          );
        }
      } else if (pattern === 'xmas-starry-night') {
        const step = Math.max(92, 142 * patternScale);
        const rows = Math.ceil(panelH / step) + 1;
        const cols = Math.ceil(panelW / step) + 1;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const hash = (r * 19 + c * 31) % 5;
            const cx = panelX + (c + (r % 2 === 1 ? 0.45 : 0.1)) * step;
            const cy = panelY + (r + 0.35) * step;
            if (hash === 0) {
              addStar(cx, cy, step * 0.3, step * 0.08, 8, accentColor, patternOpacity * 0.92);
            } else if (hash <= 2) {
              addStar(
                cx,
                cy,
                step * 0.18,
                step * 0.05,
                4,
                secondaryAccentColor,
                patternOpacity * 0.78
              );
            } else {
              objects.push(
                new fabric.Circle({
                  left: cx - 5,
                  top: cy - 5,
                  radius: 5,
                  fill: secondaryAccentColor,
                  opacity: patternOpacity * 0.65,
                })
              );
            }
          }
        }
      } else if (pattern === 'xmas-gift-ribbon') {
        const midX = panelX + panelW * 0.5;
        const bandY = panelY + panelH * 0.3;
        const w = Math.max(54, 88 * patternScale);
        const edge = Math.max(6, w * 0.11);
        // Vertical + horizontal festive ribbon cross with metallic trim borders
        objects.push(
          new fabric.Rect({
            left: midX - w * 0.5 - edge,
            top: panelY,
            width: w + edge * 2,
            height: panelH,
            fill: secondaryAccentColor,
            opacity: patternOpacity * 0.92,
          }),
          new fabric.Rect({
            left: panelX,
            top: bandY - w * 0.5 - edge,
            width: panelW,
            height: w + edge * 2,
            fill: secondaryAccentColor,
            opacity: patternOpacity * 0.92,
          }),
          new fabric.Rect({
            left: midX - w * 0.5,
            top: panelY,
            width: w,
            height: panelH,
            fill: accentColor,
            opacity: patternOpacity,
          }),
          new fabric.Rect({
            left: panelX,
            top: bandY - w * 0.5,
            width: panelW,
            height: w,
            fill: accentColor,
            opacity: patternOpacity,
          })
        );
        // Faceted gift-bow loops right on chest cross
        for (const dir of [-1, 1] as const) {
          objects.push(
            new fabric.Polygon(
              [
                { x: midX, y: bandY },
                { x: midX + dir * w * 1.15, y: bandY - w * 0.62 },
                { x: midX + dir * w * 1.25, y: bandY + w * 0.15 },
              ],
              {
                fill: secondaryAccentColor,
                stroke: accentColor,
                strokeWidth: 4,
                opacity: patternOpacity,
              }
            )
          );
        }
      } else if (pattern === 'xmas-holly-diamonds') {
        const step = Math.max(78, 114 * patternScale);
        const rows = Math.ceil(panelH / step) + 2;
        const cols = Math.ceil(panelW / step) + 2;
        for (let i = -rows; i < cols + rows; i++) {
          const xStart = panelX + i * step;
          objects.push(
            new fabric.Line([xStart, panelY, xStart + panelH, panelY + panelH], {
              stroke: accentColor,
              strokeWidth: 5,
              opacity: patternOpacity * 0.72,
            }),
            new fabric.Line([xStart, panelY + panelH, xStart + panelH, panelY], {
              stroke: accentColor,
              strokeWidth: 5,
              opacity: patternOpacity * 0.72,
            })
          );
        }
        // Three-berry festive holly clusters at grid intersections
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cx = panelX + (c + (r % 2 === 1 ? 0.5 : 0)) * step;
            const cy = panelY + r * (step * 0.5);
            for (const [dx, dy] of [
              [-7, 4],
              [7, 4],
              [0, -7],
            ] as const) {
              objects.push(
                new fabric.Circle({
                  left: cx + dx - 5,
                  top: cy + dy - 5,
                  radius: 5,
                  fill: secondaryAccentColor,
                  opacity: patternOpacity * 0.92,
                })
              );
            }
          }
        }
      } else if (pattern === 'xmas-santa-belt') {
        const midX = panelX + panelW * 0.5;
        const placketW = Math.max(46, 68 * patternScale);
        const beltY = panelY + panelH * 0.6;
        const beltH = Math.max(70, 96 * patternScale);
        const buckleW = beltH * 1.18;
        // Center fur placket + crisp gold trim lines
        objects.push(
          new fabric.Rect({
            left: midX - placketW * 0.5,
            top: panelY,
            width: placketW,
            height: panelH,
            fill: '#FFFFFF',
            opacity: patternOpacity * 0.92,
          }),
          new fabric.Rect({
            left: midX - placketW * 0.5 - 4,
            top: panelY,
            width: 4,
            height: panelH,
            fill: secondaryAccentColor,
            opacity: patternOpacity * 0.85,
          }),
          new fabric.Rect({
            left: midX + placketW * 0.5,
            top: panelY,
            width: 4,
            height: panelH,
            fill: secondaryAccentColor,
            opacity: patternOpacity * 0.85,
          }),
          // Bold belt across lower torso
          new fabric.Rect({
            left: panelX,
            top: beltY - beltH * 0.5,
            width: panelW,
            height: beltH,
            fill: accentColor,
            opacity: patternOpacity,
          }),
          // Metallic belt buckle frame
          new fabric.Rect({
            left: midX - buckleW * 0.5,
            top: beltY - beltH * 0.62,
            width: buckleW,
            height: beltH * 1.24,
            rx: 10,
            ry: 10,
            fill: 'transparent',
            stroke: secondaryAccentColor,
            strokeWidth: 16,
            opacity: patternOpacity,
          }),
          new fabric.Rect({
            left: midX - 6,
            top: beltY - beltH * 0.56,
            width: 12,
            height: beltH * 1.12,
            fill: secondaryAccentColor,
            opacity: patternOpacity,
          })
        );
      } else if (pattern === 'xmas-nutcracker') {
        const midX = panelX + panelW * 0.5;
        const ribSpan = panelW * 0.44 * Math.min(1.25, patternScale);
        // Vertical royal center placket with trim
        objects.push(
          new fabric.Rect({
            left: midX - 10,
            top: panelY,
            width: 20,
            height: panelH,
            fill: secondaryAccentColor,
            opacity: patternOpacity * 0.88,
          })
        );
        // Ceremonial braided gold chest bars & twin button medallions (kept below crest row)
        const rows = 5;
        for (let r = 0; r < rows; r++) {
          const ry = panelY + panelH * (0.34 + r * 0.115);
          const taper = 1 - r * 0.11;
          const bw = ribSpan * taper;
          objects.push(
            new fabric.Rect({
              left: midX - bw * 0.5,
              top: ry - 8,
              width: bw,
              height: 16,
              rx: 8,
              ry: 8,
              fill: accentColor,
              opacity: patternOpacity * 0.94,
            }),
            new fabric.Circle({
              left: midX - bw * 0.5 - 11,
              top: ry - 11,
              radius: 11,
              fill: secondaryAccentColor,
              stroke: accentColor,
              strokeWidth: 4,
              opacity: patternOpacity,
            }),
            new fabric.Circle({
              left: midX + bw * 0.5 - 11,
              top: ry - 11,
              radius: 11,
              fill: secondaryAccentColor,
              stroke: accentColor,
              strokeWidth: 4,
              opacity: patternOpacity,
            })
          );
        }
        // Contrasting ceremonial hem sash
        objects.push(
          new fabric.Rect({
            left: panelX,
            top: panelY + panelH * 0.9,
            width: panelW,
            height: panelH * 0.04,
            fill: accentColor,
            opacity: patternOpacity * 0.9,
          })
        );
      } else if (pattern === 'xmas-ugly-sweater') {
        const rowTop = panelY + panelH * 0.28;
        const unit = Math.max(30, 44 * patternScale);
        // Row 1 & 5: double knitted borders + zigzag
        addStitchZigzag(rowTop, 20, unit * 0.6, accentColor, 8, patternOpacity * 0.9);
        addStitchZigzag(rowTop + panelH * 0.42, 20, unit * 0.6, accentColor, 8, patternOpacity * 0.9);
        // Row 2: festive mini diamond chain
        const cols = Math.ceil(panelW / unit) + 1;
        for (let c = 0; c < cols; c++) {
          const cx = panelX + (c + 0.5) * unit;
          const dy = rowTop + panelH * 0.11;
          objects.push(
            new fabric.Polygon(
              [
                { x: cx, y: dy - unit * 0.34 },
                { x: cx + unit * 0.34, y: dy },
                { x: cx, y: dy + unit * 0.34 },
                { x: cx - unit * 0.34, y: dy },
              ],
              {
                fill: c % 2 === 0 ? secondaryAccentColor : accentColor,
                opacity: patternOpacity * 0.88,
              }
            )
          );
        }
        // Row 3: alternating pine trees and snowflakes across middle band
        const midRowY = rowTop + panelH * 0.26;
        const itemStep = unit * 1.65;
        const itemCols = Math.max(3, Math.ceil(panelW / itemStep));
        for (let i = 0; i < itemCols; i++) {
          const cx = panelX + (i + 0.5) * itemStep;
          if (i % 2 === 0) {
            addSnowflake(cx, midRowY, itemStep * 0.3, accentColor, patternOpacity * 0.92);
          } else {
            const h = itemStep * 0.62;
            const w = itemStep * 0.58;
            objects.push(
              new fabric.Polygon(
                [
                  { x: cx, y: midRowY - h * 0.5 },
                  { x: cx + w * 0.5, y: midRowY + h * 0.5 },
                  { x: cx - w * 0.5, y: midRowY + h * 0.5 },
                ],
                { fill: secondaryAccentColor, opacity: patternOpacity * 0.9 }
              )
            );
          }
        }
      } else if (pattern === 'xmas-baubles') {
        const count = Math.max(4, Math.round(6 / patternScale));
        const step = panelW / count;
        for (let i = 0; i < count; i++) {
          const cx = panelX + (i + 0.5) * step;
          const dropLen = panelH * (0.34 + ((i * 37) % 5) * 0.085);
          const cy = panelY + dropLen;
          const r = Math.min(46, step * 0.32 * patternScale);
          // Delicate hanging cord
          objects.push(
            new fabric.Line([cx, panelY + panelH * 0.14, cx, cy - r], {
              stroke: accentColor,
              strokeWidth: 4,
              opacity: patternOpacity * 0.85,
            }),
            new fabric.Rect({
              left: cx - r * 0.22,
              top: cy - r - 10,
              width: r * 0.44,
              height: 12,
              fill: accentColor,
              opacity: patternOpacity,
            }),
            new fabric.Circle({
              left: cx - r,
              top: cy - r,
              radius: r,
              fill: i % 2 === 0 ? accentColor : secondaryAccentColor,
              stroke: accentColor,
              strokeWidth: 4,
              opacity: patternOpacity * 0.92,
            }),
            // Specular highlight crescent + equator band
            new fabric.Circle({
              left: cx - r * 0.5,
              top: cy - r * 0.5,
              radius: r * 0.22,
              fill: '#FFFFFF',
              opacity: patternOpacity * 0.55,
            })
          );
        }
      } else if (pattern === 'xmas-gingerbread') {
        const bandCount = Math.max(3, Math.round(5 / patternScale));
        const gap = panelH / (bandCount + 1);
        for (let r = 1; r <= bandCount; r++) {
          const yTop = panelY + r * gap - 14;
          addStitchZigzag(
            yTop,
            26 * patternScale,
            42 * patternScale,
            accentColor,
            10,
            patternOpacity * 0.92
          );
          if (r < bandCount) {
            const dotCols = Math.ceil(panelW / 76);
            for (let c = 0; c < dotCols; c++) {
              objects.push(
                new fabric.Circle({
                  left: panelX + (c + 0.5) * 76 - 9,
                  top: yTop + gap * 0.5 - 9,
                  radius: 9,
                  fill: c % 2 === 0 ? secondaryAccentColor : accentColor,
                  opacity: patternOpacity * 0.88,
                })
              );
            }
          }
        }
      } else if (pattern === 'xmas-tartan-festive') {
        const unit = Math.max(110, 165 * patternScale);
        const broadW = unit * 0.34;
        for (let x = panelX; x < panelX + panelW; x += unit) {
          objects.push(
            new fabric.Rect({
              left: x,
              top: panelY,
              width: broadW,
              height: panelH,
              fill: accentColor,
              opacity: patternOpacity * 0.48,
            }),
            new fabric.Rect({
              left: x + broadW + 14,
              top: panelY,
              width: 6,
              height: panelH,
              fill: secondaryAccentColor,
              opacity: patternOpacity * 0.78,
            })
          );
        }
        for (let y = panelY; y < panelY + panelH; y += unit) {
          objects.push(
            new fabric.Rect({
              left: panelX,
              top: y,
              width: panelW,
              height: broadW,
              fill: accentColor,
              opacity: patternOpacity * 0.45,
            }),
            new fabric.Rect({
              left: panelX,
              top: y + broadW + 14,
              width: panelW,
              height: 6,
              fill: secondaryAccentColor,
              opacity: patternOpacity * 0.78,
            })
          );
        }
      } else if (pattern === 'xmas-aurora-winter') {
        const layers = 4;
        for (let l = 0; l < layers; l++) {
          const baseY = panelY + panelH * (0.34 + l * 0.14);
          const pts: Array<{ x: number; y: number }> = [];
          const steps = 18;
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            pts.push({
              x: panelX + t * panelW,
              y: baseY + Math.sin(t * Math.PI * 2 + l * 1.1) * (46 * patternScale),
            });
          }
          for (let i = steps; i >= 0; i--) {
            const t = i / steps;
            pts.push({
              x: panelX + t * panelW,
              y:
                baseY +
                46 * patternScale +
                Math.sin(t * Math.PI * 2 + l * 1.1) * (46 * patternScale),
            });
          }
          objects.push(
            new fabric.Polygon(pts, {
              fill: l % 2 === 0 ? accentColor : secondaryAccentColor,
              opacity: patternOpacity * (0.48 - l * 0.06),
            })
          );
        }
        for (let i = 0; i < 14; i++) {
          addStar(
            panelX + ((i * 73 + 29) % 95) * (panelW / 100),
            panelY + ((i * 41 + 17) % 38) * (panelH / 100),
            12,
            4,
            4,
            '#FFFFFF',
            patternOpacity * 0.8
          );
        }
      } else if (pattern === 'xmas-snow-flurry') {
        const count = Math.max(18, Math.round(32 / patternScale));
        for (let i = 0; i < count; i++) {
          const cx = panelX + (((i * 97 + 19) % 100) / 100) * panelW;
          const cy = panelY + (((i * 61 + 11) % 100) / 100) * panelH;
          if (i % 4 === 0) {
            addSnowflake(cx, cy, 24 * patternScale, accentColor, patternOpacity * 0.88);
          } else {
            const r = (4 + (i % 4) * 3) * patternScale;
            objects.push(
              new fabric.Circle({
                left: cx - r,
                top: cy - r,
                radius: r,
                fill: i % 2 === 0 ? accentColor : secondaryAccentColor,
                opacity: patternOpacity * 0.72,
              })
            );
          }
        }
      } else if (pattern === 'xmas-bells-wreath') {
        const step = Math.max(115, 160 * patternScale);
        const rows = Math.ceil(panelH / step) + 1;
        const cols = Math.ceil(panelW / step) + 1;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cx = panelX + (c + (r % 2 === 1 ? 0.5 : 0.15)) * step;
            const cy = panelY + (r + 0.45) * step;
            const wr = step * 0.3;
            objects.push(
              new fabric.Circle({
                left: cx - wr,
                top: cy - wr,
                radius: wr,
                fill: 'transparent',
                stroke: accentColor,
                strokeWidth: 7,
                opacity: patternOpacity * 0.86,
              }),
              // Bell silhouette inside wreath
              new fabric.Polygon(
                [
                  { x: cx, y: cy - wr * 0.45 },
                  { x: cx + wr * 0.34, y: cy + wr * 0.25 },
                  { x: cx - wr * 0.34, y: cy + wr * 0.25 },
                ],
                { fill: accentColor, opacity: patternOpacity * 0.92 }
              ),
              new fabric.Circle({
                left: cx - 6,
                top: cy + wr * 0.24,
                radius: 6,
                fill: secondaryAccentColor,
                opacity: patternOpacity,
              })
            );
          }
        }
      } else if (pattern === 'xmas-winter-village') {
        const horizonY = panelY + panelH * 0.94;
        const houseW = Math.max(76, 112 * patternScale);
        const count = Math.ceil(panelW / houseW) + 1;
        // Rolling snow drift base
        objects.push(
          new fabric.Rect({
            left: panelX,
            top: horizonY - 22,
            width: panelW,
            height: panelH * 0.08,
            fill: accentColor,
            opacity: patternOpacity * 0.35,
          })
        );
        for (let i = 0; i < count; i++) {
          const x0 = panelX + i * houseW;
          const h = panelH * (0.14 + (i % 3) * 0.055);
          const roofH = h * 0.52;
          const bodyTop = horizonY - h;
          const midX = x0 + houseW * 0.45;
          // House gable & roof
          objects.push(
            new fabric.Polygon(
              [
                { x: x0 + 6, y: horizonY },
                { x: x0 + 6, y: bodyTop + roofH },
                { x: midX, y: bodyTop },
                { x: x0 + houseW * 0.88, y: bodyTop + roofH },
                { x: x0 + houseW * 0.88, y: horizonY },
              ],
              { fill: accentColor, opacity: patternOpacity * 0.85 }
            ),
            // Warm glowing cabin window
            new fabric.Rect({
              left: midX - 11,
              top: bodyTop + roofH + 14,
              width: 22,
              height: 26,
              fill: secondaryAccentColor,
              opacity: patternOpacity * 0.95,
            })
          );
        }
        // Starry snow sky above skyline
        for (let i = 0; i < 16; i++) {
          const sx = panelX + (((i * 83 + 17) % 98) / 100) * panelW;
          const sy = panelY + (((i * 37 + 9) % 58) / 100) * panelH;
          objects.push(
            new fabric.Circle({
              left: sx - 4,
              top: sy - 4,
              radius: 4,
              fill: accentColor,
              opacity: patternOpacity * 0.72,
            })
          );
        }
      }
    }

  for (const obj of objects) {
    obj.clipPath = clipPath;
  }
  return objects;
}

/**
 * Manages an offscreen 2D HTML5 Canvas backed by Fabric.js StaticCanvas
 * feeding a persistent THREE.CanvasTexture + 3D relief bump/clearcoat CanvasTexture
 * throttled via requestAnimationFrame, with offscreen pattern-layer caching.
 */
export class UvCanvasManager {
  private readonly canvasEl: HTMLCanvasElement;
  private readonly fabricCanvas: fabric.StaticCanvas;
  private readonly reliefCanvas: HTMLCanvasElement;
  private readonly reliefCtx: CanvasRenderingContext2D;
  private readonly patternCacheCanvas: HTMLCanvasElement;
  private readonly patternCacheCtx: CanvasRenderingContext2D;
  private patternCacheKey = '';
  public readonly texture: THREE.CanvasTexture;
  public readonly reliefTexture: THREE.CanvasTexture;
  private readonly imageCache = new Map<string, HTMLImageElement>();
  private readonly tintedCache = new Map<string, HTMLCanvasElement>();
  private readonly maskCache = new Map<string, HTMLCanvasElement>();
  private rafId: number | null = null;
  private renderSeq = 0;
  private pendingRender: { config: DesignConfig; zones: UvZones; skipBadges: boolean } | null = null;
  private disposed = false;
  private readonly onRendered?: () => void;

  constructor(onRendered?: () => void) {
    this.onRendered = onRendered;
    this.canvasEl = document.createElement('canvas');
    this.canvasEl.width = TEXTURE_SIZE;
    this.canvasEl.height = TEXTURE_SIZE;

    this.fabricCanvas = new fabric.StaticCanvas(this.canvasEl, {
      width: TEXTURE_SIZE,
      height: TEXTURE_SIZE,
      renderOnAddRemove: false,
      enableRetinaScaling: false,
    });

    this.patternCacheCanvas = document.createElement('canvas');
    this.patternCacheCanvas.width = TEXTURE_SIZE;
    this.patternCacheCanvas.height = TEXTURE_SIZE;
    this.patternCacheCtx = this.patternCacheCanvas.getContext('2d')!;

    this.reliefCanvas = document.createElement('canvas');
    this.reliefCanvas.width = RELIEF_SIZE;
    this.reliefCanvas.height = RELIEF_SIZE;
    this.reliefCtx = this.reliefCanvas.getContext('2d')!;

    this.texture = new THREE.CanvasTexture(this.canvasEl);
    this.texture.anisotropy = 8;
    syncCanvasToTexture(this.texture);

    this.reliefTexture = new THREE.CanvasTexture(this.reliefCanvas);
    this.reliefTexture.anisotropy = 4;
    this.reliefTexture.colorSpace = THREE.NoColorSpace;
    this.reliefTexture.flipY = false;
    this.reliefTexture.needsUpdate = true;
  }

  public scheduleRender(
    config: DesignConfig,
    zones: UvZones = DEFAULT_UV_ZONES,
    skipBadges = false
  ): void {
    if (this.disposed) return;
    this.pendingRender = { config, zones, skipBadges };

    if (this.rafId !== null) return;
    this.rafId = window.requestAnimationFrame(() => {
      this.rafId = null;
      if (this.disposed || !this.pendingRender) return;
      const { config: nextConfig, zones: nextZones, skipBadges: nextSkip } = this.pendingRender;
      this.pendingRender = null;
      void this.render(nextConfig, nextZones, nextSkip);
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

  private getWhiteSilhouette(img: HTMLImageElement, cacheKey: string): HTMLCanvasElement {
    const cached = this.maskCache.get(cacheKey);
    if (cached) return cached;

    const iw = img.naturalWidth || img.width || 64;
    const ih = img.naturalHeight || img.height || 64;
    const scale = Math.min(1, 256 / Math.max(iw, ih));
    const w = Math.max(2, Math.round(iw * scale));
    const h = Math.max(2, Math.round(ih * scale));

    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, w, h);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);

    if (this.maskCache.size > 40) {
      this.maskCache.clear();
    }
    this.maskCache.set(cacheKey, c);
    return c;
  }

  private stampReliefSprite(
    img: HTMLImageElement,
    cacheKey: string,
    centerX: number,
    centerY: number,
    drawW: number,
    drawH: number,
    angleDeg: number,
    opacity: number,
    clipRect: { x: number; y: number; width: number; height: number }
  ): void {
    const mask = this.getWhiteSilhouette(img, cacheKey);
    const ctx = this.reliefCtx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(
      clipRect.x * RELIEF_SIZE,
      clipRect.y * RELIEF_SIZE,
      clipRect.width * RELIEF_SIZE,
      clipRect.height * RELIEF_SIZE
    );
    ctx.clip();

    ctx.translate(centerX * RELIEF_SCALE, centerY * RELIEF_SCALE);
    if (angleDeg !== 0) {
      ctx.rotate((angleDeg * Math.PI) / 180);
    }
    ctx.globalAlpha = Math.max(0.15, opacity);
    const rw = drawW * RELIEF_SCALE;
    const rh = drawH * RELIEF_SCALE;
    // Bevel halo + raised face creates authentic 3D embroidered/heat-pressed badge contour
    ctx.shadowColor = 'rgba(220, 220, 220, 0.92)';
    ctx.shadowBlur = 4;
    ctx.drawImage(mask, -rw / 2, -rh / 2, rw, rh);
    ctx.shadowBlur = 0;
    ctx.drawImage(mask, -rw / 2, -rh / 2, rw, rh);
    ctx.restore();
  }

  private drawCustomOverlay(
    img: HTMLImageElement,
    overlay: NonNullable<DesignConfig['customOverlay']>
  ): void {
    const imgW = img.naturalWidth || img.width;
    const imgH = img.naturalHeight || img.height;
    if (!imgW || !imgH) return;

    const panelRects = getOverlayPanelRects(overlay.target);
    for (const rect of panelRects) {
      const px = Math.round(rect.x * TEXTURE_SIZE);
      const py = Math.round(rect.y * TEXTURE_SIZE);
      const pw = Math.round(rect.width * TEXTURE_SIZE);
      const ph = Math.round(rect.height * TEXTURE_SIZE);

      const pCanvas = document.createElement('canvas');
      pCanvas.width = pw;
      pCanvas.height = ph;
      const ctx = pCanvas.getContext('2d')!;

      const isSleeve = rect.y > 0.7;
      const aspectX = isSleeve ? SLEEVE_UV_ASPECT : TORSO_UV_ASPECT;
      const cx = pw * (0.5 + overlay.offsetX * 0.5);
      const cy = ph * (0.5 + overlay.offsetY * 0.5);

      ctx.save();
      ctx.translate(cx, cy);
      if (overlay.rotation !== 0) {
        ctx.rotate((overlay.rotation * Math.PI) / 180);
      }

      if (overlay.repeat) {
        const pat = ctx.createPattern(img, 'repeat');
        if (pat) {
          const baseFit = Math.max(pw * 0.35 / (imgW * aspectX), ph * 0.35 / imgH);
          const sx = baseFit * aspectX * overlay.scale;
          const sy = baseFit * overlay.scale;
          if (typeof pat.setTransform === 'function' && typeof DOMMatrix !== 'undefined') {
            pat.setTransform(new DOMMatrix().scale(sx, sy));
          }
          ctx.fillStyle = pat;
          ctx.fillRect(-pw * 1.5, -ph * 1.5, pw * 3, ph * 3);
        }
      } else {
        const coverScale = Math.max(pw / (imgW * aspectX), ph / imgH) * overlay.scale;
        const dw = imgW * aspectX * coverScale;
        const dh = imgH * coverScale;
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      }
      ctx.restore();

      this.fabricCanvas.add(
        new fabric.FabricImage(pCanvas, {
          left: px,
          top: py,
          opacity: overlay.opacity,
          globalCompositeOperation: overlay.blendMode,
        })
      );
    }
  }

  private drawPatternOnPanel(
    config: DesignConfig,
    panelX: number,
    panelY: number,
    panelW: number,
    panelH: number
  ): void {
    const objects = buildPatternObjects(config, panelX, panelY, panelW, panelH);
    for (const obj of objects) {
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
    const { shoulderTrim, trimColor } = config;
    // 'three-stripes' and 'two-stripes' are rendered as continuous 3D sewn fabric ribbons in ThreeJerseyViewport
    if (shoulderTrim === 'none' || shoulderTrim === 'three-stripes' || shoulderTrim === 'two-stripes') {
      return;
    }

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

    if (shoulderTrim === 'chevrons') {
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
    mode: LogoTintMode,
    colors?: readonly string[],
    angle?: number
  ): HTMLImageElement | HTMLCanvasElement {
    if (mode === 'none') return img;
    const colorKey = mode === 'gradient' ? `${(colors ?? []).join(',')}|${angle ?? 90}` : color;
    const cacheKey = `${keyUrl}|${mode}|${colorKey}`;
    const hit = this.tintedCache.get(cacheKey);
    if (hit) return hit;
    const canvas = tintImageElement(img, color, mode, colors, angle);
    if (this.tintedCache.size > 48) this.tintedCache.clear();
    this.tintedCache.set(cacheKey, canvas);
    return canvas;
  }

  private sampleGradientHex(colors: readonly string[], t: number): string {
    const clamped = Math.max(0, Math.min(1, t));
    const parsed = colors.map((hex) => {
      const clean = /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex.slice(1) : '111111';
      return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16),
      ] as const;
    });
    const pos = clamped * (parsed.length - 1);
    const i0 = Math.floor(pos);
    const i1 = Math.min(parsed.length - 1, i0 + 1);
    const f = pos - i0;
    const c0 = parsed[i0]!;
    const c1 = parsed[i1]!;
    const toHex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
    return `#${toHex(c0[0] + (c1[0] - c0[0]) * f)}${toHex(c0[1] + (c1[1] - c0[1]) * f)}${toHex(c0[2] + (c1[2] - c0[2]) * f)}`;
  }

  private createTextGradient(
    w: number,
    h: number,
    colors: readonly string[],
    angle = 90
  ): fabric.Gradient<'linear'> {
    const rad = (angle * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const halfSpan = Math.abs(dx) * (w / 2) + Math.abs(dy) * (h / 2);
    const cx = w / 2;
    const cy = h / 2;
    return new fabric.Gradient({
      type: 'linear',
      gradientUnits: 'pixels',
      coords: {
        x1: cx - dx * halfSpan,
        y1: cy - dy * halfSpan,
        x2: cx + dx * halfSpan,
        y2: cy + dy * halfSpan,
      },
      colorStops: colors.map((c, i) => ({
        offset: colors.length > 1 ? i / (colors.length - 1) : 0,
        color: c,
      })),
    });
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
    fillMode?: TextFillMode;
    gradientColors?: readonly string[];
    gradientAngle?: number;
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
      fillMode = 'solid',
      gradientColors,
      gradientAngle = 90,
    } = opts;
    if (!text.trim()) return;

    const useGradient = fillMode === 'gradient' && (gradientColors?.length ?? 0) >= 2;
    const gradPalette = useGradient ? gradientColors!.slice(0, 6) : null;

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

      const radGrad = (gradientAngle * Math.PI) / 180;
      const gCos = Math.cos(radGrad);
      const gSin = Math.sin(radGrad);
      const pts = chars.map((_, idx) => {
        const thetaDeg = -totalSpanDeg / 2 + idx * stepDeg;
        const rad = (thetaDeg * Math.PI) / 180;
        return {
          thetaDeg,
          x: Math.sin(rad) * radius,
          y: (1 - Math.cos(rad)) * radius - fontSize * 0.25,
        };
      });
      const projs = pts.map((p) => p.x * gCos + p.y * gSin);
      const minProj = Math.min(...projs);
      const maxProj = Math.max(...projs);
      const projSpan = maxProj - minProj;

      chars.forEach((ch, idx) => {
        const pt = pts[idx]!;
        const tChar =
          projSpan > 1e-3
            ? (projs[idx]! - minProj) / projSpan
            : chars.length > 1
              ? idx / (chars.length - 1)
              : 0.5;
        const charColor = gradPalette ? this.sampleGradientHex(gradPalette, tChar) : color;
        group.add(
          new fabric.FabricText(ch, {
            left: pt.x,
            top: pt.y,
            originX: 'center',
            originY: 'center',
            angle: pt.thetaDeg,
            fontFamily,
            fontSize,
            fontWeight: '700',
            fill: charColor,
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

    const probe = new fabric.FabricText(text, { ...baseProps });
    const textW = Math.max(20, probe.width ?? fontSize * text.length * 0.6);
    const textH = Math.max(20, probe.height ?? fontSize * 1.15);
    const mainFill: string | fabric.Gradient<'linear'> = gradPalette
      ? this.createTextGradient(textW, textH, gradPalette, gradientAngle)
      : color;

    if (decoration === 'banner') {
      const bw = Math.max(120, textW * aspectX + fontSize * 0.9);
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

    if (decoration === 'crest-badge') {
      const bw = Math.max(120, textW * aspectX + fontSize * 0.95);
      const bh = fontSize * 1.65;
      const hw = bw / 2;
      const hh = bh / 2;
      const crest = new fabric.Polygon(
        [
          { x: -hw, y: -hh },
          { x: hw, y: -hh },
          { x: hw, y: hh * 0.32 },
          { x: 0, y: hh * 1.12 },
          { x: -hw, y: hh * 0.32 },
        ],
        {
          left,
          top,
          originX: 'center',
          originY: 'center',
          fill: strokeColor,
          stroke: color,
          strokeWidth: Math.max(3, strokeWidth + 2),
          angle,
          opacity: opacity * 0.92,
        }
      );
      this.fabricCanvas.add(crest);
    }

    if (decoration === 'double-outline') {
      this.fabricCanvas.add(
        new fabric.FabricText(text, {
          ...baseProps,
          fill: mainFill,
          stroke: color,
          strokeWidth: strokeWidth * 2 + 8,
        }),
        new fabric.FabricText(text, {
          ...baseProps,
          fill: mainFill,
          stroke: strokeColor,
          strokeWidth: strokeWidth + 4,
        })
      );
    }

    if (decoration === '3d-extrude') {
      const steps = 5;
      const stepOff = Math.max(1.8, fontSize * 0.022);
      for (let s = steps; s >= 1; s--) {
        this.fabricCanvas.add(
          new fabric.FabricText(text, {
            ...baseProps,
            left: left + s * stepOff * aspectX,
            top: top + s * stepOff,
            fill: strokeColor,
            stroke: strokeColor,
            strokeWidth: Math.max(1, strokeWidth),
          })
        );
      }
    }

    if (decoration === 'outline-only') {
      this.fabricCanvas.add(
        new fabric.FabricText(text, {
          ...baseProps,
          fill: 'transparent',
          stroke: mainFill,
          strokeWidth: Math.max(3, strokeWidth + fontSize * 0.055),
        })
      );
      return;
    }

    if (decoration === 'split-tone') {
      const topClip = new fabric.Rect({
        left: -textW,
        top: -textH,
        width: textW * 2,
        height: textH,
        originX: 'left',
        originY: 'top',
      });
      const botClip = new fabric.Rect({
        left: -textW,
        top: 0,
        width: textW * 2,
        height: textH,
        originX: 'left',
        originY: 'top',
      });
      this.fabricCanvas.add(
        new fabric.FabricText(text, {
          ...baseProps,
          fill: mainFill,
          stroke: strokeWidth > 0 ? strokeColor : undefined,
          strokeWidth,
          clipPath: topClip,
        }),
        new fabric.FabricText(text, {
          ...baseProps,
          fill: strokeColor === color ? '#D97706' : strokeColor,
          stroke: strokeWidth > 0 ? color : undefined,
          strokeWidth,
          clipPath: botClip,
        })
      );
      return;
    }

    const mainText = new fabric.FabricText(text, {
      ...baseProps,
      fill: mainFill,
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

    if (decoration === 'pro-stripe') {
      this.fabricCanvas.add(
        new fabric.FabricText(text, {
          ...baseProps,
          fill: 'transparent',
          stroke: strokeColor,
          strokeWidth: Math.max(2, fontSize * 0.045),
        }),
        new fabric.FabricText(text, {
          ...baseProps,
          fill: 'transparent',
          stroke: color,
          strokeWidth: Math.max(1, fontSize * 0.018),
        })
      );
    }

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
      const approxW = Math.max(110, textW * aspectX);
      const lineY = top + fontSize * 0.68;
      this.fabricCanvas.add(
        new fabric.Rect({
          left,
          top: lineY,
          originX: 'center',
          originY: 'center',
          width: approxW,
          height: Math.max(4, Math.round(fontSize * 0.09)),
          fill: mainFill,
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
    zones: UvZones = DEFAULT_UV_ZONES,
    skipBadges = false
  ): Promise<void> {
    if (this.disposed) return;
    const seq = ++this.renderSeq;

    // Preload images & Google Fonts BEFORE clearing canvas to prevent async flicker & selection races
    const mfgUrl =
      skipBadges
        ? null
        : config.manufacturer === 'custom'
          ? config.customManufacturerLogoUrl ?? null
          : getManufacturerDataUrl(config.manufacturer, config.manufacturerLogoColor, {
              mode: config.manufacturerLogoMode,
              colors: config.manufacturerLogoColors,
              style: config.manufacturerLogoGradientStyle,
              angle: config.manufacturerLogoGradientAngle,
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

    const [mfgImg, overlayImg, loadedLogos] = await Promise.all([
      !skipBadges && mfgUrl && config.manufacturerLogoPosition !== 'hidden'
        ? this.loadImage(mfgUrl)
        : Promise.resolve(null),
      config.customOverlay?.assetUrl
        ? this.loadImage(config.customOverlay.assetUrl)
        : Promise.resolve(null),
      skipBadges
        ? Promise.resolve([])
        : Promise.all(
            config.logos.map(async (logo) => ({
              logo,
              img: await this.loadImage(logo.assetUrl),
            }))
          ),
      fontLoadPromise,
    ]);

    if (this.disposed || seq !== this.renderSeq) return;

    this.reliefCtx.clearRect(0, 0, RELIEF_SIZE, RELIEF_SIZE);
    this.fabricCanvas.clear();

    const patternKey = [
      config.baseColor,
      config.sleeveColor || config.baseColor,
      config.accentColor,
      config.secondaryAccentColor,
      config.pattern,
      config.patternScale,
      config.patternOpacity,
      config.sleevePattern ? '1' : '0',
    ].join('|');

    if (patternKey === this.patternCacheKey) {
      this.fabricCanvas.add(
        new fabric.FabricImage(this.patternCacheCanvas, {
          left: 0,
          top: 0,
        })
      );
    } else {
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

      this.fabricCanvas.renderAll();
      this.patternCacheCtx.clearRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
      this.patternCacheCtx.drawImage(this.canvasEl, 0, 0);
      this.patternCacheKey = patternKey;
    }

    // 2b. Full-panel custom artwork overlay (user graphic across front / back / whole jersey)
    if (overlayImg && config.customOverlay) {
      this.drawCustomOverlay(overlayImg, config.customOverlay);
    }

    // 2c. UEFA/DFL mandatory single-coloured back number zone ("Nummernfeld" / "Freier Rücken")
    const numberZone = config.back.numberZone ?? 'number-box';
    if (numberZone === 'plain-back') {
      this.fabricCanvas.add(
        new fabric.Rect({
          left: TEXTURE_SIZE * 0.5,
          top: TEXTURE_SIZE * 0.06,
          width: TEXTURE_SIZE * 0.5,
          height: TEXTURE_SIZE * 0.65,
          fill: config.baseColor,
        })
      );
    } else if (numberZone === 'number-box') {
      if (config.back.playerNumber.trim()) {
        const nb = getBackNumberZoneRect(config.back.numberScale);
        this.fabricCanvas.add(
          new fabric.Rect({
            left: nb.left,
            top: nb.top,
            width: nb.width,
            height: nb.height,
            rx: 18,
            ry: 18,
            fill: config.baseColor,
          })
        );
      }
      if (config.back.playerName.trim()) {
        const nameScale = config.back.nameScale ?? 1;
        const nameLen = config.back.playerName.trim().length;
        const boxW = Math.min(TEXTURE_SIZE * 0.38, Math.max(200, nameLen * 40 * nameScale + 70));
        const boxH = Math.round(76 * nameScale + 42);
        this.fabricCanvas.add(
          new fabric.Rect({
            left: TEXTURE_SIZE * 0.75 - boxW / 2,
            top: TEXTURE_SIZE * 0.22 - boxH / 2,
            width: boxW,
            height: boxH,
            rx: 12,
            ry: 12,
            fill: config.baseColor,
          })
        );
      }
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
        fillMode: config.back.fillMode,
        gradientColors: config.back.gradientColors,
        gradientAngle: config.back.gradientAngle,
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
    const stampBackFlockRelief = (txt: string, leftPx: number, topPx: number, fontSizePx: number) => {
      const ctx = this.reliefCtx;
      ctx.save();
      ctx.translate(leftPx * RELIEF_SCALE, topPx * RELIEF_SCALE);
      ctx.scale(TORSO_UV_ASPECT, 1);
      ctx.font = `700 ${Math.round(fontSizePx * RELIEF_SCALE)}px "${config.back.fontFamily}", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(185, 185, 185, 0.85)';
      ctx.shadowColor = 'rgba(165, 165, 165, 0.75)';
      ctx.shadowBlur = 2;
      ctx.fillText(txt, 0, 0);
      ctx.restore();
    };

    if (config.back.playerName.trim()) {
      const nameStr = config.back.playerName.trim().toUpperCase();
      const nameSize = Math.round(76 * (config.back.nameScale ?? 1));
      this.addDecoratedText({
        text: nameStr,
        left: backCenterX,
        top: TEXTURE_SIZE * 0.22,
        fontSize: nameSize,
        fontFamily: config.back.fontFamily,
        color: config.back.textColor,
        strokeColor: config.back.strokeColor,
        strokeWidth: config.back.strokeWidth * 1.2,
        charSpacing: 80,
        aspectX: TORSO_UV_ASPECT,
        decoration: config.back.decoration ?? 'none',
        fillMode: config.back.fillMode,
        gradientColors: config.back.gradientColors,
        gradientAngle: config.back.gradientAngle,
      });
      stampBackFlockRelief(nameStr, backCenterX, TEXTURE_SIZE * 0.22, nameSize);
    }

    if (config.back.playerNumber.trim()) {
      const numStr = config.back.playerNumber.trim();
      const numSize = Math.round(350 * config.back.numberScale);
      this.addDecoratedText({
        text: numStr,
        left: backCenterX,
        top: TEXTURE_SIZE * 0.41,
        fontSize: numSize,
        fontFamily: config.back.fontFamily,
        color: config.back.textColor,
        strokeColor: config.back.strokeColor,
        strokeWidth: config.back.strokeWidth * 2,
        aspectX: TORSO_UV_ASPECT,
        decoration:
          config.back.decoration === 'curved-arch'
            ? 'none'
            : (config.back.decoration ?? 'none'),
        fillMode: config.back.fillMode,
        gradientColors: config.back.gradientColors,
        gradientAngle: config.back.gradientAngle,
      });
      stampBackFlockRelief(numStr, backCenterX, TEXTURE_SIZE * 0.41, numSize);
    }

    // 6. Manufacturer mark (rendered via Badge3DManager on procedural cuts; 2D fallback for custom GLBs)
    if (!skipBadges && mfgImg && mfgUrl && config.manufacturerLogoPosition !== 'hidden') {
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
              config.customManufacturerLogoTintMode,
              config.customManufacturerLogoTintColors ?? config.manufacturerLogoColors,
              config.customManufacturerLogoTintAngle
            )
          : mfgImg;

      const imgW = mfgImg.naturalWidth || mfgImg.width;
      const imgH = mfgImg.naturalHeight || mfgImg.height;
      if (mfgZone && imgW && imgH) {
        const scaleMult = config.manufacturerLogoScale ?? 1;
        const maxW = mfgZone.width * TEXTURE_SIZE * 0.92 * scaleMult;
        const maxH = mfgZone.height * TEXTURE_SIZE * 0.92 * scaleMult;
        const fitScale = Math.min(maxW / (imgW * TORSO_UV_ASPECT), maxH / imgH);
        const rawU =
          mfgZone.x + mfgZone.width / 2 + (config.manufacturerLogoOffsetX ?? 0) * 0.14;
        const rawV =
          mfgZone.y + mfgZone.height / 2 + (config.manufacturerLogoOffsetY ?? 0) * 0.14;
        const posX = Math.max(0.075, Math.min(0.425, rawU)) * TEXTURE_SIZE;
        const posY = Math.max(0.14, Math.min(0.56, rawV)) * TEXTURE_SIZE;

        const mfgClip = getUvPanelClipRect(config.manufacturerLogoPosition);
        this.fabricCanvas.add(
          new fabric.FabricImage(mfgSource, {
            left: posX,
            top: posY,
            originX: 'center',
            originY: 'center',
            scaleX: fitScale * TORSO_UV_ASPECT,
            scaleY: fitScale,
            shadow: new fabric.Shadow({
              color: 'rgba(0, 0, 0, 0.30)',
              blur: 6,
              offsetX: 1.5,
              offsetY: 3,
            }),
            clipPath: new fabric.Rect({
              left: mfgClip.x * TEXTURE_SIZE,
              top: mfgClip.y * TEXTURE_SIZE,
              width: mfgClip.width * TEXTURE_SIZE,
              height: mfgClip.height * TEXTURE_SIZE,
              absolutePositioned: true,
            }),
          })
        );
        this.stampReliefSprite(
          mfgImg,
          mfgUrl,
          posX,
          posY,
          imgW * fitScale * TORSO_UV_ASPECT,
          imgH * fitScale,
          0,
          1,
          mfgClip
        );
      }
    }

    // 7. User placed logos & official patches (2D fallback only for custom GLBs; procedural uses Badge3DManager)
    if (!skipBadges) {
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
              logo.tintMode!,
              logo.tintColors,
              logo.tintGradientAngle
            )
          : img;

      const zoneCenterX = (zone.x + zone.width / 2 + logo.offsetX * zone.width) * TEXTURE_SIZE;
      const zoneCenterY = (zone.y + zone.height / 2 + logo.offsetY * zone.height) * TEXTURE_SIZE;

      const maxW = zone.width * TEXTURE_SIZE * logo.scale;
      const maxH = zone.height * TEXTURE_SIZE * logo.scale;
      const fitScale = Math.min(maxW / (imgW * aspectX), maxH / imgH);
      const logoClip = getUvPanelClipRect(logo.zone);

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
          shadow: new fabric.Shadow({
            color: 'rgba(0, 0, 0, 0.34)',
            blur: 7,
            offsetX: 2,
            offsetY: 4,
          }),
          clipPath: new fabric.Rect({
            left: logoClip.x * TEXTURE_SIZE,
            top: logoClip.y * TEXTURE_SIZE,
            width: logoClip.width * TEXTURE_SIZE,
            height: logoClip.height * TEXTURE_SIZE,
            absolutePositioned: true,
          }),
        })
      );
      this.stampReliefSprite(
        img,
        logo.assetUrl,
        zoneCenterX,
        zoneCenterY,
        imgW * fitScale * aspectX,
        imgH * fitScale,
        logo.rotation,
        logo.opacity,
        logoClip
      );
      }
    }

    // 8. Free custom texts placed anywhere on the jersey (clipped strictly to their UV panel)
    for (const ct of config.customTexts ?? []) {
      const anchor = this.resolveTextZoneAnchor(ct.zone, zones);
      const panelClip = getUvPanelClipRect(ct.zone);
      const prevLen = this.fabricCanvas.getObjects().length;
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
        fillMode: ct.fillMode,
        gradientColors: ct.gradientColors,
        gradientAngle: ct.gradientAngle,
      });
      const objs = this.fabricCanvas.getObjects();
      for (let i = prevLen; i < objs.length; i++) {
        const obj = objs[i];
        if (obj && !obj.clipPath) {
          obj.clipPath = new fabric.Rect({
            left: panelClip.x * TEXTURE_SIZE,
            top: panelClip.y * TEXTURE_SIZE,
            width: panelClip.width * TEXTURE_SIZE,
            height: panelClip.height * TEXTURE_SIZE,
            absolutePositioned: true,
          });
        }
      }
    }

    this.fabricCanvas.renderAll();
    syncCanvasToTexture(this.texture);
    this.reliefTexture.needsUpdate = true;
    this.onRendered?.();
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
    this.reliefTexture.dispose();
    this.imageCache.clear();
    this.tintedCache.clear();
    this.maskCache.clear();
  }
}
