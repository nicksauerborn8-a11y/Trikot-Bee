import { create } from 'zustand';
import {
  DEFAULT_DESIGN_CONFIG,
  type CustomText,
  type DesignConfig,
  type DesignDTO,
  type LogoPlacement,
} from '@trikot-bee/shared';

const MAX_HISTORY = 40;

interface EditorState {
  designId: string | null;
  templateId: string | null;
  title: string;
  isPublic: boolean;
  config: DesignConfig;
  past: DesignConfig[];
  future: DesignConfig[];
  isDirty: boolean;

  setTemplateId: (templateId: string) => void;
  setTitle: (title: string) => void;
  setIsPublic: (isPublic: boolean) => void;
  updateConfig: (updater: (prev: DesignConfig) => DesignConfig) => void;
  addLogo: (logo: LogoPlacement) => void;
  updateLogo: (id: string, patch: Partial<LogoPlacement>) => void;
  removeLogo: (id: string) => void;
  moveLogoLayer: (id: string, direction: 'up' | 'down') => void;
  addCustomText: (item: CustomText) => void;
  updateCustomText: (id: string, patch: Partial<CustomText>) => void;
  removeCustomText: (id: string) => void;
  undo: () => void;
  redo: () => void;
  loadDesign: (design: DesignDTO, options?: { asCopy?: boolean }) => void;
  resetDesign: (templateId?: string | null) => void;
  markSaved: (design: DesignDTO) => void;
}

function pushHistory(past: DesignConfig[], current: DesignConfig): DesignConfig[] {
  const next = [...past, structuredClone(current)];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export const useEditorStore = create<EditorState>((set) => ({
  designId: null,
  templateId: null,
  title: 'Neues Trikot',
  isPublic: false,
  config: structuredClone(DEFAULT_DESIGN_CONFIG),
  past: [],
  future: [],
  isDirty: false,

  setTemplateId: (templateId) => set({ templateId }),
  setTitle: (title) => set({ title, isDirty: true }),
  setIsPublic: (isPublic) => set({ isPublic, isDirty: true }),

  updateConfig: (updater) =>
    set((state) => {
      const nextConfig = updater(structuredClone(state.config));
      return {
        config: nextConfig,
        past: pushHistory(state.past, state.config),
        future: [],
        isDirty: true,
      };
    }),

  addLogo: (logo) =>
    set((state) => ({
      config: {
        ...state.config,
        logos: [...state.config.logos, logo],
      },
      past: pushHistory(state.past, state.config),
      future: [],
      isDirty: true,
    })),

  updateLogo: (id, patch) =>
    set((state) => ({
      config: {
        ...state.config,
        logos: state.config.logos.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      },
      past: pushHistory(state.past, state.config),
      future: [],
      isDirty: true,
    })),

  removeLogo: (id) =>
    set((state) => ({
      config: {
        ...state.config,
        logos: state.config.logos.filter((l) => l.id !== id),
      },
      past: pushHistory(state.past, state.config),
      future: [],
      isDirty: true,
    })),

  moveLogoLayer: (id, direction) =>
    set((state) => {
      const idx = state.config.logos.findIndex((l) => l.id === id);
      if (idx === -1) return state;
      const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= state.config.logos.length) return state;

      const logos = [...state.config.logos];
      const [moved] = logos.splice(idx, 1);
      logos.splice(targetIdx, 0, moved!);

      return {
        config: { ...state.config, logos },
        past: pushHistory(state.past, state.config),
        future: [],
        isDirty: true,
      };
    }),

  addCustomText: (item) =>
    set((state) => ({
      config: {
        ...state.config,
        customTexts: [...(state.config.customTexts ?? []), item],
      },
      past: pushHistory(state.past, state.config),
      future: [],
      isDirty: true,
    })),

  updateCustomText: (id, patch) =>
    set((state) => ({
      config: {
        ...state.config,
        customTexts: (state.config.customTexts ?? []).map((t) =>
          t.id === id ? { ...t, ...patch } : t
        ),
      },
      past: pushHistory(state.past, state.config),
      future: [],
      isDirty: true,
    })),

  removeCustomText: (id) =>
    set((state) => ({
      config: {
        ...state.config,
        customTexts: (state.config.customTexts ?? []).filter((t) => t.id !== id),
      },
      past: pushHistory(state.past, state.config),
      future: [],
      isDirty: true,
    })),

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1]!;
      return {
        config: previous,
        past: state.past.slice(0, -1),
        future: [structuredClone(state.config), ...state.future].slice(0, MAX_HISTORY),
        isDirty: true,
      };
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;
      const next = state.future[0]!;
      return {
        config: next,
        past: pushHistory(state.past, state.config),
        future: state.future.slice(1),
        isDirty: true,
      };
    }),

  loadDesign: (design, options) => {
    const mergedConfig: DesignConfig = {
      ...structuredClone(DEFAULT_DESIGN_CONFIG),
      ...structuredClone(design.configJson),
    };
    const asCopy = Boolean(options?.asCopy);
    const copyTitle = design.title.startsWith('Kopie von ')
      ? design.title
      : `Kopie von ${design.title}`.slice(0, 100);
    set({
      designId: asCopy ? null : design.id,
      templateId: design.templateId,
      title: asCopy ? copyTitle : design.title,
      isPublic: asCopy ? false : design.isPublic,
      config: mergedConfig,
      past: [],
      future: [],
      isDirty: asCopy,
    });
  },

  resetDesign: (templateId) =>
    set((state) => ({
      designId: null,
      templateId: templateId ?? state.templateId,
      title: 'Neues Trikot',
      isPublic: false,
      config: structuredClone(DEFAULT_DESIGN_CONFIG),
      past: [],
      future: [],
      isDirty: false,
    })),

  markSaved: (design) =>
    set({
      designId: design.id,
      templateId: design.templateId,
      title: design.title,
      isPublic: design.isPublic,
      isDirty: false,
    }),
}));
