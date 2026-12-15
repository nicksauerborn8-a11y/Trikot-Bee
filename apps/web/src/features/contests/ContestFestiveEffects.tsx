import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type {
  ContestDTO,
  ContestSubmissionDTO,
  LeaderboardEntryDTO,
  VoteRating,
} from '@trikot-bee/shared';
import { Check, RotateCcw, Save, SkipForward, Sparkles, Square, Timer, Trophy, X } from 'lucide-react';
import { InteractiveJerseyPreview3D } from './InteractiveJerseyPreview3D';

export const CHRISTMAS_RATING_OPTIONS: ReadonlyArray<{
  rating: VoteRating;
  emoji: string;
  label: string;
  points: number;
  lightBtnClass: string;
  darkBtnClass: string;
}> = [
  {
    rating: 'bad',
    emoji: '🥶',
    label: 'Schlecht',
    points: 1,
    lightBtnClass: 'border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100',
    darkBtnClass: 'border-sky-400/35 bg-sky-950/60 text-sky-100 hover:bg-sky-900/70',
  },
  {
    rating: 'good',
    emoji: '🎄',
    label: 'Gut',
    points: 2,
    lightBtnClass: 'border-emerald-400 bg-emerald-50 text-emerald-900 hover:bg-emerald-100',
    darkBtnClass: 'border-emerald-400/45 bg-emerald-900/60 text-emerald-50 hover:bg-emerald-800/80',
  },
  {
    rating: 'super',
    emoji: '⭐',
    label: 'Super',
    points: 3,
    lightBtnClass: 'border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100',
    darkBtnClass: 'border-amber-300/60 bg-gradient-to-r from-amber-400 to-yellow-300 text-zinc-950 hover:brightness-105',
  },
];

