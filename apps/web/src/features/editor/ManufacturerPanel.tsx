import { Upload, Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  MANUFACTURER_TEMPLATES,
  applyManufacturerTemplate,
  type CollarTrim,
  type CuffTrim,
  type DesignConfig,
  type ManufacturerId,
  type ManufacturerLogoPosition,
  type ShoulderTrim,
  type SidePanel,
} from '@trikot-bee/shared';
import { getManufacturerDataUrl } from '../../engine/manufacturerLogos';
import { ColorSwatchPicker } from './ColorSwatchPicker';

interface ManufacturerPanelProps {
  config: DesignConfig;
  onUpdateConfig: (updater: (prev: DesignConfig) => DesignConfig) => void;
  onUploadCustomHstLogo: (file: File) => Promise<void>;
  isUploadingCustomLogo: boolean;
}

const SHOULDER_TRIM_OPTIONS: Array<{ id: ShoulderTrim; label: string }> = [
  { id: 'none', label: 'Keine' },
  { id: 'three-stripes', label: '3 Streifen' },
  { id: 'two-stripes', label: '2 Streifen' },
  { id: 'chevrons', label: 'Chevrons' },
  { id: 'banda', label: 'Banda' },
  { id: 'dots', label: 'Dots' },
  { id: 'formstrip', label: 'Formstrip' },
  { id: 'piping', label: 'Paspel' },
];

const SIDE_PANEL_OPTIONS: Array<{ id: SidePanel; label: string }> = [
  { id: 'none', label: 'Keine' },
  { id: 'solid', label: 'Gerade' },
  { id: 'curved', label: 'Bogen' },
  { id: 'mesh-vent', label: 'Mesh-Vent' },
];

const COLLAR_TRIM_OPTIONS: Array<{ id: CollarTrim; label: string }> = [
  { id: 'solid', label: 'Pur' },
  { id: 'tipped', label: 'Streifen' },
  { id: 'half-split', label: 'Geteilt' },
];

const CUFF_TRIM_OPTIONS: Array<{ id: CuffTrim; label: string }> = [
  { id: 'solid', label: 'Pur' },
  { id: 'striped', label: 'Streifen' },
  { id: 'diamond-tape', label: 'Rauten-Band' },
];

const LOGO_POS_OPTIONS: Array<{ id: ManufacturerLogoPosition; label: string }> = [
  { id: 'chest_right', label: 'Brust rechts' },
  { id: 'chest_center', label: 'Mitte' },
  { id: 'hidden', label: 'Aus' },
];

