import type { CSSProperties } from 'react';
import type { LeaderboardEntryDTO } from '@trikot-bee/shared';
import { RotateCcw, Sparkles, X } from 'lucide-react';

const SNOWFLAKES = [
  { left: '4%', size: 13, dur: '11s', delay: '-2s', sym: '❄' },
  { left: '11%', size: 10, dur: '14s', delay: '-7s', sym: '✦' },
  { left: '18%', size: 14, dur: '10s', delay: '-4s', sym: '❄' },
  { left: '26%', size: 11, dur: '13s', delay: '-9s', sym: '•' },
  { left: '34%', size: 15, dur: '12s', delay: '-1s', sym: '❄' },
  { left: '42%', size: 11, dur: '15s', delay: '-6s', sym: '✦' },
  { left: '51%', size: 13, dur: '10.5s', delay: '-3s', sym: '❄' },
  { left: '59%', size: 10, dur: '13.5s', delay: '-8s', sym: '•' },
  { left: '67%', size: 14, dur: '11.5s', delay: '-5s', sym: '❄' },
  { left: '75%', size: 11, dur: '14.5s', delay: '-10s', sym: '✦' },
  { left: '83%', size: 13, dur: '9.5s', delay: '-2.5s', sym: '❄' },
  { left: '91%', size: 12, dur: '12.5s', delay: '-6.5s', sym: '❄' },
  { left: '96%', size: 10, dur: '13s', delay: '-4.5s', sym: '✦' },
];

const FAIRY_LIGHTS = [
  '#DC2626',
  '#EAB308',
  '#10B981',
  '#38BDF8',
  '#DC2626',
  '#EAB308',
  '#10B981',
  '#F472B6',
  '#EAB308',
  '#10B981',
  '#DC2626',
  '#38BDF8',
];

