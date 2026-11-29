import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const env = process.env;

const port = Number(env.PORT ?? 8787);
const host = env.HOST ?? '127.0.0.1';

const dashboardDir = env.OAKENSHIELD_DASHBOARD_DIR ?? here('../../dashboard/dist');
const { server } = createApp({
  dashboardDir: existsSync(dashboardDir) ? dashboardDir : undefined,
  // The same token the runner holds as OAKENSHIELD_TOKEN. Without it the server only shows the files deployed with it.
  ingestToken: env.OAKENSHIELD_TOKEN,
  arenaDir: env.OAKENSHIELD_ARENA_DIR ?? here('../../../arenas/up-or-down'),
  primaryArena: env.OAKENSHIELD_PRIMARY_ARENA ?? 'us-large-caps',
});

server.listen(port, host, () => {
  console.log(`[oakenshield] API on http://${host}:${port}/api`);
  if (existsSync(dashboardDir)) console.log(`[oakenshield] pages on http://${host}:${port}/`);
  if (!env.OAKENSHIELD_TOKEN) console.log('[oakenshield] no OAKENSHIELD_TOKEN: a runner cannot report its state here');
});

const shutdown = () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
