import * as THREE from 'three';

export type StudioBackgroundId =
  | 'studio-light'
  | 'studio-dark'
  | 'stadium-day'
  | 'stadium-night'
  | 'locker-room'
  | 'bee-gold';

export interface StudioBackgroundPreset {
  id: StudioBackgroundId;
  label: string;
  swatch: string;
  isDark: boolean;
  shadowColor: string;
  shadowOpacity: number;
  lighting: {
    ambientIntensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    keyColor: string;
    keyIntensity: number;
    rimColor: string;
    rimIntensity: number;
    fillIntensity: number;
  };
}

export const STUDIO_BACKGROUNDS: readonly StudioBackgroundPreset[] = [
  {
    id: 'studio-light',
    label: 'Studio Hell',
    swatch: 'linear-gradient(135deg, #FFFFFF 0%, #ECEEF2 100%)',
    isDark: false,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    lighting: {
      ambientIntensity: 0.45,
      hemiSky: '#FFFFFF',
      hemiGround: '#D4D4D8',
      hemiIntensity: 0.48,
      keyColor: '#FFFFFF',
      keyIntensity: 1.08,
      rimColor: '#FFFFFF',
      rimIntensity: 0.68,
      fillIntensity: 0.24,
    },
  },
  {
    id: 'studio-dark',
    label: 'Studio Dunkel',
    swatch: 'linear-gradient(135deg, #2B2F3A 0%, #0E1015 100%)',
    isDark: true,
    shadowColor: '#000000',
    shadowOpacity: 0.55,
    lighting: {
      ambientIntensity: 0.36,
      hemiSky: '#E2E8F0',
      hemiGround: '#18181B',
      hemiIntensity: 0.42,
      keyColor: '#FFFFFF',
      keyIntensity: 1.25,
      rimColor: '#93C5FD',
      rimIntensity: 0.95,
      fillIntensity: 0.3,
    },
  },
  {
    id: 'stadium-day',
    label: 'Stadion Tag',
    swatch: 'linear-gradient(180deg, #60A5FA 0%, #BFDBFE 52%, #15803D 100%)',
    isDark: false,
    shadowColor: '#052E16',
    shadowOpacity: 0.34,
    lighting: {
      ambientIntensity: 0.48,
      hemiSky: '#DBEAFE',
      hemiGround: '#4ADE80',
      hemiIntensity: 0.52,
      keyColor: '#FFFBEB',
      keyIntensity: 1.2,
      rimColor: '#E0F2FE',
      rimIntensity: 0.62,
      fillIntensity: 0.26,
    },
  },
  {
    id: 'stadium-night',
    label: 'Flutlicht',
    swatch: 'linear-gradient(180deg, #0B1120 0%, #1E293B 55%, #064E3B 100%)',
    isDark: true,
    shadowColor: '#020617',
    shadowOpacity: 0.58,
    lighting: {
      ambientIntensity: 0.34,
      hemiSky: '#BAE6FD',
      hemiGround: '#064E3B',
      hemiIntensity: 0.44,
      keyColor: '#F0F9FF',
      keyIntensity: 1.32,
      rimColor: '#38BDF8',
      rimIntensity: 1.05,
      fillIntensity: 0.32,
    },
  },
  {
    id: 'locker-room',
    label: 'Kabine',
    swatch: 'linear-gradient(135deg, #574133 0%, #272220 100%)',
    isDark: true,
    shadowColor: '#0C0A09',
    shadowOpacity: 0.46,
    lighting: {
      ambientIntensity: 0.4,
      hemiSky: '#FEF3C7',
      hemiGround: '#44403C',
      hemiIntensity: 0.46,
      keyColor: '#FEF3C7',
      keyIntensity: 1.18,
      rimColor: '#FDE68A',
      rimIntensity: 0.78,
      fillIntensity: 0.28,
    },
  },
  {
    id: 'bee-gold',
    label: 'BEE Gold',
    swatch: 'linear-gradient(135deg, #F59E0B 0%, #1C1917 100%)',
    isDark: true,
    shadowColor: '#0C0A09',
    shadowOpacity: 0.52,
    lighting: {
      ambientIntensity: 0.38,
      hemiSky: '#FEF3C7',
      hemiGround: '#292524',
      hemiIntensity: 0.45,
      keyColor: '#FFFBEB',
      keyIntensity: 1.22,
      rimColor: '#FBBF24',
      rimIntensity: 0.92,
      fillIntensity: 0.3,
    },
  },
] as const;

