import {
  ArrowDown,
  ArrowUp,
  ClipboardPaste,
  Eraser,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import {
  DEFAULT_UV_ZONES,
  type LogoPlacement,
  type LogoTintMode,
  type LogoZoneId,
  type UserAssetDTO,
} from '@trikot-bee/shared';
import {
  OFFICIAL_PATCHES,
  PATCH_CATEGORIES,
  type OfficialPatch,
  type PatchCategory,
} from '../../engine/officialPatches';
import { ColorSwatchPicker } from './ColorSwatchPicker';
import { GradientStopsEditor } from './GradientStopsEditor';

export interface BgRemovalSettings {
  enabled: boolean;
  tolerance: number;
  removeInteriorHoles: boolean;
  trim: boolean;
}

export interface RecentAssetPreview {
  name: string;
  originalDataUrl: string;
  processedDataUrl: string;
  backgroundRemoved: boolean;
  skippedAlreadyTransparent: boolean;
  targetLogoId?: string;
}

export const ALL_ZONE_OPTIONS: Array<{ id: LogoZoneId; label: string }> = [
  { id: 'chest_left', label: DEFAULT_UV_ZONES.chest_left!.label },
  { id: 'chest_center', label: DEFAULT_UV_ZONES.chest_center!.label },
  { id: 'chest_right', label: DEFAULT_UV_ZONES.chest_right!.label },
  { id: 'sleeve_left', label: DEFAULT_UV_ZONES.sleeve_left!.label },
  { id: 'sleeve_right', label: DEFAULT_UV_ZONES.sleeve_right!.label },
  { id: 'neck_back', label: DEFAULT_UV_ZONES.neck_back!.label },
  { id: 'back_lower', label: DEFAULT_UV_ZONES.back_lower!.label },
];

const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg, #ececef 25%, transparent 25%), linear-gradient(-45deg, #ececef 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ececef 75%), linear-gradient(-45deg, transparent 75%, #ececef 75%)',
  backgroundSize: '12px 12px',
  backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
};

interface AssetDropPanelProps {
  selectedZone: LogoZoneId;
  onSelectZone: (zone: LogoZoneId) => void;
  bgSettings: BgRemovalSettings;
  onChangeBgSettings: (next: BgRemovalSettings) => void;
  onImportFiles: (files: FileList | File[]) => Promise<void> | void;
  isProcessing: boolean;
  recentPreview: RecentAssetPreview | null;
  onReapplyPreview: () => Promise<void> | void;
  assets: UserAssetDTO[];
  onPlaceExistingAsset: (asset: UserAssetDTO) => void;
  onDeleteAsset?: (assetId: string) => void;
  logos: LogoPlacement[];
  onUpdateLogo: (id: string, patch: Partial<LogoPlacement>) => void;
  onRemoveLogo: (id: string) => void;
  onMoveLogoLayer: (id: string, direction: 'up' | 'down') => void;
  onRemoveLogoBackground: (logo: LogoPlacement) => Promise<void> | void;
  onPlacePatch: (patch: OfficialPatch) => void;
}

