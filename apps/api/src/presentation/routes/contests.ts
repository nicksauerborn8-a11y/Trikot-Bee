import { Hono } from 'hono';
import { z } from 'zod';
import {
  autoImportContestSchema,
  castBracketVoteSchema,
  castVoteSchema,
  createContestSchema,
  designTimerContestSchema,
  spotlightContestSchema,
  startContestSchema,
  submitToContestSchema,
  tournamentActionSchema,
  updateContestSchema,
} from '@trikot-bee/shared';
import {
  advanceContestTournament,
  autoImportDesignsToContest,
  castBracketVote,
  castContestVote,
  createContest,
  deleteContest,
  deleteContestSubmission,
  getContestDetail,
  getContestLeaderboard,
  listContests,
  resetContestTournament,
  setContestDesignTimer,
  setContestSpotlight,
  startContest,
  startContestTournament,
  submitDesignToContest,
  updateContest,
} from '../../application/contestService.js';
import { DomainError } from '../../domain/errors.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import type { AppEnv } from '../types.js';

const contestIdParams = z.object({ id: z.string().uuid() });
const submissionIdParams = z.object({ id: z.string().uuid(), submissionId: z.string().uuid() });

export const contestRoutes = new Hono<AppEnv>();

contestRoutes.get('/api/v1/contests', async (c) => {
  const list = await listContests(c.get('db'));
  return c.json({ contests: list, serverNow: new Date().toISOString() }, 200);
});

contestRoutes.get('/api/v1/contests/:id', optionalAuth, async (c) => {
  const { id } = contestIdParams.parse({ id: c.req.param('id') });
  const detail = await getContestDetail(
    c.get('db'),
    id,
    c.get('authUser')?.sub,
    c.get('config').publicApiUrl
  );
  return c.json(detail, 200);
});

contestRoutes.post('/api/v1/contests', requireRole('MODERATOR', 'ADMIN'), async (c) => {
  const input = createContestSchema.parse(await c.req.json());
  const contest = await createContest(c.get('db'), c.get('authUser')!.sub, input);
  return c.json({ contest }, 201);
});

contestRoutes.patch('/api/v1/contests/:id', requireRole('MODERATOR', 'ADMIN'), async (c) => {
  const { id } = contestIdParams.parse({ id: c.req.param('id') });
  const input = updateContestSchema.parse(await c.req.json());
  const contest = await updateContest(c.get('db'), id, input);
  return c.json({ contest }, 200);
});

contestRoutes.post('/api/v1/contests/:id/start', requireRole('MODERATOR', 'ADMIN'), async (c) => {
  const { id } = contestIdParams.parse({ id: c.req.param('id') });
  const rawBody = await c.req.text();
  let parsedBody: unknown = {};
  if (rawBody.trim()) {
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      throw new DomainError('BAD_REQUEST', 400, 'Ungültiger JSON-Body.');
    }
  }
  const input = startContestSchema.parse(parsedBody);
  const contest = await startContest(c.get('db'), id, input);
  return c.json({ contest }, 200);
});

contestRoutes.delete('/api/v1/contests/:id', requireRole('ADMIN'), async (c) => {
  const { id } = contestIdParams.parse({ id: c.req.param('id') });
  await deleteContest(c.get('db'), c.env.MEDIA_BUCKET, id);
  return c.body(null, 204);
});

contestRoutes.delete(
  '/api/v1/contests/:id/submissions/:submissionId',
  requireRole('ADMIN'),
  async (c) => {
    const { id, submissionId } = submissionIdParams.parse({
      id: c.req.param('id'),
      submissionId: c.req.param('submissionId'),
    });
    await deleteContestSubmission(c.get('db'), c.env.MEDIA_BUCKET, id, submissionId);
    return c.body(null, 204);
  }
);

contestRoutes.post('/api/v1/contests/:id/submit', requireAuth, async (c) => {
  const { id } = contestIdParams.parse({ id: c.req.param('id') });
  const input = submitToContestSchema.parse(await c.req.json());
  const submission = await submitDesignToContest(
    c.get('db'),
    c.env.MEDIA_BUCKET,
    id,
    c.get('authUser')!.sub,
    input,
    c.get('config').publicApiUrl
  );
  return c.json({ submission }, 201);
});

