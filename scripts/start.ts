// One build, two roles on a host. `npm start` serves the dashboard and its API. With
// OAKENSHIELD_ROLE=runner the same command trades the arena instead and answers the host's health check:
//   OAKENSHIELD_ROLE=runner ARENA_DATA_DIR=/data npm start
// ARENA_RUN_ARGS adds to the runner's command, for a rehearsal on the host: "--dry --windows 2".
if (process.env.OAKENSHIELD_ROLE === 'runner') {
  const { main } = await import('../packages/arena/src/cli.ts');
  const dir = process.env.OAKENSHIELD_ARENA_DIR;
  const more = (process.env.ARENA_RUN_ARGS ?? '').split(' ').filter(Boolean);
  await main(['run', '--serve', ...(dir ? [dir] : []), ...more]).catch((err: Error) => {
    process.stderr.write(`${err.message}\n`);
    process.exitCode = 1;
  });
} else {
  await import('../apps/server/src/main.ts');
}
