import * as fabric from 'fabric';
import * as THREE from 'three';
import {
  DEFAULT_UV_ZONES,
  type DesignConfig,
  type UvZones,
} from '@trikot-bee/shared';

const TEXTURE_SIZE = 1024;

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
    } else if (pattern === 'sash') {
      const sashW = panelW * 0.22 * patternScale;
      objects.push(
        new fabric.Polygon(
          [
            { x: panelX - 20, y: panelY + panelH * 0.08 },
            { x: panelX + sashW, y: panelY + panelH * 0.08 },
            { x: panelX + panelW + 20, y: panelY + panelH * 0.92 },
            { x: panelX + panelW - sashW, y: panelY + panelH * 0.92 },
          ],
          {
            fill: accentColor,
            opacity: patternOpacity,
          }
        )
      );
      objects.push(
        new fabric.Polygon(
          [
            { x: panelX + sashW + 10, y: panelY + panelH * 0.08 },
            { x: panelX + sashW + 22, y: panelY + panelH * 0.08 },
            { x: panelX + panelW + 32, y: panelY + panelH * 0.92 },
            { x: panelX + panelW + 20, y: panelY + panelH * 0.92 },
          ],
          {
            fill: secondaryAccentColor,
            opacity: patternOpacity * 0.9,
          }
        )
      );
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
      // Minimalist geometric BEE honeycomb motif
      const r = 24 * patternScale;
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
          const fade = Math.max(0.15, 1 - (cy - panelY) / (panelH * 1.15));
          objects.push(
            new fabric.Polygon(pts, {
              fill: 'transparent',
              stroke: (row + col) % 5 === 0 ? secondaryAccentColor : accentColor,
              strokeWidth: 2,
              opacity: patternOpacity * fade * 0.65,
            })
          );
        }
      }
    }

    for (const obj of objects) {
      obj.clipPath = clipPath;
      this.fabricCanvas.add(obj);
    }
  }

  public async render(
    config: DesignConfig,
    zones: UvZones = DEFAULT_UV_ZONES
  ): Promise<void> {
    if (this.disposed) return;

    this.fabricCanvas.clear();
    this.fabricCanvas.backgroundColor = config.baseColor;

    // 1. Base torso + sleeves separation (Raglan uses sleeveColor distinctly)
    const sleeveFill = config.cut === 'raglan' ? config.sleeveColor : config.sleeveColor || config.baseColor;

    // Left & right sleeve regions: v in [0.71, 1.0]
    this.fabricCanvas.add(
      new fabric.Rect({
        left: 0,
        top: TEXTURE_SIZE * 0.71,
        width: TEXTURE_SIZE,
        height: TEXTURE_SIZE * 0.29,
        fill: sleeveFill,
      })
    );

    // 2. Pattern overlays on front torso [0..0.5, 0.06..0.71] and back torso [0.5..1.0, 0.06..0.71]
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

    // 3. Collar strip [v: 0..0.06]
    this.fabricCanvas.add(
      new fabric.Rect({
        left: 0,
        top: 0,
        width: TEXTURE_SIZE,
        height: TEXTURE_SIZE * 0.065,
        fill: config.collarColor,
      })
    );

    // 4. Sleeve cuff bands [v: 0.925..1.0]
    this.fabricCanvas.add(
      new fabric.Rect({
        left: 0,
        top: TEXTURE_SIZE * 0.925,
        width: TEXTURE_SIZE,
        height: TEXTURE_SIZE * 0.075,
        fill: config.cuffColor,
      })
    );

    // Subtle side seam accent lines
    this.fabricCanvas.add(
      new fabric.Rect({
        left: TEXTURE_SIZE * 0.497,
        top: TEXTURE_SIZE * 0.065,
        width: 4,
        height: TEXTURE_SIZE * 0.645,
        fill: config.accentColor,
        opacity: 0.25,
      })
    );

    // 5. Back typography (Player Name & Back Number on back panel u in [0.52..0.98])
    const backCenterX = TEXTURE_SIZE * 0.75;
    if (config.back.playerName.trim()) {
      const nameText = new fabric.FabricText(
        config.back.playerName.trim().toUpperCase(),
        {
          left: backCenterX,
          top: TEXTURE_SIZE * 0.22,
          originX: 'center',
          originY: 'center',
          fontFamily: config.back.fontFamily,
          fontSize: 38,
          fontWeight: '700',
          charSpacing: 80,
          fill: config.back.textColor,
          stroke: config.back.strokeWidth > 0 ? config.back.strokeColor : undefined,
          strokeWidth: config.back.strokeWidth * 0.6,
        }
      );
      this.fabricCanvas.add(nameText);
    }

    if (config.back.playerNumber.trim()) {
      const numberText = new fabric.FabricText(config.back.playerNumber.trim(), {
        left: backCenterX,
        top: TEXTURE_SIZE * 0.41,
        originX: 'center',
        originY: 'center',
        fontFamily: config.back.fontFamily,
        fontSize: Math.round(175 * config.back.numberScale),
        fontWeight: '700',
        fill: config.back.textColor,
        stroke: config.back.strokeWidth > 0 ? config.back.strokeColor : undefined,
        strokeWidth: config.back.strokeWidth,
      });
      this.fabricCanvas.add(numberText);
    }

    // 6. Uploaded Logos placed on defined UV zones
    const loadedLogos = await Promise.all(
      config.logos.map(async (logo) => ({
        logo,
        img: await this.loadImage(logo.assetUrl),
      }))
    );

    if (this.disposed) return;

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

      const fImg = new fabric.FabricImage(img, {
        left: zoneCenterX,
        top: zoneCenterY,
        originX: 'center',
        originY: 'center',
        scaleX: fitScale,
        scaleY: fitScale,
        angle: logo.rotation,
        opacity: logo.opacity,
      });
      this.fabricCanvas.add(fImg);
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
