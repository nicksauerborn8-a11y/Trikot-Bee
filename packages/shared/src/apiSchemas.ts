import { z } from 'zod';
import { designConfigSchema, jerseyCutSchema, uvZonesSchema } from './designSchema.js';
import type { ContestTournamentState, VoteRating } from './tournamentBracket.js';

export const voteRatingSchema = z.enum(['bad', 'good', 'super']);

export const userRoleSchema = z.enum(['USER', 'MODERATOR', 'ADMIN']);
export type UserRole = z.infer<typeof userRoleSchema>;

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Benutzername muss mind. 3 Zeichen lang sein')
    .max(32)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Nur Buchstaben, Zahlen, _ und - erlaubt'),
  email: z.string().trim().email('Ungültige E-Mail-Adresse').max(255),
  password: z
    .string()
    .min(8, 'Passwort muss mindestens 8 Zeichen lang sein')
    .max(128),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const base64WebpSchema = z
  .string()
  .regex(/^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/, 'Invalid image data URL')
  .max(4_000_000);

export const createDesignSchema = z.object({
  templateId: z.string().uuid(),
  title: z.string().trim().min(1, 'Titel erforderlich').max(100),
  configJson: designConfigSchema,
  previewFrontDataUrl: base64WebpSchema.optional(),
  previewBackDataUrl: base64WebpSchema.optional(),
  isPublic: z.boolean().default(false),
});
export type CreateDesignInput = z.infer<typeof createDesignSchema>;

export const updateDesignSchema = z.object({
  templateId: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(100).optional(),
  configJson: designConfigSchema.optional(),
  previewFrontDataUrl: base64WebpSchema.optional(),
  previewBackDataUrl: base64WebpSchema.optional(),
  isPublic: z.boolean().optional(),
});
export type UpdateDesignInput = z.infer<typeof updateDesignSchema>;

function hasValidContestDates(data: {
  submissionStart?: string;
  votingStart?: string;
  votingEnd?: string;
}): boolean {
  if (
    data.submissionStart &&
    data.votingStart &&
    new Date(data.submissionStart) >= new Date(data.votingStart)
  ) {
    return false;
  }
  if (
    data.votingStart &&
    data.votingEnd &&
    new Date(data.votingStart) >= new Date(data.votingEnd)
  ) {
    return false;
  }
  if (
    data.submissionStart &&
    data.votingEnd &&
    new Date(data.submissionStart) >= new Date(data.votingEnd)
  ) {
    return false;
  }
  return true;
}

const contestDateError = {
  message: 'submissionStart < votingStart < votingEnd muss erfüllt sein',
};

export const createContestSchema = z
  .object({
    title: z.string().trim().min(3).max(150),
    description: z.string().trim().min(5).max(3000),
    requiredTemplateId: z.string().uuid().nullable().optional(),
    submissionStart: z.string().datetime(),
    votingStart: z.string().datetime(),
    votingEnd: z.string().datetime(),
    maxVotesPerUser: z.number().int().min(1).max(100).default(3),
    allowSelfVote: z.boolean().default(false),
  })
  .refine(hasValidContestDates, contestDateError);
export type CreateContestInput = z.infer<typeof createContestSchema>;

export const updateContestSchema = z
  .object({
    title: z.string().trim().min(3).max(150).optional(),
    description: z.string().trim().min(5).max(3000).optional(),
    requiredTemplateId: z.string().uuid().nullable().optional(),
    submissionStart: z.string().datetime().optional(),
    votingStart: z.string().datetime().optional(),
    votingEnd: z.string().datetime().optional(),
    maxVotesPerUser: z.number().int().min(1).max(100).optional(),
    allowSelfVote: z.boolean().optional(),
  })
  .refine(hasValidContestDates, contestDateError);
export type UpdateContestInput = z.infer<typeof updateContestSchema>;

export const startContestSchema = z.object({
  targetPhase: z.enum(['SUBMISSION', 'VOTING']).optional(),
});
export type StartContestInput = z.infer<typeof startContestSchema>;

export const submitToContestSchema = z.object({
  designId: z.string().uuid(),
  title: z.string().trim().min(1).max(100).optional(),
});
export type SubmitToContestInput = z.infer<typeof submitToContestSchema>;

