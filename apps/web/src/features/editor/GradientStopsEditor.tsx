import { Plus, X } from 'lucide-react';
import type { GradientStyle } from '@trikot-bee/shared';

interface GradientStopsEditorProps {
  colors: string[];
  onChangeColors: (next: string[]) => void;
  style?: GradientStyle;
  onChangeStyle?: (s: GradientStyle) => void;
  angle?: number;
  onChangeAngle?: (a: number) => void;
  label?: string;
}

const GRADIENT_PRESETS: Array<{ label: string; colors: string[] }> = [
  { label: 'Gold 2x', colors: ['#111111', '#D97706'] },
  { label: 'Mexiko 3x', colors: ['#00893D', '#FFFFFF', '#DC2626'] },
  { label: 'DE 3x', colors: ['#111111', '#DC2626', '#EAB308'] },
  { label: 'Sunset 4x', colors: ['#7C3AED', '#DC2626', '#D97706', '#EAB308'] },
];

const FALLBACK_STOPS = ['#D97706', '#1D4ED8', '#DC2626', '#00893D', '#7C3AED', '#FFFFFF', '#111111'];

function pickContrastingStop(existing: string[]): string {
  const used = new Set(existing.map((c) => c.toUpperCase()));
  const last = existing[existing.length - 1]?.toUpperCase();
  return (
    FALLBACK_STOPS.find((c) => !used.has(c)) ??
    FALLBACK_STOPS.find((c) => c !== last) ??
    '#D97706'
  );
}

export function GradientStopsEditor({
  colors,
  onChangeColors,
  style,
  onChangeStyle,
  angle,
  onChangeAngle,
  label,
}: GradientStopsEditorProps) {
  const safeColors = colors.length >= 2 ? colors.slice(0, 6) : ['#111111', '#D97706'];

  const handleStopChange = (idx: number, hex: string) => {
    const next = [...safeColors];
    next[idx] = hex.toUpperCase();
    onChangeColors(next);
  };

  const handleAddStop = () => {
    if (safeColors.length >= 6) return;
    onChangeColors([...safeColors, pickContrastingStop(safeColors)]);
  };

  const handleRemoveStop = (idx: number) => {
    if (safeColors.length <= 2) return;
    onChangeColors(safeColors.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-2.5 rounded-md border border-hairline p-2.5">
      <div className="flex items-center justify-between gap-2">
        {label ? (
          <span className="text-[11px] font-medium text-zinc-600">{label}</span>
        ) : (
          <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
            Farbstufen ({safeColors.length}/6)
          </span>
        )}
        {safeColors.length < 6 && (
          <button
            type="button"
            onClick={handleAddStop}
            className="inline-flex items-center gap-0.5 rounded border border-hairline px-1.5 py-0.5 text-[10px] font-medium text-ink hover:border-ink"
          >
            <Plus className="h-2.5 w-2.5" />
            Farbe
          </button>
        )}
      </div>

      {/* Compact presets */}
      <div className="flex flex-wrap gap-1">
        {GRADIENT_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => onChangeColors([...preset.colors])}
            className="inline-flex items-center gap-1 rounded border border-hairline px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 hover:border-ink"
          >
            <span className="flex -space-x-0.5">
              {preset.colors.map((c, idx) => (
                <span
                  key={idx}
                  className="h-2 w-2 rounded-full border border-zinc-300"
                  style={{ backgroundColor: c }}
                />
              ))}
            </span>
            {preset.label}
          </button>
        ))}
      </div>

      {/* Color stop chips */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {safeColors.map((hex, idx) => (
          <div
            key={idx}
            className="flex min-w-0 items-center justify-between gap-1 rounded border border-hairline px-1.5 py-1"
          >
            <label className="flex min-w-0 cursor-pointer items-center gap-1">
              <input
                type="color"
                value={hex}
                onChange={(e) => handleStopChange(idx, e.target.value)}
                aria-label={`Farbe ${idx + 1}`}
                className="h-4 w-4 shrink-0 cursor-pointer border-0 bg-transparent p-0"
              />
              <span className="truncate font-mono text-[9px] uppercase text-zinc-700">
                {hex}
              </span>
            </label>
            {safeColors.length > 2 && (
              <button
                type="button"
                onClick={() => handleRemoveStop(idx)}
                title="Farbe entfernen"
                aria-label={`Farbe ${idx + 1} entfernen`}
                className="shrink-0 rounded p-0.5 text-zinc-400 hover:text-ink"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Optional gradient style segmented control */}
      {style !== undefined && onChangeStyle && (
        <div className="grid grid-cols-2 gap-1 rounded border border-hairline p-0.5 text-[10px]">
          {(
            [
              { id: 'bands', label: 'Streifen (hart)' },
              { id: 'smooth', label: 'Verlauf (weich)' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeStyle(opt.id)}
              className={`rounded py-1 font-medium transition-colors ${
                style === opt.id
                  ? 'bg-ink text-white'
                  : 'text-zinc-500 hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Optional angle slider */}
      {angle !== undefined && onChangeAngle && (
        <label className="block space-y-1 text-[10px] text-zinc-500">
          <span className="flex justify-between">
            <span>Winkel</span>
            <span className="font-mono">{angle}°</span>
          </span>
          <input
            type="range"
            min={0}
            max={360}
            step={5}
            value={angle}
            onChange={(e) => onChangeAngle(Number(e.target.value))}
            className="w-full"
          />
        </label>
      )}
    </div>
  );
}
