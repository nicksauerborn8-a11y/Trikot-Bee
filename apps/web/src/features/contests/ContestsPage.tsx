import {
  ArrowLeft,
  Award,
  Check,
  Plus,
  RotateCw,
  Send,
  ThumbsUp,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { ContestDTO, ContestPhase, ContestSubmissionDTO } from '@trikot-bee/shared';
import {
  useCastVoteMutation,
  useContestDetail,
  useContestLeaderboard,
  useContests,
  useCreateContestMutation,
  useMyDesigns,
  useSubmitToContestMutation,
  useTemplates,
} from '../../api/hooks';
import { useAuthStore } from '../../stores/authStore';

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
  votesRemaining,
  isVotingPending,
  onVote,
}: {
  submission: ContestSubmissionDTO;
  canVote: boolean;
  isSelf: boolean;
  allowSelfVote: boolean;
  votesRemaining: number;
  isVotingPending: boolean;
  onVote: (weight: number) => void;
}) {
  const [showBack, setShowBack] = useState(false);
  const selfBlocked = isSelf && !allowSelfVote;

  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-hairline bg-white">
      <div className="relative flex aspect-[4/5] items-center justify-center bg-surface">
        <img
          src={showBack ? submission.frozenPreviewBackUrl : submission.frozenPreviewFrontUrl}
          alt={submission.title}
          className="h-full w-full object-contain p-3"
        />
        <button
          type="button"
          onClick={() => setShowBack((s) => !s)}
          className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full border border-hairline bg-white/90 px-2.5 py-1 text-[10px] font-medium text-zinc-600 hover:text-ink"
        >
          <RotateCw className="h-2.5 w-2.5" />
          {showBack ? 'Hinten' : 'Vorne'}
        </button>
      </div>

      <div className="space-y-3 border-t border-hairline p-3.5">
        <div>
          <h3 className="truncate text-xs font-medium text-ink">{submission.title}</h3>
          <p className="font-mono text-[10px] text-zinc-400">
            @{submission.username} · {formatDate(submission.submittedAt)}
          </p>
        </div>

        {canVote && (
          <div>
            {submission.hasVoted ? (
              <div className="flex items-center justify-center gap-1.5 rounded-md border border-hairline bg-surface py-1.5 text-[11px] font-medium text-zinc-600">
                <Check className="h-3 w-3 text-emerald-600" />
                Stimme abgegeben
              </div>
            ) : selfBlocked ? (
              <div className="rounded-md border border-hairline py-1.5 text-center text-[11px] text-zinc-400">
                Eigene Einreichung
              </div>
            ) : (
              <button
                type="button"
                disabled={votesRemaining <= 0 || isVotingPending}
                onClick={() => onVote(1)}
                className="flex w-full items-center justify-center gap-1.5 rounded-md bg-ink py-1.5 text-[11px] font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-40"
              >
                <ThumbsUp className="h-3 w-3" />
                Abstimmen
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function ContestDetailView({
  contestId,
  onBack,
}: {
  contestId: string;
  onBack: () => void;
}) {
  const user = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);

  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [selectedDesignId, setSelectedDesignId] = useState('');
  const [viewMode, setViewMode] = useState<'entries' | 'leaderboard'>('entries');
  const [feedback, setFeedback] = useState<string | null>(null);

  const detail = useContestDetail(contestId);
  const leaderboard = useContestLeaderboard(contestId);
  const myDesigns = useMyDesigns(Boolean(user) && submitModalOpen);
  const submitMutation = useSubmitToContestMutation(contestId);
  const voteMutation = useCastVoteMutation(contestId);

  if (detail.isLoading || !detail.data) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-10 text-xs text-zinc-400">
        Lade Wettbewerb…
      </div>
    );
  }

  const { contest, submissions, myVotesUsed, mySubmissionId } = detail.data;
  const votesRemaining = Math.max(0, contest.maxVotesPerUser - myVotesUsed);

  const eligibleDesigns = (myDesigns.data ?? []).filter(
    (d) =>
      (!contest.requiredTemplateId || d.templateId === contest.requiredTemplateId) &&
      d.previewFrontUrl &&
      d.previewBackUrl
  );

  const handleSubmitDesign = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDesignId) return;
    try {
      await submitMutation.mutateAsync({ designId: selectedDesignId });
      setSubmitModalOpen(false);
      setSelectedDesignId('');
      setFeedback('Design eingefroren und erfolgreich eingereicht.');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleVote = async (submissionId: string, weight: number) => {
    if (!user) {
      openAuthModal();
      return;
    }
    try {
      await voteMutation.mutateAsync({ submissionId, weight });
      setFeedback('Stimme gezählt.');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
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
          <div className="flex flex-wrap gap-4 pt-1 font-mono text-[11px] text-zinc-500">
            <span>Einreichung: {formatDate(contest.submissionStart)} – {formatDate(contest.votingStart)}</span>
            <span>Voting: {formatDate(contest.votingStart)} – {formatDate(contest.votingEnd)}</span>
            <span>Max. Stimmen: {contest.maxVotesPerUser}</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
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
            <div className="rounded-md border border-hairline bg-surface px-3 py-2 font-mono text-[11px] text-ink">
              Stimmen übrig: {votesRemaining} / {contest.maxVotesPerUser}
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div className="mb-6 flex items-center justify-between rounded-md border border-hairline bg-surface px-4 py-2.5 text-xs text-ink">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-zinc-400 hover:text-ink">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Minimalist Switch: Entries vs Leaderboard */}
      <div className="mb-6 flex items-center gap-4 border-b border-hairline text-xs">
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
                votesRemaining={votesRemaining}
                isVotingPending={voteMutation.isPending}
                onVote={(w) => void handleVote(sub.id, w)}
              />
            ))}
          </div>
        )
      ) : (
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
                    {row.voteCount}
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
    </div>
  );
}

