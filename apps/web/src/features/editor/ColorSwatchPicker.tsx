import { MINIMAL_COLOR_PRESETS } from '@trikot-bee/shared';

interface ColorSwatchPickerProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

export function ColorSwatchPicker({
  label,
  value,
  onChange,
}: ColorSwatchPickerProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-zinc-600">{label}</span>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase text-zinc-400">
            {value}
          </span>
          <label className="relative h-5 w-5 cursor-pointer overflow-hidden rounded border border-hairline">
            <span
              className="block h-full w-full"
              style={{ backgroundColor: value }}
            />
            <input
              type="color"
              value={value}
              onChange={(e) => onChange(e.target.value.toUpperCase())}
              className="absolute inset-0 cursor-pointer opacity-0"
              aria-label={label}
            />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-1">
        {MINIMAL_COLOR_PRESETS.map((hex) => {
          const active = value.toUpperCase() === hex.toUpperCase();
          return (
            <button
              key={hex}
              type="button"
              onClick={() => onChange(hex)}
              title={hex}
              className={`h-5 w-full rounded-[3px] border transition-transform ${
                active
                  ? 'scale-110 border-ink ring-1 ring-ink ring-offset-1'
                  : 'border-zinc-200 hover:scale-105'
              }`}
              style={{ backgroundColor: hex }}
            />
          );
        })}
      </div>
    </div>
  );
}
