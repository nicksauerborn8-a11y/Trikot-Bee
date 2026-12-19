import {
  ArrowLeft,
  Award,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Send,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  ContestDTO,
  ContestPhase,
  ContestSubmissionDTO,
  TemplateDTO,
  VoteRating,
} from '@trikot-bee/shared';
import { ApiError } from '../../api/client';
import {
  useAdvanceTournamentMutation,
  useAutoImportContestMutation,
  useCastBracketVoteMutation,
  useCastVoteMutation,
  useContestDetail,
  useContestLeaderboard,
  useContests,
  useCreateContestMutation,
  useDeleteContestMutation,
  useDeleteContestSubmissionMutation,
  useMyDesigns,
  useResetTournamentMutation,
  useSetContestDesignTimerMutation,
  useSetContestSpotlightMutation,
  useStartContestMutation,
  useStartTournamentMutation,
  useSubmitToContestMutation,
  useTemplates,
  useUpdateContestMutation,
} from '../../api/hooks';
import { useAuthStore } from '../../stores/authStore';
import { useEditorStore } from '../../stores/editorStore';
import {
  CreationCountdownBanner,
  FestiveRatingBar,
  KahootChristmasPodium,
  KahootSpotlightStage,
  SubmissionCelebrationBanner,
  VoteBurstEffect,
} from './ContestFestiveEffects';
import { InteractiveJerseyPreview3D } from './InteractiveJerseyPreview3D';
import { TournamentBracketStage } from './TournamentBracketStage';