contestRoutes.post('/api/v1/contests/:id/vote', requireAuth, async (c) => {
  const { id } = contestIdParams.parse({ id: c.req.param('id') });
  const input = castVoteSchema.parse(await c.req.json());
  const result = await castContestVote(
    c.get('db'),
    c.env.trikot_bee_db,
    id,
    c.get('authUser')!.sub,
    input
  );
  return c.json(result, 201);
});

contestRoutes.get('/api/v1/contests/:id/leaderboard', async (c) => {
  const { id } = contestIdParams.parse({ id: c.req.param('id') });
  const leaderboard = await getContestLeaderboard(
    c.get('db'),
    id,
    c.get('config').publicApiUrl
  );
  return c.json(leaderboard, 200);
});

contestRoutes.post(
  '/api/v1/contests/:id/auto-import',
  requireRole('MODERATOR', 'ADMIN'),
  async (c) => {
    const { id } = contestIdParams.parse({ id: c.req.param('id') });
    const rawBody = await c.req.text();
    let parsedBody: unknown = {};
    if (rawBody.trim()) {
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        throw new DomainError('BAD_REQUEST', 400, 'Ungültiger JSON-Body.');
      }
    }
    const input = autoImportContestSchema.parse(parsedBody);
    const result = await autoImportDesignsToContest(
      c.get('db'),
      c.env.MEDIA_BUCKET,
      id,
      input
    );
    return c.json(result, 200);
  }
);

contestRoutes.post(
  '/api/v1/contests/:id/spotlight',
  requireRole('MODERATOR', 'ADMIN'),
  async (c) => {
    const { id } = contestIdParams.parse({ id: c.req.param('id') });
    const input = spotlightContestSchema.parse(await c.req.json());
    const result = await setContestSpotlight(c.get('db'), id, input);
    return c.json(result, 200);
  }
);

contestRoutes.post(
  '/api/v1/contests/:id/design-timer',
  requireRole('MODERATOR', 'ADMIN'),
  async (c) => {
    const { id } = contestIdParams.parse({ id: c.req.param('id') });
    const rawBody = await c.req.text();
    let parsedBody: unknown = {};
    if (rawBody.trim()) {
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        throw new DomainError('BAD_REQUEST', 400, 'Ungültiges JSON.');
      }
    }
    const input = designTimerContestSchema.parse(parsedBody);
    const result = await setContestDesignTimer(c.get('db'), id, input);
    return c.json(result, 200);
  }
);

contestRoutes.post(
  '/api/v1/contests/:id/tournament/start',
  requireRole('MODERATOR', 'ADMIN'),
  async (c) => {
    const { id } = contestIdParams.parse({ id: c.req.param('id') });
    const rawBody = await c.req.text();
    let parsedBody: unknown = {};
    if (rawBody.trim()) {
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        throw new DomainError('BAD_REQUEST', 400, 'Ungültiges JSON.');
      }
    }
    const input = tournamentActionSchema.parse(parsedBody);
    const result = await startContestTournament(c.get('db'), id, input);
    return c.json(result, 200);
  }
);

contestRoutes.post(
  '/api/v1/contests/:id/tournament/advance',
  requireRole('MODERATOR', 'ADMIN'),
  async (c) => {
    const { id } = contestIdParams.parse({ id: c.req.param('id') });
    const rawBody = await c.req.text();
    let parsedBody: unknown = {};
    if (rawBody.trim()) {
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        throw new DomainError('BAD_REQUEST', 400, 'Ungültiges JSON.');
      }
    }
    const input = tournamentActionSchema.parse(parsedBody);
    const result = await advanceContestTournament(c.get('db'), id, input);
    return c.json(result, 200);
  }
);

contestRoutes.post(
  '/api/v1/contests/:id/tournament/reset',
  requireRole('MODERATOR', 'ADMIN'),
  async (c) => {
    const { id } = contestIdParams.parse({ id: c.req.param('id') });
    const result = await resetContestTournament(c.get('db'), id);
    return c.json(result, 200);
  }
);

contestRoutes.post('/api/v1/contests/:id/bracket-vote', requireAuth, async (c) => {
  const { id } = contestIdParams.parse({ id: c.req.param('id') });
  const input = castBracketVoteSchema.parse(await c.req.json());
  const result = await castBracketVote(
    c.get('db'),
    c.env.trikot_bee_db,
    id,
    c.get('authUser')!.sub,
    input
  );
  return c.json(result, 200);
});