export function getStudioBackgroundPreset(id: StudioBackgroundId): StudioBackgroundPreset {
  return STUDIO_BACKGROUNDS.find((bg) => bg.id === id) ?? STUDIO_BACKGROUNDS[0]!;
}

/**
 * Renders a crisp procedural studio or football environment onto a CanvasTexture for Three.js scene.background.
 * Caller must dispose the returned texture when swapping backgrounds or unmounting.
 */
export function createStudioBackgroundTexture(id: StudioBackgroundId): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (id === 'studio-light') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.06, w * 0.5, h * 0.5, w * 0.78);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.62, '#F7F8FA');
    grad.addColorStop(1, '#E8EBF0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (id === 'studio-dark') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.4, w * 0.05, w * 0.5, h * 0.5, w * 0.76);
    grad.addColorStop(0, '#2B303C');
    grad.addColorStop(0.48, '#181B22');
    grad.addColorStop(1, '#0C0E13');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle soft studio floor reflection plane
    const floor = ctx.createLinearGradient(0, h * 0.74, 0, h);
    floor.addColorStop(0, 'rgba(255,255,255,0)');
    floor.addColorStop(0.35, 'rgba(255,255,255,0.035)');
    floor.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = floor;
    ctx.fillRect(0, h * 0.74, w, h * 0.26);
  } else if (id === 'stadium-day') {
    // Bright matchday sky
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    sky.addColorStop(0, '#3B82F6');
    sky.addColorStop(0.55, '#93C5FD');
    sky.addColorStop(1, '#E0F2FE');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.65);

    // Soft sun glow
    const sun = ctx.createRadialGradient(w * 0.78, h * 0.16, 10, w * 0.78, h * 0.16, 260);
    sun.addColorStop(0, 'rgba(255, 253, 235, 0.92)');
    sun.addColorStop(0.4, 'rgba(254, 249, 195, 0.35)');
    sun.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h * 0.6);

    // Stadium curved roof bowl & stands silhouette
    ctx.fillStyle = 'rgba(30, 41, 59, 0.28)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.63);
    ctx.quadraticCurveTo(w * 0.5, h * 0.44, w, h * 0.63);
    ctx.lineTo(w, h * 0.7);
    ctx.lineTo(0, h * 0.7);
    ctx.closePath();
    ctx.fill();

    // Stadium tier lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, h * (0.58 + i * 0.028));
      ctx.quadraticCurveTo(w * 0.5, h * (0.5 + i * 0.032), w, h * (0.58 + i * 0.028));
      ctx.stroke();
    }

    // Lush striped football pitch horizon
    const pitch = ctx.createLinearGradient(0, h * 0.67, 0, h);
    pitch.addColorStop(0, '#22C55E');
    pitch.addColorStop(0.45, '#16A34A');
    pitch.addColorStop(1, '#14532D');
    ctx.fillStyle = pitch;
    ctx.fillRect(0, h * 0.67, w, h * 0.33);

    // Alternating mowed grass stripes
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(0, h * (0.67 + i * 0.048), w, h * 0.048);
    }

    // Crisp pitch touchline
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(0, h * 0.72, w, 4);
  } else if (id === 'stadium-night') {
    // Midnight stadium sky
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.68);
    sky.addColorStop(0, '#040814');
    sky.addColorStop(0.55, '#0F172A');
    sky.addColorStop(1, '#1E293B');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.7);

    // Four glowing stadium floodlight towers & light beams
    const floodPositions = [0.16, 0.36, 0.64, 0.84];
    for (const fx of floodPositions) {
      const lx = w * fx;
      const ly = h * 0.24;

      // Volumetric beam cone
      const beam = ctx.createLinearGradient(lx, ly, w * 0.5, h * 0.78);
      beam.addColorStop(0, 'rgba(186, 230, 253, 0.22)');
      beam.addColorStop(0.65, 'rgba(125, 211, 252, 0.05)');
      beam.addColorStop(1, 'rgba(125, 211, 252, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(lx - 16, ly);
      ctx.lineTo(lx + 16, ly);
      ctx.lineTo(w * 0.5 + (fx - 0.5) * 620 + 180, h * 0.85);
      ctx.lineTo(w * 0.5 + (fx - 0.5) * 620 - 180, h * 0.85);
      ctx.closePath();
      ctx.fill();

      // Floodlight bloom halo
      const halo = ctx.createRadialGradient(lx, ly, 4, lx, ly, 110);
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      halo.addColorStop(0.25, 'rgba(186, 230, 253, 0.45)');
      halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(lx, ly, 110, 0, Math.PI * 2);
      ctx.fill();
    }

    // Illuminated dark stadium stands arc
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.62);
    ctx.quadraticCurveTo(w * 0.5, h * 0.48, w, h * 0.62);
    ctx.lineTo(w, h * 0.7);
    ctx.lineTo(0, h * 0.7);
    ctx.closePath();
    ctx.fill();

    // Floodlit night turf
    const pitch = ctx.createLinearGradient(0, h * 0.68, 0, h);
    pitch.addColorStop(0, '#065F46');
    pitch.addColorStop(0.5, '#064E3B');
    pitch.addColorStop(1, '#022C22');
    ctx.fillStyle = pitch;
    ctx.fillRect(0, h * 0.68, w, h * 0.32);

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, h * 0.73, w, 3);
  } else if (id === 'locker-room') {
    // Warm modern pro-club locker room backdrop
    const wall = ctx.createLinearGradient(0, 0, 0, h);
    wall.addColorStop(0, '#2C2520');
    wall.addColorStop(0.65, '#1F1B18');
    wall.addColorStop(1, '#12100E');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical architectural locker wood slats
    const slats = 16;
    const slatW = w / slats;
    for (let i = 0; i < slats; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(180, 130, 90, 0.07)' : 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(i * slatW, 0, slatW - 3, h * 0.74);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect((i + 1) * slatW - 3, 0, 3, h * 0.74);
    }

    // Warm overhead architectural spotlight
    const spot = ctx.createRadialGradient(w * 0.5, h * 0.12, 20, w * 0.5, h * 0.38, w * 0.62);
    spot.addColorStop(0, 'rgba(254, 243, 199, 0.3)');
    spot.addColorStop(0.5, 'rgba(217, 119, 6, 0.08)');
    spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, w, h);

    // Bench & floor horizontal band
    const floor = ctx.createLinearGradient(0, h * 0.74, 0, h);
    floor.addColorStop(0, '#382E28');
    floor.addColorStop(0.15, '#221D1A');
    floor.addColorStop(1, '#0F0D0C');
    ctx.fillStyle = floor;
    ctx.fillRect(0, h * 0.74, w, h * 0.26);
  } else {
    // bee-gold: Signature Trikot-Bee warm amber spotlight + subtle geometric honeycomb watermark
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.38, 30, w * 0.5, h * 0.5, w * 0.76);
    bg.addColorStop(0, '#4A3310');
    bg.addColorStop(0.45, '#231A10');
    bg.addColorStop(1, '#110E0B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle geometric honeycomb watermark
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.11)';
    ctx.lineWidth = 2;
    const r = 46;
    const dx = r * 1.732;
    const dy = r * 1.5;
    for (let row = -1; row <= Math.ceil(h / dy) + 1; row++) {
      for (let col = -1; col <= Math.ceil(w / dx) + 1; col++) {
        const cx = col * dx + (row % 2 === 1 ? dx / 2 : 0);
        const cy = row * dy;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k - Math.PI / 6;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
