import {
  Camera,
  Check,
  Globe,
  Image as ImageIcon,
  Layers,
  Lock,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import {
  DEFAULT_UV_ZONES,
  KIT_PRESETS,
  type BackNumberZone,
  type CustomOverlay,
  type CustomText,
  type FontFamily,
  type JerseyCut,
  type LogoPlacement,
  type LogoZoneId,
  type OverlayBlendMode,
  type OverlayTarget,
  type PatternType,
  type TextDecoration,
  type TextZoneId,
} from '@trikot-bee/shared';
import { ApiError } from '../../api/client';
import {
  useActiveDesignTimers,
  useCreateDesignMutation,
  useDeleteAssetMutation,
  useTemplates,
  useUpdateDesignMutation,
  useUploadLogoMutation,
  useUserAssets,
} from '../../api/hooks';
import {
  CreationCountdownBanner,
  pickActiveDesignTimerContest,
} from '../contests/ContestFestiveEffects';
import { prepareImageForUpload, processAssetImage } from '../../engine/backgroundRemoval';
import {
  STUDIO_BACKGROUNDS,
  getStudioBackgroundPreset,
  type StudioBackgroundId,
} from '../../engine/studioBackgrounds';
import type {
  CameraViewPreset,
  MannequinStyle,
  ThreeJerseyViewportHandle,
} from '../../engine/ThreeJerseyViewport';

const ThreeJerseyViewport = lazy(() =>
  import('../../engine/ThreeJerseyViewport').then((m) => ({
    default: m.ThreeJerseyViewport,
  }))
);
import { useAuthStore } from '../../stores/authStore';
import { useEditorStore } from '../../stores/editorStore';
import {
  ALL_ZONE_OPTIONS,
  AssetDropPanel,
  type BgRemovalSettings,
  type RecentAssetPreview,
} from './AssetDropPanel';
import { ColorSwatchPicker } from './ColorSwatchPicker';
import { GradientStopsEditor } from './GradientStopsEditor';
import { ManufacturerPanel } from './ManufacturerPanel';

type InspectorTab = 'cut' | 'brand' | 'colors' | 'logos' | 'back';
type PatternCategory = 'all' | 'classic' | 'geometric' | 'modern' | 'christmas';

const CUT_OPTIONS: Array<{ id: JerseyCut; label: string; desc: string }> = [
  { id: 'set-in', label: 'Rundhals (Set-In)', desc: 'Klassischer Rundkragen & Schulternaht' },
  { id: 'v-neck', label: 'V-Ausschnitt', desc: 'Echter spitzer V-Kragen' },
  { id: 'overlap-v', label: 'Überlappender V-Kragen', desc: 'Sportlicher Crossover-Kragen' },
  { id: 'raglan', label: 'Raglan', desc: 'Kontrast-Ärmelansatz' },
  { id: 'polo', label: 'Polo', desc: 'Strukturierter Kragen & Knopfleiste' },
  { id: 'long-sleeve', label: 'Langarm', desc: 'Winter / Auswärts' },
];

const PATTERN_CATEGORIES: Array<{ id: PatternCategory; label: string }> = [
  { id: 'all', label: 'Alle' },
  { id: 'christmas', label: 'Weihnachten' },
  { id: 'classic', label: 'Klassisch' },
  { id: 'geometric', label: 'Geometrisch' },
  { id: 'modern', label: 'Modern' },
];

const PATTERN_OPTIONS: Array<{
  id: PatternType;
  label: string;
  category: Exclude<PatternCategory, 'all'>;
}> = [
  { id: 'solid', label: 'Pur', category: 'classic' },
  { id: 'vertical-stripes', label: 'Streifen', category: 'classic' },
  { id: 'pinstripes', label: 'Nadelstreifen', category: 'classic' },
  { id: 'hoops', label: 'Querstreifen', category: 'classic' },
  { id: 'chest-band', label: 'Brustring', category: 'classic' },
  { id: 'tricolor-band', label: '3-Farb-Brustband', category: 'classic' },
  { id: 'center-band', label: 'Mittelband', category: 'classic' },
  { id: 'half-and-half', label: 'Geteilt', category: 'classic' },
  { id: 'quarters', label: 'Viertel', category: 'classic' },
  { id: 'sash', label: 'Schärpe', category: 'classic' },
  { id: 'double-sash', label: 'Doppel-Schärpe', category: 'classic' },
  { id: 'diagonal-stripes', label: 'Diagonal', category: 'classic' },
  { id: 'color-block-yoke', label: 'Schulter-Block', category: 'classic' },
  { id: 'v-chest-insert', label: 'V-Brusteinsatz', category: 'classic' },
  { id: 'tartan', label: 'Tartan / Karo', category: 'classic' },
  { id: 'cross', label: 'Kreuz', category: 'classic' },
  { id: 'chevron', label: 'Chevron', category: 'geometric' },
  { id: 'checkerboard', label: 'Schachbrett', category: 'geometric' },
  { id: 'diamond-grid', label: 'Rautengitter', category: 'geometric' },
  { id: 'argyle', label: 'Argyle', category: 'geometric' },
  { id: 'aztec', label: 'Azteken / Maya', category: 'geometric' },
  { id: 'honeycomb', label: 'Wabe (BEE)', category: 'geometric' },
  { id: 'camo-geo', label: 'Geo-Camo', category: 'geometric' },
  { id: 'geometric-triangles', label: 'Dreieck-Mosaik', category: 'geometric' },
  { id: 'art-deco', label: 'Art-Déco', category: 'geometric' },
  { id: 'herringbone', label: 'Fischgrät', category: 'geometric' },
  { id: 'mosaic-tiles', label: 'Kachel-Mosaik', category: 'geometric' },
  { id: 'starburst-crest', label: 'Sternen-Wappen', category: 'geometric' },
  { id: 'fade-stripes', label: 'Fade-Streifen', category: 'modern' },
  { id: 'diagonal-fade', label: 'Diagonal-Fade', category: 'modern' },
  { id: 'sunset-hoops', label: 'Sunset-Streifen', category: 'modern' },
  { id: 'gradient', label: 'Verlauf', category: 'modern' },
  { id: 'radial-burst', label: 'Strahlenkranz', category: 'modern' },
  { id: 'lightning', label: 'Blitze', category: 'modern' },
  { id: 'flame', label: 'Flammen', category: 'modern' },
  { id: 'soundwave', label: 'Soundwave', category: 'modern' },
  { id: 'topography', label: 'Topografie', category: 'modern' },
  { id: 'pixel-fade', label: 'Pixel-Fade', category: 'modern' },
  { id: 'wave', label: 'Welle', category: 'modern' },
  { id: 'brush-strokes', label: 'Pinselstrich', category: 'modern' },
  { id: 'halftone-dots', label: 'Halftone-Raster', category: 'modern' },
  { id: 'marble-veins', label: 'Marmor', category: 'modern' },
  { id: 'cyber-circuit', label: 'Schaltkreis', category: 'modern' },
  { id: 'zebra-organic', label: 'Zebra-Wellen', category: 'modern' },
  { id: 'aurora-ribbons', label: 'Aurora-Bänder', category: 'modern' },
  { id: 'xmas-snowflakes', label: 'Schneeflocken', category: 'christmas' },
  { id: 'xmas-nordic-knit', label: 'Norweger-Strick', category: 'christmas' },
  { id: 'xmas-pine-trees', label: 'Tannenwald', category: 'christmas' },
  { id: 'xmas-candy-cane', label: 'Zuckerstange', category: 'christmas' },
  { id: 'xmas-starry-night', label: 'Weihnachtssterne', category: 'christmas' },
  { id: 'xmas-gift-ribbon', label: 'Geschenkband', category: 'christmas' },
  { id: 'xmas-reindeer-knit', label: 'Rentier-Strick', category: 'christmas' },
  { id: 'xmas-holly-diamonds', label: 'Stechpalme & Rauten', category: 'christmas' },
  { id: 'xmas-santa-belt', label: 'Nikolaus-Gürtel', category: 'christmas' },
  { id: 'xmas-nutcracker', label: 'Nussknacker', category: 'christmas' },
  { id: 'xmas-ugly-sweater', label: 'Ugly Sweater', category: 'christmas' },
  { id: 'xmas-baubles', label: 'Christbaumkugeln', category: 'christmas' },
  { id: 'xmas-gingerbread', label: 'Lebkuchen-Zickzack', category: 'christmas' },
  { id: 'xmas-tartan-festive', label: 'Festtags-Tartan', category: 'christmas' },
  { id: 'xmas-aurora-winter', label: 'Polarlichter', category: 'christmas' },
  { id: 'xmas-snow-flurry', label: 'Schneegestöber', category: 'christmas' },
  { id: 'xmas-bells-wreath', label: 'Glocken & Kranz', category: 'christmas' },
  { id: 'xmas-winter-village', label: 'Winterdorf', category: 'christmas' },
];

const FONT_OPTIONS: FontFamily[] = [
  'Oswald',
  'Bebas Neue',
  'Anton',
  'Teko',
  'Russo One',
  'Chakra Petch',
  'Barlow Condensed',
  'Montserrat',
  'Space Grotesk',
  'Inter',
  'JetBrains Mono',
  'Playfair Display',
  'Cinzel',
  'Bangers',
  'Permanent Marker',
  'Black Ops One',
];

const DECORATION_OPTIONS: Array<{ id: TextDecoration; label: string }> = [
  { id: 'none', label: 'Pur' },
  { id: 'shadow', label: '3D-Schatten' },
  { id: '3d-extrude', label: '3D-Extrusion' },
  { id: 'double-outline', label: 'Doppelkontur' },
  { id: 'inline', label: 'Inline' },
  { id: 'outline-only', label: 'Outline' },
  { id: 'pro-stripe', label: 'Pro-Streifen' },
  { id: 'split-tone', label: '2-Ton-Split' },
  { id: 'curved-arch', label: 'Bogen' },
  { id: 'banner', label: 'Banner' },
  { id: 'underline-stars', label: 'Sterne' },
  { id: 'crest-badge', label: 'Wappen' },
];

const TEXT_ZONE_OPTIONS: Array<{ id: TextZoneId; label: string }> = [
  { id: 'front_free', label: 'Vorderseite frei' },
  { id: 'back_free', label: 'Rückseite frei' },
  { id: 'chest_center', label: 'Brust Mitte' },
  { id: 'chest_left', label: 'Brust links' },
  { id: 'chest_right', label: 'Brust rechts' },
  { id: 'sleeve_left', label: 'Ärmel links' },
  { id: 'sleeve_right', label: 'Ärmel rechts' },
  { id: 'neck_back', label: 'Nacken' },
  { id: 'back_lower', label: 'Rücken unten' },
];

function toUploadFile(blob: Blob, originalName: string, mimeType: 'image/webp' | 'image/png'): File {
  const stem = originalName.replace(/\.[^.]+$/, '') || 'logo';
  const ext = mimeType === 'image/webp' ? 'webp' : 'png';
  return new File([blob], `${stem}.${ext}`, { type: mimeType });
}

function isSupportedImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|svg)$/i.test(file.name);
}

