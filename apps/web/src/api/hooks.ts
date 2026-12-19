import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AutoImportContestInput,
  CastBracketVoteInput,
  CastVoteInput,
  ContestDTO,
  ContestSubmissionDTO,
  CreateContestInput,
  CreateDesignInput,
  DesignDTO,
  DesignTimerContestInput,
  LeaderboardEntryDTO,
  LoginInput,
  RegisterInput,
  SpotlightContestInput,
  StartContestInput,
  SubmitToContestInput,
  TemplateDTO,
  TournamentActionInput,
  UpdateContestInput,
  UpdateDesignInput,
  UserAssetDTO,
  UserDTO,
  VoteRating,
} from '@trikot-bee/shared';
import { apiFetch } from './client';
import { useAuthStore } from '../stores/authStore';

export const queryKeys = {
  me: ['auth', 'me'] as const,
  templates: ['templates'] as const,
  assets: ['assets'] as const,
  myDesigns: ['designs', 'mine'] as const,
  publicDesigns: ['designs', 'public'] as const,
  contests: ['contests'] as const,
  contestDetail: (id: string) => ['contests', id] as const,
  leaderboard: (id: string) => ['contests', id, 'leaderboard'] as const,
};

export function useCurrentUser() {
  const setUser = useAuthStore((s) => s.setUser);
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: async () => {
      try {
        const res = await apiFetch<{ user: UserDTO }>('/api/v1/auth/me');
        setUser(res.user);
        return res.user;
      } catch {
        setUser(null);
        return null;
      }
    },
    retry: false,
    staleTime: 60_000,
  });
}

export function useLoginMutation() {
  const qc = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);
  return useMutation({
    mutationFn: (input: LoginInput) =>
      apiFetch<{ user: UserDTO }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: ({ user }) => {
      setUser(user);
      qc.setQueryData(queryKeys.me, user);
      void qc.invalidateQueries({ queryKey: queryKeys.myDesigns });
      void qc.invalidateQueries({ queryKey: queryKeys.assets });
    },
  });
}

export function useRegisterMutation() {
  const qc = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);
  return useMutation({
    mutationFn: (input: RegisterInput) =>
      apiFetch<{ user: UserDTO }>('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: ({ user }) => {
      setUser(user);
      qc.setQueryData(queryKeys.me, user);
    },
  });
}

export function useLogoutMutation() {
  const qc = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);
  return useMutation({
    mutationFn: () => apiFetch<void>('/api/v1/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      setUser(null);
      qc.setQueryData(queryKeys.me, null);
      qc.removeQueries({ queryKey: queryKeys.myDesigns });
      qc.removeQueries({ queryKey: queryKeys.assets });
    },
  });
}

export function useTemplates() {
  return useQuery({
    queryKey: queryKeys.templates,
    queryFn: async () => {
      const res = await apiFetch<{ templates: TemplateDTO[] }>('/api/v1/templates');
      return res.templates;
    },
    staleTime: 5 * 60_000,
  });
}

export function useUserAssets(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.assets,
    enabled,
    queryFn: async () => {
      const res = await apiFetch<{ assets: UserAssetDTO[] }>('/api/v1/assets');
      return res.assets;
    },
  });
}

export function useUploadLogoMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      const res = await apiFetch<{ asset: UserAssetDTO }>('/api/v1/assets/upload', {
        method: 'POST',
        body: form,
      });
      return res.asset;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.assets });
    },
  });
}

export function useDeleteAssetMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/v1/assets/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.assets });
    },
  });
}

export function useMyDesigns(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.myDesigns,
    enabled,
    queryFn: async () => {
      const res = await apiFetch<{ designs: DesignDTO[] }>('/api/v1/designs');
      return res.designs;
    },
  });
}

export function usePublicDesigns() {
  return useQuery({
    queryKey: queryKeys.publicDesigns,
    queryFn: async () => {
      const res = await apiFetch<{ designs: DesignDTO[] }>('/api/v1/designs/public');
      return res.designs;
    },
  });
}

export function useCreateDesignMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateDesignInput) =>
      apiFetch<{ design: DesignDTO }>('/api/v1/designs', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.myDesigns });
      void qc.invalidateQueries({ queryKey: queryKeys.publicDesigns });
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: ['contests'] });
    },
  });
}

