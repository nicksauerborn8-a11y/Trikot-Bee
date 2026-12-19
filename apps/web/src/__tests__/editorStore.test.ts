import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_DESIGN_CONFIG,
  type CustomText,
  type DesignDTO,
  type LogoPlacement,
} from '@trikot-bee/shared';
import { useEditorStore } from '../stores/editorStore';

function makeLogo(id: string, zone: LogoPlacement['zone'] = 'chest_left'): LogoPlacement {
  return {
    id,
    zone,
    assetUrl: `/api/v1/media/logos/u1/${id}.webp`,
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    rotation: 0,
    opacity: 1,
    tintMode: 'none',
    tintGradientAngle: 90,
  };
}

describe('editorStore', () => {
  beforeEach(() => {
    useEditorStore.getState().resetDesign('tpl-1');
  });

  it('adds, updates, and removes logos with undo/redo support', () => {
    const logoA = makeLogo('logo-a', 'chest_left');
    useEditorStore.getState().addLogo(logoA);
    expect(useEditorStore.getState().config.logos).toHaveLength(1);
    expect(useEditorStore.getState().isDirty).toBe(true);

    useEditorStore.getState().updateLogo('logo-a', { zone: 'chest_right', scale: 1.5 });
    expect(useEditorStore.getState().config.logos[0]?.zone).toBe('chest_right');
    expect(useEditorStore.getState().config.logos[0]?.scale).toBe(1.5);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().config.logos[0]?.zone).toBe('chest_left');

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().config.logos[0]?.zone).toBe('chest_right');

    useEditorStore.getState().removeLogo('logo-a');
    expect(useEditorStore.getState().config.logos).toHaveLength(0);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().config.logos).toHaveLength(1);
  });

  it('moves logo layers up and down with boundary clamping and undo/redo history', () => {
    useEditorStore.getState().addLogo(makeLogo('a'));
    useEditorStore.getState().addLogo(makeLogo('b'));
    useEditorStore.getState().addLogo(makeLogo('c'));

    expect(useEditorStore.getState().config.logos.map((l) => l.id)).toEqual(['a', 'b', 'c']);

    // Boundary clamp: 'a' is already at bottom (index 0)
    const pastLenBeforeClampDown = useEditorStore.getState().past.length;
    useEditorStore.getState().moveLogoLayer('a', 'down');
    expect(useEditorStore.getState().config.logos.map((l) => l.id)).toEqual(['a', 'b', 'c']);
    expect(useEditorStore.getState().past.length).toBe(pastLenBeforeClampDown);

    // Boundary clamp: 'c' is already at top (last index)
    useEditorStore.getState().moveLogoLayer('c', 'up');
    expect(useEditorStore.getState().config.logos.map((l) => l.id)).toEqual(['a', 'b', 'c']);
    expect(useEditorStore.getState().past.length).toBe(pastLenBeforeClampDown);

    // Move 'a' up -> ['b', 'a', 'c']
    useEditorStore.getState().moveLogoLayer('a', 'up');
    expect(useEditorStore.getState().config.logos.map((l) => l.id)).toEqual(['b', 'a', 'c']);

    // Move 'c' down -> ['b', 'c', 'a']
    useEditorStore.getState().moveLogoLayer('c', 'down');
    expect(useEditorStore.getState().config.logos.map((l) => l.id)).toEqual(['b', 'c', 'a']);

    // Undo restores previous layer order
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().config.logos.map((l) => l.id)).toEqual(['b', 'a', 'c']);

    // Redo re-applies layer move
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().config.logos.map((l) => l.id)).toEqual(['b', 'c', 'a']);
  });

  it('resets design state cleanly', () => {
    useEditorStore.getState().addLogo(makeLogo('a'));
    useEditorStore.getState().setTitle('Mein Trikot');
    useEditorStore.getState().resetDesign('tpl-2');

    const state = useEditorStore.getState();
    expect(state.templateId).toBe('tpl-2');
    expect(state.title).toBe('Neues Trikot');
    expect(state.config.logos).toEqual([]);
    expect(state.past).toEqual([]);
    expect(state.future).toEqual([]);
    expect(state.isDirty).toBe(false);
  });

  it('adds, updates, and removes customTexts with undo/redo support', () => {
    const textItem: CustomText = {
      id: 'txt-1',
      text: 'DERBY 2026',
      zone: 'front_free',
      offsetX: 0.2,
      offsetY: -0.3,
      fontSize: 42,
      fontFamily: 'Anton',
      color: '#111111',
      strokeColor: '#FFFFFF',
      strokeWidth: 2,
      rotation: 0,
      opacity: 1,
      letterSpacing: 40,
      decoration: 'banner',
      fillMode: 'solid',
      gradientColors: ['#111111', '#D97706'],
      gradientAngle: 90,
    };

    useEditorStore.getState().addCustomText(textItem);
    expect(useEditorStore.getState().config.customTexts).toHaveLength(1);
    expect(useEditorStore.getState().isDirty).toBe(true);

    useEditorStore.getState().updateCustomText('txt-1', { fontSize: 64, zone: 'sleeve_left' });
    expect(useEditorStore.getState().config.customTexts[0]?.fontSize).toBe(64);
    expect(useEditorStore.getState().config.customTexts[0]?.zone).toBe('sleeve_left');

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().config.customTexts[0]?.fontSize).toBe(42);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().config.customTexts[0]?.fontSize).toBe(64);

    useEditorStore.getState().removeCustomText('txt-1');
    expect(useEditorStore.getState().config.customTexts).toHaveLength(0);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().config.customTexts).toHaveLength(1);
  });

  it('loads own design for editing and opens community designs as remix copies with merged defaults', () => {
    const dto: DesignDTO = {
      id: 'design-99',
      userId: 'other-user',
      username: 'other',
      templateId: 'tpl-1',
      title: 'Derby Edition',
      configJson: { ...structuredClone(DEFAULT_DESIGN_CONFIG), baseColor: '#DC2626' },
      previewFrontUrl: null,
      previewBackUrl: null,
      isPublic: true,
      updatedAt: '2026-01-01T00:00:00Z',
      createdAt: '2026-01-01T00:00:00Z',
    };

    useEditorStore.getState().loadDesign(dto);
    expect(useEditorStore.getState().designId).toBe('design-99');
    expect(useEditorStore.getState().isPublic).toBe(true);
    expect(useEditorStore.getState().isDirty).toBe(false);

    useEditorStore.getState().loadDesign(dto, { asCopy: true });
    expect(useEditorStore.getState().designId).toBeNull();
    expect(useEditorStore.getState().title).toBe('Kopie von Derby Edition');
    expect(useEditorStore.getState().isPublic).toBe(false);
    expect(useEditorStore.getState().isDirty).toBe(true);
    expect(useEditorStore.getState().config.baseColor).toBe('#DC2626');
  });

  it('supports updating customOverlay settings with undo/redo', () => {
    useEditorStore.getState().updateConfig((prev) => ({
      ...prev,
      customOverlay: {
        assetUrl: '/api/v1/media/logos/u1/art.webp',
        target: 'all',
        opacity: 0.75,
        scale: 1.4,
        offsetX: 0.1,
        offsetY: -0.2,
        rotation: 15,
        blendMode: 'multiply',
        repeat: true,
      },
    }));

    expect(useEditorStore.getState().config.customOverlay?.target).toBe('all');
    expect(useEditorStore.getState().config.customOverlay?.opacity).toBe(0.75);
    expect(useEditorStore.getState().config.customOverlay?.repeat).toBe(true);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().config.customOverlay).toBeNull();
  });
});
