import type { AccessTokenPayload } from '../infrastructure/auth/crypto.js';
import type { AppDb } from '../infrastructure/db/index.js';
import type { EnvConfig, WorkerEnv } from '../infrastructure/env.js';

export interface AppVariables {
  authUser?: AccessTokenPayload;
  db: AppDb;
  config: EnvConfig;
}

export interface AppEnv {
  Bindings: WorkerEnv;
  Variables: AppVariables;
}