export function useUpdateDesignMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateDesignInput }) =>
      apiFetch<{ design: DesignDTO }>(`/api/v1/designs/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.myDesigns });
      void qc.invalidateQueries({ queryKey: queryKeys.publicDesigns });
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: ['contests'] });
    },
  });
}

export function useDeleteDesignMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/v1/designs/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.myDesigns });
      void qc.invalidateQueries({ queryKey: queryKeys.publicDesigns });
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: ['contests'] });
    },
  });
}

export function useContests() {
  return useQuery({
    queryKey: queryKeys.contests,
    refetchInterval: 10_000,
    queryFn: async () => {
      const res = await apiFetch<{ contests: ContestDTO[] }>('/api/v1/contests');
      return res.contests;
    },
  });
}

export function useActiveDesignTimers() {
  return useQuery({
    queryKey: ['contests', 'designTimers'] as const,
    refetchInterval: 5000,
    staleTime: 4000,
    queryFn: () =>
      apiFetch<{ contests: ContestDTO[]; serverNow: string }>('/api/v1/contests'),
  });
}

export function useContestDetail(contestId: string | null) {
  return useQuery({
    queryKey: queryKeys.contestDetail(contestId ?? ''),
    enabled: Boolean(contestId),
    refetchInterval: (query) =>
      query.state.data?.contest.phase === 'CLOSED' ? false : 2000,
    queryFn: () =>
      apiFetch<{
        contest: ContestDTO;
        submissions: ContestSubmissionDTO[];
        myVotesUsed: number;
        mySubmissionId: string | null;
        serverNow: string;
      }>(`/api/v1/contests/${contestId}`),
  });
}

export function useContestLeaderboard(contestId: string | null, poll = true) {
  return useQuery({
    queryKey: queryKeys.leaderboard(contestId ?? ''),
    enabled: Boolean(contestId),
    refetchInterval: (query) =>
      !poll || query.state.data?.phase === 'CLOSED' ? false : 4000,
    queryFn: () =>
      apiFetch<{
        phase: ContestDTO['phase'];
        entries: LeaderboardEntryDTO[];
      }>(`/api/v1/contests/${contestId}/leaderboard`),
  });
}

export function useCreateContestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateContestInput) =>
      apiFetch<{ contest: ContestDTO }>('/api/v1/contests', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
    },
  });
}

export function useUpdateContestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateContestInput }) =>
      apiFetch<{ contest: ContestDTO }>(`/api/v1/contests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: queryKeys.contestDetail(variables.id) });
    },
  });
}

export function useStartContestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input?: StartContestInput }) =>
      apiFetch<{ contest: ContestDTO }>(`/api/v1/contests/${id}/start`, {
        method: 'POST',
        body: JSON.stringify(input ?? {}),
      }),
    onSuccess: (_data, variables) => {
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: queryKeys.contestDetail(variables.id) });
      void qc.invalidateQueries({ queryKey: queryKeys.leaderboard(variables.id) });
    },
  });
}

export function useDeleteContestMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/v1/contests/${id}`, { method: 'DELETE' }),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      qc.removeQueries({ queryKey: queryKeys.contestDetail(id) });
      void qc.invalidateQueries({ queryKey: queryKeys.leaderboard(id) });
    },
  });
}

export function useDeleteContestSubmissionMutation(contestId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (submissionId: string) =>
      apiFetch<void>(`/api/v1/contests/${contestId}/submissions/${submissionId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: queryKeys.contestDetail(contestId) });
      void qc.invalidateQueries({ queryKey: queryKeys.leaderboard(contestId) });
    },
  });
}

export function useSubmitToContestMutation(contestId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SubmitToContestInput) =>
      apiFetch<{ submission: ContestSubmissionDTO }>(
        `/api/v1/contests/${contestId}/submit`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: queryKeys.contestDetail(contestId) });
      void qc.invalidateQueries({ queryKey: queryKeys.leaderboard(contestId) });
    },
  });
}

export function useCastVoteMutation(contestId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { submissionId: string; rating?: VoteRating; weight?: 1 } | CastVoteInput) =>
      apiFetch<{ votesUsed: number; maxVotes: number; rating?: VoteRating }>(
        `/api/v1/contests/${contestId}/vote`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contestDetail(contestId) });
      void qc.invalidateQueries({ queryKey: queryKeys.leaderboard(contestId) });
    },
  });
}

export function useStartTournamentMutation(contestId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<TournamentActionInput> = {}) =>
      apiFetch<{ contest: ContestDTO; serverNow: string }>(
        `/api/v1/contests/${contestId}/tournament/start`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: queryKeys.contestDetail(contestId) });
    },
  });
}

export function useAdvanceTournamentMutation(contestId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<TournamentActionInput> = {}) =>
      apiFetch<{ contest: ContestDTO; serverNow: string }>(
        `/api/v1/contests/${contestId}/tournament/advance`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: queryKeys.contestDetail(contestId) });
      void qc.invalidateQueries({ queryKey: queryKeys.leaderboard(contestId) });
    },
  });
}

export function useResetTournamentMutation(contestId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<{ contest: ContestDTO; serverNow: string }>(
        `/api/v1/contests/${contestId}/tournament/reset`,
        { method: 'POST' }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: queryKeys.contestDetail(contestId) });
    },
  });
}

export function useCastBracketVoteMutation(contestId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CastBracketVoteInput) =>
      apiFetch<{ matchId: string; votesA: number; votesB: number; chosenSubmissionId: string }>(
        `/api/v1/contests/${contestId}/bracket-vote`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contestDetail(contestId) });
    },
  });
}

export function useAutoImportContestMutation(contestId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AutoImportContestInput = { scope: 'all' }) =>
      apiFetch<{ addedCount: number; skippedCount: number; totalSubmissions: number }>(
        `/api/v1/contests/${contestId}/auto-import`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: queryKeys.contestDetail(contestId) });
      void qc.invalidateQueries({ queryKey: queryKeys.leaderboard(contestId) });
    },
  });
}

export function useSetContestSpotlightMutation(contestId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SpotlightContestInput) =>
      apiFetch<{ contest: ContestDTO; serverNow: string }>(
        `/api/v1/contests/${contestId}/spotlight`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: queryKeys.contestDetail(contestId) });
    },
  });
}

export function useSetContestDesignTimerMutation(contestId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DesignTimerContestInput) =>
      apiFetch<{ contest: ContestDTO; serverNow: string }>(
        `/api/v1/contests/${contestId}/design-timer`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.contests });
      void qc.invalidateQueries({ queryKey: ['contests', 'designTimers'] });
      void qc.invalidateQueries({ queryKey: queryKeys.contestDetail(contestId) });
    },
  });
}
