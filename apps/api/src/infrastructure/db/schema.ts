import {
  pgEnum,
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  smallint,
  jsonb,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import type { DesignConfig, JerseyCut, UvZones } from '@trikot-bee/shared';

export const userRoleEnum = pgEnum('user_role', ['USER', 'MODERATOR', 'ADMIN']);

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  username: varchar('username', { length: 32 }).notNull().unique(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRoleEnum('role').notNull().default('USER'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_refresh_tokens_user_id').on(table.userId)]
);

export const templates = pgTable('templates', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 100 }).notNull(),
  cut: varchar('cut', { length: 32 }).$type<JerseyCut>().notNull().default('set-in'),
  meshStorageKey: text('mesh_storage_key').notNull(),
  normalMapKey: text('normal_map_key').notNull(),
  uvZones: jsonb('uv_zones').$type<UvZones>().notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userAssets = pgTable(
  'user_assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    storageKey: text('storage_key').notNull(),
    originalFilename: varchar('original_filename', { length: 255 }).notNull(),
    mimeType: varchar('mime_type', { length: 50 }).notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_user_assets_user_id').on(table.userId)]
);

export const designs = pgTable(
  'designs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    templateId: uuid('template_id')
      .notNull()
      .references(() => templates.id),
    title: varchar('title', { length: 100 }).notNull(),
    configJson: jsonb('config_json').$type<DesignConfig>().notNull(),
    previewFrontKey: text('preview_front_key'),
    previewBackKey: text('preview_back_key'),
    isPublic: boolean('is_public').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_designs_user_id').on(table.userId)]
);

export const contests = pgTable('contests', {
  id: uuid('id').defaultRandom().primaryKey(),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  title: varchar('title', { length: 150 }).notNull(),
  description: text('description').notNull(),
  requiredTemplateId: uuid('required_template_id').references(() => templates.id),
  submissionStart: timestamp('submission_start', { withTimezone: true }).notNull(),
  votingStart: timestamp('voting_start', { withTimezone: true }).notNull(),
  votingEnd: timestamp('voting_end', { withTimezone: true }).notNull(),
  maxVotesPerUser: smallint('max_votes_per_user').notNull().default(3),
  allowSelfVote: boolean('allow_self_vote').notNull().default(false),
});

export const contestSubmissions = pgTable(
  'contest_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    contestId: uuid('contest_id')
      .notNull()
      .references(() => contests.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sourceDesignId: uuid('source_design_id').references(() => designs.id, {
      onDelete: 'set null',
    }),
    title: varchar('title', { length: 100 }).notNull(),
    frozenConfigJson: jsonb('frozen_config_json').$type<DesignConfig>().notNull(),
    frozenPreviewFrontKey: text('frozen_preview_front_key').notNull(),
    frozenPreviewBackKey: text('frozen_preview_back_key').notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_contest_submissions_contest_user').on(table.contestId, table.userId),
    index('idx_submissions_contest_id').on(table.contestId),
  ]
);

export const contestVotes = pgTable(
  'contest_votes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    contestId: uuid('contest_id')
      .notNull()
      .references(() => contests.id, { onDelete: 'cascade' }),
    submissionId: uuid('submission_id')
      .notNull()
      .references(() => contestSubmissions.id, { onDelete: 'cascade' }),
    voterId: uuid('voter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    weight: smallint('weight').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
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
