import { Hono } from 'hono';
import { z } from 'zod';
import {
  castVoteSchema,
  createContestSchema,
  submitToContestSchema,
} from '@trikot-bee/shared';
import {
  castContestVote,
  createContest,
  getContestDetail,
  getContestLeaderboard,
  listContests,
  submitDesignToContest,
} from '../../application/contestService.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import type { AppEnv } from '../types.js';

const contestIdParams = z.object({ id: z.string().uuid() });

export const contestRoutes = new Hono<AppEnv>();

contestRoutes.get('/api/v1/contests', async (c) => {
  const list = await listContests(c.get('db'));
  return c.json({ contests: list }, 200);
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