export function ManufacturerPanel({
  config,
  onUpdateConfig,
  onUploadCustomHstLogo,
  isUploadingCustomLogo,
}: ManufacturerPanelProps) {
  const customInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingCustom, setIsDraggingCustom] = useState(false);

  const handleSelectManufacturer = (id: ManufacturerId) => {
    onUpdateConfig((prev) => applyManufacturerTemplate(prev, id));
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
          Hersteller-Vorlage ({MANUFACTURER_TEMPLATES.length})
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {MANUFACTURER_TEMPLATES.map((tpl) => {
            const active = config.manufacturer === tpl.id;
            const previewUrl =
              tpl.id === 'custom'
                ? config.customManufacturerLogoUrl ?? null
                : getManufacturerDataUrl(tpl.id, active ? '#FFFFFF' : '#111111');

            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleSelectManufacturer(tpl.id)}
                title={tpl.tagline}
                className={`flex items-center gap-2 rounded-md border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-ink bg-ink text-white'
                    : 'border-hairline text-zinc-700 hover:border-zinc-400'
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded ${
                    active ? 'bg-white/15' : 'bg-surface'
                  }`}
                >
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt=""
                      className="max-h-4 max-w-5 object-contain"
                    />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 opacity-60" />
                  )}
                </span>
                <span className="truncate text-[11px] font-medium">{tpl.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom HST Logo Upload */}
      <div className="space-y-2 border-t border-hairline pt-4">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Eigenes HST-Logo
          </p>
          {config.customManufacturerLogoUrl && (
            <button
              type="button"
              onClick={() =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  manufacturer: 'custom',
                  manufacturerLogoPosition: 'chest_right',
                }))
              }
              className="text-[11px] font-medium text-ink underline underline-offset-2"
            >
              Aktivieren
            </button>
          )}
        </div>

        <input
          ref={customInputRef}
          type="file"
          accept="image/png,image/webp,image/jpeg,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onUploadCustomHstLogo(file);
            e.target.value = '';
          }}
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingCustom(true);
          }}
          onDragLeave={() => setIsDraggingCustom(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingCustom(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void onUploadCustomHstLogo(file);
          }}
          onClick={() => customInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') customInputRef.current?.click();
          }}
          className={`flex cursor-pointer items-center gap-3 rounded-md border border-dashed p-3 transition-colors ${
            isDraggingCustom
              ? 'border-ink bg-zinc-50'
              : 'border-zinc-300 hover:border-ink'
          }`}
        >
          {config.customManufacturerLogoUrl ? (
            <img
              src={config.customManufacturerLogoUrl}
              alt="Eigenes Hersteller-Logo"
              className="h-9 w-9 shrink-0 rounded border border-hairline bg-surface object-contain p-1"
            />
          ) : (
            <Upload className="h-4 w-4 shrink-0 text-zinc-500" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink">
              {isUploadingCustomLogo
                ? 'Wird freigestellt & geladen…'
                : config.customManufacturerLogoUrl
                  ? 'HST-Logo ersetzen (Drag & Drop)'
                  : 'Eigenes HST-Logo hochladen'}
            </p>
            <p className="text-[10px] text-zinc-500">
              Hintergrund wird bei Bedarf automatisch entfernt
            </p>
          </div>
        </div>
      </div>

      {/* Logo Position & Color */}
      <div className="space-y-3 border-t border-hairline pt-4">
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Hersteller-Logo Position
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {LOGO_POS_OPTIONS.map((pos) => (
              <button
                key={pos.id}
                type="button"
                onClick={() =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    manufacturerLogoPosition: pos.id,
                  }))
                }
                className={`rounded-md border py-1.5 text-[11px] font-medium transition-colors ${
                  config.manufacturerLogoPosition === pos.id
                    ? 'border-ink bg-ink text-white'
                    : 'border-hairline text-zinc-600 hover:border-zinc-400'
                }`}
              >
                {pos.label}
              </button>
            ))}
          </div>
        </div>

        {config.manufacturer !== 'none' && config.manufacturer !== 'custom' && (
          <ColorSwatchPicker
            label="Hersteller-Logo Farbe"
            value={config.manufacturerLogoColor}
            onChange={(manufacturerLogoColor) =>
              onUpdateConfig((prev) => ({ ...prev, manufacturerLogoColor }))
            }
          />
        )}
      </div>

      {/* Signature Trims */}
      <div className="space-y-3 border-t border-hairline pt-4">
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Schulter- & Ärmelstreifen
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {SHOULDER_TRIM_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onUpdateConfig((prev) => ({ ...prev, shoulderTrim: opt.id }))
                }
                className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                  config.shoulderTrim === opt.id
                    ? 'border-ink bg-ink text-white'
                    : 'border-hairline text-zinc-600 hover:border-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Seitenpanels
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {SIDE_PANEL_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onUpdateConfig((prev) => ({ ...prev, sidePanel: opt.id }))
                }
                className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                  config.sidePanel === opt.id
                    ? 'border-ink bg-ink text-white'
                    : 'border-hairline text-zinc-600 hover:border-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Kragen-Stil
            </p>
            <div className="space-y-1">
              {COLLAR_TRIM_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateConfig((prev) => ({ ...prev, collarTrim: opt.id }))
                  }
                  className={`w-full rounded border px-2 py-1 text-left text-[11px] font-medium transition-colors ${
                    config.collarTrim === opt.id
                      ? 'border-ink bg-ink text-white'
                      : 'border-hairline text-zinc-600 hover:border-zinc-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Bündchen-Stil
            </p>
            <div className="space-y-1">
              {CUFF_TRIM_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateConfig((prev) => ({ ...prev, cuffTrim: opt.id }))
                  }
                  className={`w-full rounded border px-2 py-1 text-left text-[11px] font-medium transition-colors ${
                    config.cuffTrim === opt.id
                      ? 'border-ink bg-ink text-white'
                      : 'border-hairline text-zinc-600 hover:border-zinc-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <ColorSwatchPicker
          label="Streifen- & Trim-Farbe"
          value={config.trimColor}
          onChange={(trimColor) =>
            onUpdateConfig((prev) => ({ ...prev, trimColor }))
          }
        />
      </div>
    </div>
  );
}
