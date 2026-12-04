import type { FastifyInstance } from 'fastify';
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

const contestIdParams = z.object({ id: z.string().uuid() });

export async function contestRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/contests', async () => {
    const contests = await listContests();
    return { contests };
  });

  app.get('/api/v1/contests/:id', { preHandler: optionalAuth }, async (request) => {
    const { id } = contestIdParams.parse(request.params);
    return getContestDetail(id, request.authUser?.sub);
  });

  app.post(
    '/api/v1/contests',
    { preHandler: requireRole('MODERATOR', 'ADMIN') },
    async (request, reply) => {
      const input = createContestSchema.parse(request.body);
      const contest = await createContest(request.authUser!.sub, input);
      return reply.status(201).send({ contest });
    }
  );

  app.post(
    '/api/v1/contests/:id/submit',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = contestIdParams.parse(request.params);
      const input = submitToContestSchema.parse(request.body);
      const submission = await submitDesignToContest(id, request.authUser!.sub, input);
      return reply.status(201).send({ submission });
    }
  );

  app.post(
    '/api/v1/contests/:id/vote',
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = contestIdParams.parse(request.params);
      const input = castVoteSchema.parse(request.body);
      const result = await castContestVote(id, request.authUser!.sub, input);
      return reply.status(201).send(result);
    }
  );

  app.get('/api/v1/contests/:id/leaderboard', async (request) => {
    const { id } = contestIdParams.parse(request.params);
    return getContestLeaderboard(id);
  });
}
