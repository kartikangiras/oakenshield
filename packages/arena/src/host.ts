/*
 * What the runner needs to trade on a host instead of a laptop: a place for its own files that
 * outlives a deploy, a lock that understands a volume handed from one container to the next, and
 * an answer for the host's health check.
 */
import { readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { hostname } from 'node:os';
import { join, resolve } from 'node:path';

type Say = (line?: string) => void;

/**
 * Where the runner keeps its own files: trade log, state, restarts, lock. The arena's directory
 * holds what is committed (brief, record, plan, seal, verdict). On a host that replaces its disk
 * with every deploy, ARENA_DATA_DIR names the volume.
 */
export const dataOf = (dir: string) => (process.env.ARENA_DATA_DIR ? resolve(process.env.ARENA_DATA_DIR) : dir);

/** A lock nobody has touched for this many seconds is free: its runner is gone. */
export const LOCK_QUIET = 180;

/**
 * One runner per trade log: two would trade the same markets twice. The lock names the process
 * and its machine, and the runner touches it twice a minute. A second runner on this machine is
 * refused while the first lives. On a host, a new container takes over the volume of the one
 * before it: it waits until the lock has been quiet for three minutes, then trades.
 *
 * The lock guards one trade log. Two machines with a trade log each are not stopped by it.
 */
export async function alone<T>(dir: string, work: () => Promise<T>, o: { signal?: AbortSignal; say?: Say; every?: number } = {}): Promise<T | undefined> {
  const lock = join(dir, 'runner.lock');
  const here = hostname();
  const holder = () => {
    try {
      const [pid = '', host] = readFileSync(lock, 'utf8').trim().split(' ');
      // A lock without a machine's name was written by a runner that never touches it, so its age says nothing.
      return { pid: Number(pid), host: host ?? here, quiet: host ? (Date.now() - statSync(lock).mtimeMs) / 1000 : 0 };
    } catch { return null; }
  };
  for (let said = false; ; said = true) {
    const h = holder();
    if (!h || !h.pid || h.quiet > LOCK_QUIET || (h.host === here && h.pid === process.pid)) break;
    if (h.host === here) {
      let alive = true;
      try { process.kill(h.pid, 0); } catch { alive = false; }
      if (!alive) break;
      throw new Error(`A runner is already trading this arena (process ${h.pid}). Stop it first.`);
    }
    if (o.signal?.aborted) return undefined;
    if (!said) o.say?.(`A runner on another machine (${h.host}) wrote to this trade log ${Math.round(h.quiet)} seconds ago. Waiting until it has been quiet for three minutes.`);
    await new Promise(done => setTimeout(done, o.every ?? 5000));
  }
  writeFileSync(lock, `${process.pid} ${here}`);
  const touch = setInterval(() => { try { utimesSync(lock, new Date(), new Date()); } catch { /* the next one tries again */ } }, 30_000);
  touch.unref();
  try { return await work(); } finally { clearInterval(touch); rmSync(lock, { force: true }); }
}

/**
 * For a host that expects a web service: answers its health check with what the runner last said.
 * Nothing secret passes through it, and nothing can be sent to it.
 */
export function serve(say: Say, port = Number(process.env.PORT ?? 8788), host = process.env.HOST ?? '127.0.0.1'): { say: Say; close: () => void } {
  const since = new Date().toISOString();
  const said: string[] = [];
  let at = since;
  const server = createServer((req, res) => {
    const ok = req.method === 'GET' && (req.url === '/api/health' || req.url === '/');
    res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(ok ? { ok: true, role: 'arena runner', since, said_at: at, said } : { error: 'not found' }));
  });
  server.on('error', e => say(`  The health check could not listen on ${host}:${port}: ${e.message}`));
  server.listen(port, host, () => say(`Answering the host's health check on http://${host}:${port}/api/health.`));
  return {
    say: (line = '') => {
      say(line);
      if (!line.trim()) return;
      at = new Date().toISOString();
      said.push(line.trim());
      if (said.length > 30) said.shift();
    },
    close: () => { server.close(); server.closeAllConnections(); },
  };
}