export function AssetDropPanel({
  selectedZone,
  onSelectZone,
  bgSettings,
  onChangeBgSettings,
  onImportFiles,
  isProcessing,
  recentPreview,
  onReapplyPreview,
  assets,
  onPlaceExistingAsset,
  onDeleteAsset,
  logos,
  onUpdateLogo,
  onRemoveLogo,
  onMoveLogoLayer,
  onRemoveLogoBackground,
  onPlacePatch,
}: AssetDropPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDropActive, setIsDropActive] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [patchCategory, setPatchCategory] = useState<'all' | PatchCategory>('all');

  const visiblePatches =
    patchCategory === 'all'
      ? OFFICIAL_PATCHES
      : OFFICIAL_PATCHES.filter((p) => p.category === patchCategory);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void onImportFiles(e.dataTransfer.files);
    }
  };

  // Display top-most layer first so ArrowUp moves visually up AND higher in z-order
  const orderedLogos = [...logos].reverse();

  return (
    <div className="space-y-5">
      {/* Target Zone Selector (all 7 UV zones) */}
      <div className="space-y-2.5">
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
          Zielzone
        </p>
        <div className="flex flex-wrap gap-1.5">
          {ALL_ZONE_OPTIONS.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => onSelectZone(z.id)}
              className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                selectedZone === z.id
                  ? 'border-ink bg-ink text-white'
                  : 'border-hairline text-zinc-600 hover:border-zinc-400'
              }`}
            >
              {z.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sidebar Dropzone + Multi-file + Ctrl+V hint */}
      <div
        onDragEnter={(e) => {
          e.preventDefault();
          setIsDropActive(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDropActive(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsDropActive(false);
          }
        }}
        onDrop={handleDrop}
        className={`rounded-md border border-dashed p-3.5 text-center transition-colors ${
          isDropActive
            ? 'border-ink bg-zinc-50'
            : 'border-zinc-300 hover:border-zinc-400'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/png,image/webp,image/jpeg,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void onImportFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />
        <button
          type="button"
          disabled={isProcessing}
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full flex-col items-center gap-1.5 text-xs font-medium text-zinc-700 disabled:opacity-50"
        >
          <Upload className="h-4 w-4 text-zinc-500" />
          <span>
            {isProcessing
              ? 'Grafik wird verarbeitet…'
              : 'Logos ablegen oder auswählen'}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-normal text-zinc-400">
            <ClipboardPaste className="h-3 w-3" />
            PNG, WebP, JPG, SVG · Multi-Drop · Strg+V
          </span>
        </button>
      </div>

      {/* Auto-Background-Removal Settings */}
      <div className="space-y-3 rounded-md border border-hairline p-3">
        <div className="flex items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
            <Sparkles className="h-3.5 w-3.5 text-bee" />
            <span>Hintergrund automatisch entfernen</span>
          </label>
          <input
            type="checkbox"
            checked={bgSettings.enabled}
            onChange={(e) =>
              onChangeBgSettings({ ...bgSettings, enabled: e.target.checked })
            }
            className="h-3.5 w-3.5 accent-ink"
          />
        </div>

        {bgSettings.enabled && (
          <div className="space-y-2.5 border-t border-hairline pt-2.5">
            <label className="block space-y-1 text-[11px] text-zinc-600">
              <span className="flex justify-between">
                <span>Toleranz</span>
                <span className="font-mono">{bgSettings.tolerance}</span>
              </span>
              <input
                type="range"
                min={5}
                max={90}
                step={1}
                value={bgSettings.tolerance}
                onChange={(e) =>
                  onChangeBgSettings({
                    ...bgSettings,
                    tolerance: Number(e.target.value),
                  })
                }
                className="w-full"
              />
            </label>

            <div className="flex items-center justify-between text-[11px] text-zinc-600">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={bgSettings.removeInteriorHoles}
                  onChange={(e) =>
                    onChangeBgSettings({
                      ...bgSettings,
                      removeInteriorHoles: e.target.checked,
                    })
                  }
                  className="h-3 w-3 accent-ink"
                />
                <span>Innenflächen entfernen</span>
              </label>

              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={bgSettings.trim}
                  onChange={(e) =>
                    onChangeBgSettings({
                      ...bgSettings,
                      trim: e.target.checked,
                    })
                  }
                  className="h-3 w-3 accent-ink"
                />
                <Scissors className="h-3 w-3 text-zinc-400" />
                <span>Auto-Zuschnitt</span>
              </label>
            </div>
          </div>
        )}

        {/* Live Checkerboard Vorher / Nachher Preview */}
        {recentPreview && (
          <div className="space-y-2 border-t border-hairline pt-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="truncate font-medium text-zinc-700">
                {recentPreview.name}
              </span>
              <div className="inline-flex rounded border border-hairline bg-zinc-50 p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setShowOriginal(true)}
                  className={`rounded px-1.5 py-0.5 transition-colors ${
                    showOriginal ? 'bg-white font-medium text-ink shadow-sm' : 'text-zinc-500'
                  }`}
                >
                  Vorher
                </button>
                <button
                  type="button"
                  onClick={() => setShowOriginal(false)}
                  className={`rounded px-1.5 py-0.5 transition-colors ${
                    !showOriginal ? 'bg-white font-medium text-ink shadow-sm' : 'text-zinc-500'
                  }`}
                >
                  Nachher
                </button>
              </div>
            </div>

            <div
              style={CHECKERBOARD_STYLE}
              className="flex h-24 items-center justify-center overflow-hidden rounded border border-hairline p-2"
            >
              <img
                src={
                  showOriginal
                    ? recentPreview.originalDataUrl
                    : recentPreview.processedDataUrl
                }
                alt={recentPreview.name}
                className="max-h-full max-w-full object-contain"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-zinc-500">
                {recentPreview.skippedAlreadyTransparent
                  ? 'Bereits transparent (übersprungen)'
                  : recentPreview.backgroundRemoved
                    ? 'Hintergrund freigestellt'
                    : 'Unverändert'}
              </span>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => void onReapplyPreview()}
                className="inline-flex items-center gap-1 rounded border border-hairline px-2 py-1 text-[10px] font-medium text-ink hover:border-ink disabled:opacity-40"
              >
                <RefreshCw className="h-2.5 w-2.5" />
                Neu anwenden
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Official Competition & Sleeve Patches */}
      <div className="space-y-2.5 border-t border-hairline pt-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
          Originale Patches ({visiblePatches.length})
        </p>
        <div className="flex flex-wrap gap-1">
          {PATCH_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setPatchCategory(cat.id)}
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                patchCategory === cat.id
                  ? 'border-ink bg-ink text-white'
                  : 'border-hairline text-zinc-500 hover:border-zinc-400 hover:text-ink'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {visiblePatches.map((patch) => (
            <button
              key={patch.id}
              type="button"
              onClick={() => onPlacePatch(patch)}
              title={`${patch.name} (${DEFAULT_UV_ZONES[patch.defaultZone]?.label ?? patch.defaultZone})`}
              className="group flex flex-col items-center gap-1 rounded-md border border-hairline bg-surface px-1.5 py-2 text-center transition-colors hover:border-ink"
            >
              <img
                src={patch.assetUrl}
                alt={patch.name}
                className="h-9 w-9 object-contain"
              />
              <span className="w-full truncate text-[10px] font-medium text-zinc-700">
                {patch.name}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Previously uploaded assets */}
      {assets.length > 0 && (
        <div className="space-y-2 border-t border-hairline pt-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Meine Logos
          </p>
          <div className="grid grid-cols-4 gap-2">
            {assets.map((asset) => (
              <div
                key={asset.id}
                className="group relative aspect-square rounded border border-hairline bg-surface hover:border-ink"
              >
                <button
                  type="button"
                  onClick={() => onPlaceExistingAsset(asset)}
                  title={`Auf ${DEFAULT_UV_ZONES[selectedZone]?.label ?? selectedZone} platzieren`}
                  className="flex h-full w-full items-center justify-center p-1.5"
                >
                  <img
                    src={asset.url}
                    alt={asset.originalFilename}
                    className="max-h-full max-w-full object-contain"
                  />
                  <Plus className="absolute bottom-1 right-1 h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
                {onDeleteAsset && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteAsset(asset.id);
                    }}
                    title="Gespeichertes Logo löschen"
                    aria-label={`${asset.originalFilename} löschen`}
                    className="absolute right-0.5 top-0.5 rounded bg-white/90 p-0.5 text-zinc-400 opacity-0 shadow-sm transition-opacity hover:text-red-600 focus:opacity-100 group-hover:opacity-100"
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active placed logos */}
      <div className="space-y-3 border-t border-hairline pt-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
          Platzierte Logos ({logos.length})
        </p>

        {logos.length === 0 ? (
          <p className="text-xs text-zinc-400">
            Noch keine Grafiken auf dem Trikot platziert.
          </p>
        ) : (
          <div className="space-y-3">
            {orderedLogos.map((logo, visualIdx) => {
              const isTop = visualIdx === 0;
              const isBottom = visualIdx === orderedLogos.length - 1;
              return (
                <div
                  key={logo.id}
                  className="space-y-2.5 rounded-md border border-hairline p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <img
                        src={logo.assetUrl}
                        alt={logo.name ?? 'Logo'}
                        style={CHECKERBOARD_STYLE}
                        className="h-7 w-7 shrink-0 rounded border border-hairline object-contain p-0.5"
                      />
                      <select
                        value={logo.zone}
                        onChange={(e) =>
                          onUpdateLogo(logo.id, {
                            zone: e.target.value as LogoZoneId,
                          })
                        }
                        className="min-w-0 rounded border border-hairline bg-white px-2 py-1 text-[11px] text-ink outline-none"
                      >
                        {ALL_ZONE_OPTIONS.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        disabled={isTop}
                        onClick={() => onMoveLogoLayer(logo.id, 'up')}
                        className="rounded p-1 text-zinc-500 hover:bg-zinc-100 hover:text-ink disabled:opacity-25"
                        title="Ebene nach oben"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBottom}
                        onClick={() => onMoveLogoLayer(logo.id, 'down')}
                        className="rounded p-1 text-zinc-500 hover:bg-zinc-100 hover:text-ink disabled:opacity-25"
                        title="Ebene nach unten"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveLogo(logo.id)}
                        className="rounded p-1 text-zinc-400 hover:text-red-600"
                        title="Entfernen"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* One-click background removal for placed logo */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[10px] text-zinc-400">
                      {logo.name ?? 'Grafik'}
                    </span>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => void onRemoveLogoBackground(logo)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-hairline px-2 py-0.5 text-[10px] font-medium text-zinc-700 hover:border-ink hover:text-ink disabled:opacity-40"
                    >
                      <Eraser className="h-2.5 w-2.5" />
                      Hintergrund entfernen
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-[11px] text-zinc-500">
                    <label className="space-y-1">
                      <span className="flex justify-between">
                        Größe <span className="font-mono">{logo.scale.toFixed(1)}×</span>
                      </span>
                      <input
                        type="range"
                        min={0.2}
                        max={2.5}
                        step={0.1}
                        value={logo.scale}
                        onChange={(e) =>
                          onUpdateLogo(logo.id, { scale: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between">
                        Rotation <span className="font-mono">{logo.rotation}°</span>
                      </span>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={5}
                        value={logo.rotation}
                        onChange={(e) =>
                          onUpdateLogo(logo.id, { rotation: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between">
                        X-Versatz{' '}
                        <span className="font-mono">{logo.offsetX.toFixed(2)}</span>
                      </span>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={logo.offsetX}
                        onChange={(e) =>
                          onUpdateLogo(logo.id, { offsetX: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between">
                        Y-Versatz{' '}
                        <span className="font-mono">{logo.offsetY.toFixed(2)}</span>
                      </span>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={logo.offsetY}
                        onChange={(e) =>
                          onUpdateLogo(logo.id, { offsetY: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </label>
                    <label className="col-span-2 space-y-1">
                      <span className="flex justify-between">
                        Deckkraft{' '}
                        <span className="font-mono">
                          {Math.round(logo.opacity * 100)}%
                        </span>
                      </span>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={logo.opacity}
                        onChange={(e) =>
                          onUpdateLogo(logo.id, { opacity: Number(e.target.value) })
                        }
                        className="w-full"
                      />
                    </label>
                  </div>

                  {/* Per-logo recoloring controls */}
                  <div className="space-y-2 border-t border-hairline pt-2.5">
                    <div className="space-y-1.5 text-[11px] text-zinc-500">
                      <span>Einfärben</span>
                      <div className="grid grid-cols-4 gap-1 rounded border border-hairline p-0.5 text-[10px]">
                        {(
                          [
                            { id: 'none', label: 'Original' },
                            { id: 'solid', label: 'Einfarbig' },
                            { id: 'duotone', label: 'Getönt' },
                            { id: 'gradient', label: 'Verlauf' },
                          ] as Array<{ id: LogoTintMode; label: string }>
                        ).map((tm) => (
                          <button
                            key={tm.id}
                            type="button"
                            onClick={() =>
                              onUpdateLogo(logo.id, {
                                tintMode: tm.id,
                                tintColor: logo.tintColor ?? '#111111',
                                ...(tm.id === 'gradient'
                                  ? {
                                      tintColors: logo.tintColors ?? ['#111111', '#D97706'],
                                      tintGradientAngle: logo.tintGradientAngle ?? 90,
                                    }
                                  : {}),
                              })
                            }
                            className={`rounded px-1 py-1 text-center transition-colors ${
                              (logo.tintMode ?? 'none') === tm.id
                                ? 'bg-ink font-medium text-white'
                                : 'text-zinc-500 hover:text-ink'
                            }`}
                          >
                            {tm.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(logo.tintMode ?? 'none') === 'gradient' ? (
                      <GradientStopsEditor
                        label="Logo-Verlauf"
                        colors={logo.tintColors ?? ['#111111', '#D97706']}
                        onChangeColors={(tintColors) =>
                          onUpdateLogo(logo.id, { tintColors })
                        }
                        angle={logo.tintGradientAngle ?? 90}
                        onChangeAngle={(tintGradientAngle) =>
                          onUpdateLogo(logo.id, { tintGradientAngle })
                        }
                      />
                    ) : (
                      (logo.tintMode ?? 'none') !== 'none' && (
                        <ColorSwatchPicker
                          label="Logo-Zielfarbe"
                          value={logo.tintColor ?? '#111111'}
                          onChange={(tintColor) => onUpdateLogo(logo.id, { tintColor })}
                        />
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