const PHASE_STYLES: Record<ContestPhase, { label: string; dot: string }> = {
  UPCOMING: { label: 'Angekündigt', dot: 'bg-zinc-400' },
  SUBMISSION: { label: 'Einreichung offen', dot: 'bg-bee' },
  VOTING: { label: 'Abstimmung aktiv', dot: 'bg-emerald-600' },
  CLOSED: { label: 'Abgeschlossen', dot: 'bg-ink' },
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toDatetimeLocalValue(isoOrMs: string | number): string {
  const d = new Date(isoOrMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): string {
  return new Date(val).toISOString();
}

function PhaseBadge({ phase }: { phase: ContestPhase }) {
  const style = PHASE_STYLES[phase];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-white px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-ink">
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}

function SubmissionCard({
  submission,
  canVote,
  isSelf,
  allowSelfVote,
  isVotingPending,
  voteBurst,
  onRate,
  onInspect3D,
  canControlSpotlight,
  isSpotlightActive,
  isSpotlightPending,
  spotlightDuration,
  onStartSpotlight,
  canDelete,
  isDeleting,
  onDelete,
}: {
  submission: ContestSubmissionDTO;
  canVote: boolean;
  isSelf: boolean;
  allowSelfVote: boolean;
  isVotingPending: boolean;
  voteBurst?: { key: number; rating: VoteRating };
  onRate: (rating: VoteRating) => void;
  onInspect3D: () => void;
  canControlSpotlight?: boolean;
  isSpotlightActive?: boolean;
  isSpotlightPending?: boolean;
  spotlightDuration?: number;
  onStartSpotlight?: () => void;
  canDelete?: boolean;
  isDeleting?: boolean;
  onDelete?: () => void;
}) {
  const [showBack, setShowBack] = useState(false);
  const selfBlocked = isSelf && !allowSelfVote;

  return (
    <article
      className={`relative flex flex-col overflow-hidden rounded-lg border bg-white transition-transform duration-200 ${
        isSpotlightActive
          ? 'border-amber-400 ring-2 ring-amber-400/50'
          : submission.hasVoted
            ? 'border-emerald-500/60 ring-1 ring-emerald-500/20'
            : 'border-hairline hover:-translate-y-0.5'
      }`}
    >
      <VoteBurstEffect triggerKey={voteBurst?.key ?? 0} rating={voteBurst?.rating} />
      <div className="relative flex aspect-[4/5] items-center justify-center bg-surface">
        {isSpotlightActive && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-red-600 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow">
            Live Countdown
          </span>
        )}
        <img
          src={showBack ? submission.frozenPreviewBackUrl : submission.frozenPreviewFrontUrl}
          alt={submission.title}
          className="h-full w-full object-contain p-3"
        />
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={onInspect3D}
            className="inline-flex items-center gap-1 rounded-full border border-ink/15 bg-ink px-2.5 py-1 text-[10px] font-semibold text-white shadow-sm hover:opacity-85"
          >
            <RotateCw className="h-2.5 w-2.5" />
            3D drehen
          </button>
          <button
            type="button"
            onClick={() => setShowBack((s) => !s)}
            className="inline-flex items-center gap-1 rounded-full border border-hairline bg-white/90 px-2.5 py-1 text-[10px] font-medium text-zinc-600 hover:text-ink"
          >
            {showBack ? 'Hinten' : 'Vorne'}
          </button>
        </div>
      </div>

      <div className="space-y-2.5 border-t border-hairline p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-xs font-medium text-ink">{submission.title}</h3>
            <p className="font-mono text-[10px] text-zinc-400">
              @{submission.username} · {formatDate(submission.submittedAt)}
            </p>
          </div>
          {canDelete && onDelete && (
            <button
              type="button"
              disabled={isDeleting}
              onClick={onDelete}
              title="Einreichung löschen"
              aria-label="Einreichung löschen"
              className="shrink-0 rounded p-1 text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {canControlSpotlight && onStartSpotlight && (
          <button
            type="button"
            disabled={isSpotlightPending}
            onClick={onStartSpotlight}
            className={`flex w-full items-center justify-center gap-1.5 rounded-md border py-1 text-[11px] font-semibold transition-colors disabled:opacity-40 ${
              isSpotlightActive
                ? 'border-amber-500 bg-amber-50 text-amber-900 hover:bg-amber-100'
                : 'border-hairline bg-surface text-zinc-700 hover:border-ink hover:text-ink'
            }`}
          >
            <Timer className="h-3 w-3" />
            {isSpotlightActive
              ? `Countdown neu (${spotlightDuration ?? 30}s)`
              : `Einzel-Spotlight (${spotlightDuration ?? 30}s)`}
          </button>
        )}

        {canVote && (
          <FestiveRatingBar
            hasVoted={submission.hasVoted}
            myRating={submission.myRating}
            isSelfBlocked={selfBlocked}
            disabled={isVotingPending}
            onRate={onRate}
          />
        )}
      </div>
    </article>
  );
}

function getManualStartAction(phase: ContestPhase): {
  label: string;
  targetPhase: 'SUBMISSION' | 'VOTING';
  accentClass: string;
} | null {
  if (phase === 'UPCOMING') {
    return {
      label: 'Jetzt starten',
      targetPhase: 'SUBMISSION',
      accentClass: 'bg-emerald-600 text-white hover:bg-emerald-700',
    };
  }
  if (phase === 'SUBMISSION') {
    return {
      label: 'Voting starten',
      targetPhase: 'VOTING',
      accentClass: 'border border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
    };
  }
  if (phase === 'CLOSED') {
    return {
      label: 'Neu starten',
      targetPhase: 'SUBMISSION',
      accentClass: 'border border-hairline bg-white text-zinc-700 hover:border-ink hover:text-ink',
    };
  }
  return null;
}

function ContestDetailView({
  contestId,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onOpenStudio,
  onBack,
}: {
  contestId: string;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (contest: ContestDTO) => void;
  onDelete: (contest: ContestDTO) => void;
  onOpenStudio?: () => void;
  onBack: () => void;
}) {
  const user = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const isEditorDirty = useEditorStore((s) => s.isDirty);

  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [inspectSubmission, setInspectSubmission] = useState<ContestSubmissionDTO | null>(null);
  const [selectedDesignId, setSelectedDesignId] = useState('');
  const [viewMode, setViewMode] = useState<'entries' | 'leaderboard'>('entries');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [celebrationTitle, setCelebrationTitle] = useState<string | null>(null);
  const [voteBursts, setVoteBursts] = useState<Record<string, { key: number; rating: VoteRating }>>({});
  const [podiumReplayKey, setPodiumReplayKey] = useState(1);
  const [spotlightDuration, setSpotlightDuration] = useState(30);
  const [designTimerMinutes, setDesignTimerMinutes] = useState(15);
  const [deletingSubmission, setDeletingSubmission] = useState<ContestSubmissionDTO | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const submittingRef = useRef(false);
  const prevPhaseRef = useRef<ContestPhase | null>(null);

  const detail = useContestDetail(contestId);
  const leaderboard = useContestLeaderboard(contestId, viewMode === 'leaderboard');
  const myDesigns = useMyDesigns(Boolean(user) && submitModalOpen);
  const submitMutation = useSubmitToContestMutation(contestId);
  const voteMutation = useCastVoteMutation(contestId);
  const startMutation = useStartContestMutation();
  const autoImportMutation = useAutoImportContestMutation(contestId);
  const spotlightMutation = useSetContestSpotlightMutation(contestId);
  const designTimerMutation = useSetContestDesignTimerMutation(contestId);
  const startTournamentMutation = useStartTournamentMutation(contestId);
  const advanceTournamentMutation = useAdvanceTournamentMutation(contestId);
  const resetTournamentMutation = useResetTournamentMutation(contestId);
  const bracketVoteMutation = useCastBracketVoteMutation(contestId);
  const deleteSubmissionMutation = useDeleteContestSubmissionMutation(contestId);

  useEffect(() => {
    if (detail.data?.serverNow) {
      const serverMs = Date.parse(detail.data.serverNow);
      if (Number.isFinite(serverMs)) {
        setClockOffsetMs(serverMs - Date.now());
      }
    }
  }, [detail.data?.serverNow]);

  useEffect(() => {
    if (submitModalOpen && user) {
      void myDesigns.refetch();
    }
  }, [submitModalOpen, user]);

  useEffect(() => {
    if (viewMode === 'leaderboard') {
      setPodiumReplayKey((k) => k + 1);
    }
  }, [viewMode]);

  useEffect(() => {
    const c = detail.data?.contest;
    if (!c) return;
    if (prevPhaseRef.current === 'SUBMISSION' && c.phase === 'VOTING') {
      setFeedback('🎄 Einreichung beendet — die Votingrunde läuft jetzt!');
    }
    prevPhaseRef.current = c.phase;
  }, [detail.data?.contest]);

  useEffect(() => {
    const c = detail.data?.contest;
    if (!c || c.phase !== 'SUBMISSION') return;
    const voteStartMs = Date.parse(c.votingStart);
    if (!Number.isFinite(voteStartMs)) return;
    const msUntilVoting = voteStartMs - (Date.now() + clockOffsetMs);
    if (msUntilVoting > 60 * 60 * 1000) return;
    const timer = window.setTimeout(() => {
      void detail.refetch();
    }, Math.max(50, msUntilVoting + 150));
    return () => window.clearTimeout(timer);
  }, [detail.data?.contest, clockOffsetMs]);

  const eligibleDesigns = (myDesigns.data ?? []).filter(
    (d) =>
      (!detail.data?.contest.requiredTemplateId ||
        d.templateId === detail.data.contest.requiredTemplateId) &&
      d.previewFrontUrl &&
      d.previewBackUrl
  );

  useEffect(() => {
    if (!submitModalOpen || eligibleDesigns.length === 0) return;
    if (!eligibleDesigns.some((d) => d.id === selectedDesignId)) {
      setSelectedDesignId(eligibleDesigns[0]!.id);
    }
  }, [submitModalOpen, eligibleDesigns, selectedDesignId]);

  useEffect(() => {
    if (!inspectSubmission) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectSubmission(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectSubmission]);

  if (detail.isLoading || !detail.data) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-10 text-xs text-zinc-400">
        Lade Wettbewerb…
      </div>
    );
  }

  const { contest, submissions, mySubmissionId } = detail.data;
  const activeTournament = contest.tournament ?? null;

  const handleSubmitDesign = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDesignId || submittingRef.current) return;
    submittingRef.current = true;
    const chosenTitle =
      eligibleDesigns.find((d) => d.id === selectedDesignId)?.title ?? 'Dein Trikot';

    try {
      await submitMutation.mutateAsync({ designId: selectedDesignId });
      await detail.refetch();
      setSubmitModalOpen(false);
      setSelectedDesignId('');
      setCelebrationTitle(chosenTitle);
      setFeedback('Design eingefroren und erfolgreich eingereicht.');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ALREADY_SUBMITTED') {
        await detail.refetch();
        setSubmitModalOpen(false);
        setSelectedDesignId('');
        setFeedback('Deine Einreichung ist bereits sicher im Wettbewerb gespeichert.');
      } else {
        setFeedback((err as Error).message);
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const handleRate = async (submissionId: string, rating: VoteRating) => {
    if (!user) {
      openAuthModal();
      return;
    }
    try {
      await voteMutation.mutateAsync({ submissionId, rating });
      setVoteBursts((prev) => ({
        ...prev,
        [submissionId]: { key: (prev[submissionId]?.key ?? 0) + 1, rating },
      }));
      const label =
        rating === 'super' ? '⭐ Super (+3)' : rating === 'good' ? '🎄 Gut (+2)' : '🥶 Schlecht (+1)';
      setFeedback(`Bewertung gezählt: ${label}`);
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleStartTournament = async () => {
    try {
      await startTournamentMutation.mutateAsync({ durationSec: spotlightDuration });
      setFeedback('Turnier gestartet: Alle Trikots laufen jetzt einmal durch, danach folgen Gewinner- & Verlierer-Bracket!');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleAdvanceTournament = async () => {
    try {
      const res = await advanceTournamentMutation.mutateAsync({ durationSec: spotlightDuration });
      if (res.contest.tournament?.stage === 'BRACKET') {
        setFeedback('Gewinner- & Verlierer-Bracket eröffnet! Dreht beide Trikots in 3D & stimmt ab!');
      } else if (res.contest.tournament?.stage === 'FINISHED') {
        setFeedback('🏆 Beide Bracket-Sieger wurden gekürt!');
      }
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleResetTournament = async () => {
    try {
      await resetTournamentMutation.mutateAsync();
      setFeedback('Turnier zurückgesetzt.');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleVoteBracketMatch = async (matchId: string, submissionId: string) => {
    if (!user) {
      openAuthModal();
      return;
    }
    try {
      await bracketVoteMutation.mutateAsync({ matchId, submissionId });
      setFeedback('Deine Duell-Stimme wurde gezählt! ⭐');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleAutoImport = async () => {
    try {
      const res = await autoImportMutation.mutateAsync({ scope: 'all' });
      setFeedback(
        res.addedCount > 0
          ? `${res.addedCount} Trikots automatisch in den Wettbewerb aufgenommen (Gesamt: ${res.totalSubmissions}).`
          : 'Alle verfügbaren Trikots sind bereits im Wettbewerb.'
      );
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleSetSpotlight = async (submissionId: string | null, durationSec = spotlightDuration) => {
    try {
      await spotlightMutation.mutateAsync({ submissionId, durationSec });
      if (submissionId === null) {
        setFeedback('Live-Countdown beendet.');
      } else {
        const subTitle = submissions.find((s) => s.id === submissionId)?.title ?? 'Trikot';
        setFeedback(`Live-Countdown (${durationSec}s) für „${subTitle}“ gestartet!`);
      }
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleSetDesignTimer = async (durationSec: number | null) => {
    try {
      await designTimerMutation.mutateAsync({ durationSec });
      if (durationSec === null) {
        setFeedback('Erstellungs-Countdown gestoppt.');
      } else {
        const mins = Math.round(durationSec / 60);
        setFeedback(
          `Erstellungs-Countdown (${mins} Min) für alle gestartet — live im 3D-Studio sichtbar!`
        );
      }
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const spotlightIdx = contest.spotlight
    ? submissions.findIndex((s) => s.id === contest.spotlight?.submissionId)
    : -1;
  const activeSpotlightSub = spotlightIdx >= 0 ? submissions[spotlightIdx] : undefined;

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-ink"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Alle Wettbewerbe
      </button>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-6">
        <div className="max-w-2xl space-y-2">
          <PhaseBadge phase={contest.phase} />
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            {contest.title}
          </h1>
          <p className="text-xs leading-relaxed text-zinc-600">
            {contest.description}
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 font-mono text-[11px] text-zinc-500">
            <span>Einreichung: {formatDateTime(contest.submissionStart)} – {formatDateTime(contest.votingStart)}</span>
            <span>Voting: {formatDateTime(contest.votingStart)} – {formatDateTime(contest.votingEnd)}</span>
            <span>Bewertung: 1× pro Trikot</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit &&
            (() => {
              const startAction = getManualStartAction(contest.phase);
              if (!startAction) return null;
              return (
                <button
                  type="button"
                  disabled={startMutation.isPending}
                  onClick={async () => {
                    try {
                      await startMutation.mutateAsync({
                        id: contest.id,
                        input: { targetPhase: startAction.targetPhase },
                      });
                      setFeedback(
                        startAction.targetPhase === 'VOTING'
                          ? 'Abstimmung wurde manuell gestartet.'
                          : 'Wettbewerb wurde manuell gestartet.'
                      );
                    } catch (err) {
                      setFeedback((err as Error).message);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 ${startAction.accentClass}`}
                >
                  <Play className="h-3.5 w-3.5" />
                  {startAction.label}
                </button>
              );
            })()}
          {canEdit && submissions.length >= 2 && !activeTournament && (
            <button
              type="button"
              disabled={startTournamentMutation.isPending}
              onClick={() => void handleStartTournament()}
              className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-emerald-700 to-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-50"
            >
              <Trophy className="h-3.5 w-3.5" />
              {startTournamentMutation.isPending ? 'Startet…' : 'Turnier starten (Durchlauf → Brackets)'}
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              disabled={autoImportMutation.isPending}
              onClick={() => void handleAutoImport()}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {autoImportMutation.isPending ? 'Fügt hinzu…' : 'Alle Trikots hinzufügen'}
            </button>
          )}
          {canEdit &&
            !contest.designTimer &&
            (contest.phase === 'UPCOMING' || contest.phase === 'SUBMISSION') && (
            <div className="inline-flex items-center overflow-hidden rounded-md border border-emerald-600/40 bg-emerald-50">
              <select
                aria-label="Erstellungs-Countdown Dauer"
                value={designTimerMinutes}
                onChange={(e) => setDesignTimerMinutes(Number(e.target.value))}
                className="border-r border-emerald-600/25 bg-transparent px-2 py-2 font-mono text-[11px] font-semibold text-emerald-950 outline-none"
              >
                {[5, 10, 15, 20, 30].map((m) => (
                  <option key={m} value={m}>
                    {m}m
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={designTimerMutation.isPending}
                onClick={() => void handleSetDesignTimer(designTimerMinutes * 60)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-950 transition-colors hover:bg-emerald-100 disabled:opacity-50"
              >
                <Timer className="h-3.5 w-3.5" />
                Erstellungs-Countdown ({designTimerMinutes} Min)
              </button>
            </div>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => onEdit(contest)}
              className="inline-flex items-center gap-1.5 rounded-md border border-hairline px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-ink hover:text-ink"
            >
              <Pencil className="h-3.5 w-3.5" />
              Bearbeiten
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => onDelete(contest)}
              className="inline-flex items-center gap-1.5 rounded-md border border-hairline px-3 py-2 text-xs font-medium text-red-600 transition-colors hover:border-red-300 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Löschen
            </button>
          )}

          {contest.phase === 'SUBMISSION' && (
            <button
              type="button"
              disabled={Boolean(mySubmissionId)}
              onClick={() => {
                if (!user) {
                  openAuthModal();
                  return;
                }
                setSubmitModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-ink px-4 py-2 text-xs font-medium text-white hover:opacity-85 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              {mySubmissionId ? 'Bereits eingereicht' : 'Design einreichen'}
            </button>
          )}

          {contest.phase === 'VOTING' && user && (
            <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-50/70 px-3 py-2 text-[11px] font-semibold text-emerald-900">
              <span>Bewertung: 🥶 1 · 🎄 2 · ⭐ 3</span>
            </div>
          )}
        </div>
      </div>

      {/* Prominent User Self-Submission Callout during SUBMISSION */}
      {contest.phase === 'SUBMISSION' && !mySubmissionId && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-600/30 bg-gradient-to-r from-emerald-50 via-white to-amber-50 p-4">
          <div className="space-y-0.5">
            <h2 className="text-xs font-bold text-ink">
              🎄 Eigenes Trikot in den Wettbewerb hinzufügen
            </h2>
            <p className="text-[11px] text-zinc-600">
              Wähle deinen gespeicherten Entwurf aus oder gestalte jetzt schnell ein Trikot im 3D-Studio.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenStudio && (
              <button
                type="button"
                onClick={onOpenStudio}
                className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-white px-3 py-2 text-xs font-medium text-ink hover:border-ink"
              >
                Im 3D-Studio gestalten
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  openAuthModal();
                  return;
                }
                setSubmitModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-600"
            >
              <Plus className="h-3.5 w-3.5" />
              Mein Trikot hinzufügen
            </button>
          </div>
        </div>
      )}

      {celebrationTitle && (
        <SubmissionCelebrationBanner
          title={celebrationTitle}
          onDismiss={() => setCelebrationTitle(null)}
        />
      )}

      {feedback && (
        <div className="mb-6 flex items-center justify-between rounded-md border border-hairline bg-surface px-4 py-2.5 text-xs text-ink">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-zinc-400 hover:text-ink">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {contest.designTimer && (contest.phase === 'SUBMISSION' || contest.phase === 'UPCOMING') && (
        <CreationCountdownBanner
          contestTitle={contest.title}
          endsAt={contest.designTimer.endsAt}
          durationSec={contest.designTimer.durationSec}
          clockOffsetMs={clockOffsetMs}
          canManage={canEdit}
          isUpdating={designTimerMutation.isPending}
          onRestart={(sec) => void handleSetDesignTimer(sec)}
          onStop={() => void handleSetDesignTimer(null)}
          onExpired={() => void detail.refetch()}
        />
      )}

      {(activeTournament?.stage === 'BRACKET' || activeTournament?.stage === 'FINISHED') && (
        <TournamentBracketStage
          tournament={activeTournament}
          submissions={submissions}
          clockOffsetMs={clockOffsetMs}
          canVote={contest.phase === 'VOTING'}
          allowSelfVote={contest.allowSelfVote}
          currentUserId={user?.id}
          isVotePending={bracketVoteMutation.isPending}
          canControl={canEdit}
          isControlPending={
            advanceTournamentMutation.isPending || resetTournamentMutation.isPending
          }
          selectedDuration={spotlightDuration}
          onChangeDuration={setSpotlightDuration}
          onVoteMatch={(matchId, submissionId) => void handleVoteBracketMatch(matchId, submissionId)}
          onAdvanceMatch={() => void handleAdvanceTournament()}
          onResetTournament={() => void handleResetTournament()}
        />
      )}

      {contest.spotlight && activeSpotlightSub && (
        <KahootSpotlightStage
          submission={activeSpotlightSub}
          submissionIndex={
            activeTournament?.stage === 'SHOWCASE' ? activeTournament.showcaseIndex : spotlightIdx
          }
          totalSubmissions={
            activeTournament?.stage === 'SHOWCASE'
              ? activeTournament.showcaseQueue.length
              : submissions.length
          }
          endsAt={contest.spotlight.endsAt}
          durationSec={contest.spotlight.durationSec}
          clockOffsetMs={clockOffsetMs}
          canVote={contest.phase === 'VOTING'}
          isSelf={Boolean(user && user.id === activeSpotlightSub.userId)}
          allowSelfVote={contest.allowSelfVote}
          isVotingPending={voteMutation.isPending}
          canControl={canEdit}
          isControlPending={
            spotlightMutation.isPending ||
            advanceTournamentMutation.isPending ||
            resetTournamentMutation.isPending
          }
          isTournamentShowcase={activeTournament?.stage === 'SHOWCASE'}
          selectedDuration={spotlightDuration}
          onChangeDuration={setSpotlightDuration}
          onRate={(rating) => void handleRate(activeSpotlightSub.id, rating)}
          onRestart={() => void handleSetSpotlight(activeSpotlightSub.id, spotlightDuration)}
          onNext={() => {
            if (activeTournament?.stage === 'SHOWCASE') {
              void handleAdvanceTournament();
              return;
            }
            if (submissions.length < 2) return;
            const nextSub = submissions[(spotlightIdx + 1) % submissions.length];
            if (nextSub) void handleSetSpotlight(nextSub.id, spotlightDuration);
          }}
          onStop={() => {
            if (activeTournament?.stage === 'SHOWCASE') {
              void handleResetTournament();
              return;
            }
            void handleSetSpotlight(null, spotlightDuration);
          }}
        />
      )}

      {/* Minimalist Switch: Entries vs Leaderboard & Duration Selector */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-hairline text-xs">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setViewMode('entries')}
            className={`border-b-2 pb-2.5 font-medium transition-colors ${
              viewMode === 'entries'
                ? 'border-ink text-ink'
                : 'border-transparent text-zinc-400 hover:text-ink'
            }`}
          >
            Einreichungen ({submissions.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('leaderboard')}
            className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 font-medium transition-colors ${
              viewMode === 'leaderboard'
                ? 'border-ink text-ink'
                : 'border-transparent text-zinc-400 hover:text-ink'
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            Rangliste
          </button>
        </div>

        {canEdit && submissions.length > 0 && (
          <div className="flex items-center gap-1.5 pb-2 text-[11px] text-zinc-500">
            <Timer className="h-3.5 w-3.5" />
            <span>Countdown-Dauer:</span>
            {[15, 30, 45, 60].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setSpotlightDuration(sec)}
                className={`rounded border px-2 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                  spotlightDuration === sec
                    ? 'border-ink bg-ink text-white'
                    : 'border-hairline bg-white text-zinc-600 hover:border-zinc-400'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
        )}
      </div>

      {viewMode === 'entries' ? (
        submissions.length === 0 ? (
          <div className="rounded-lg border border-hairline py-16 text-center text-xs text-zinc-500">
            Noch keine Einreichungen in diesem Wettbewerb.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {submissions.map((sub) => (
              <SubmissionCard
                key={sub.id}
                submission={sub}
                canVote={contest.phase === 'VOTING'}
                isSelf={Boolean(user && user.id === sub.userId)}
                allowSelfVote={contest.allowSelfVote}
                isVotingPending={voteMutation.isPending}
                voteBurst={voteBursts[sub.id]}
                onRate={(rating) => void handleRate(sub.id, rating)}
                onInspect3D={() => setInspectSubmission(sub)}
                canControlSpotlight={canEdit && !activeTournament}
                isSpotlightActive={contest.spotlight?.submissionId === sub.id}
                isSpotlightPending={spotlightMutation.isPending}
                spotlightDuration={spotlightDuration}
                onStartSpotlight={() => void handleSetSpotlight(sub.id, spotlightDuration)}
                canDelete={canDelete}
                isDeleting={deleteSubmissionMutation.isPending}
                onDelete={() => setDeletingSubmission(sub)}
              />
            ))}
          </div>
        )
      ) : (
        <>
          <KahootChristmasPodium
            entries={leaderboard.data?.entries ?? []}
            replayKey={podiumReplayKey}
            onReplay={() => setPodiumReplayKey((k) => k + 1)}
          />
          <div className="overflow-hidden rounded-lg border border-hairline bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-hairline bg-surface font-mono text-[10px] uppercase text-zinc-500">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Trikot</th>
                <th className="px-4 py-3">Designer</th>
                <th className="px-4 py-3 text-right">Stimmen</th>
                <th className="px-4 py-3 text-right">Punkte</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {(leaderboard.data?.entries ?? []).map((row) => (
                <tr key={row.submissionId} className="hover:bg-surface/60">
                  <td className="px-4 py-3 font-mono font-medium text-ink">
                    {String(row.rank).padStart(2, '0')}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={row.frozenPreviewFrontUrl}
                        alt={row.title}
                        className="h-10 w-8 rounded border border-hairline bg-surface object-contain p-0.5"
                      />
                      <span className="font-medium text-ink">{row.title}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-500">
                    @{row.username}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-600">
                    <span>{row.voteCount}</span>
                    {row.ratingBreakdown && (
                      <span className="ml-2 text-[10px] text-zinc-400">
                        (⭐{row.ratingBreakdown.super} 🎄{row.ratingBreakdown.good} 🥶{row.ratingBreakdown.bad})
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-ink">
                    {row.totalPoints}
                  </td>
                </tr>
              ))}
              {(leaderboard.data?.entries ?? []).length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-zinc-400">
                    Keine Einträge vorhanden.
                  </td>
                </tr>
              )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Interactive 3D Inspection Modal for any submitted card */}
      {inspectSubmission && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-5"
          onClick={() => setInspectSubmission(null)}
        >
          <div
            className="w-full max-w-4xl rounded-xl border border-hairline bg-zinc-950 p-4 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">{inspectSubmission.title}</h2>
                <p className="font-mono text-[11px] text-zinc-400">
                  @{inspectSubmission.username}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectSubmission(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                aria-label="Schließen"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <InteractiveJerseyPreview3D
              key={inspectSubmission.id}
              config={inspectSubmission.frozenConfigJson}
              title={inspectSubmission.title}
              frontFallbackUrl={inspectSubmission.frozenPreviewFrontUrl}
              backFallbackUrl={inspectSubmission.frozenPreviewBackUrl}
              heightClass="h-[65vh] min-h-[400px] sm:h-[74vh]"
              defaultAutoRotate
            />
          </div>
        </div>
      )}

      {/* Submit Design Modal */}
      {submitModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
          onClick={() => setSubmitModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-hairline bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Design einreichen</h2>
              <button
                type="button"
                onClick={() => setSubmitModalOpen(false)}
                className="text-zinc-400 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-4 text-xs text-zinc-500">
              Bei Einreichung wird ein unveränderlicher Snapshot deines Designs
              eingefroren. Maximal 1 Einreichung pro Wettbewerb.
            </p>

            {isEditorDirty && (
              <div className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                Hinweis: Du hast ungespeicherte Änderungen im Studio. Speichere deinen
                Entwurf dort zuerst, damit die neueste Version eingereicht wird.
              </div>
            )}

            <form onSubmit={handleSubmitDesign} className="space-y-4">
              {eligibleDesigns.length === 0 ? (
                <p className="rounded-md border border-hairline bg-surface p-3 text-xs text-zinc-500">
                  Keine passenden gespeicherten Entwürfe mit Snapshot gefunden.
                  Speichere zuerst ein Trikot im Studio.
                </p>
              ) : (
                <div className="max-h-60 space-y-2 overflow-y-auto">
                  {eligibleDesigns.map((d) => (
                    <label
                      key={d.id}
                      className={`flex cursor-pointer items-center gap-3 rounded-md border p-2.5 ${
                        selectedDesignId === d.id
                          ? 'border-ink bg-surface'
                          : 'border-hairline hover:border-zinc-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="designId"
                        value={d.id}
                        checked={selectedDesignId === d.id}
                        onChange={() => setSelectedDesignId(d.id)}
                        className="accent-ink"
                      />
                      {d.previewFrontUrl && (
                        <img
                          src={d.previewFrontUrl}
                          alt={d.title}
                          className="h-10 w-8 rounded border border-hairline object-contain"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-ink">
                          {d.title}
                        </div>
                        <div className="font-mono text-[10px] text-zinc-400">
                          {d.configJson.cut}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              )}

              <button
                type="submit"
                disabled={!selectedDesignId || submitMutation.isPending}
                className="w-full rounded-md bg-ink py-2 text-xs font-medium text-white hover:opacity-85 disabled:opacity-40"
              >
                {submitMutation.isPending ? 'Friert Snapshot ein…' : 'Jetzt einreichen'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Submission Modal (Admin) */}
      {deletingSubmission && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
          onClick={() => !deleteSubmissionMutation.isPending && setDeletingSubmission(null)}
        >
          <div
            className="w-full max-w-sm rounded-lg border border-hairline bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Einreichung löschen</h2>
              <button
                type="button"
                disabled={deleteSubmissionMutation.isPending}
                onClick={() => setDeletingSubmission(null)}
                className="text-zinc-400 hover:text-ink"
                aria-label="Schließen"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-zinc-600">
              Möchtest du die Einreichung{' '}
              <span className="font-medium text-ink">„{deletingSubmission.title}“</span> von{' '}
              <span className="font-mono">@{deletingSubmission.username}</span> wirklich aus
              diesem Wettbewerb entfernen?
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleteSubmissionMutation.isPending}
                onClick={() => setDeletingSubmission(null)}
                className="rounded-md border border-hairline px-3.5 py-2 text-xs font-medium text-zinc-600 hover:border-zinc-400 hover:text-ink"
              >
                Abbrechen
              </button>
              <button
                type="button"
                disabled={deleteSubmissionMutation.isPending}
                onClick={async () => {
                  try {
                    await deleteSubmissionMutation.mutateAsync(deletingSubmission.id);
                    setFeedback(`Einreichung „${deletingSubmission.title}“ entfernt.`);
                    setDeletingSubmission(null);
                  } catch (err) {
                    setFeedback((err as Error).message || 'Einreichung konnte nicht gelöscht werden.');
                    setDeletingSubmission(null);
                  }
                }}
                className="rounded-md bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleteSubmissionMutation.isPending ? 'Wird gelöscht…' : 'Endgültig löschen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ContestFormModal({
  contest,
  templates,
  onClose,
}: {
  contest: ContestDTO | null;
  templates: TemplateDTO[];
  onClose: () => void;
}) {
  const isEdit = Boolean(contest);
  const createContest = useCreateContestMutation();
  const updateContest = useUpdateContestMutation();

  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formTemplateId, setFormTemplateId] = useState('');
  const [formMaxVotes, setFormMaxVotes] = useState(3);
  const [formSelfVote, setFormSelfVote] = useState(false);
  const [subStart, setSubStart] = useState('');
  const [voteStart, setVoteStart] = useState('');
  const [voteEnd, setVoteEnd] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (contest) {
      setFormTitle(contest.title);
      setFormDesc(contest.description);
      setFormTemplateId(contest.requiredTemplateId ?? '');
      setFormMaxVotes(contest.maxVotesPerUser);
      setFormSelfVote(contest.allowSelfVote);
      setSubStart(toDatetimeLocalValue(contest.submissionStart));
      setVoteStart(toDatetimeLocalValue(contest.votingStart));
      setVoteEnd(toDatetimeLocalValue(contest.votingEnd));
    } else {
      const now = Date.now();
      const day = 24 * 60 * 60 * 1000;
      setFormTitle('');
      setFormDesc('');
      setFormTemplateId('');
      setFormMaxVotes(3);
      setFormSelfVote(false);
      setSubStart(toDatetimeLocalValue(now));
      setVoteStart(toDatetimeLocalValue(now + 7 * day));
      setVoteEnd(toDatetimeLocalValue(now + 14 * day));
    }
    setFormError(null);
  }, [contest]);

  const applyPreset = (preset: 'live15m' | '7d7d' | 'voteNow' | 'test24h') => {
    const now = Date.now();
    const min = 60 * 1000;
    const hour = 60 * min;
    const day = 24 * hour;
    if (preset === 'live15m') {
      setSubStart(toDatetimeLocalValue(now));
      setVoteStart(toDatetimeLocalValue(now + 15 * min));
      setVoteEnd(toDatetimeLocalValue(now + 45 * min));
    } else if (preset === '7d7d') {
      setSubStart(toDatetimeLocalValue(now));
      setVoteStart(toDatetimeLocalValue(now + 7 * day));
      setVoteEnd(toDatetimeLocalValue(now + 14 * day));
    } else if (preset === 'voteNow') {
      setSubStart(toDatetimeLocalValue(now - 2 * 60 * 1000));
      setVoteStart(toDatetimeLocalValue(now));
      setVoteEnd(toDatetimeLocalValue(now + 7 * day));
    } else {
      setSubStart(toDatetimeLocalValue(now));
      setVoteStart(toDatetimeLocalValue(now + 12 * hour));
      setVoteEnd(toDatetimeLocalValue(now + 24 * hour));
    }
    setFormError(null);
  };

  const isPending = createContest.isPending || updateContest.isPending;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!subStart || !voteStart || !voteEnd) {
      setFormError('Bitte alle drei Zeitpunkte ausfüllen.');
      return;
    }

    const sDate = new Date(subStart);
    const vDate = new Date(voteStart);
    const eDate = new Date(voteEnd);
    if (
      Number.isNaN(sDate.getTime()) ||
      Number.isNaN(vDate.getTime()) ||
      Number.isNaN(eDate.getTime()) ||
      sDate >= vDate ||
      vDate >= eDate
    ) {
      setFormError(
        'Einreichung Start muss vor Voting Start und Voting Start vor Voting Ende liegen.'
      );
      return;
    }

    const payload = {
      title: formTitle.trim(),
      description: formDesc.trim(),
      requiredTemplateId: formTemplateId || null,
      submissionStart: fromDatetimeLocalValue(subStart),
      votingStart: fromDatetimeLocalValue(voteStart),
      votingEnd: fromDatetimeLocalValue(voteEnd),
      maxVotesPerUser: formMaxVotes,
      allowSelfVote: formSelfVote,
    };

    try {
      if (contest) {
        await updateContest.mutateAsync({ id: contest.id, input: payload });
      } else {
        await createContest.mutateAsync(payload);
      }
      onClose();
    } catch (err) {
      setFormError((err as Error).message || 'Speichern fehlgeschlagen.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-hairline bg-white p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">
            {isEdit ? 'Wettbewerb bearbeiten' : 'Neuer Wettbewerb'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-ink"
            aria-label="Schließen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-zinc-600">
              Titel
            </label>
            <input
              required
              minLength={3}
              maxLength={150}
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              className="w-full rounded-md border border-hairline px-3 py-2 text-xs text-ink outline-none focus:border-ink"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-zinc-600">
              Beschreibung
            </label>
            <textarea
              required
              minLength={5}
              maxLength={3000}
              rows={3}
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              className="w-full rounded-md border border-hairline px-3 py-2 text-xs text-ink outline-none focus:border-ink"
            />
          </div>

          <div className="space-y-2 rounded-md border border-hairline p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-zinc-600">Zeitplan</span>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => applyPreset('live15m')}
                  className="rounded border border-emerald-500/40 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Live 15 Min
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('7d7d')}
                  className="rounded border border-hairline px-2 py-0.5 text-[10px] font-medium text-zinc-700 hover:border-ink"
                >
                  7T / 7T
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('voteNow')}
                  className="rounded border border-hairline px-2 py-0.5 text-[10px] font-medium text-zinc-700 hover:border-ink"
                >
                  Sofort Voting (7T)
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('test24h')}
                  className="rounded border border-hairline px-2 py-0.5 text-[10px] font-medium text-zinc-700 hover:border-ink"
                >
                  Kurztest 24h
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <label className="min-w-0 space-y-1">
                <span className="block text-[10px] text-zinc-500">Einreichung Start</span>
                <input
                  type="datetime-local"
                  required
                  value={subStart}
                  onChange={(e) => setSubStart(e.target.value)}
                  className="w-full rounded border border-hairline px-2 py-1.5 font-mono text-[11px] text-ink outline-none focus:border-ink"
                />
              </label>
              <label className="min-w-0 space-y-1">
                <span className="block text-[10px] text-zinc-500">Voting Start</span>
                <input
                  type="datetime-local"
                  required
                  value={voteStart}
                  onChange={(e) => setVoteStart(e.target.value)}
                  className="w-full rounded border border-hairline px-2 py-1.5 font-mono text-[11px] text-ink outline-none focus:border-ink"
                />
              </label>
              <label className="min-w-0 space-y-1">
                <span className="block text-[10px] text-zinc-500">Voting Ende</span>
                <input
                  type="datetime-local"
                  required
                  value={voteEnd}
                  onChange={(e) => setVoteEnd(e.target.value)}
                  className="w-full rounded border border-hairline px-2 py-1.5 font-mono text-[11px] text-ink outline-none focus:border-ink"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Pflicht-Template
              </label>
              <select
                value={formTemplateId}
                onChange={(e) => setFormTemplateId(e.target.value)}
                className="w-full rounded-md border border-hairline bg-white px-2.5 py-2 text-xs text-ink outline-none focus:border-ink"
              >
                <option value="">Beliebig</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Stimmen pro Wähler
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={formMaxVotes}
                onChange={(e) => setFormMaxVotes(Number(e.target.value))}
                className="w-full rounded-md border border-hairline px-3 py-2 font-mono text-xs text-ink outline-none focus:border-ink"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-600">
            <input
              type="checkbox"
              checked={formSelfVote}
              onChange={(e) => setFormSelfVote(e.target.checked)}
              className="accent-ink"
            />
            Eigenstimmen erlauben
          </label>

          {formError && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-hairline px-3.5 py-2 text-xs font-medium text-zinc-600 hover:border-zinc-400 hover:text-ink"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-md bg-ink px-4 py-2 text-xs font-medium text-white hover:opacity-85 disabled:opacity-50"
            >
              {isPending
                ? 'Wird gespeichert…'
                : isEdit
                  ? 'Änderungen speichern'
                  : 'Wettbewerb starten'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ContestsPage({
  onOpenStudio,
  initialContestId,
  onClearInitialContestId,
}: {
  onOpenStudio?: () => void;
  initialContestId?: string | null;
  onClearInitialContestId?: () => void;
} = {}) {
  const user = useAuthStore((s) => s.user);
  const [selectedContestId, setSelectedContestId] = useState<string | null>(
    initialContestId ?? null
  );

  useEffect(() => {
    if (initialContestId) {
      setSelectedContestId(initialContestId);
      onClearInitialContestId?.();
    }
  }, [initialContestId, onClearInitialContestId]);
  const [formModal, setFormModal] = useState<{ open: boolean; contest: ContestDTO | null }>({
    open: false,
    contest: null,
  });
  const [deletingContest, setDeletingContest] = useState<ContestDTO | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [listFeedback, setListFeedback] = useState<string | null>(null);

  const contests = useContests();
  const templates = useTemplates();
  const deleteContest = useDeleteContestMutation();
  const startContest = useStartContestMutation();

  const canEditContest = user?.role === 'MODERATOR' || user?.role === 'ADMIN';
  const canDeleteContest = user?.role === 'ADMIN';

  const handleConfirmDelete = async () => {
    if (!deletingContest) return;
    setDeleteError(null);
    try {
      const deletedId = deletingContest.id;
      await deleteContest.mutateAsync(deletedId);
      setDeletingContest(null);
      if (selectedContestId === deletedId) {
        setSelectedContestId(null);
      }
    } catch (err) {
      setDeleteError((err as Error).message || 'Löschen fehlgeschlagen.');
    }
  };

  return (
    <>
      {selectedContestId ? (
        <ContestDetailView
          contestId={selectedContestId}
          canEdit={Boolean(canEditContest)}
          canDelete={Boolean(canDeleteContest)}
          onEdit={(contest) => setFormModal({ open: true, contest })}
          onDelete={(contest) => {
            setDeleteError(null);
            setDeletingContest(contest);
          }}
          onOpenStudio={onOpenStudio}
          onBack={() => setSelectedContestId(null)}
        />
      ) : (
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-5">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-ink">
                Wettbewerbe
              </h1>
              <p className="mt-0.5 text-xs text-zinc-500">
                Zeitgesteuerte Design-Contests mit eingefrorenen Einreichungen und fairer Abstimmung.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canEditContest && (
                <button
                  type="button"
                  onClick={() => setFormModal({ open: true, contest: null })}
                  className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-85"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Wettbewerb anlegen
                </button>
              )}
            </div>
          </div>

          {listFeedback && (
            <div className="mb-6 flex items-center justify-between rounded-md border border-hairline bg-surface px-4 py-2.5 text-xs text-ink">
              <span>{listFeedback}</span>
              <button
                type="button"
                onClick={() => setListFeedback(null)}
                className="text-zinc-400 hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {contests.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-lg border border-hairline bg-surface"
                />
              ))}
            </div>
          ) : (contests.data ?? []).length === 0 ? (
            <div className="rounded-lg border border-hairline py-20 text-center text-xs text-zinc-500">
              Aktuell keine Wettbewerbe aktiv.
            </div>
          ) : (
            <div className="divide-y divide-hairline rounded-lg border border-hairline bg-white">
              {(contests.data ?? []).map((contest: ContestDTO) => (
                <div
                  key={contest.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedContestId(contest.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedContestId(contest.id);
                    }
                  }}
                  className="flex w-full cursor-pointer flex-col justify-between gap-3 px-4 py-5 text-left transition-colors hover:bg-surface sm:flex-row sm:items-center sm:px-5"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <PhaseBadge phase={contest.phase} />
                      {contest.designTimer && Date.parse(contest.designTimer.endsAt) > Date.now() && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                          <Timer className="h-2.5 w-2.5" />
                          Erstellung läuft
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-zinc-400">
                        {contest.submissionCount} Einreichungen
                      </span>
                    </div>
                    <h2 className="text-sm font-semibold text-ink">{contest.title}</h2>
                    <p className="line-clamp-2 max-w-2xl text-xs text-zinc-500">
                      {contest.description}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <div className="text-left font-mono text-[11px] text-zinc-500 sm:text-right">
                      <div>Voting ab {formatDateTime(contest.votingStart)}</div>
                      <div>Ende {formatDateTime(contest.votingEnd)}</div>
                    </div>

                    {(canEditContest || canDeleteContest) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canEditContest &&
                          (() => {
                            const startAction = getManualStartAction(contest.phase);
                            if (!startAction) return null;
                            return (
                              <button
                                type="button"
                                disabled={startContest.isPending}
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  try {
                                    await startContest.mutateAsync({
                                      id: contest.id,
                                      input: { targetPhase: startAction.targetPhase },
                                    });
                                    setListFeedback(
                                      startAction.targetPhase === 'VOTING'
                                        ? `Abstimmung für „${contest.title}“ gestartet.`
                                        : `Wettbewerb „${contest.title}“ gestartet.`
                                    );
                                  } catch (err) {
                                    setListFeedback((err as Error).message);
                                  }
                                }}
                                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${startAction.accentClass}`}
                              >
                                <Play className="h-3 w-3" />
                                {startAction.label}
                              </button>
                            );
                          })()}
                        {canEditContest && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFormModal({ open: true, contest });
                            }}
                            className="inline-flex items-center gap-1 rounded border border-hairline bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:border-ink hover:text-ink"
                          >
                            <Pencil className="h-3 w-3" />
                            Bearbeiten
                          </button>
                        )}
                        {canDeleteContest && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteError(null);
                              setDeletingContest(contest);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-hairline bg-white px-2.5 py-1 text-[11px] font-medium text-red-600 hover:border-red-300 hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            Löschen
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      )}

      {formModal.open && (
        <ContestFormModal
          contest={formModal.contest}
          templates={templates.data ?? []}
          onClose={() => setFormModal({ open: false, contest: null })}
        />
      )}

      {deletingContest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
          onClick={() => !deleteContest.isPending && setDeletingContest(null)}
        >
          <div
            className="w-full max-w-sm rounded-lg border border-hairline bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Wettbewerb löschen</h2>
              <button
                type="button"
                disabled={deleteContest.isPending}
                onClick={() => setDeletingContest(null)}
                className="text-zinc-400 hover:text-ink"
                aria-label="Schließen"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-zinc-600">
              Möchtest du <span className="font-medium text-ink">„{deletingContest.title}“</span>{' '}
              wirklich löschen? Alle Einreichungen und abgegebenen Stimmen werden
              unwiderruflich entfernt.
            </p>

            {deleteError && (
              <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {deleteError}
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleteContest.isPending}
                onClick={() => setDeletingContest(null)}
                className="rounded-md border border-hairline px-3.5 py-2 text-xs font-medium text-zinc-600 hover:border-zinc-400 hover:text-ink"
              >
                Abbrechen
              </button>
              <button
                type="button"
                disabled={deleteContest.isPending}
                onClick={() => void handleConfirmDelete()}
                className="rounded-md bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleteContest.isPending ? 'Wird gelöscht…' : 'Endgültig löschen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
