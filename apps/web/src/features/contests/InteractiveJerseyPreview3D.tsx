import { Maximize2, Minimize2, RotateCw } from 'lucide-react';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { DesignConfig } from '@trikot-bee/shared';
import type {
  CameraViewPreset,
  ThreeJerseyViewportHandle,
} from '../../engine/ThreeJerseyViewport';

const ThreeJerseyViewport = lazy(() =>
  import('../../engine/ThreeJerseyViewport').then((m) => ({
    default: m.ThreeJerseyViewport,
  }))
);

export function InteractiveJerseyPreview3D({
  config,
  title,
  frontFallbackUrl,
  backFallbackUrl,
  heightClass = 'h-64 sm:h-72',
  defaultAutoRotate = false,
}: {
  config: DesignConfig;
  title: string;
  frontFallbackUrl: string;
  backFallbackUrl?: string;
  heightClass?: string;
  defaultAutoRotate?: boolean;
}) {
  const viewportRef = useRef<ThreeJerseyViewportHandle | null>(null);
  const [cameraView, setCameraView] = useState<CameraViewPreset | null>('front');
  const [autoRotate, setAutoRotate] = useState(defaultAutoRotate);
  const [mode2D, setMode2D] = useState<'off' | 'front' | 'back'>('off');
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isFullscreen]);

  const handlePreset = (preset: CameraViewPreset) => {
    setMode2D('off');
    setAutoRotate(false);
    setCameraView(preset);
    viewportRef.current?.setCameraView(preset);
  };

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-[60] flex flex-col bg-zinc-950 p-3 sm:p-5'
          : `relative w-full overflow-hidden rounded-lg border border-white/15 bg-black/25 ${heightClass}`
      }
    >
      {isFullscreen && (
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <h3 className="truncate text-sm font-bold text-white">{title}</h3>
          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
            aria-label="Vollbild beenden"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Vollbild beenden
          </button>
        </div>
      )}

      <div className={isFullscreen ? 'relative min-h-0 w-full flex-1 overflow-hidden rounded-lg border border-white/15 bg-black/25' : 'relative h-full w-full'}>
      {mode2D !== 'off' ? (
        <div className="flex h-full w-full items-center justify-center bg-surface p-3">
          <img
            src={mode2D === 'back' && backFallbackUrl ? backFallbackUrl : frontFallbackUrl}
            alt={title}
            className="h-full w-full object-contain"
          />
        </div>
      ) : (
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center bg-surface p-3">
              <img
                src={frontFallbackUrl}
                alt={title}
                className="h-full w-full object-contain opacity-80"
              />
            </div>
          }
        >
          <ThreeJerseyViewport
            ref={viewportRef}
            config={config}
            mannequinMode={config.mannequinStyle ?? 'none'}
            background="christmas-studio"
            autoRotate={autoRotate}
            onUserOrbitStart={() => {
              setCameraView(null);
              setAutoRotate(false);
            }}
          />
        </Suspense>
      )}

      {/* Drag Hint */}
      {mode2D === 'off' && (
        <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 font-mono text-[9px] font-medium text-white/90 backdrop-blur-sm">
          3D · Ziehen zum Drehen
        </span>
      )}

      {/* Fullscreen Toggle */}
      {!isFullscreen && (
        <button
          type="button"
          onClick={() => setIsFullscreen(true)}
          title="Vollbild"
          aria-label="Vollbild"
          className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/60 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/80"
        >
          <Maximize2 className="h-3 w-3" />
          Vollbild
        </button>
      )}

      {/* View Angle & 360/2D Pills */}
      <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-hairline bg-white/95 p-0.5 shadow-md backdrop-blur-sm">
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
            onClick={() => handlePreset(v.id)}
            className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
              mode2D === 'off' && cameraView === v.id
                ? 'bg-ink text-white'
                : 'text-zinc-600 hover:text-ink'
            }`}
          >
            {v.label}
          </button>
        ))}

        <button
          type="button"
          onClick={() => {
            setMode2D('off');
            setAutoRotate((r) => !r);
          }}
          title="360° Drehung"
          className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
            mode2D === 'off' && autoRotate
              ? 'bg-emerald-700 text-white'
              : 'text-zinc-600 hover:text-ink'
          }`}
        >
          <RotateCw className={`h-2.5 w-2.5 ${autoRotate ? 'animate-spin' : ''}`} />
          360°
        </button>

        <button
          type="button"
          onClick={() =>
            setMode2D((prev) =>
              prev === 'off' ? 'front' : prev === 'front' && backFallbackUrl ? 'back' : 'off'
            )
          }
          className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
            mode2D !== 'off'
              ? 'bg-ink text-white'
              : 'text-zinc-500 hover:text-ink'
          }`}
        >
          {mode2D === 'off' ? '2D' : mode2D === 'front' ? '2D V' : '2D H'}
        </button>
      </div>
      </div>
    </div>
  );
}