export const castVoteSchema = z.object({
  submissionId: z.string().uuid(),
  rating: voteRatingSchema.optional(),
  weight: z.literal(1).default(1),
});
export type CastVoteInput = z.infer<typeof castVoteSchema>;

export const tournamentActionSchema = z.object({
  durationSec: z.number().int().min(5).max(300).default(30),
});
export type TournamentActionInput = z.infer<typeof tournamentActionSchema>;

export const castBracketVoteSchema = z.object({
  matchId: z.string().min(1).max(64),
  submissionId: z.string().uuid(),
});
export type CastBracketVoteInput = z.infer<typeof castBracketVoteSchema>;

export const autoImportContestSchema = z.object({
  scope: z.enum(['all', 'public']).default('all'),
});
export type AutoImportContestInput = z.infer<typeof autoImportContestSchema>;

export const spotlightContestSchema = z.object({
  submissionId: z.string().uuid().nullable(),
  durationSec: z.number().int().min(5).max(300).default(30),
});
export type SpotlightContestInput = z.infer<typeof spotlightContestSchema>;

export const designTimerContestSchema = z.object({
  durationSec: z.number().int().min(60).max(7200).nullable().default(900),
});
export type DesignTimerContestInput = z.infer<typeof designTimerContestSchema>;

function isAllowedTemplateKey(key: string): boolean {
  if (key.includes('..') || key.includes('\\')) return false;
  return key.startsWith('procedural://') || key.startsWith('templates/');
}

export const createTemplateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  cut: jerseyCutSchema.default('set-in'),
  meshStorageKey: z.string().min(1).max(255).refine(isAllowedTemplateKey, 'Ungültiger Template-Key'),
  normalMapKey: z.string().min(1).max(255).refine(isAllowedTemplateKey, 'Ungültiger Template-Key'),
  uvZones: uvZonesSchema,
  isActive: z.boolean().default(true),
});
export type CreateTemplateInput = z.infer<typeof createTemplateSchema>;

export const siteGateUnlockSchema = z.object({
  password: z.string().min(1).max(128),
});
export type SiteGateUnlockInput = z.infer<typeof siteGateUnlockSchema>;

export interface UserDTO {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface TemplateDTO {
  id: string;
  name: string;
  cut: z.infer<typeof jerseyCutSchema>;
  meshStorageKey: string;
  meshUrl: string | null;
  normalMapKey: string;
  normalMapUrl: string | null;
  uvZones: z.infer<typeof uvZonesSchema>;
  isActive: boolean;
  createdAt: string;
}

export interface UserAssetDTO {
  id: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  url: string;
  createdAt: string;
}

export interface DesignDTO {
  id: string;
  userId: string;
  username?: string;
  templateId: string;
  title: string;
  configJson: z.infer<typeof designConfigSchema>;
  previewFrontUrl: string | null;
  previewBackUrl: string | null;
  isPublic: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface ContestSpotlightDTO {
  submissionId: string;
  endsAt: string;
  durationSec: number;
}

export interface ContestDesignTimerDTO {
  endsAt: string;
  durationSec: number;
}

export interface ContestDTO {
  id: string;
  createdBy: string;
  title: string;
  description: string;
  requiredTemplateId: string | null;
  submissionStart: string;
  votingStart: string;
  votingEnd: string;
  maxVotesPerUser: number;
  allowSelfVote: boolean;
  phase: 'UPCOMING' | 'SUBMISSION' | 'VOTING' | 'CLOSED';
  submissionCount: number;
  spotlight: ContestSpotlightDTO | null;
  designTimer: ContestDesignTimerDTO | null;
  tournament?: ContestTournamentState | null;
}

export interface ContestSubmissionDTO {
  id: string;
  contestId: string;
  userId: string;
  username: string;
  sourceDesignId: string | null;
  title: string;
  frozenConfigJson: z.infer<typeof designConfigSchema>;
  frozenPreviewFrontUrl: string;
  frozenPreviewBackUrl: string;
  submittedAt: string;
  hasVoted?: boolean;
  myRating?: VoteRating | null;
}

export interface LeaderboardEntryDTO {
  rank: number;
  submissionId: string;
  userId: string;
  username: string;
  title: string;
  frozenPreviewFrontUrl: string;
  frozenPreviewBackUrl: string;
  totalPoints: number;
  voteCount: number;
  ratingBreakdown?: {
    bad: number;
    good: number;
    super: number;
  };
  submittedAt: string;
}
