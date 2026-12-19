import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { ContestTournamentState, DesignConfig, JerseyCut, UserRole, UvZones } from '@trikot-bee/shared';

const isoNow = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').$type<UserRole>().notNull().default('USER'),
  createdAt: text('created_at').notNull().default(isoNow),
});

export const refreshTokens = sqliteTable(
  'refresh_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: text('expires_at').notNull(),
    revokedAt: text('revoked_at'),
    createdAt: text('created_at').notNull().default(isoNow),
  },
  (table) => [index('idx_refresh_tokens_user_id').on(table.userId)]
);

export const templates = sqliteTable('templates', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  cut: text('cut').$type<JerseyCut>().notNull().default('set-in'),
  meshStorageKey: text('mesh_storage_key').notNull(),
  normalMapKey: text('normal_map_key').notNull(),
  uvZones: text('uv_zones', { mode: 'json' }).$type<UvZones>().notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull().default(isoNow),
});

export const userAssets = sqliteTable(
  'user_assets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    storageKey: text('storage_key').notNull(),
    originalFilename: text('original_filename').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    createdAt: text('created_at').notNull().default(isoNow),
  },
  (table) => [index('idx_user_assets_user_id').on(table.userId)]
);

export const designs = sqliteTable(
  'designs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    templateId: text('template_id')
      .notNull()
      .references(() => templates.id),
    title: text('title').notNull(),
    configJson: text('config_json', { mode: 'json' }).$type<DesignConfig>().notNull(),
    previewFrontKey: text('preview_front_key'),
    previewBackKey: text('preview_back_key'),
    isPublic: integer('is_public', { mode: 'boolean' }).notNull().default(false),
    updatedAt: text('updated_at').notNull().default(isoNow),
    createdAt: text('created_at').notNull().default(isoNow),
  },
  (table) => [index('idx_designs_user_id').on(table.userId)]
);

export type StoredTournamentJson = ContestTournamentState | { reset: true } | null;

export const contests = sqliteTable('contests', {
  id: text('id').primaryKey(),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  title: text('title').notNull(),
  description: text('description').notNull(),
  requiredTemplateId: text('required_template_id').references(() => templates.id),
  submissionStart: text('submission_start').notNull(),
  votingStart: text('voting_start').notNull(),
  votingEnd: text('voting_end').notNull(),
  maxVotesPerUser: integer('max_votes_per_user').notNull().default(3),
  allowSelfVote: integer('allow_self_vote', { mode: 'boolean' }).notNull().default(false),
  spotlightSubmissionId: text('spotlight_submission_id'),
  spotlightEndsAt: text('spotlight_ends_at'),
  spotlightDurationSec: integer('spotlight_duration_sec'),
  designEndsAt: text('design_ends_at'),
  designDurationSec: integer('design_duration_sec'),
  tournamentJson: text('tournament_json', { mode: 'json' }).$type<StoredTournamentJson>(),
});

export const contestSubmissions = sqliteTable(
  'contest_submissions',
  {
    id: text('id').primaryKey(),
    contestId: text('contest_id')
      .notNull()
      .references(() => contests.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sourceDesignId: text('source_design_id').references(() => designs.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    frozenConfigJson: text('frozen_config_json', { mode: 'json' })
      .$type<DesignConfig>()
      .notNull(),
    frozenPreviewFrontKey: text('frozen_preview_front_key').notNull(),
    frozenPreviewBackKey: text('frozen_preview_back_key').notNull(),
    submittedAt: text('submitted_at').notNull().default(isoNow),
  },
  (table) => [
    uniqueIndex('uq_contest_submissions_contest_user').on(table.contestId, table.userId),
    index('idx_submissions_contest_id').on(table.contestId),
  ]
);

export const contestVotes = sqliteTable(
  'contest_votes',
  {
    id: text('id').primaryKey(),
    contestId: text('contest_id')
      .notNull()
      .references(() => contests.id, { onDelete: 'cascade' }),
    submissionId: text('submission_id')
      .notNull()
      .references(() => contestSubmissions.id, { onDelete: 'cascade' }),
    voterId: text('voter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    weight: integer('weight').notNull().default(1),
    createdAt: text('created_at').notNull().default(isoNow),
  },
  (table) => [
    uniqueIndex('uq_contest_votes_unique_vote').on(
      table.contestId,
      table.submissionId,
      table.voterId
    ),
    index('idx_votes_submission_id').on(table.submissionId),
    index('idx_votes_contest_voter').on(table.contestId, table.voterId),
  ]
);

export const contestBracketVotes = sqliteTable(
  'contest_bracket_votes',
  {
    id: text('id').primaryKey(),
    contestId: text('contest_id')
      .notNull()
      .references(() => contests.id, { onDelete: 'cascade' }),
    matchId: text('match_id').notNull(),
    voterId: text('voter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chosenSubmissionId: text('chosen_submission_id')
      .notNull()
      .references(() => contestSubmissions.id, { onDelete: 'cascade' }),
    createdAt: text('created_at').notNull().default(isoNow),
  },
  (table) => [
    uniqueIndex('uq_contest_bracket_votes_unique').on(table.contestId, table.matchId, table.voterId),
    index('idx_bracket_votes_contest_match').on(table.contestId, table.matchId),
  ]
);

export const rateLimits = sqliteTable(
  'rate_limits',
  {
    key: text('key').primaryKey(),
    count: integer('count').notNull(),
    resetAt: integer('reset_at').notNull(),
  },
  (table) => [index('idx_rate_limits_reset_at').on(table.resetAt)]
);