export function ContestsPage() {
  const user = useAuthStore((s) => s.user);
  const [selectedContestId, setSelectedContestId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const contests = useContests();
  const templates = useTemplates();
  const createContest = useCreateContestMutation();

  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formTemplateId, setFormTemplateId] = useState('');
  const [formMaxVotes, setFormMaxVotes] = useState(3);
  const [formSelfVote, setFormSelfVote] = useState(false);

  const canCreateContest = user?.role === 'MODERATOR' || user?.role === 'ADMIN';

  if (selectedContestId) {
    return (
      <ContestDetailView
        contestId={selectedContestId}
        onBack={() => setSelectedContestId(null)}
      />
    );
  }

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    await createContest.mutateAsync({
      title: formTitle,
      description: formDesc,
      requiredTemplateId: formTemplateId || null,
      submissionStart: new Date(now).toISOString(),
      votingStart: new Date(now + 7 * day).toISOString(),
      votingEnd: new Date(now + 14 * day).toISOString(),
      maxVotesPerUser: formMaxVotes,
      allowSelfVote: formSelfVote,
    });
    setFormTitle('');
    setFormDesc('');
    setCreateOpen(false);
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">
            Wettbewerbe
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Zeitgesteuerte Design-Contests mit eingefrorenen Einreichungen und fairer Abstimmung.
          </p>
        </div>

        {canCreateContest && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-85"
          >
            <Plus className="h-3.5 w-3.5" />
            Wettbewerb anlegen
          </button>
        )}
      </div>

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
            <button
              key={contest.id}
              type="button"
              onClick={() => setSelectedContestId(contest.id)}
              className="flex w-full flex-col justify-between gap-3 px-5 py-5 text-left transition-colors hover:bg-surface sm:flex-row sm:items-center"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <PhaseBadge phase={contest.phase} />
                  <span className="font-mono text-[10px] text-zinc-400">
                    {contest.submissionCount} Einreichungen
                  </span>
                </div>
                <h2 className="text-sm font-semibold text-ink">{contest.title}</h2>
                <p className="line-clamp-2 max-w-2xl text-xs text-zinc-500">
                  {contest.description}
                </p>
              </div>

              <div className="shrink-0 text-left font-mono text-[11px] text-zinc-500 sm:text-right">
                <div>Voting ab {formatDate(contest.votingStart)}</div>
                <div>Ende {formatDate(contest.votingEnd)}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-hairline bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Neuer Wettbewerb</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-zinc-400 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3.5">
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
                  className="w-full rounded-md border border-hairline px-3 py-2 text-xs outline-none focus:border-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                  Beschreibung
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full rounded-md border border-hairline px-3 py-2 text-xs outline-none focus:border-ink"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                    Pflicht-Template
                  </label>
                  <select
                    value={formTemplateId}
                    onChange={(e) => setFormTemplateId(e.target.value)}
                    className="w-full rounded-md border border-hairline bg-white px-2.5 py-2 text-xs outline-none"
                  >
                    <option value="">Beliebig</option>
                    {(templates.data ?? []).map((t) => (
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
                    className="w-full rounded-md border border-hairline px-3 py-2 font-mono text-xs outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-600">
                <input
                  type="checkbox"
                  checked={formSelfVote}
                  onChange={(e) => setFormSelfVote(e.target.checked)}
                  className="accent-ink"
                />
                Eigenstimmen erlauben
              </label>

              <button
                type="submit"
                disabled={createContest.isPending}
                className="w-full rounded-md bg-ink py-2 text-xs font-medium text-white hover:opacity-85 disabled:opacity-50"
              >
                {createContest.isPending ? 'Wird erstellt…' : 'Wettbewerb starten'}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
