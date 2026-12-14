import * as THREE from 'three';
import type { StudioBackgroundId } from '@trikot-bee/shared';

export type { StudioBackgroundId };

export interface StudioBackgroundPreset {
  id: StudioBackgroundId;
  label: string;
  swatch: string;
  imageUrl: string;
  isDark: boolean;
  shadowColor: string;
  shadowOpacity: number;
  envIntensity: number;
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
    imageUrl: '/backgrounds/studio-light.jpg',
    isDark: false,
    shadowColor: '#18181B',
    shadowOpacity: 0.24,
    envIntensity: 0.48,
    lighting: {
      ambientIntensity: 0.36,
      hemiSky: '#FFFFFF',
      hemiGround: '#D4D4D8',
      hemiIntensity: 0.42,
      keyColor: '#FFFDF8',
      keyIntensity: 1.12,
      rimColor: '#F8FAFC',
      rimIntensity: 0.66,
      fillIntensity: 0.24,
    },
  },
  {
    id: 'studio-dark',
    label: 'Studio Dunkel',
    swatch: 'linear-gradient(135deg, #2B2F3A 0%, #0E1015 100%)',
    imageUrl: '/backgrounds/studio-dark.jpg',
    isDark: true,
    shadowColor: '#000000',
    shadowOpacity: 0.56,
    envIntensity: 0.36,
    lighting: {
      ambientIntensity: 0.28,
      hemiSky: '#E2E8F0',
      hemiGround: '#18181B',
      hemiIntensity: 0.36,
      keyColor: '#FFFFFF',
      keyIntensity: 1.28,
      rimColor: '#93C5FD',
      rimIntensity: 0.96,
      fillIntensity: 0.28,
    },
  },
  {
    id: 'stadium-day',
    label: 'Stadion Tag',
    swatch: 'linear-gradient(180deg, #60A5FA 0%, #BFDBFE 52%, #15803D 100%)',
    imageUrl: '/backgrounds/stadium-day.jpg',
    isDark: false,
    shadowColor: '#052E16',
    shadowOpacity: 0.36,
    envIntensity: 0.5,
    lighting: {
      ambientIntensity: 0.38,
      hemiSky: '#DBEAFE',
      hemiGround: '#4ADE80',
      hemiIntensity: 0.46,
      keyColor: '#FFFBEB',
      keyIntensity: 1.24,
      rimColor: '#E0F2FE',
      rimIntensity: 0.62,
      fillIntensity: 0.26,
    },
  },
  {
    id: 'stadium-night',
    label: 'Flutlicht',
    swatch: 'linear-gradient(180deg, #0B1120 0%, #1E293B 55%, #064E3B 100%)',
    imageUrl: '/backgrounds/stadium-night.jpg',
    isDark: true,
    shadowColor: '#020617',
    shadowOpacity: 0.58,
    envIntensity: 0.38,
    lighting: {
      ambientIntensity: 0.28,
      hemiSky: '#BAE6FD',
      hemiGround: '#064E3B',
      hemiIntensity: 0.38,
      keyColor: '#F0F9FF',
      keyIntensity: 1.34,
      rimColor: '#38BDF8',
      rimIntensity: 1.05,
      fillIntensity: 0.3,
    },
  },
  {
    id: 'locker-room',
    label: 'Kabine',
    swatch: 'linear-gradient(135deg, #574133 0%, #272220 100%)',
    imageUrl: '/backgrounds/locker-room.jpg',
    isDark: true,
    shadowColor: '#0C0A09',
    shadowOpacity: 0.48,
    envIntensity: 0.4,
    lighting: {
      ambientIntensity: 0.32,
      hemiSky: '#FEF3C7',
      hemiGround: '#44403C',
      hemiIntensity: 0.4,
      keyColor: '#FEF3C7',
      keyIntensity: 1.2,
      rimColor: '#FDE68A',
      rimIntensity: 0.78,
      fillIntensity: 0.26,
    },
  },
  {
    id: 'bee-gold',
    label: 'Bienenwaben',
    swatch: 'linear-gradient(135deg, #F59E0B 0%, #1C1917 100%)',
    imageUrl: '/backgrounds/bee-gold.jpg',
    isDark: true,
    shadowColor: '#0C0A09',
    shadowOpacity: 0.54,
    envIntensity: 0.38,
    lighting: {
      ambientIntensity: 0.3,
      hemiSky: '#FEF3C7',
      hemiGround: '#292524',
      hemiIntensity: 0.4,
      keyColor: '#FFFBEB',
      keyIntensity: 1.24,
      rimColor: '#FBBF24',
      rimIntensity: 0.94,
      fillIntensity: 0.28,
    },
  },
  {
    id: 'christmas-studio',
    label: 'Weihnachten',
    swatch: 'linear-gradient(135deg, #064E3B 0%, #B91C1C 55%, #EAB308 100%)',
    imageUrl: '/backgrounds/christmas-studio.jpg',
    isDark: true,
    shadowColor: '#02120C',
    shadowOpacity: 0.54,
    envIntensity: 0.38,
    lighting: {
      ambientIntensity: 0.32,
      hemiSky: '#FEF3C7',
      hemiGround: '#064E3B',
      hemiIntensity: 0.42,
      keyColor: '#FEF3C7',
      keyIntensity: 1.24,
      rimColor: '#FBBF24',
      rimIntensity: 0.96,
      fillIntensity: 0.28,
    },
  },
] as const;

export function getStudioBackgroundPreset(id: StudioBackgroundId): StudioBackgroundPreset {
  return STUDIO_BACKGROUNDS.find((bg) => bg.id === id) ?? STUDIO_BACKGROUNDS[0]!;
}

/**
 * Applies CSS `background-size: cover` crop math to a Three.js background Texture
 * so real photographs never stretch on ultrawide monitors or portrait mobile screens.
 */
export function applyBackgroundCoverTransform(
  texture: THREE.Texture,
  viewportAspect: number,
  imageAspect: number
): void {
  if (!Number.isFinite(viewportAspect) || !Number.isFinite(imageAspect) || viewportAspect <= 0 || imageAspect <= 0) {
    return;
  }
  if (viewportAspect > imageAspect) {
    const repeatY = imageAspect / viewportAspect;
    texture.repeat.set(1, repeatY);
    texture.offset.set(0, (1 - repeatY) / 2);
  } else {
    const repeatX = viewportAspect / imageAspect;
    texture.repeat.set(repeatX, 1);
    texture.offset.set((1 - repeatX) / 2, 0);
  }
  texture.needsUpdate = true;
}

/**
 * Lightweight fallback backdrop shown immediately while the photographic image decodes.
 * Caller must dispose the returned texture when swapping backgrounds or unmounting.
 */
export function createStudioBackgroundTexture(id: StudioBackgroundId): THREE.CanvasTexture {
  const w = 64;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const preset = getStudioBackgroundPreset(id);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, 4, w * 0.5, h * 0.5, w * 0.72);
  if (preset.isDark) {
    grad.addColorStop(0, '#272A33');
    grad.addColorStop(1, '#0E1015');
  } else {
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(1, '#E5E7EB');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