export function FestiveRatingBar({
  hasVoted,
  myRating,
  isSelfBlocked,
  disabled,
  dark = false,
  onRate,
}: {
  hasVoted?: boolean;
  myRating?: VoteRating | null;
  isSelfBlocked: boolean;
  disabled: boolean;
  dark?: boolean;
  onRate: (rating: VoteRating) => void;
}) {
  if (hasVoted) {
    const picked = CHRISTMAS_RATING_OPTIONS.find((o) => o.rating === myRating);
    return (
      <div
        className={`animate-kahoot-pop flex items-center justify-center gap-1.5 rounded-lg border py-2 text-[11px] font-bold ${
          dark
            ? 'border-emerald-400/40 bg-emerald-500/25 text-emerald-200'
            : 'border-emerald-500/30 bg-emerald-50 text-emerald-700'
        }`}
      >
        <Check className="h-3.5 w-3.5" />
        {picked ? `Bewertet: ${picked.emoji} ${picked.label} (+${picked.points})` : 'Stimme abgegeben ⭐'}
      </div>
    );
  }

  if (isSelfBlocked) {
    return (
      <div
        className={`rounded-lg border py-2 text-center text-[11px] ${
          dark ? 'border-white/15 text-white/60' : 'border-hairline text-zinc-400'
        }`}
      >
        Deine eigene Einreichung
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-1.5">
      {CHRISTMAS_RATING_OPTIONS.map((opt) => (
        <button
          key={opt.rating}
          type="button"
          disabled={disabled}
          onClick={() => onRate(opt.rating)}
          className={`flex flex-col items-center justify-center rounded-lg border px-1.5 py-2 text-center transition-transform hover:scale-[1.02] active:scale-95 disabled:opacity-40 ${
            dark ? opt.darkBtnClass : opt.lightBtnClass
          }`}
        >
          <span className="text-base leading-none">{opt.emoji}</span>
          <span className="mt-1 text-[10px] font-bold leading-none">{opt.label}</span>
          <span className="mt-0.5 font-mono text-[9px] opacity-75">+{opt.points}</span>
        </button>
      ))}
    </div>
  );
}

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
        className="pointer-events-none flex shrink-0 items-center justify-around gap-2 overflow-hidden border-b border-emerald-900/10 bg-gradient-to-r from-emerald-950/90 via-red-950/90 to-emerald-950/90 px-4 py-1.5"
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

export function VoteBurstEffect({
  triggerKey,
  rating,
}: {
  triggerKey: number;
  rating?: VoteRating;
}) {
  if (triggerKey <= 0) return null;

  const picked = rating ? CHRISTMAS_RATING_OPTIONS.find((o) => o.rating === rating) : undefined;
  const badgeText = picked ? `+${picked.points} ${picked.emoji}` : '+3 ⭐';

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
        {badgeText}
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

const SPOTLIGHT_DURATIONS = [15, 30, 45, 60] as const;

export function KahootSpotlightStage({
  submission,
  submissionIndex,
  totalSubmissions,
  endsAt,
  durationSec,
  clockOffsetMs,
  canVote,
  isSelf,
  allowSelfVote,
  isVotingPending,
  canControl,
  isControlPending,
  isTournamentShowcase = false,
  selectedDuration,
  onChangeDuration,
  onRate,
  onRestart,
  onNext,
  onStop,
}: {
  submission: ContestSubmissionDTO;
  submissionIndex: number;
  totalSubmissions: number;
  endsAt: string;
  durationSec: number;
  clockOffsetMs: number;
  canVote: boolean;
  isSelf: boolean;
  allowSelfVote: boolean;
  isVotingPending: boolean;
  canControl: boolean;
  isControlPending: boolean;
  isTournamentShowcase?: boolean;
  selectedDuration: number;
  onChangeDuration: (sec: number) => void;
  onRate: (rating: VoteRating) => void;
  onRestart: () => void;
  onNext: () => void;
  onStop: () => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);

  useEffect(() => {
    setNowMs(Date.now() + clockOffsetMs);
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 100);
    return () => window.clearInterval(timer);
  }, [clockOffsetMs, endsAt]);

  const endMs = Date.parse(endsAt);
  const totalMs = Math.max(1000, durationSec * 1000);
  const remainingMs = Number.isFinite(endMs) ? Math.max(0, endMs - nowMs) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progress = Math.max(0, Math.min(1, remainingMs / totalMs));
  const isFinished = remainingMs <= 0;
  const isUrgent = !isFinished && remainingSec <= 5;
  const isWarn = !isFinished && !isUrgent && remainingSec <= 10;

  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - progress);
  const ringColor = isFinished ? '#FBBF24' : isUrgent ? '#EF4444' : isWarn ? '#F59E0B' : '#34D399';
  const selfBlocked = isSelf && !allowSelfVote;

  return (
    <section
      aria-live="polite"
      className="animate-kahoot-pop mb-6 overflow-hidden rounded-xl border-2 border-amber-400/50 bg-gradient-to-br from-emerald-950 via-[#0d261d] to-red-950 p-4 text-white shadow-xl sm:p-5"
    >
      {/* Top Status Bar & Synchronized Countdown Ring */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow">
              <span className="h-1.5 w-1.5 animate-ping rounded-full bg-white" />
              {isTournamentShowcase ? '1. Durchlauf' : 'Live Countdown'} · Trikot {submissionIndex + 1} / {totalSubmissions}
            </span>
            <span className="font-mono text-[10px] text-amber-200/90">
              für alle sichtbar
            </span>
          </div>
          <h2 className="text-base font-bold tracking-tight text-white sm:text-lg">
            🎄 {submission.title}
          </h2>
          <p className="font-mono text-xs text-emerald-200/80">@{submission.username}</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex h-20 w-20 items-center justify-center">
            <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
              <circle
                cx="40"
                cy="40"
                r={ringRadius}
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="7"
              />
              <circle
                cx="40"
                cy="40"
                r={ringRadius}
                fill="none"
                stroke={ringColor}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={strokeDashoffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className={`font-mono text-xl font-extrabold leading-none ${
                  isUrgent ? 'animate-pulse text-red-300' : 'text-white'
                }`}
              >
                {isFinished ? '0s' : `${remainingSec}s`}
              </span>
              <span className="mt-0.5 text-[9px] uppercase tracking-wider text-white/60">
                {isFinished ? 'Fertig' : 'Restzeit'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Linear Kahoot Progress Bar */}
      <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full transition-all duration-100"
          style={{
            width: `${progress * 100}%`,
            backgroundColor: ringColor,
          }}
        />
      </div>

      {/* Interactive 3D Rotatable Jersey Showcase + 3 Festive Ratings */}
      <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">
        <div className="md:col-span-2">
          <InteractiveJerseyPreview3D
            key={submission.id}
            config={submission.frozenConfigJson}
            title={submission.title}
            frontFallbackUrl={submission.frozenPreviewFrontUrl}
            backFallbackUrl={submission.frozenPreviewBackUrl}
            heightClass="h-80 sm:h-[420px]"
          />
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-lg border border-white/15 bg-black/25 p-4">
          {isFinished ? (
            <div className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-3 py-2 text-center text-xs font-bold text-amber-200">
              ⏰ Zeit abgelaufen! ✨
            </div>
          ) : (
            <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-center text-xs font-medium text-emerald-100">
              Trikot in 3D drehen &amp; weihnachtlich bewerten!
            </div>
          )}

          {canVote ? (
            <FestiveRatingBar
              hasVoted={submission.hasVoted}
              myRating={submission.myRating}
              isSelfBlocked={selfBlocked}
              disabled={isVotingPending}
              dark
              onRate={onRate}
            />
          ) : (
            <p className="text-center text-[11px] text-white/70">
              Trikot wird gerade im Live-Spotlight präsentiert.
            </p>
          )}

          {canControl && (
            <div className="space-y-2 border-t border-white/15 pt-3">
              <div className="flex items-center justify-between gap-1">
                <span className="flex items-center gap-1 text-[10px] text-white/70">
                  <Timer className="h-3 w-3" /> Dauer
                </span>
                <div className="flex gap-1">
                  {SPOTLIGHT_DURATIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onChangeDuration(sec)}
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                        selectedDuration === sec
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-white/10 text-white/80 hover:bg-white/20'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={isControlPending}
                  onClick={onRestart}
                  className="inline-flex items-center justify-center gap-1 rounded bg-white/15 py-1.5 text-[10px] font-semibold text-white hover:bg-white/25 disabled:opacity-40"
                >
                  <RotateCcw className="h-3 w-3" />
                  Neu
                </button>
                <button
                  type="button"
                  disabled={isControlPending || (!isTournamentShowcase && totalSubmissions < 2)}
                  onClick={onNext}
                  className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-[10px] font-bold text-white disabled:opacity-40 ${
                    isTournamentShowcase && submissionIndex + 1 >= totalSubmissions
                      ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                      : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {isTournamentShowcase && submissionIndex + 1 >= totalSubmissions ? (
                    <>
                      <Trophy className="h-3 w-3" />
                      Brackets
                    </>
                  ) : (
                    <>
                      <SkipForward className="h-3 w-3" />
                      Weiter
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={isControlPending}
                  onClick={onStop}
                  className="inline-flex items-center justify-center gap-1 rounded bg-red-600/80 py-1.5 text-[10px] font-semibold text-white hover:bg-red-600 disabled:opacity-40"
                >
                  <Square className="h-2.5 w-2.5" />
                  Stopp
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

const DESIGN_TIMER_MINUTES = [5, 10, 15, 20, 30] as const;

export function formatCountdownMMSS(remainingSec: number): string {
  const clamped = Math.max(0, Math.floor(remainingSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function pickActiveDesignTimerContest(
  contests: ContestDTO[],
  nowMs: number
): ContestDTO | null {
  const graceMs = 5 * 60 * 1000;
  const eligible = contests
    .filter((c) => {
      if (!c.designTimer || c.phase === 'CLOSED') return false;
      const endMs = Date.parse(c.designTimer.endsAt);
      return Number.isFinite(endMs) && endMs > nowMs - graceMs;
    })
    .sort((a, b) => {
      const aEnd = Date.parse(a.designTimer!.endsAt);
      const bEnd = Date.parse(b.designTimer!.endsAt);
      const aRunning = aEnd > nowMs;
      const bRunning = bEnd > nowMs;
      if (aRunning !== bRunning) return aRunning ? -1 : 1;
      return aEnd - bEnd;
    });
  return eligible[0] ?? null;
}

export function CreationCountdownBanner({
  contestTitle,
  endsAt,
  durationSec,
  clockOffsetMs,
  compact = false,
  canManage = false,
  isUpdating = false,
  onRestart,
  onStop,
  onQuickSave,
  canQuickSave = false,
  saving = false,
  onOpenContest,
  onExpired,
}: {
  contestTitle: string;
  endsAt: string;
  durationSec: number;
  clockOffsetMs: number;
  compact?: boolean;
  canManage?: boolean;
  isUpdating?: boolean;
  onRestart?: (durationSec: number) => void;
  onStop?: () => void;
  onQuickSave?: () => void;
  canQuickSave?: boolean;
  saving?: boolean;
  onOpenContest?: () => void;
  onExpired?: () => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);
  const [selectedMinutes, setSelectedMinutes] = useState(() =>
    Math.max(1, Math.round(durationSec / 60))
  );
  const expiredNotifiedForRef = useRef<string | null>(null);
  const onExpiredRef = useRef(onExpired);
  onExpiredRef.current = onExpired;

  useEffect(() => {
    setSelectedMinutes(Math.max(1, Math.round(durationSec / 60)));
  }, [durationSec]);

  useEffect(() => {
    setNowMs(Date.now() + clockOffsetMs);
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 250);
    return () => window.clearInterval(timer);
  }, [clockOffsetMs, endsAt]);

  const endMs = Date.parse(endsAt);
  const totalMs = Math.max(1000, durationSec * 1000);
  const remainingMs = Number.isFinite(endMs) ? Math.max(0, endMs - nowMs) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progress = Math.max(0, Math.min(1, remainingMs / totalMs));
  const isFinished = remainingMs <= 0;

  useEffect(() => {
    if (isFinished && expiredNotifiedForRef.current !== endsAt) {
      expiredNotifiedForRef.current = endsAt;
      onExpiredRef.current?.();
    }
  }, [isFinished, endsAt]);
  const isCritical = !isFinished && remainingSec < 30;
  const isWarn = !isFinished && !isCritical && remainingSec < 120;

  const barColor = isFinished
    ? '#FBBF24'
    : isCritical
      ? '#EF4444'
      : isWarn
        ? '#F59E0B'
        : '#10B981';

  const borderTone = isFinished || isCritical
    ? 'border-red-500/60 bg-gradient-to-r from-red-950 via-[#2a0e12] to-amber-950'
    : isWarn
      ? 'border-amber-400/60 bg-gradient-to-r from-amber-950 via-[#291b06] to-zinc-900'
      : 'border-emerald-500/45 bg-gradient-to-r from-emerald-950 via-[#0d261d] to-zinc-900';

  if (compact) {
    return (
      <div
        aria-live="polite"
        className={`pointer-events-auto flex max-w-full flex-col gap-1 rounded-lg border px-2.5 py-1.5 text-white shadow-md backdrop-blur-sm ${borderTone}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
            <Timer className={`h-3.5 w-3.5 ${isCritical ? 'animate-pulse text-red-300' : 'text-amber-300'}`} />
            <span className="max-w-[130px] truncate text-white/90 sm:max-w-[180px]">
              {contestTitle}
            </span>
          </span>

          <span
            className={`font-mono text-sm font-extrabold tabular-nums leading-none ${
              isCritical ? 'animate-pulse text-red-300' : isFinished ? 'text-amber-300' : 'text-white'
            }`}
          >
            {formatCountdownMMSS(remainingSec)}
          </span>

          {isFinished && (
            <span className="text-[10px] font-bold text-amber-200">
              🎄 Einreichung beendet — Votingrunde läuft jetzt!
            </span>
          )}

          {canQuickSave && onQuickSave && (
            <button
              type="button"
              disabled={saving}
              onClick={onQuickSave}
              className="inline-flex items-center gap-1 rounded bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
            >
              <Save className="h-3 w-3" />
              {saving ? 'Speichert…' : 'Speichern'}
            </button>
          )}

          {onOpenContest && (
            <button
              type="button"
              onClick={onOpenContest}
              className={
                isFinished
                  ? 'rounded border border-emerald-300/60 bg-emerald-500 px-2.5 py-0.5 text-[10px] font-bold text-white hover:bg-emerald-400'
                  : 'rounded border border-white/25 bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-white/20'
              }
            >
              {isFinished ? 'Jetzt abstimmen →' : 'Zum Wettbewerb'}
            </button>
          )}
        </div>

        <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full transition-all duration-200"
            style={{ width: `${progress * 100}%`, backgroundColor: barColor }}
          />
        </div>
      </div>
    );
  }

  return (
    <section
      aria-live="polite"
      className={`mb-6 overflow-hidden rounded-xl border-2 p-4 text-white shadow-lg ${borderTone}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
              <Timer className="h-3 w-3" />
              Erstellungs-Countdown · für alle sichtbar
            </span>
          </div>
          <p className="text-xs font-medium text-emerald-100/90">
            {isFinished
              ? '🎄 Einreichung beendet — Votingrunde läuft jetzt!'
              : `Gestaltet jetzt euer Trikot für „${contestTitle}“ — im 3D-Studio live sichtbar.`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`font-mono text-2xl font-extrabold tabular-nums tracking-tight sm:text-3xl ${
              isCritical ? 'animate-pulse text-red-300' : isFinished ? 'text-amber-300' : 'text-white'
            }`}
          >
            {formatCountdownMMSS(remainingSec)}
          </span>
        </div>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/15">
        <div
          className="h-full rounded-full transition-all duration-200"
          style={{ width: `${progress * 100}%`, backgroundColor: barColor }}
        />
      </div>

      {canManage && onRestart && onStop && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3">
          <div className="flex flex-wrap items-center gap-1">
            {DESIGN_TIMER_MINUTES.map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => setSelectedMinutes(mins)}
                className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                  selectedMinutes === mins
                    ? 'bg-amber-400 text-zinc-950'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                {mins} Min
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onRestart(selectedMinutes * 60)}
              className="inline-flex items-center gap-1 rounded bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25 disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" />
              Neu starten
            </button>
            <button
              type="button"
              disabled={isUpdating}
              onClick={onStop}
              className="inline-flex items-center gap-1 rounded bg-red-600/85 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-600 disabled:opacity-40"
            >
              <Square className="h-2.5 w-2.5" />
              Stopp
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