export function FestiveSnowOverlay({ enabled }: { enabled: boolean }) {
  if (!enabled) return null;

  return (
    <>
      {/* Subtle twinkling Christmas fairy lights along top strip */}
      <div
        aria-hidden="true"
        className="pointer-events-none flex items-center justify-around gap-2 overflow-hidden border-b border-emerald-900/10 bg-gradient-to-r from-emerald-950/90 via-red-950/90 to-emerald-950/90 px-4 py-1.5"
      >
        {FAIRY_LIGHTS.map((color, idx) => (
          <span
            key={idx}
            className="animate-xmas-twinkle h-2.5 w-2.5 rounded-full shadow-sm"
            style={{
              backgroundColor: color,
              boxShadow: `0 0 8px ${color}`,
              animationDelay: `${(idx % 5) * 0.35}s`,
            }}
          />
        ))}
      </div>

      {/* Gentle falling snow across viewport without blocking any click */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-30 overflow-hidden select-none"
      >
        {SNOWFLAKES.map((f, i) => (
          <span
            key={i}
            className="absolute top-0 text-sky-300/70 drop-shadow-[0_1px_2px_rgba(0,0,0,0.2)]"
            style={{
              left: f.left,
              fontSize: `${f.size}px`,
              animation: `xmas-snowfall ${f.dur} linear ${f.delay} infinite`,
            }}
          >
            {f.sym}
          </span>
        ))}
      </div>
    </>
  );
}

export function VoteBurstEffect({ triggerKey }: { triggerKey: number }) {
  if (triggerKey <= 0) return null;

  return (
    <div
      key={triggerKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-8 z-20 flex items-center justify-center gap-2"
    >
      <span
        className="animate-kahoot-float rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white shadow-md"
        style={{ animationDelay: '0ms' }}
      >
        +1 ⭐
      </span>
      <span
        className="animate-kahoot-float text-base"
        style={{ animationDelay: '80ms' }}
      >
        🎄
      </span>
      <span
        className="animate-kahoot-float text-sm"
        style={{ animationDelay: '150ms' }}
      >
        ❄️
      </span>
    </div>
  );
}

const CONFETTI_PIECES = [
  { color: '#DC2626', tx: '-90px', ty: '-55px' },
  { color: '#EAB308', tx: '-55px', ty: '-75px' },
  { color: '#10B981', tx: '0px', ty: '-85px' },
  { color: '#38BDF8', tx: '60px', ty: '-72px' },
  { color: '#F59E0B', tx: '95px', ty: '-50px' },
  { color: '#DC2626', tx: '-75px', ty: '45px' },
  { color: '#10B981', tx: '75px', ty: '48px' },
  { color: '#EAB308', tx: '30px', ty: '60px' },
];

export function SubmissionCelebrationBanner({
  title,
  onDismiss,
}: {
  title: string;
  onDismiss: () => void;
}) {
  return (
    <div className="animate-kahoot-pop relative mb-6 overflow-hidden rounded-xl border-2 border-emerald-500/40 bg-gradient-to-r from-emerald-950 via-emerald-900 to-red-950 p-4 text-white shadow-lg">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      >
        {CONFETTI_PIECES.map((c, idx) => (
          <span
            key={idx}
            className="absolute h-2 w-2 rounded-sm"
            style={
              {
                backgroundColor: c.color,
                '--tx': c.tx,
                '--ty': c.ty,
                animation: `kahoot-confetti 1.1s ease-out ${idx * 45}ms forwards`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className="relative flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-xl ring-1 ring-amber-300/40">
            🎁
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              Sicher gespeichert & eingefroren!
            </p>
            <p className="mt-0.5 text-sm font-semibold text-white">
              „{title}“ ist jetzt im Weihnachts-Wettbewerb 🎄⭐
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
          aria-label="Schließen"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function KahootChristmasPodium({
  entries,
  replayKey,
  onReplay,
}: {
  entries: LeaderboardEntryDTO[];
  replayKey: number;
  onReplay: () => void;
}) {
  if (entries.length === 0) return null;

  const first = entries[0];
  const second = entries[1];
  const third = entries[2];

  // Classic Kahoot order on stage: 2nd (left), 1st (center tall), 3rd (right)
  const slots = [
    second
      ? {
          entry: second,
          medal: '🥈',
          placeLabel: '2. Platz',
          heightClass: 'h-24',
          bgClass: 'from-slate-600 to-slate-700 border-slate-400/50',
          delayMs: 260,
        }
      : null,
    first
      ? {
          entry: first,
          medal: '👑',
          placeLabel: '1. Platz',
          heightClass: 'h-32',
          bgClass: 'from-amber-500 via-amber-500 to-yellow-600 border-yellow-300',
          delayMs: 560,
        }
      : null,
    third
      ? {
          entry: third,
          medal: '🥉',
          placeLabel: '3. Platz',
          heightClass: 'h-20',
          bgClass: 'from-red-700 to-red-800 border-red-400/50',
          delayMs: 40,
        }
      : null,
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <section className="mb-6 overflow-hidden rounded-xl border border-emerald-900/20 bg-gradient-to-b from-emerald-950 via-[#0d261d] to-zinc-950 p-5 text-white shadow-md">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
            🎄 Weihnachts-Siegerehrung
          </p>
          <h2 className="text-sm font-bold text-white">Live Top-3 Podium</h2>
        </div>
        <button
          type="button"
          onClick={onReplay}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-medium text-white hover:bg-white/20"
        >
          <RotateCcw className="h-3 w-3" />
          Podium nochmal abspielen
        </button>
      </div>

      <div
        key={replayKey}
        className="mx-auto flex max-w-2xl items-end justify-center gap-3 sm:gap-5"
      >
        {slots.map((slot) => (
          <div
            key={slot.entry.submissionId}
            className="animate-kahoot-podium flex w-1/3 max-w-[180px] flex-col items-center"
            style={{ animationDelay: `${slot.delayMs}ms` }}
          >
            <div className="mb-2 flex flex-col items-center text-center">
              <span className="text-xl leading-none">{slot.medal}</span>
              <div className="mt-1.5 h-16 w-14 overflow-hidden rounded-lg border border-white/25 bg-white/10 p-1 shadow-md sm:h-20 sm:w-16">
                <img
                  src={slot.entry.frozenPreviewFrontUrl}
                  alt={slot.entry.title}
                  className="h-full w-full object-contain"
                />
              </div>
              <p className="mt-1.5 max-w-full truncate text-xs font-bold text-white">
                {slot.entry.title}
              </p>
              <p className="font-mono text-[10px] text-emerald-200/80">
                @{slot.entry.username}
              </p>
            </div>

            <div
              className={`flex w-full flex-col items-center justify-center rounded-t-xl border-t-2 bg-gradient-to-b px-2 shadow-inner ${slot.heightClass} ${slot.bgClass}`}
            >
              <span className="text-xs font-extrabold uppercase tracking-wider text-white">
                {slot.placeLabel}
              </span>
              <span className="mt-0.5 rounded-full bg-black/25 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-200">
                {slot.entry.totalPoints} Pkt
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
