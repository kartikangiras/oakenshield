import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { createServer } from 'node:net';
import { hostname, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { main } from '../src/cli.ts';
import { LOCK_QUIET, alone, dataOf, serve } from '../src/host.ts';

const scratch = async (work: (dir: string) => Promise<void>) => {
  const dir = mkdtempSync(join(tmpdir(), 'arena-host-'));
  try { await work(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const lockOf = (dir: string) => join(dir, 'runner.lock');
/** A lock last touched `seconds` ago. */
const lockAged = (dir: string, text: string, seconds: number) => {
  writeFileSync(lockOf(dir), text);
  const then = new Date(Date.now() - seconds * 1000);
  utimesSync(lockOf(dir), then, then);
};
/** The pid of a process that has ended. */
const gone = () => spawnSync(process.execPath, ['-e', '']).pid!;
const freePort = () => new Promise<number>(done => {
  const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => done(port)); });
});

test('the lock names the process and its machine while the runner works, and is gone after', () => scratch(async dir => {
  const during = await alone(dir, async () => readFileSync(lockOf(dir), 'utf8'));
  assert.equal(during, `${process.pid} ${hostname()}`);
  assert.equal(existsSync(lockOf(dir)), false);
}));

test('a second runner on this machine is refused while the first lives', () => scratch(async dir => {
  lockAged(dir, `${process.ppid} ${hostname()}`, 5);
  await assert.rejects(alone(dir, async () => 'traded'), /A runner is already trading this arena \(process \d+\)\. Stop it first/);
  // A lock from before locks named their machine is never touched, so its age frees nothing.
  lockAged(dir, String(process.ppid), LOCK_QUIET * 10);
  await assert.rejects(alone(dir, async () => 'traded'), /already trading/);
  assert.equal(readFileSync(lockOf(dir), 'utf8'), String(process.ppid), 'the other runner keeps its lock');
}));

test('a lock left by a runner that died on this machine is taken over', () => scratch(async dir => {
  lockAged(dir, `${gone()} ${hostname()}`, 5);
  assert.equal(await alone(dir, async () => 'traded'), 'traded');
}));

test('a volume handed over by another machine is traded once its lock has been quiet for three minutes', () => scratch(async dir => {
  lockAged(dir, '12 container-before', LOCK_QUIET + 20);
  assert.equal(await alone(dir, async () => 'traded'), 'traded');

  // Still fresh: the newcomer waits, says so once, and trades as soon as the lock has gone quiet.
  lockAged(dir, '12 container-before', 30);
  const said: string[] = [];
  const waiting = alone(dir, async () => 'traded', { say: line => { said.push(line ?? ''); lockAged(dir, '12 container-before', LOCK_QUIET + 1); }, every: 20 });
  assert.equal(await waiting, 'traded');
  assert.equal(said.length, 1);
  assert.match(said[0]!, /A runner on another machine \(container-before\) wrote to this trade log 30 seconds ago\. Waiting until it has been quiet for three minutes/);
}));

test('a runner told to stop while it waits for the lock trades nothing', () => scratch(async dir => {
  lockAged(dir, '12 container-before', 30);
  const stop = new AbortController();
  let traded = false;
  const waiting = alone(dir, async () => { traded = true; }, { signal: stop.signal, every: 20, say: () => stop.abort() });
  assert.equal(await waiting, undefined);
  assert.equal(traded, false);
  assert.equal(readFileSync(lockOf(dir), 'utf8'), '12 container-before');
}));

test('ARENA_DATA_DIR moves the runner\'s files, and resume reads them there', () => scratch(async dir => {
  const arena = join(dir, 'arena'), data = join(dir, 'volume');
  const before = process.env.ARENA_DATA_DIR;
  const write = process.stdout.write;
  const printed: string[] = [];
  try {
    delete process.env.ARENA_DATA_DIR;
    assert.equal(dataOf(arena), arena);
    process.env.ARENA_DATA_DIR = data;
    assert.equal(dataOf(arena), resolve(data));

    // The volume holds a halt a person has already approved; the arena's own directory holds nothing.
    for (const d of [arena, data]) mkdirSync(d, { recursive: true });
    const halted = '2026-11-20T12:00:00.000Z';
    writeFileSync(join(data, 'trades.jsonl'), JSON.stringify({ t: 'halt', at: halted, lost: 610, max_loss: 600, over: 100 }) + '\n');
    writeFileSync(join(data, 'restarts.json'), JSON.stringify([{ halted_at: halted, at: '2026-11-20T12:05:00.000Z', by: 'operator' }]));
    process.stdout.write = ((line: string) => { printed.push(line); return true; }) as typeof process.stdout.write;
    await main(['resume', arena]);
  } finally {
    process.stdout.write = write;
    if (before === undefined) delete process.env.ARENA_DATA_DIR; else process.env.ARENA_DATA_DIR = before;
  }
  assert.match(printed.join(''), /resume: already approved/);
}));

test('the health check says what the runner last said and takes nothing in', async () => {
  const port = await freePort();
  const heard: string[] = [];
  const served = serve(line => { heard.push(line ?? ''); }, port, '127.0.0.1');
  try {
    served.say('Paper trading only.');
    served.say('');
    served.say('11:39  btc  agent_a  says up   at 0.51');
    for (let i = 0; i < 40 && !heard.some(l => /health check on/.test(l)); i++) await new Promise(done => setTimeout(done, 25));
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json() as { ok: boolean; role: string; since: string; said_at: string; said: string[] };
    assert.deepEqual({ ok: body.ok, role: body.role }, { ok: true, role: 'arena runner' });
    assert.deepEqual(body.said.slice(0, 2), ['Paper trading only.', '11:39  btc  agent_a  says up   at 0.51']);
    assert.ok(body.said_at >= body.since);
    assert.equal((await fetch(`http://127.0.0.1:${port}/api/health`, { method: 'POST', body: '{}' })).status, 404);
    assert.equal((await fetch(`http://127.0.0.1:${port}/trades.jsonl`)).status, 404);
  } finally { served.close(); }
});
