import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { DEFAULT_UV_ZONES, type JerseyCut } from '@trikot-bee/shared';
import { db } from './index.js';
import { contests, templates, users } from './schema.js';

const DEFAULT_TEMPLATES: Array<{
  name: string;
  cut: JerseyCut;
  meshStorageKey: string;
  normalMapKey: string;
}> = [
  {
    name: 'Classic Set-In',
    cut: 'set-in',
    meshStorageKey: 'procedural://set-in',
    normalMapKey: 'procedural://fabric-mesh-normal',
  },
  {
    name: 'Pro Raglan',
    cut: 'raglan',
    meshStorageKey: 'procedural://raglan',
    normalMapKey: 'procedural://fabric-mesh-normal',
  },
  {
    name: 'Heritage Polo',
    cut: 'polo',
    meshStorageKey: 'procedural://polo',
    normalMapKey: 'procedural://fabric-pique-normal',
  },
  {
    name: 'Aero V-Neck',
    cut: 'v-neck',
    meshStorageKey: 'procedural://v-neck',
    normalMapKey: 'procedural://fabric-mesh-normal',
  },
  {
    name: 'Winter Long-Sleeve',
    cut: 'long-sleeve',
    meshStorageKey: 'procedural://long-sleeve',
    normalMapKey: 'procedural://fabric-mesh-normal',
  },
];

export async function seedDatabase(): Promise<void> {
  const existingTemplates = await db.select().from(templates);
  if (existingTemplates.length === 0) {
    await db.insert(templates).values(
      DEFAULT_TEMPLATES.map((tpl) => ({
        ...tpl,
        uvZones: DEFAULT_UV_ZONES,
        isActive: true,
      }))
    );
    console.log(`[seed] Inserted ${DEFAULT_TEMPLATES.length} default templates`);
  }

  let [admin] = await db
    .select()
    .from(users)
    .where(eq(users.email, 'admin@trikot-bee.local'))
    .limit(1);

  if (!admin) {
    const passwordHash = await argon2.hash('Admin1234!', {
      type: argon2.argon2id,
    });
    [admin] = await db
      .insert(users)
      .values({
        username: 'admin',
        email: 'admin@trikot-bee.local',
        passwordHash,
        role: 'ADMIN',
      })
      .returning();
    console.log('[seed] Created default admin (admin@trikot-bee.local / Admin1234!)');
  }

  const existingContests = await db.select().from(contests);
  if (existingContests.length === 0 && admin) {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    await db.insert(contests).values([
      {
        createdBy: admin.id,
        title: 'Saison-Trikot 2026/27 — Heimtrikot',
        description:
          'Entwirf das minimalistische Heimtrikot für die kommende Saison. Klare Linien, hoher Wiedererkennungswert und maximale Spielfeld-Präsenz.',
        submissionStart: new Date(now - 2 * day),
        votingStart: new Date(now + 12 * day),
        votingEnd: new Date(now + 20 * day),
        maxVotesPerUser: 3,
        allowSelfVote: false,
      },
      {
        createdBy: admin.id,
        title: 'Sonderedition BEE — Auswärtstrikot',
        description:
          'Reduzierte Farbwelt mit subtilen geometrischen Akzenten. Eine Einreichung pro Designer.',
        submissionStart: new Date(now + 5 * day),
        votingStart: new Date(now + 19 * day),
        votingEnd: new Date(now + 28 * day),
        maxVotesPerUser: 3,
        allowSelfVote: false,
      },
    ]);
    console.log('[seed] Created 2 sample contests');
  }
}

if (process.argv[1] && process.argv[1].endsWith('seed.ts')) {
  seedDatabase()
    .then(() => {
      console.log('[seed] Complete');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[seed] Failed', err);
      process.exit(1);
    });
}
