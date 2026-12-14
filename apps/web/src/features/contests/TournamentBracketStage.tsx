import { useEffect, useState } from 'react';
import type {
  BracketMatch,
  ContestSubmissionDTO,
  ContestTournamentState,
} from '@trikot-bee/shared';
import { Award, Check, RotateCcw, SkipForward, Square, Timer, Trophy } from 'lucide-react';
import { InteractiveJerseyPreview3D } from './InteractiveJerseyPreview3D';

const DUEL_DURATIONS = [15, 30, 45, 60] as const;

function BracketSideColumn({
  title,
  badgeEmoji,
  accentBorder,
  matches,
  subMap,
  activeMatchId,
  championId,
}: {
  title: string;
  badgeEmoji: string;
  accentBorder: string;
  matches: BracketMatch[];
  subMap: Map<string, ContestSubmissionDTO>;
  activeMatchId: string | null;
  championId: string | null;
}) {
  const playableOrCompleted = matches.filter(
    (m) => m.submissionAId !== null || m.submissionBId !== null
  );

  return (
    <div className={`rounded-xl border bg-white/5 p-3.5 ${accentBorder}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white">
          <span>{badgeEmoji}</span>
          {title}
        </h3>
        {championId && subMap.get(championId) && (
          <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-200 ring-1 ring-amber-400/40">
            Sieger: {subMap.get(championId)!.title}
          </span>
        )}
      </div>

      {playableOrCompleted.length === 0 ? (
        <p className="text-[11px] text-white/60">
          {championId && subMap.get(championId)
            ? `Direktsieger: ${subMap.get(championId)!.title} (@${subMap.get(championId)!.username})`
            : 'Keine Duelle in diesem Bracket.'}
        </p>
      ) : (
        <div className="space-y-2">
          {playableOrCompleted.map((m) => {
            const subA = m.submissionAId ? subMap.get(m.submissionAId) : undefined;
            const subB = m.submissionBId ? subMap.get(m.submissionBId) : undefined;
            const isActive = m.id === activeMatchId;
            return (
              <div
                key={m.id}
                className={`rounded-lg border p-2 text-xs transition-colors ${
                  isActive
                    ? 'border-amber-400 bg-amber-400/15'
                    : m.winnerId
                      ? 'border-emerald-400/30 bg-emerald-950/40'
                      : 'border-white/10 bg-black/20'
                }`}
              >
                <div className="mb-1 flex items-center justify-between font-mono text-[9px] uppercase text-white/60">
                  <span>
                    Runde {m.round} · Duell {m.matchIndex + 1}
                  </span>
                  {isActive ? (
                    <span className="font-bold text-amber-300">LIVE</span>
                  ) : m.winnerId ? (
                    <span className="text-emerald-300">Entschieden</span>
                  ) : (
                    <span>Wartet</span>
                  )}
                </div>

                {[
                  { sub: subA, id: m.submissionAId, votes: m.votesA },
                  { sub: subB, id: m.submissionBId, votes: m.votesB },
                ].map((slot, idx) => {
                  const won = Boolean(m.winnerId && m.winnerId === slot.id);
                  return (
                    <div
                      key={idx}
                      className={`flex items-center justify-between rounded px-2 py-1 ${
                        won ? 'bg-emerald-500/20 font-bold text-emerald-200' : 'text-white/85'
                      }`}
                    >
                      <span className="truncate text-[11px]">
                        {slot.sub ? `${slot.sub.title} (@${slot.sub.username})` : 'Freilos / TBD'}
                      </span>
                      <span className="ml-2 font-mono text-[10px] text-white/75">
                        {slot.id ? `${slot.votes}` : '—'}
                        {won ? ' ✓' : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function TournamentBracketStage({
  tournament,
  submissions,
  clockOffsetMs,
  canVote,
  allowSelfVote,
  currentUserId,
  isVotePending,
  canControl,
  isControlPending,
  selectedDuration,
  onChangeDuration,
  onVoteMatch,
  onAdvanceMatch,
  onResetTournament,
}: {
  tournament: ContestTournamentState;
  submissions: ContestSubmissionDTO[];
  clockOffsetMs: number;
  canVote: boolean;
  allowSelfVote: boolean;
  currentUserId?: string;
  isVotePending: boolean;
  canControl: boolean;
  isControlPending: boolean;
  selectedDuration: number;
  onChangeDuration: (sec: number) => void;
  onVoteMatch: (matchId: string, submissionId: string) => void;
  onAdvanceMatch: () => void;
  onResetTournament: () => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);

  useEffect(() => {
    setNowMs(Date.now() + clockOffsetMs);
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 150);
    return () => window.clearInterval(timer);
  }, [clockOffsetMs, tournament.activeMatchEndsAt]);

  const subMap = new Map(submissions.map((s) => [s.id, s]));
  const activeMatch = tournament.activeMatchId
    ? tournament.matches.find((m) => m.id === tournament.activeMatchId) ?? null
    : null;
  const subA = activeMatch?.submissionAId ? subMap.get(activeMatch.submissionAId) : undefined;
  const subB = activeMatch?.submissionBId ? subMap.get(activeMatch.submissionBId) : undefined;

  const endMs = tournament.activeMatchEndsAt ? Date.parse(tournament.activeMatchEndsAt) : 0;
  const totalMs = Math.max(1000, (tournament.activeMatchDurationSec ?? selectedDuration) * 1000);
  const remainingMs = Number.isFinite(endMs) && endMs > 0 ? Math.max(0, endMs - nowMs) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progress = Math.max(0, Math.min(1, remainingMs / totalMs));
  const isTimeUp = Boolean(tournament.activeMatchEndsAt) && remainingMs <= 0;

  const totalVotes = (activeMatch?.votesA ?? 0) + (activeMatch?.votesB ?? 0);
  const pctA = totalVotes > 0 ? Math.round(((activeMatch?.votesA ?? 0) / totalVotes) * 100) : 50;
  const pctB = totalVotes > 0 ? 100 - pctA : 50;

  const winnersChampion = tournament.winnersChampionId
    ? subMap.get(tournament.winnersChampionId)
    : undefined;
  const losersChampion = tournament.losersChampionId
    ? subMap.get(tournament.losersChampionId)
    : undefined;

  return (
    <section className="mb-6 overflow-hidden rounded-xl border-2 border-amber-400/50 bg-gradient-to-br from-[#071f17] via-[#0d261d] to-[#2b090c] p-4 text-white shadow-xl sm:p-5">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-zinc-950">
              <Trophy className="h-3 w-3" />
              {tournament.stage === 'FINISHED'
                ? 'Turnier-Ergebnis · Gewinner & Verlierer Bracket'
                : activeMatch?.side === 'winners'
                  ? '🏆 Gewinner-Bracket · 1v1 Duell'
                  : '❄️ Verlierer-Bracket · 1v1 Duell'}
            </span>
            {activeMatch && (
              <span className="font-mono text-[10px] text-amber-200/85">
                Runde {activeMatch.round} · Drehe beide Trikots in 3D &amp; wähle das bessere!
              </span>
            )}
          </div>
          <h2 className="text-base font-bold text-white sm:text-lg">
            {tournament.stage === 'FINISHED'
              ? '🎄 Doppelte Weihnachts-Krönung!'
              : subA && subB
                ? `${subA.title} vs. ${subB.title}`
                : 'Bracket-Turnier'}
          </h2>
        </div>

        {tournament.stage === 'BRACKET' && tournament.activeMatchEndsAt && (
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-white/15 bg-black/30 px-3.5 py-2 text-center">
              <div className="font-mono text-xl font-extrabold leading-none text-white">
                {isTimeUp ? '0s' : `${remainingSec}s`}
              </div>
              <div className="mt-0.5 text-[9px] uppercase tracking-wider text-white/60">
                {isTimeUp ? 'Zeit um' : 'Restzeit'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Progress Bar for active duel */}
      {tournament.stage === 'BRACKET' && tournament.activeMatchEndsAt && (
        <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-amber-400 transition-all duration-150"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      )}

      {/* Dual Champion Celebration Banner when FINISHED */}
      {tournament.stage === 'FINISHED' && (
        <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {winnersChampion && (
            <div className="rounded-xl border-2 border-amber-400/60 bg-gradient-to-br from-amber-500/20 to-emerald-950/60 p-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                <Trophy className="h-4 w-4" />
                🏆 Gewinner-Bracket Champion (Bestes Top-Trikot)
              </p>
              <InteractiveJerseyPreview3D
                config={winnersChampion.frozenConfigJson}
                title={winnersChampion.title}
                frontFallbackUrl={winnersChampion.frozenPreviewFrontUrl}
                backFallbackUrl={winnersChampion.frozenPreviewBackUrl}
                heightClass="h-56"
              />
              <div className="mt-2.5 flex items-center justify-between">
                <span className="text-sm font-bold text-white">{winnersChampion.title}</span>
                <span className="font-mono text-xs text-amber-200">
                  @{winnersChampion.username}
                </span>
              </div>
            </div>
          )}

          {losersChampion && (
            <div className="rounded-xl border-2 border-sky-400/50 bg-gradient-to-br from-sky-500/15 to-emerald-950/60 p-4">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-300">
                <Award className="h-4 w-4" />
                ❄️ Verlierer-Bracket Champion (Bestes Trostrunden-Trikot)
              </p>
              <InteractiveJerseyPreview3D
                config={losersChampion.frozenConfigJson}
                title={losersChampion.title}
                frontFallbackUrl={losersChampion.frozenPreviewFrontUrl}
                backFallbackUrl={losersChampion.frozenPreviewBackUrl}
                heightClass="h-56"
              />
              <div className="mt-2.5 flex items-center justify-between">
                <span className="text-sm font-bold text-white">{losersChampion.title}</span>
                <span className="font-mono text-xs text-sky-200">
                  @{losersChampion.username}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Active 1v1 Head-to-Head 3D Arena */}
      {tournament.stage === 'BRACKET' && activeMatch && subA && subB && (
        <div className="mb-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              { sideLabel: 'Trikot A', sub: subA, votes: activeMatch.votesA, pct: pctA, badge: '🎄' },
              { sideLabel: 'Trikot B', sub: subB, votes: activeMatch.votesB, pct: pctB, badge: '⭐' },
            ].map((card) => {
              const isChosen = activeMatch.myVoteSubmissionId === card.sub.id;
              const isSelfBlocked = Boolean(
                !allowSelfVote && currentUserId && currentUserId === card.sub.userId
              );
              return (
                <div
                  key={card.sub.id}
                  className={`flex flex-col gap-3 rounded-xl border p-3.5 transition-colors ${
                    isChosen
                      ? 'border-amber-400 bg-amber-400/15 ring-2 ring-amber-400/40'
                      : 'border-white/15 bg-black/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-amber-200">
                        {card.sideLabel}
                      </span>
                      <h3 className="truncate text-sm font-bold text-white">{card.sub.title}</h3>
                      <p className="font-mono text-[11px] text-white/65">@{card.sub.username}</p>
                    </div>
                    <div className="rounded-lg bg-white/10 px-3 py-1 text-right font-mono">
                      <div className="text-base font-extrabold leading-none text-white">
                        {card.votes}
                      </div>
                      <div className="text-[9px] text-white/65">{card.pct}%</div>
                    </div>
                  </div>

                  <InteractiveJerseyPreview3D
                    config={card.sub.frozenConfigJson}
                    title={card.sub.title}
                    frontFallbackUrl={card.sub.frozenPreviewFrontUrl}
                    backFallbackUrl={card.sub.frozenPreviewBackUrl}
                    heightClass="h-60 sm:h-64"
                  />

                  {canVote && (
                    isSelfBlocked ? (
                      <div className="rounded-lg border border-white/15 py-2.5 text-center text-xs text-white/60">
                        Dein eigenes Trikot
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isVotePending}
                        onClick={() => onVoteMatch(activeMatch.id, card.sub.id)}
                        className={`flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-extrabold transition-transform active:scale-95 disabled:opacity-40 ${
                          isChosen
                            ? 'bg-emerald-500 text-white shadow-lg ring-2 ring-emerald-300'
                            : 'bg-gradient-to-r from-amber-400 to-yellow-300 text-zinc-950 shadow-md hover:scale-[1.01]'
                        }`}
                      >
                        {isChosen ? <Check className="h-4 w-4" /> : <span>{card.badge}</span>}
                        {isChosen ? `Gewählt (${card.sideLabel})` : `${card.sideLabel} ist besser ${card.badge}`}
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>

          {/* Live Split Vote Bar */}
          <div className="overflow-hidden rounded-full bg-white/15">
            <div className="flex h-3 w-full">
              <div
                className="bg-emerald-500 transition-all duration-300"
                style={{ width: `${pctA}%` }}
              />
              <div
                className="bg-amber-400 transition-all duration-300"
                style={{ width: `${pctB}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Split Bracket Trees: Winners Bracket vs Losers Bracket */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <BracketSideColumn
          title="Gewinner-Bracket (Top-Hälfte)"
          badgeEmoji="🏆"
          accentBorder="border-amber-400/40"
          matches={tournament.matches.filter((m) => m.side === 'winners')}
          subMap={subMap}
          activeMatchId={tournament.activeMatchId}
          championId={tournament.winnersChampionId}
        />
        <BracketSideColumn
          title="Verlierer-Bracket (Untere Hälfte)"
          badgeEmoji="❄️"
          accentBorder="border-sky-400/35"
          matches={tournament.matches.filter((m) => m.side === 'losers')}
          subMap={subMap}
          activeMatchId={tournament.activeMatchId}
          championId={tournament.losersChampionId}
        />
      </div>

      {/* Moderator / Admin Tournament Controls */}
      {canControl && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3.5">
          <div className="flex items-center gap-1.5">
            <span className="flex items-center gap-1 text-[11px] text-white/70">
              <Timer className="h-3.5 w-3.5" /> Duell-Dauer:
            </span>
            {DUEL_DURATIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onChangeDuration(sec)}
                className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                  selectedDuration === sec
                    ? 'bg-amber-400 text-zinc-950'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tournament.stage === 'BRACKET' && (
              <button
                type="button"
                disabled={isControlPending}
                onClick={onAdvanceMatch}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow hover:bg-emerald-500 disabled:opacity-40"
              >
                <SkipForward className="h-3.5 w-3.5" />
                Duell auswerten &amp; weiter
              </button>
            )}
            <button
              type="button"
              disabled={isControlPending}
              onClick={onResetTournament}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-600/75 px-3 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-40"
            >
              {tournament.stage === 'FINISHED' ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Turnier schließen
                </>
              ) : (
                <>
                  <Square className="h-3 w-3" />
                  Turnier beenden
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