export function EditorPage({
  onOpenContests,
}: {
  onOpenContests?: (contestId?: string) => void;
} = {}) {
  const viewportRef = useRef<ThreeJerseyViewportHandle | null>(null);
  const dragDepthRef = useRef(0);
  const statusTimerRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const overlayFileInputRef = useRef<HTMLInputElement | null>(null);
  const rawSourceMapRef = useRef(new Map<string, File | Blob | string>());

  const [tab, setTab] = useState<InspectorTab>('cut');
  const [patternCategory, setPatternCategory] = useState<PatternCategory>('all');
  const [presetCategory, setPresetCategory] = useState<'all' | 'classic' | 'christmas'>('all');
  const [cameraView, setCameraView] = useState<CameraViewPreset | null>('front');
  const [autoRotate, setAutoRotate] = useState(false);
  const [bgMenuOpen, setBgMenuOpen] = useState(false);
  const [selectedZone, setSelectedZone] = useState<LogoZoneId>('chest_left');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isViewportDragging, setIsViewportDragging] = useState(false);
  const [isProcessingAsset, setIsProcessingAsset] = useState(false);
  const [isSavingLocal, setIsSavingLocal] = useState(false);
  const [bgSettings, setBgSettings] = useState<BgRemovalSettings>({
    enabled: true,
    tolerance: 32,
    removeInteriorHoles: false,
    trim: true,
  });
  const [recentPreview, setRecentPreview] = useState<
    (RecentAssetPreview & { source: File | Blob | string }) | null
  >(null);

  const user = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);

  const {
    designId,
    templateId,
    title,
    isPublic,
    config,
    past,
    future,
    isDirty,
    setTemplateId,
    setTitle,
    setIsPublic,
    updateConfig,
    addLogo,
    updateLogo,
    removeLogo,
    moveLogoLayer,
    addCustomText,
    updateCustomText,
    removeCustomText,
    undo,
    redo,
    resetDesign,
    markSaved,
  } = useEditorStore();

  const { data: templates = [] } = useTemplates();
  const { data: assets = [] } = useUserAssets(Boolean(user));
  const uploadLogo = useUploadLogoMutation();
  const deleteAsset = useDeleteAssetMutation();
  const createDesign = useCreateDesignMutation();
  const updateDesign = useUpdateDesignMutation();
  const { data: timerFeed } = useActiveDesignTimers();

  const clockOffsetMs = useMemo(() => {
    if (!timerFeed?.serverNow) return 0;
    const serverMs = Date.parse(timerFeed.serverNow);
    return Number.isFinite(serverMs) ? serverMs - Date.now() : 0;
  }, [timerFeed?.serverNow]);

  const activeTimerContest = useMemo(
    () =>
      pickActiveDesignTimerContest(
        timerFeed?.contests ?? [],
        Date.now() + clockOffsetMs
      ),
    [timerFeed?.contests, clockOffsetMs]
  );

  const mannequinMode: MannequinStyle = config.mannequinStyle ?? 'none';
  const studioBackground: StudioBackgroundId = config.studioBackground ?? 'studio-light';

  const setMannequinMode = useCallback(
    (next: MannequinStyle | ((prev: MannequinStyle) => MannequinStyle)) => {
      updateConfig((prev) => {
        const current = prev.mannequinStyle ?? 'none';
        return {
          ...prev,
          mannequinStyle: typeof next === 'function' ? next(current) : next,
        };
      });
    },
    [updateConfig]
  );

  const setStudioBackground = useCallback(
    (next: StudioBackgroundId) => {
      updateConfig((prev) => ({ ...prev, studioBackground: next }));
    },
    [updateConfig]
  );

  // Bind default template automatically once loaded
  useEffect(() => {
    if (!templateId && templates.length > 0 && templates[0]) {
      setTemplateId(templates[0].id);
    }
  }, [templateId, templates, setTemplateId]);

  const activeTemplate = templates.find((t) => t.id === templateId) ?? templates[0];

  const flashStatus = useCallback((msg: string) => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    setStatusMessage(msg);
    statusTimerRef.current = window.setTimeout(() => {
      statusTimerRef.current = null;
      setStatusMessage(null);
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const handleCameraPreset = (preset: CameraViewPreset) => {
    setAutoRotate(false);
    setCameraView(preset);
    viewportRef.current?.setCameraView(preset);
  };

  const handleUploadCustomOverlay = useCallback(
    async (file: File) => {
      if (!isSupportedImageFile(file)) {
        flashStatus('Bitte PNG, WebP, JPG oder SVG verwenden');
        return;
      }
      setIsProcessingAsset(true);
      try {
        const prepared = await prepareImageForUpload(file, file.name, 2048);
        let assetId: string | undefined;
        let assetUrl = prepared.dataUrl;
        if (user) {
          const asset = await uploadLogo.mutateAsync(prepared.file);
          assetId = asset.id;
          assetUrl = asset.url;
        }
        updateConfig((prev) => {
          const base = prev.customOverlay;
          const nextOverlay: CustomOverlay = {
            assetId,
            assetUrl,
            name: file.name.slice(0, 120),
            target: base?.target ?? 'front',
            opacity: base?.opacity ?? 0.9,
            scale: base?.scale ?? 1,
            offsetX: base?.offsetX ?? 0,
            offsetY: base?.offsetY ?? 0,
            rotation: base?.rotation ?? 0,
            blendMode: base?.blendMode ?? 'source-over',
            repeat: base?.repeat ?? false,
          };
          return { ...prev, customOverlay: nextOverlay };
        });
        flashStatus('Eigenes Design-Overlay auf Trikot platziert');
      } catch (err) {
        flashStatus((err as Error).message);
      } finally {
        setIsProcessingAsset(false);
      }
    },
    [flashStatus, updateConfig, uploadLogo, user]
  );

  const handleSelectCut = (cut: JerseyCut) => {
    const matchingTemplate = templates.find((t) => t.cut === cut);
    if (matchingTemplate) {
      setTemplateId(matchingTemplate.id);
    }
    updateConfig((prev) => ({ ...prev, cut }));
  };

  const handleUploadCustomHstLogo = useCallback(
    async (file: File) => {
      if (!isSupportedImageFile(file)) {
        flashStatus('Bitte PNG, WebP, JPG oder SVG verwenden');
        return;
      }
      setIsProcessingAsset(true);
      try {
        const processed = await processAssetImage(file, {
          enabled: bgSettings.enabled,
          tolerance: bgSettings.tolerance,
          removeInteriorHoles: bgSettings.removeInteriorHoles,
          trim: bgSettings.trim,
          autoSkipIfTransparent: true,
        });
        let logoUrl = processed.dataUrl;
        if (user) {
          const cleanFile = toUploadFile(processed.blob, file.name, processed.mimeType);
          const asset = await uploadLogo.mutateAsync(cleanFile);
          logoUrl = asset.url;
        }
        updateConfig((prev) => ({
          ...prev,
          manufacturer: 'custom',
          customManufacturerLogoUrl: logoUrl,
          manufacturerLogoPosition:
            prev.manufacturerLogoPosition === 'hidden'
              ? 'chest_right'
              : prev.manufacturerLogoPosition,
        }));
        flashStatus(
          processed.backgroundRemoved
            ? 'Eigenes HST-Logo freigestellt & aktiviert'
            : 'Eigenes HST-Logo aktiviert'
        );
      } catch (err) {
        flashStatus((err as Error).message);
      } finally {
        setIsProcessingAsset(false);
      }
    },
    [bgSettings, flashStatus, updateConfig, uploadLogo, user]
  );

  const handleImportFiles = useCallback(
    async (fileList: FileList | File[], zoneOverride?: LogoZoneId) => {
      const files = Array.from(fileList).filter(isSupportedImageFile);
      if (files.length === 0) {
        flashStatus('Bitte PNG, WebP, JPG oder SVG verwenden');
        return;
      }

      const targetZone = zoneOverride ?? selectedZone;
      setIsProcessingAsset(true);
      let placedCount = 0;
      let lastProcessedStatus: 'removed' | 'skipped' | 'unchanged' = 'unchanged';

      try {
        for (const file of files) {
          const processed = await processAssetImage(file, {
            enabled: bgSettings.enabled,
            tolerance: bgSettings.tolerance,
            removeInteriorHoles: bgSettings.removeInteriorHoles,
            trim: bgSettings.trim,
            autoSkipIfTransparent: true,
          });

          const logoId = crypto.randomUUID();
          rawSourceMapRef.current.set(logoId, file);

          let assetId: string | undefined;
          let assetUrl = processed.dataUrl;

          if (user) {
            const cleanFile = toUploadFile(processed.blob, file.name, processed.mimeType);
            const asset = await uploadLogo.mutateAsync(cleanFile);
            assetId = asset.id;
            assetUrl = asset.url;
          }

          addLogo({
            id: logoId,
            zone: targetZone,
            assetId,
            assetUrl,
            name: file.name.slice(0, 120),
            backgroundRemoved: processed.backgroundRemoved,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
            rotation: 0,
            opacity: 1,
            tintMode: 'none',
            tintGradientAngle: 90,
          });
          placedCount++;
          lastProcessedStatus = processed.backgroundRemoved
            ? 'removed'
            : processed.skippedAlreadyTransparent
              ? 'skipped'
              : 'unchanged';

          setRecentPreview({
            source: file,
            name: file.name,
            originalDataUrl: processed.originalDataUrl,
            processedDataUrl: processed.dataUrl,
            backgroundRemoved: processed.backgroundRemoved,
            skippedAlreadyTransparent: processed.skippedAlreadyTransparent,
            targetLogoId: logoId,
          });
        }

        if (placedCount === 1) {
          flashStatus(
            lastProcessedStatus === 'removed'
              ? 'Hintergrund entfernt & platziert'
              : lastProcessedStatus === 'skipped'
                ? 'Bereits transparent · Platziert'
                : 'Grafik platziert'
          );
        } else if (placedCount > 1) {
          flashStatus(`${placedCount} Grafiken platziert`);
        }
      } catch (err) {
        flashStatus((err as Error).message);
      } finally {
        setIsProcessingAsset(false);
      }
    },
    [addLogo, bgSettings, flashStatus, selectedZone, uploadLogo, user]
  );

  const handleReapplyPreview = useCallback(async () => {
    if (!recentPreview) return;
    setIsProcessingAsset(true);
    try {
      const processed = await processAssetImage(recentPreview.source, {
        enabled: bgSettings.enabled,
        tolerance: bgSettings.tolerance,
        removeInteriorHoles: bgSettings.removeInteriorHoles,
        trim: bgSettings.trim,
        autoSkipIfTransparent: false,
      });

      let assetId: string | undefined;
      let assetUrl = processed.dataUrl;

      if (recentPreview.targetLogoId) {
        const exists = config.logos.some((l) => l.id === recentPreview.targetLogoId);
        if (exists) {
          if (user) {
            const cleanFile = toUploadFile(processed.blob, recentPreview.name, processed.mimeType);
            const asset = await uploadLogo.mutateAsync(cleanFile);
            assetId = asset.id;
            assetUrl = asset.url;
          }
          updateLogo(recentPreview.targetLogoId, {
            assetId,
            assetUrl,
            backgroundRemoved: processed.backgroundRemoved,
          });
        }
      }

      setRecentPreview({
        ...recentPreview,
        originalDataUrl: processed.originalDataUrl,
        processedDataUrl: processed.dataUrl,
        backgroundRemoved: processed.backgroundRemoved,
        skippedAlreadyTransparent: processed.skippedAlreadyTransparent,
      });
      flashStatus('Freistellung aktualisiert');
    } catch (err) {
      flashStatus((err as Error).message);
    } finally {
      setIsProcessingAsset(false);
    }
  }, [bgSettings, config.logos, flashStatus, recentPreview, updateLogo, uploadLogo, user]);

  const handleRemoveLogoBackground = useCallback(
    async (logo: LogoPlacement) => {
      setIsProcessingAsset(true);
      try {
        const source = rawSourceMapRef.current.get(logo.id) ?? logo.assetUrl;
        const processed = await processAssetImage(source, {
          enabled: true,
          tolerance: bgSettings.tolerance,
          removeInteriorHoles: bgSettings.removeInteriorHoles,
          trim: bgSettings.trim,
          autoSkipIfTransparent: false,
        });

        let assetId = logo.assetId;
        let assetUrl = processed.dataUrl;
        if (user) {
          const cleanFile = toUploadFile(
            processed.blob,
            logo.name ?? 'logo',
            processed.mimeType
          );
          const asset = await uploadLogo.mutateAsync(cleanFile);
          assetId = asset.id;
          assetUrl = asset.url;
        }

        updateLogo(logo.id, {
          assetId,
          assetUrl,
          backgroundRemoved: processed.backgroundRemoved,
        });

        setRecentPreview({
          source,
          name: logo.name ?? 'Logo',
          originalDataUrl: processed.originalDataUrl,
          processedDataUrl: processed.dataUrl,
          backgroundRemoved: processed.backgroundRemoved,
          skippedAlreadyTransparent: processed.skippedAlreadyTransparent,
          targetLogoId: logo.id,
        });
        flashStatus('Hintergrund entfernt');
      } catch (err) {
        flashStatus((err as Error).message);
      } finally {
        setIsProcessingAsset(false);
      }
    },
    [bgSettings, flashStatus, updateLogo, uploadLogo, user]
  );

  // Global Ctrl+V clipboard image paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const files: File[] = [];
      const items = e.clipboardData?.items;
      if (items) {
        for (const item of Array.from(items)) {
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            const f = item.getAsFile();
            if (f) files.push(f);
          }
        }
      }
      if (files.length === 0 && e.clipboardData?.files?.length) {
        for (const f of Array.from(e.clipboardData.files)) {
          if (isSupportedImageFile(f)) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        setTab('logos');
        void handleImportFiles(files);
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleImportFiles]);

  const handleViewportDragEnter = (e: DragEvent<HTMLElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsViewportDragging(true);
  };

  const handleViewportDragOver = (e: DragEvent<HTMLElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleViewportDragLeave = (e: DragEvent<HTMLElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsViewportDragging(false);
    }
  };

  const handleViewportDrop = (e: DragEvent<HTMLElement>, zoneOverride?: LogoZoneId) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsViewportDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      if (zoneOverride) setSelectedZone(zoneOverride);
      setTab('logos');
      void handleImportFiles(e.dataTransfer.files, zoneOverride ?? selectedZone);
    }
  };

  const handleExportSnapshot = async () => {
    if (!viewportRef.current) return;
    try {
      const { frontDataUrl, backDataUrl } = await viewportRef.current.captureSnapshots();
      const download = (url: string, suffix: string) => {
        const a = document.createElement('a');
        a.href = url;
        a.download = `${title.toLowerCase().replace(/\s+/g, '-') || 'trikot'}-${suffix}.webp`;
        a.click();
      };
      download(frontDataUrl, 'front');
      download(backDataUrl, 'back');
      flashStatus('Vorne & Hinten als WebP exportiert');
    } catch {
      flashStatus('Snapshot fehlgeschlagen');
    }
  };

  const handleSave = async () => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (!activeTemplate) {
      flashStatus('Kein aktives Template verfügbar');
      return;
    }
    if (!viewportRef.current || savingRef.current) return;
    savingRef.current = true;
    setIsSavingLocal(true);

    try {
      // Upload any local pre-login data: URL graphics (logos, custom brand, custom overlay) before persisting
      const configToSave = structuredClone(config);
      for (const logo of configToSave.logos) {
        if (logo.assetUrl.startsWith('data:image/')) {
          const prepared = await prepareImageForUpload(logo.assetUrl, logo.name ?? 'logo', 1536);
          const asset = await uploadLogo.mutateAsync(prepared.file);
          logo.assetId = asset.id;
          logo.assetUrl = asset.url;
          updateLogo(logo.id, { assetId: asset.id, assetUrl: asset.url });
        }
      }
      if (
        configToSave.manufacturer === 'custom' &&
        configToSave.customManufacturerLogoUrl?.startsWith('data:image/') &&
        !configToSave.customManufacturerLogoUrl.startsWith('data:image/svg+xml')
      ) {
        const prepared = await prepareImageForUpload(
          configToSave.customManufacturerLogoUrl,
          'hst-logo',
          1024
        );
        const asset = await uploadLogo.mutateAsync(prepared.file);
        configToSave.customManufacturerLogoUrl = asset.url;
        updateConfig((prev) => ({ ...prev, customManufacturerLogoUrl: asset.url }));
      }
      if (configToSave.customOverlay?.assetUrl.startsWith('data:image/')) {
        const prepared = await prepareImageForUpload(
          configToSave.customOverlay.assetUrl,
          configToSave.customOverlay.name ?? 'overlay',
          2048
        );
        const asset = await uploadLogo.mutateAsync(prepared.file);
        configToSave.customOverlay.assetId = asset.id;
        configToSave.customOverlay.assetUrl = asset.url;
        updateConfig((prev) => ({
          ...prev,
          customOverlay: prev.customOverlay
            ? { ...prev.customOverlay, assetId: asset.id, assetUrl: asset.url }
            : null,
        }));
      }

      const { frontDataUrl, backDataUrl } = await viewportRef.current.captureSnapshots();
      const savePayload = {
        templateId: activeTemplate.id,
        title: title.trim() || 'Unbenanntes Trikot',
        configJson: configToSave,
        previewFrontDataUrl: frontDataUrl,
        previewBackDataUrl: backDataUrl,
        isPublic,
      };

      if (designId) {
        try {
          const { design } = await updateDesign.mutateAsync({
            id: designId,
            input: savePayload,
          });
          markSaved(design);
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) {
            const { design } = await createDesign.mutateAsync(savePayload);
            markSaved(design);
          } else {
            throw err;
          }
        }
      } else {
        const { design } = await createDesign.mutateAsync(savePayload);
        markSaved(design);
      }
      flashStatus('Entwurf sicher gespeichert');
    } catch (err) {
      flashStatus((err as Error).message);
    } finally {
      savingRef.current = false;
      setIsSavingLocal(false);
    }
  };

  const isSaving = isSavingLocal || createDesign.isPending || updateDesign.isPending;

  const visiblePatterns =
    patternCategory === 'all'
      ? PATTERN_OPTIONS
      : PATTERN_OPTIONS.filter((p) => p.category === patternCategory);

  return (
    <div className="flex min-h-0 w-full max-w-full flex-1 flex-col overflow-x-hidden lg:flex-row">
      {/* Left/Center: Minimalist 3D Studio Canvas */}
      <section
        onDragEnter={handleViewportDragEnter}
        onDragOver={handleViewportDragOver}
        onDragLeave={handleViewportDragLeave}
        onDrop={(e) => handleViewportDrop(e)}
        className="relative h-[46vh] min-h-[300px] w-full min-w-0 bg-surface lg:h-auto lg:flex-1"
      >
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center text-xs text-zinc-400">
              3D-Studio wird geladen…
            </div>
          }
        >
          <ThreeJerseyViewport
            ref={viewportRef}
            config={config}
            uvZones={activeTemplate?.meshUrl ? activeTemplate.uvZones : DEFAULT_UV_ZONES}
            meshUrl={activeTemplate?.meshUrl}
            mannequinMode={mannequinMode}
            background={studioBackground}
            autoRotate={autoRotate}
            onUserOrbitStart={() => {
              setCameraView(null);
              setAutoRotate(false);
              setBgMenuOpen(false);
            }}
          />
        </Suspense>

        {isViewportDragging && (
          <div className="absolute inset-3 z-20 flex flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed border-ink bg-white/90 p-6 text-center backdrop-blur-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-hairline bg-white">
              <Upload className="h-4 w-4 text-ink" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-ink">
                Grafik direkt auf das Trikot ziehen
              </p>
              <p className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
                <Sparkles className="h-3 w-3 text-bee" />
                {bgSettings.enabled
                  ? `Hintergrund-Entfernung aktiv (Toleranz ${bgSettings.tolerance})`
                  : 'Hintergrund-Entfernung deaktiviert'}
              </p>
            </div>
            <div className="flex max-w-md flex-wrap justify-center gap-1.5">
              {ALL_ZONE_OPTIONS.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (selectedZone !== z.id) setSelectedZone(z.id);
                  }}
                  onDrop={(e) => handleViewportDrop(e, z.id)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                    selectedZone === z.id
                      ? 'border-ink bg-ink text-white'
                      : 'border-hairline bg-white text-zinc-600'
                  }`}
                >
                  {z.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Floating top-left: Title + Center Creation Countdown + Right Undo/Redo */}
        <div className="pointer-events-none absolute left-2.5 right-2.5 top-2.5 flex flex-wrap items-center justify-between gap-2 sm:left-4 sm:right-4 sm:top-4">
          <div className="pointer-events-auto flex min-w-0 max-w-[calc(100%-128px)] items-center gap-2 rounded-md border border-hairline bg-white/90 px-2.5 py-1.5 backdrop-blur-sm sm:max-w-none sm:px-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              aria-label="Entwurfstitel"
              className="w-28 min-w-0 flex-1 bg-transparent text-xs font-medium text-ink outline-none sm:w-52"
              placeholder="Entwurfstitel…"
            />
            {isDirty && (
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-bee"
                title="Ungespeicherte Änderungen"
              />
            )}
          </div>

          {activeTimerContest?.designTimer && (
            <div className="order-last flex w-full justify-center xl:order-none xl:w-auto">
              <CreationCountdownBanner
                compact
                contestTitle={activeTimerContest.title}
                endsAt={activeTimerContest.designTimer.endsAt}
                durationSec={activeTimerContest.designTimer.durationSec}
                clockOffsetMs={clockOffsetMs}
                canQuickSave={isDirty && Boolean(user)}
                saving={isSaving}
                onQuickSave={() => void handleSave()}
                onOpenContest={() => onOpenContests?.(activeTimerContest.id)}
              />
            </div>
          )}

          <div className="pointer-events-auto flex items-center gap-1 rounded-md border border-hairline bg-white/90 p-1 backdrop-blur-sm">
            <button
              type="button"
              onClick={undo}
              disabled={past.length === 0}
              title="Rückgängig"
              className="rounded p-1.5 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-ink disabled:opacity-30"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={future.length === 0}
              title="Wiederholen"
              className="rounded p-1.5 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-ink disabled:opacity-30"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <div className="mx-0.5 h-4 w-px bg-hairline" />
            <button
              type="button"
              onClick={() => resetDesign(activeTemplate?.id)}
              title="Zurücksetzen"
              className="rounded p-1.5 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Floating bottom-center: Standardized Camera Angles & Mannequin Toggle */}
        <div className="pointer-events-none absolute bottom-4 left-2 right-2 flex flex-col items-center gap-2 sm:bottom-5">
          {statusMessage && (
            <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-hairline bg-white px-3.5 py-1 text-[11px] font-medium text-ink shadow-sm">
              <Check className="h-3 w-3 text-bee" />
              {statusMessage}
            </div>
          )}

          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5">
            <div className="inline-flex items-center rounded-full border border-hairline bg-white/95 p-1 backdrop-blur-sm">
              {(
                [
                  { id: 'front', label: 'Vorne' },
                  { id: 'three-quarter', label: '3/4' },
                  { id: 'back', label: 'Hinten' },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => handleCameraPreset(v.id)}
                  className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors sm:px-3.5 ${
                    cameraView === v.id && !autoRotate
                      ? 'bg-ink text-white'
                      : 'text-zinc-500 hover:text-ink'
                  }`}
                >
                  {v.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setAutoRotate((prev) => !prev);
                  setCameraView(null);
                }}
                title="360° Drehteller umschalten"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  autoRotate ? 'bg-bee text-ink' : 'text-zinc-500 hover:text-ink'
                }`}
              >
                <RotateCw className={`h-3 w-3 ${autoRotate ? 'animate-spin' : ''}`} />
                360°
              </button>
            </div>

            <div
              className="inline-flex items-center rounded-full border border-hairline bg-white/95 p-1 backdrop-blur-sm"
              role="group"
              aria-label="Darstellung"
            >
              <button
                type="button"
                onClick={() => setMannequinMode('none')}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  mannequinMode === 'none'
                    ? 'bg-ink text-white'
                    : 'text-zinc-500 hover:text-ink'
                }`}
              >
                Solo
              </button>
              <button
                type="button"
                onClick={() =>
                  setMannequinMode((prev) => (prev === 'none' ? 'natural' : prev))
                }
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  mannequinMode !== 'none'
                    ? 'bg-ink text-white'
                    : 'text-zinc-500 hover:text-ink'
                }`}
              >
                Mannequin
              </button>
              {mannequinMode !== 'none' && (
                <div className="ml-1 flex items-center gap-1 border-l border-hairline pl-1.5 pr-1">
                  <button
                    type="button"
                    onClick={() => setMannequinMode('natural')}
                    title="Mensch (Natürlich)"
                    aria-label="Mannequin Natürlich"
                    className={`h-4 w-4 rounded-full border bg-[#D9A686] transition-transform ${
                      mannequinMode === 'natural'
                        ? 'scale-110 border-ink ring-1 ring-ink/30'
                        : 'border-zinc-300 opacity-75 hover:opacity-100'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setMannequinMode('dark')}
                    title="Mannequin Dunkel"
                    aria-label="Mannequin Dunkel"
                    className={`h-4 w-4 rounded-full border bg-[#1D1F26] transition-transform ${
                      mannequinMode === 'dark'
                        ? 'scale-110 border-ink ring-1 ring-ink/30'
                        : 'border-zinc-300 opacity-70 hover:opacity-100'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setMannequinMode('light')}
                    title="Mannequin Hell"
                    aria-label="Mannequin Hell"
                    className={`h-4 w-4 rounded-full border bg-[#E4E5EA] transition-transform ${
                      mannequinMode === 'light'
                        ? 'scale-110 border-ink ring-1 ring-ink/30'
                        : 'border-zinc-300 opacity-70 hover:opacity-100'
                    }`}
                  />
                  <div className="mx-0.5 h-3.5 w-px bg-hairline" />
                  <label
                    title="Hosenfarbe"
                    className="relative h-4 w-4 cursor-pointer overflow-hidden rounded-full border border-zinc-300"
                  >
                    <span
                      className="block h-full w-full"
                      style={{ backgroundColor: config.shortsColor ?? '#17191F' }}
                    />
                    <input
                      type="color"
                      aria-label="Hosenfarbe"
                      value={config.shortsColor ?? '#17191F'}
                      onChange={(e) => {
                        const shortsColor = e.target.value.toUpperCase();
                        updateConfig((prev) => ({ ...prev, shortsColor }));
                      }}
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="relative">
              {bgMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Hintergrund wählen"
                  className="absolute bottom-full right-0 z-30 mb-2 grid w-52 grid-cols-2 gap-1.5 rounded-xl border border-hairline bg-white/95 p-2 shadow-lg backdrop-blur-md"
                >
                  {STUDIO_BACKGROUNDS.map((bg) => {
                    const active = studioBackground === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setStudioBackground(bg.id);
                          setBgMenuOpen(false);
                        }}
                        className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-ink bg-zinc-50 text-ink'
                            : 'border-hairline text-zinc-600 hover:border-zinc-400 hover:text-ink'
                        }`}
                      >
                        <span
                          className="h-5 w-7 shrink-0 rounded border border-black/15 bg-cover bg-center"
                          style={{
                            backgroundImage: `url(${bg.imageUrl})`,
                            backgroundColor: bg.isDark ? '#18181B' : '#F4F4F5',
                          }}
                        />
                        <span className="truncate">{bg.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                onClick={() => setBgMenuOpen((o) => !o)}
                aria-expanded={bgMenuOpen}
                aria-label="Hintergrund auswählen"
                className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-white/95 px-3 py-1.5 text-[11px] font-medium text-ink backdrop-blur-sm transition-colors hover:border-zinc-400"
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border border-black/15 bg-cover bg-center"
                  style={{
                    backgroundImage: `url(${getStudioBackgroundPreset(studioBackground).imageUrl})`,
                  }}
                />
                <ImageIcon className="h-3 w-3 text-zinc-500" />
                <span>Hintergrund</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Right: Minimalist Inspector Panel */}
      <aside className="flex w-full min-w-0 shrink-0 flex-col border-t border-hairline bg-white lg:w-[348px] lg:border-l lg:border-t-0">
        {/* Inspector Tabs */}
        <div className="grid grid-cols-5 border-b border-hairline text-xs">
          {(
            [
              { id: 'cut', label: 'Schnitt' },
              { id: 'brand', label: 'Marke' },
              { id: 'colors', label: 'Design' },
              { id: 'logos', label: 'Logos' },
              { id: 'back', label: 'Texte' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`border-b-2 py-3 text-[11px] font-medium tracking-wide transition-colors ${
                tab === item.id
                  ? 'border-ink text-ink'
                  : 'border-transparent text-zinc-400 hover:text-zinc-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Inspector Scroll Area */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {tab === 'cut' && (
            <>
              <div className="space-y-2.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Trikot-Schnitt
                </p>
                <div className="space-y-1.5">
                  {CUT_OPTIONS.map((opt) => {
                    const active = config.cut === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectCut(opt.id)}
                        className={`flex w-full items-center justify-between rounded-md border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-ink bg-zinc-50'
                            : 'border-hairline hover:border-zinc-300'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-medium text-ink">
                            {opt.label}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {opt.desc}
                          </div>
                        </div>
                        {active && <span className="h-2 w-2 rounded-full bg-ink" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Material-Finish (PBR)
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'matte', label: 'Matt' },
                      { id: 'satin', label: 'Satin' },
                      { id: 'pro-mesh', label: 'Pro-Mesh' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({ ...prev, fabricFinish: f.id }))
                      }
                      className={`rounded-md border py-2 text-xs font-medium transition-colors ${
                        config.fabricFinish === f.id
                          ? 'border-ink bg-ink text-white'
                          : 'border-hairline text-zinc-600 hover:border-zinc-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 border-t border-hairline pt-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Pro-Vorlagen (1-Klick)
                  </p>
                  <div className="inline-flex rounded border border-hairline p-0.5 text-[10px]">
                    {(
                      [
                        { id: 'all', label: 'Alle' },
                        { id: 'classic', label: 'Klassisch' },
                        { id: 'christmas', label: 'Weihnachten' },
                      ] as const
                    ).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setPresetCategory(cat.id)}
                        className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                          presetCategory === cat.id
                            ? 'bg-ink text-white'
                            : 'text-zinc-500 hover:text-ink'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {KIT_PRESETS.filter((preset) => {
                    if (presetCategory === 'christmas') return preset.id.startsWith('xmas-');
                    if (presetCategory === 'classic') return !preset.id.startsWith('xmas-');
                    return true;
                  }).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        const nextCut = preset.config.cut;
                        if (nextCut) {
                          const match = templates.find((t) => t.cut === nextCut);
                          if (match) setTemplateId(match.id);
                        }
                        updateConfig((prev) => ({ ...prev, ...preset.config }));
                        flashStatus(`Vorlage „${preset.name}“ geladen`);
                      }}
                      className="rounded-md border border-hairline px-2.5 py-2 text-left transition-colors hover:border-ink"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full border border-zinc-300"
                          style={{ backgroundColor: preset.config.baseColor ?? '#FFF' }}
                        />
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full border border-zinc-300"
                          style={{ backgroundColor: preset.config.accentColor ?? '#111' }}
                        />
                        <span className="truncate text-[11px] font-medium text-ink">
                          {preset.name}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[10px] text-zinc-500">
                        {preset.subtitle}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'brand' && (
            <ManufacturerPanel
              config={config}
              onUpdateConfig={updateConfig}
              onUploadCustomHstLogo={handleUploadCustomHstLogo}
              isUploadingCustomLogo={isProcessingAsset || uploadLogo.isPending}
            />
          )}

          {tab === 'colors' && (
            <>
              <div className="space-y-4">
                <ColorSwatchPicker
                  label="Basisfarbe"
                  value={config.baseColor}
                  onChange={(baseColor) =>
                    updateConfig((prev) => ({
                      ...prev,
                      baseColor,
                      sleeveColor:
                        prev.sleeveColor === prev.baseColor
                          ? baseColor
                          : prev.sleeveColor,
                    }))
                  }
                />
                <ColorSwatchPicker
                  label="Akzentfarbe"
                  value={config.accentColor}
                  onChange={(accentColor) =>
                    updateConfig((prev) => ({ ...prev, accentColor }))
                  }
                />
                <ColorSwatchPicker
                  label="Zweitakzent"
                  value={config.secondaryAccentColor}
                  onChange={(secondaryAccentColor) =>
                    updateConfig((prev) => ({ ...prev, secondaryAccentColor }))
                  }
                />
                <ColorSwatchPicker
                  label="Ärmelfarbe"
                  value={config.sleeveColor}
                  onChange={(sleeveColor) =>
                    updateConfig((prev) => ({ ...prev, sleeveColor }))
                  }
                />
                <ColorSwatchPicker
                  label="Kragen"
                  value={config.collarColor}
                  onChange={(collarColor) =>
                    updateConfig((prev) => ({ ...prev, collarColor }))
                  }
                />
                <ColorSwatchPicker
                  label="Ärmelabschluss"
                  value={config.cuffColor}
                  onChange={(cuffColor) =>
                    updateConfig((prev) => ({ ...prev, cuffColor }))
                  }
                />
                <ColorSwatchPicker
                  label="Hosenfarbe"
                  value={config.shortsColor ?? '#17191F'}
                  onChange={(shortsColor) => {
                    updateConfig((prev) => ({ ...prev, shortsColor }));
                    if (mannequinMode === 'none') {
                      setMannequinMode('natural');
                    }
                  }}
                />
              </div>

              <div className="space-y-2.5 border-t border-hairline pt-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    Muster-Overlay ({visiblePatterns.length})
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {PATTERN_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setPatternCategory(cat.id)}
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                        patternCategory === cat.id
                          ? 'border-ink bg-ink text-white'
                          : 'border-hairline text-zinc-500 hover:border-zinc-400 hover:text-ink'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {visiblePatterns.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({ ...prev, pattern: p.id }))
                      }
                      className={`truncate rounded-md border px-2.5 py-2 text-xs font-medium transition-colors ${
                        config.pattern === p.id
                          ? 'border-ink bg-ink text-white'
                          : 'border-hairline text-zinc-600 hover:border-zinc-400'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {config.pattern !== 'solid' && (
                  <div className="space-y-3 pt-2">
                    <div>
                      <div className="mb-1 flex justify-between text-[11px] text-zinc-500">
                        <span>Skalierung</span>
                        <span className="font-mono">
                          {config.patternScale.toFixed(1)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={2.2}
                        step={0.1}
                        value={config.patternScale}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            patternScale: Number(e.target.value),
                          }))
                        }
                        className="w-full"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between text-[11px] text-zinc-500">
                        <span>Deckkraft</span>
                        <span className="font-mono">
                          {Math.round(config.patternOpacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={config.patternOpacity}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            patternOpacity: Number(e.target.value),
                          }))
                        }
                        className="w-full"
                      />
                    </div>

                    <label className="flex cursor-pointer items-center justify-between pt-1 text-[11px] text-zinc-600">
                      <span>Muster auch auf Ärmeln</span>
                      <input
                        type="checkbox"
                        checked={config.sleevePattern}
                        onChange={(e) =>
                          updateConfig((prev) => ({
                            ...prev,
                            sleevePattern: e.target.checked,
                          }))
                        }
                        className="accent-ink"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Eigenes Design / Grafik-Overlay auf dem Trikot */}
              <div className="space-y-3 border-t border-hairline pt-5">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    <Layers className="h-3.5 w-3.5" />
                    Eigenes Design-Overlay
                  </p>
                  <button
                    type="button"
                    disabled={isProcessingAsset || uploadLogo.isPending}
                    onClick={() => overlayFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded border border-ink bg-ink px-2 py-1 text-[10px] font-medium text-white hover:opacity-90 disabled:opacity-40"
                  >
                    <Upload className="h-3 w-3" />
                    {config.customOverlay ? 'Bild ersetzen' : 'Bild hochladen'}
                  </button>
                  <input
                    ref={overlayFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) void handleUploadCustomOverlay(file);
                    }}
                  />
                </div>

                {!config.customOverlay ? (
                  <p className="rounded-md border border-dashed border-hairline px-3 py-2.5 text-[11px] text-zinc-500">
                    Lade ein eigenes Motiv, Foto oder Muster hoch und steuere Sichtbarkeit,
                    Größe, Position und Mischmodus frei auf dem Trikot.
                  </p>
                ) : (
                  <div className="space-y-3 rounded-md border border-hairline bg-surface/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-medium text-ink">
                        {config.customOverlay.name ?? 'Eigenes Overlay'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateConfig((prev) => ({
                              ...prev,
                              customOverlay: prev.customOverlay
                                ? {
                                    ...prev.customOverlay,
                                    opacity: 0.9,
                                    scale: 1,
                                    offsetX: 0,
                                    offsetY: 0,
                                    rotation: 0,
                                    blendMode: 'source-over',
                                    repeat: false,
                                  }
                                : null,
                            }))
                          }
                          title="Position & Größe zurücksetzen"
                          className="rounded border border-hairline bg-white px-1.5 py-0.5 text-[10px] text-zinc-600 hover:border-ink hover:text-ink"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateConfig((prev) => ({ ...prev, customOverlay: null }))
                          }
                          title="Overlay entfernen"
                          className="rounded border border-hairline bg-white p-1 text-red-600 hover:border-red-300 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {/* Zielbereich */}
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'front', label: 'Vorne' },
                          { id: 'back', label: 'Hinten' },
                          { id: 'all', label: 'Komplett' },
                        ] as ReadonlyArray<{ id: OverlayTarget; label: string }>
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() =>
                            updateConfig((prev) => ({
                              ...prev,
                              customOverlay: prev.customOverlay
                                ? { ...prev.customOverlay, target: t.id }
                                : null,
                            }))
                          }
                          className={`rounded border py-1 text-[10px] font-medium transition-colors ${
                            config.customOverlay?.target === t.id
                              ? 'border-ink bg-ink text-white'
                              : 'border-hairline bg-white text-zinc-600 hover:border-zinc-400'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    {/* Sichtbarkeit & Größe */}
                    <div className="grid grid-cols-2 gap-2.5 text-[10px] text-zinc-600">
                      <label className="space-y-1">
                        <span className="flex justify-between">
                          Sichtbarkeit
                          <span className="font-mono">
                            {Math.round(config.customOverlay.opacity * 100)}%
                          </span>
                        </span>
                        <input
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.05}
                          value={config.customOverlay.opacity}
                          onChange={(e) => {
                            const opacity = Number(e.target.value);
                            updateConfig((prev) => ({
                              ...prev,
                              customOverlay: prev.customOverlay
                                ? { ...prev.customOverlay, opacity }
                                : null,
                            }));
                          }}
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="flex justify-between">
                          Größe
                          <span className="font-mono">
                            {config.customOverlay.scale.toFixed(2)}×
                          </span>
                        </span>
                        <input
                          type="range"
                          min={0.25}
                          max={3}
                          step={0.05}
                          value={config.customOverlay.scale}
                          onChange={(e) => {
                            const scale = Number(e.target.value);
                            updateConfig((prev) => ({
                              ...prev,
                              customOverlay: prev.customOverlay
                                ? { ...prev.customOverlay, scale }
                                : null,
                            }));
                          }}
                          className="w-full"
                        />
                      </label>
                    </div>

                    {/* Position X, Y & Drehung */}
                    <div className="grid grid-cols-3 gap-2 text-[10px] text-zinc-600">
                      <label className="space-y-1">
                        <span className="flex justify-between">
                          X <span className="font-mono">{config.customOverlay.offsetX.toFixed(2)}</span>
                        </span>
                        <input
                          type="range"
                          min={-1}
                          max={1}
                          step={0.05}
                          value={config.customOverlay.offsetX}
                          onChange={(e) => {
                            const offsetX = Number(e.target.value);
                            updateConfig((prev) => ({
                              ...prev,
                              customOverlay: prev.customOverlay
                                ? { ...prev.customOverlay, offsetX }
                                : null,
                            }));
                          }}
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="flex justify-between">
                          Y <span className="font-mono">{config.customOverlay.offsetY.toFixed(2)}</span>
                        </span>
                        <input
                          type="range"
                          min={-1}
                          max={1}
                          step={0.05}
                          value={config.customOverlay.offsetY}
                          onChange={(e) => {
                            const offsetY = Number(e.target.value);
                            updateConfig((prev) => ({
                              ...prev,
                              customOverlay: prev.customOverlay
                                ? { ...prev.customOverlay, offsetY }
                                : null,
                            }));
                          }}
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="flex justify-between">
                          Drehung <span className="font-mono">{config.customOverlay.rotation}°</span>
                        </span>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={5}
                          value={config.customOverlay.rotation}
                          onChange={(e) => {
                            const rotation = Number(e.target.value);
                            updateConfig((prev) => ({
                              ...prev,
                              customOverlay: prev.customOverlay
                                ? { ...prev.customOverlay, rotation }
                                : null,
                            }));
                          }}
                          className="w-full"
                        />
                      </label>
                    </div>

                    {/* Mischmodus & Kacheln */}
                    <div className="space-y-1.5">
                      <span className="block text-[10px] text-zinc-500">Mischmodus</span>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { id: 'source-over', label: 'Normal' },
                            { id: 'multiply', label: 'Multi' },
                            { id: 'screen', label: 'Aufhellen' },
                            { id: 'overlay', label: 'Overlay' },
                          ] as ReadonlyArray<{ id: OverlayBlendMode; label: string }>
                        ).map((bm) => (
                          <button
                            key={bm.id}
                            type="button"
                            onClick={() =>
                              updateConfig((prev) => ({
                                ...prev,
                                customOverlay: prev.customOverlay
                                  ? { ...prev.customOverlay, blendMode: bm.id }
                                  : null,
                              }))
                            }
                            className={`rounded border py-1 text-[10px] font-medium transition-colors ${
                              config.customOverlay?.blendMode === bm.id
                                ? 'border-ink bg-ink text-white'
                                : 'border-hairline bg-white text-zinc-600 hover:border-zinc-400'
                            }`}
                          >
                            {bm.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center justify-between pt-0.5 text-[11px] text-zinc-600">
                      <span>Als Muster wiederholen (Kacheln)</span>
                      <input
                        type="checkbox"
                        checked={config.customOverlay.repeat}
                        onChange={(e) => {
                          const repeat = e.target.checked;
                          updateConfig((prev) => ({
                            ...prev,
                            customOverlay: prev.customOverlay
                              ? { ...prev.customOverlay, repeat }
                              : null,
                          }));
                        }}
                        className="accent-ink"
                      />
                    </label>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'logos' && (
            <AssetDropPanel
              selectedZone={selectedZone}
              onSelectZone={setSelectedZone}
              bgSettings={bgSettings}
              onChangeBgSettings={setBgSettings}
              onImportFiles={handleImportFiles}
              isProcessing={isProcessingAsset || uploadLogo.isPending}
              recentPreview={recentPreview}
              onReapplyPreview={handleReapplyPreview}
              assets={assets}
              onPlaceExistingAsset={(asset) =>
                addLogo({
                  id: crypto.randomUUID(),
                  zone: selectedZone,
                  assetId: asset.id,
                  assetUrl: asset.url,
                  name: asset.originalFilename.slice(0, 120),
                  offsetX: 0,
                  offsetY: 0,
                  scale: 1,
                  rotation: 0,
                  opacity: 1,
                  tintMode: 'none',
                  tintGradientAngle: 90,
                })
              }
              onDeleteAsset={(assetId) =>
                deleteAsset.mutate(assetId, {
                  onSuccess: () => flashStatus('Gespeichertes Logo gelöscht'),
                  onError: (err) => flashStatus((err as Error).message),
                })
              }
              logos={config.logos}
              onUpdateLogo={updateLogo}
              onRemoveLogo={removeLogo}
              onMoveLogoLayer={moveLogoLayer}
              onRemoveLogoBackground={handleRemoveLogoBackground}
              onPlacePatch={(patch) => {
                if (config.logos.length >= 10) {
                  flashStatus('Maximal 10 Logos/Patches pro Trikot');
                  return;
                }
                addLogo({
                  id: crypto.randomUUID(),
                  zone: patch.defaultZone,
                  assetUrl: patch.assetUrl,
                  name: patch.name,
                  offsetX: 0,
                  offsetY: patch.defaultOffsetY ?? 0,
                  scale: patch.defaultScale,
                  rotation: 0,
                  opacity: 1,
                  tintMode: 'none',
                  tintGradientAngle: 90,
                });
                flashStatus(
                  `„${patch.name}“ auf ${DEFAULT_UV_ZONES[patch.defaultZone]?.label ?? patch.defaultZone} platziert`
                );
              }}
            />
          )}

          {tab === 'back' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Rückenflock
                </p>
                <button
                  type="button"
                  onClick={() => handleCameraPreset('back')}
                  className="text-[11px] text-zinc-500 underline underline-offset-2 hover:text-ink"
                >
                  Rückansicht zeigen
                </button>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                  Spielername
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={config.back.playerName}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      back: { ...prev.back, playerName: e.target.value },
                    }))
                  }
                  placeholder="NAME"
                  className="w-full rounded-md border border-hairline px-3 py-2 text-xs uppercase text-ink outline-none focus:border-ink"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                    Nummer
                  </label>
                  <input
                    type="text"
                    maxLength={2}
                    value={config.back.playerNumber}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                      updateConfig((prev) => ({
                        ...prev,
                        back: { ...prev.back, playerNumber: digits },
                      }));
                    }}
                    placeholder="10"
                    className="w-full rounded-md border border-hairline px-3 py-2 font-mono text-xs text-ink outline-none focus:border-ink"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                    Schriftart
                  </label>
                  <select
                    value={config.back.fontFamily}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        back: {
                          ...prev.back,
                          fontFamily: e.target.value as FontFamily,
                        },
                      }))
                    }
                    className="w-full rounded-md border border-hairline bg-white px-2.5 py-2 text-xs text-ink outline-none focus:border-ink"
                  >
                    {FONT_OPTIONS.map((font) => (
                      <option key={font} value={font}>
                        {font}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-zinc-600">
                  Rücken-Freifläche (UEFA/DFL)
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'number-box', label: 'Nummernfeld' },
                      { id: 'plain-back', label: 'Freier Rücken' },
                      { id: 'none', label: 'Aus' },
                    ] as ReadonlyArray<{ id: BackNumberZone; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({
                          ...prev,
                          back: { ...prev.back, numberZone: opt.id },
                        }))
                      }
                      className={`rounded border py-1.5 text-[11px] font-medium transition-colors ${
                        (config.back.numberZone ?? 'number-box') === opt.id
                          ? 'border-ink bg-ink text-white'
                          : 'border-hairline bg-white text-zinc-600 hover:border-zinc-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] leading-snug text-zinc-400">
                  Laut Statuten (UEFA Art. 7/10 &amp; DFL): einfarbige Zone (+2 cm oben, +3 cm
                  seitlich/unten) hinter der Rückennummer.
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-zinc-600">
                    Füllung
                  </span>
                  <div className="inline-flex rounded border border-hairline p-0.5 text-[10px]">
                    {(
                      [
                        { id: 'solid', label: 'Einfarbig' },
                        { id: 'gradient', label: 'Farbverlauf' },
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          updateConfig((prev) => ({
                            ...prev,
                            back: {
                              ...prev.back,
                              fillMode: mode.id,
                              gradientColors: prev.back.gradientColors ?? ['#111111', '#D97706'],
                              gradientAngle: prev.back.gradientAngle ?? 90,
                            },
                          }))
                        }
                        className={`rounded px-2 py-0.5 font-medium transition-colors ${
                          (config.back.fillMode ?? 'solid') === mode.id
                            ? 'bg-ink text-white'
                            : 'text-zinc-500 hover:text-ink'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                {(config.back.fillMode ?? 'solid') === 'gradient' ? (
                  <GradientStopsEditor
                    label="Text-Verlauf"
                    colors={config.back.gradientColors ?? ['#111111', '#D97706']}
                    onChangeColors={(gradientColors) =>
                      updateConfig((prev) => ({
                        ...prev,
                        back: { ...prev.back, gradientColors },
                      }))
                    }
                    angle={config.back.gradientAngle ?? 90}
                    onChangeAngle={(gradientAngle) =>
                      updateConfig((prev) => ({
                        ...prev,
                        back: { ...prev.back, gradientAngle },
                      }))
                    }
                  />
                ) : (
                  <ColorSwatchPicker
                    label="Schriftfarbe"
                    value={config.back.textColor}
                    onChange={(textColor) =>
                      updateConfig((prev) => ({
                        ...prev,
                        back: { ...prev.back, textColor },
                      }))
                    }
                  />
                )}
              </div>

              <ColorSwatchPicker
                label="Konturfarbe"
                value={config.back.strokeColor}
                onChange={(strokeColor) =>
                  updateConfig((prev) => ({
                    ...prev,
                    back: { ...prev.back, strokeColor },
                  }))
                }
              />

              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="space-y-1 text-[11px] text-zinc-500">
                  <span className="flex justify-between">
                    Name Größe{' '}
                    <span className="font-mono">
                      {(config.back.nameScale ?? 1).toFixed(1)}×
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0.6}
                    max={1.6}
                    step={0.1}
                    value={config.back.nameScale ?? 1}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        back: { ...prev.back, nameScale: Number(e.target.value) },
                      }))
                    }
                    className="w-full"
                  />
                </label>

                <label className="space-y-1 text-[11px] text-zinc-500">
                  <span className="flex justify-between">
                    Nummer Größe{' '}
                    <span className="font-mono">
                      {config.back.numberScale.toFixed(1)}×
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0.6}
                    max={1.4}
                    step={0.1}
                    value={config.back.numberScale}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        back: { ...prev.back, numberScale: Number(e.target.value) },
                      }))
                    }
                    className="w-full"
                  />
                </label>

                <label className="col-span-2 space-y-1 text-[11px] text-zinc-500">
                  <span className="flex justify-between">
                    Kontur <span className="font-mono">{config.back.strokeWidth}px</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    step={1}
                    value={config.back.strokeWidth}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        back: { ...prev.back, strokeWidth: Number(e.target.value) },
                      }))
                    }
                    className="w-full"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Rückenflock-Verzierung
                </p>
                <div className="flex flex-wrap gap-1">
                  {DECORATION_OPTIONS.map((dec) => (
                    <button
                      key={dec.id}
                      type="button"
                      onClick={() =>
                        updateConfig((prev) => ({
                          ...prev,
                          back: { ...prev.back, decoration: dec.id },
                        }))
                      }
                      className={`rounded border px-2 py-1 text-[10px] font-medium transition-colors ${
                        (config.back.decoration ?? 'none') === dec.id
                          ? 'border-ink bg-ink text-white'
                          : 'border-hairline text-zinc-600 hover:border-zinc-400'
                      }`}
                    >
                      {dec.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 border-t border-hairline pt-4">
                <label className="flex cursor-pointer items-center justify-between text-[11px] font-medium text-zinc-700">
                  <span>Kleine Brustnummer anzeigen</span>
                  <input
                    type="checkbox"
                    checked={config.frontNumber}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        frontNumber: e.target.checked,
                      }))
                    }
                    className="accent-ink"
                  />
                </label>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                    Nacken-Spruch / Motto
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={config.collarText}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        collarText: e.target.value,
                      }))
                    }
                    placeholder="z. B. EST. 1900"
                    className="w-full rounded-md border border-hairline px-3 py-2 text-xs uppercase text-ink outline-none focus:border-ink"
                  />
                </div>
              </div>

              {/* Free Custom Texts Anywhere on Jersey */}
              <div className="space-y-3 border-t border-hairline pt-4">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                    <Type className="h-3.5 w-3.5" />
                    Freie Texte ({(config.customTexts ?? []).length}/12)
                  </p>
                  <button
                    type="button"
                    disabled={(config.customTexts ?? []).length >= 12}
                    onClick={() => {
                      const newItem: CustomText = {
                        id: crypto.randomUUID(),
                        text: 'EST. 1900',
                        zone: 'front_free',
                        offsetX: 0,
                        offsetY: 0,
                        fontSize: 38,
                        fontFamily: config.back.fontFamily,
                        color: config.back.textColor,
                        strokeColor: config.back.strokeColor,
                        strokeWidth: 0,
                        rotation: 0,
                        opacity: 1,
                        letterSpacing: 40,
                        decoration: 'none',
                        fillMode: 'solid',
                        gradientColors: ['#111111', '#D97706'],
                        gradientAngle: 90,
                      };
                      addCustomText(newItem);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-ink bg-ink px-2 py-1 text-[10px] font-medium text-white hover:opacity-90 disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3" />
                    Text hinzufügen
                  </button>
                </div>

                {(config.customTexts ?? []).length === 0 ? (
                  <p className="text-[11px] text-zinc-400">
                    Platziere kleine Sprüche, Initialen oder Jahreszahlen beliebig auf Brust, Rücken oder Ärmeln.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {(config.customTexts ?? []).map((ct) => (
                      <div
                        key={ct.id}
                        className="space-y-2.5 rounded-md border border-hairline p-2.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={40}
                            value={ct.text}
                            onChange={(e) =>
                              updateCustomText(ct.id, {
                                text: e.target.value || ' ',
                              })
                            }
                            placeholder="Text…"
                            className="min-w-0 flex-1 rounded border border-hairline px-2 py-1 text-xs font-medium text-ink outline-none focus:border-ink"
                          />
                          <button
                            type="button"
                            onClick={() => removeCustomText(ct.id)}
                            className="rounded p-1 text-zinc-400 hover:text-red-600"
                            title="Text löschen"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={ct.zone}
                            onChange={(e) =>
                              updateCustomText(ct.id, {
                                zone: e.target.value as TextZoneId,
                                offsetX: 0,
                                offsetY: 0,
                              })
                            }
                            className="rounded border border-hairline bg-white px-2 py-1 text-[11px] text-ink outline-none"
                          >
                            {TEXT_ZONE_OPTIONS.map((z) => (
                              <option key={z.id} value={z.id}>
                                {z.label}
                              </option>
                            ))}
                          </select>

                          <select
                            value={ct.fontFamily}
                            onChange={(e) =>
                              updateCustomText(ct.id, {
                                fontFamily: e.target.value as FontFamily,
                              })
                            }
                            className="rounded border border-hairline bg-white px-2 py-1 text-[11px] text-ink outline-none"
                          >
                            {FONT_OPTIONS.map((f) => (
                              <option key={f} value={f}>
                                {f}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {DECORATION_OPTIONS.map((dec) => (
                            <button
                              key={dec.id}
                              type="button"
                              onClick={() =>
                                updateCustomText(ct.id, { decoration: dec.id })
                              }
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                                ct.decoration === dec.id
                                  ? 'border-ink bg-ink text-white'
                                  : 'border-hairline text-zinc-600 hover:border-zinc-400'
                              }`}
                            >
                              {dec.label}
                            </button>
                          ))}
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[10px] text-zinc-500">
                          <label className="space-y-0.5">
                            <span className="flex justify-between">
                              Größe <span className="font-mono">{ct.fontSize}px</span>
                            </span>
                            <input
                              type="range"
                              min={14}
                              max={140}
                              step={2}
                              value={ct.fontSize}
                              onChange={(e) =>
                                updateCustomText(ct.id, {
                                  fontSize: Number(e.target.value),
                                })
                              }
                              className="w-full"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="flex justify-between">
                              Drehung <span className="font-mono">{ct.rotation}°</span>
                            </span>
                            <input
                              type="range"
                              min={-180}
                              max={180}
                              step={5}
                              value={ct.rotation}
                              onChange={(e) =>
                                updateCustomText(ct.id, {
                                  rotation: Number(e.target.value),
                                })
                              }
                              className="w-full"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="flex justify-between">
                              X <span className="font-mono">{ct.offsetX.toFixed(2)}</span>
                            </span>
                            <input
                              type="range"
                              min={-1}
                              max={1}
                              step={0.05}
                              value={ct.offsetX}
                              onChange={(e) =>
                                updateCustomText(ct.id, {
                                  offsetX: Number(e.target.value),
                                })
                              }
                              className="w-full"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="flex justify-between">
                              Y <span className="font-mono">{ct.offsetY.toFixed(2)}</span>
                            </span>
                            <input
                              type="range"
                              min={-1}
                              max={1}
                              step={0.05}
                              value={ct.offsetY}
                              onChange={(e) =>
                                updateCustomText(ct.id, {
                                  offsetY: Number(e.target.value),
                                })
                              }
                              className="w-full"
                            />
                          </label>
                        </div>

                        <div className="space-y-2 border-t border-hairline pt-2">
                          <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                            <span>Füllung</span>
                            <div className="inline-flex rounded border border-hairline p-0.5">
                              {(
                                [
                                  { id: 'solid', label: 'Einfarbig' },
                                  { id: 'gradient', label: 'Farbverlauf' },
                                ] as const
                              ).map((mode) => (
                                <button
                                  key={mode.id}
                                  type="button"
                                  onClick={() =>
                                    updateCustomText(ct.id, {
                                      fillMode: mode.id,
                                      gradientColors: ct.gradientColors ?? ['#111111', '#D97706'],
                                      gradientAngle: ct.gradientAngle ?? 90,
                                    })
                                  }
                                  className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                                    (ct.fillMode ?? 'solid') === mode.id
                                      ? 'bg-ink text-white'
                                      : 'text-zinc-500 hover:text-ink'
                                  }`}
                                >
                                  {mode.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {(ct.fillMode ?? 'solid') === 'gradient' && (
                            <GradientStopsEditor
                              label="Text-Verlauf"
                              colors={ct.gradientColors ?? ['#111111', '#D97706']}
                              onChangeColors={(gradientColors) =>
                                updateCustomText(ct.id, { gradientColors })
                              }
                              angle={ct.gradientAngle ?? 90}
                              onChangeAngle={(gradientAngle) =>
                                updateCustomText(ct.id, { gradientAngle })
                              }
                            />
                          )}

                          <div
                            className={`grid gap-1.5 text-[10px] text-zinc-500 ${
                              (ct.fillMode ?? 'solid') === 'gradient'
                                ? 'grid-cols-2'
                                : 'grid-cols-3'
                            }`}
                          >
                            {(ct.fillMode ?? 'solid') === 'solid' && (
                              <label className="space-y-0.5">
                                <span>Farbe</span>
                                <div className="flex items-center gap-1 rounded border border-hairline px-1.5 py-0.5">
                                  <input
                                    type="color"
                                    value={ct.color}
                                    onChange={(e) =>
                                      updateCustomText(ct.id, {
                                        color: e.target.value.toUpperCase(),
                                      })
                                    }
                                    className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                                  />
                                  <span className="truncate font-mono text-[9px]">{ct.color}</span>
                                </div>
                              </label>
                            )}
                            <label className="space-y-0.5">
                              <span>Kontur</span>
                              <div className="flex items-center gap-1 rounded border border-hairline px-1.5 py-0.5">
                                <input
                                  type="color"
                                  value={ct.strokeColor}
                                  onChange={(e) =>
                                    updateCustomText(ct.id, {
                                      strokeColor: e.target.value.toUpperCase(),
                                    })
                                  }
                                  className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                                />
                                <span className="truncate font-mono text-[9px]">{ct.strokeColor}</span>
                              </div>
                            </label>
                            <label className="space-y-0.5">
                              <span>Stärke {ct.strokeWidth}px</span>
                              <input
                                type="range"
                                min={0}
                                max={8}
                                step={1}
                                value={ct.strokeWidth}
                                onChange={(e) =>
                                  updateCustomText(ct.id, {
                                    strokeWidth: Number(e.target.value),
                                  })
                                }
                                className="w-full"
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Minimal Footer Actions */}
        <div className="space-y-2.5 border-t border-hairline bg-white p-4">
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => setIsPublic(!isPublic)}
              className="inline-flex items-center gap-1.5 text-[11px] text-zinc-600 hover:text-ink"
            >
              {isPublic ? (
                <>
                  <Globe className="h-3.5 w-3.5 text-bee" />
                  <span>Öffentlich sichtbar</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Privater Entwurf</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportSnapshot}
              className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-ink"
            >
              <Camera className="h-3.5 w-3.5" />
              WebP Export
            </button>
          </div>

          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>
              {isDirty
                ? 'Lokal zwischengespeichert · Änderungen noch nicht in der Cloud'
                : designId
                  ? 'In der Cloud gespeichert'
                  : 'Bereit'}
            </span>
          </div>

          <button
            type="button"
            disabled={isSaving || isProcessingAsset}
            onClick={handleSave}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-ink py-2.5 text-xs font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {isSaving
              ? 'Speichert Snapshot…'
              : user
                ? designId
                  ? 'Änderungen speichern'
                  : 'Entwurf speichern'
                : 'Anmelden & Speichern'}
          </button>
        </div>
      </aside>
    </div>
  );
}
