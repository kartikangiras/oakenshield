import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { limitsOf, localDesk } from '../src/desk.ts';
import type { Desk, Limits } from '../src/desk.ts';
import { Ledger } from '../src/ledger.ts';
import type { ArenaState, Line, OpenLine } from '../src/ledger.ts';
import type { Asset, Signals } from '../src/playbook.ts';
import { run } from '../src/runner.ts';

const signals: Signals = { ret_1m: 0, ret_5m: 0.1, ret_15m: 0, ret_60m: 0, btc_ret_5m: 0, btc_ret_15m: 0, streak: 1, range_15m: 0.3, volume_ratio: 1, hour_utc: 12 };
const T0 = Date.UTC(2026, 10, 20, 12, 0, 0) / 1000;
const iso = (t: number) => new Date(t * 1000).toISOString();
const ORDER = ['control', 'agent_a', 'agent_b'];
const FLAG = 'arena_trading';

/** A market that lost 10.12 paper dollars, settled and known to Flagsmith. */
function lost(ledger: Ledger, window: number, arm: string) {
  const start = T0 + 300 * window;
  const o: OpenLine = {
    t: 'open', at: iso(start - 50), slug: `btc-updown-5m-${start}`, asset: 'btc', start, end: start + 300, condition: `0xbtc${window}`,
    arm, phase: 'experiment', side: 'up', rule: 0, signals, price: 0.5, top: 0.5, shares: 20, cost: 10, fee: 0.12,
  };
  ledger.add(o);
  ledger.add({ t: 'settle', at: iso(o.end + 20), slug: o.slug, winner: 'down', won: false, payout: 0, profit: -10.12 });
  ledger.add({ t: 'reported', at: iso(o.end + 30), slugs: [o.slug] });
}

/** A desk whose operator's flag answers with whatever `read` returns. Throwing stands for Flagsmith not answering. */
const deskWith = (read: () => Limits | null): Desk => ({
  ...localDesk({ control: '{"version":1,"kind":"coin","seed":"test"}', versions: {}, split: { control: 100 } }),
  limits: { flag: FLAG, read: async () => read() },
});

/** Runs the runner until it says something that matches `until`. None of these cases gets as far as looking up a market. */
async function runUntil(dir: string, desk: Desk, until: RegExp, risk?: { max_loss: number; over: number }): Promise<string[]> {
  const stop = new AbortController();
  const said: string[] = [];
  await run({
    dir, desk, order: ORDER, venue: { assets: ['btc' as Asset], stake: 10, max_price: 0.65 }, events: { placed: 'trade_placed', won: 'trade_won' },
    ...(risk ? { risk, restarted: () => null } : {}), signal: stop.signal,
    say: line => { said.push(line); if (until.test(line)) stop.abort(); },
  });
  return said;
}
const linesOf = (dir: string) => readFileSync(join(dir, 'trades.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l) as Line);
const stateOf = (dir: string) => JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')) as ArenaState;
const scratch = async (work: (dir: string) => Promise<void>) => {
  const dir = mkdtempSync(join(tmpdir(), 'arena-limits-'));
  try { await work(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};

test('the flag\'s value holds a loss limit only when it is JSON with a positive max_loss', () => {
  assert.deepEqual(limitsOf(true, '{"max_loss":450}'), { trading: true, max_loss: 450 });
  assert.deepEqual(limitsOf(false, '{"max_loss":450}'), { trading: false, max_loss: 450 });
  for (const value of ['', 'tighter please', '{"max_loss":"450"}', '{"max_loss":0}', '{"max_loss":-5}', '450', null, undefined, 450]) {
    assert.deepEqual(limitsOf(true, value), { trading: true }, `value ${JSON.stringify(value)}`);
  }
});

test('the flag turned off pauses every version, and the pause is written down', () => scratch(async dir => {
  const said = await runUntil(dir, deskWith(() => ({ trading: false })), /Paused from Flagsmith/);
  assert.match(said.at(-1)!, /the flag arena_trading is off\. Nothing is traded for any version until it is on again/);
  const lines = linesOf(dir);
  assert.deepEqual(lines.map(l => l.t), ['pause']);
  assert.equal((lines[0] as { flag: string }).flag, FLAG);
  const state = stateOf(dir);
  assert.match(state.note!, /Paused from Flagsmith/);
  assert.equal(state.limits!.flag, FLAG);
  assert.ok(state.limits!.paused_at && state.limits!.heard_at);
}));

test('a runner that starts after the flag was turned on again trades again', () => scratch(async dir => {
  new Ledger(dir).add({ t: 'pause', at: iso(T0), flag: FLAG });
  const said = await runUntil(dir, deskWith(() => ({ trading: true })), /is on in Flagsmith/);
  assert.equal(said.some(l => /Paused from Flagsmith/.test(l)), false);
  assert.deepEqual(linesOf(dir).map(l => l.t), ['pause', 'unpause']);
  assert.equal(stateOf(dir).limits!.paused_at, undefined);
}));

test('when Flagsmith does not answer, a pause it last ordered stands', () => scratch(async dir => {
  new Ledger(dir).add({ t: 'pause', at: iso(T0), flag: FLAG });
  const said = await runUntil(dir, deskWith(() => { throw new Error('no route to host'); }), /Paused from Flagsmith/);
  assert.match(said[0]!, /did not answer\. Until it does, what it last said stands/);
  assert.deepEqual(linesOf(dir).map(l => l.t), ['pause']);
  assert.equal(stateOf(dir).limits!.heard_at, undefined);
}));

test('a flag the environment does not have changes nothing', () => scratch(async dir => {
  const said = await runUntil(dir, deskWith(() => null), /has no flag called arena_trading/, { max_loss: 600, over: 100 });
  assert.equal(said.length, 1);
  assert.deepEqual(linesOf(dir), [{ ...linesOf(dir)[0]!, t: 'limit', max_loss: 600, over: 100 }]);
  assert.equal('from' in linesOf(dir)[0]!, false);
}));

test('the flag can tighten the loss limit, and the tighter limit stops the arena', () => scratch(async dir => {
  const ledger = new Ledger(dir);
  ORDER.forEach((arm, i) => lost(ledger, i, arm)); // 30.36 paper dollars lost
  const said = await runUntil(dir, deskWith(() => ({ trading: true, max_loss: 30 })), /loss limit stopped every version/, { max_loss: 100, over: 50 });
  assert.match(said[0]!, /The loss limit is now 30 paper dollars over 50 settled markets, served by the flag arena_trading/);
  const added = linesOf(dir).slice(-2);
  assert.deepEqual(added.map(l => l.t), ['limit', 'halt']);
  assert.deepEqual({ ...added[0], at: '' }, { t: 'limit', at: '', max_loss: 30, over: 50, from: FLAG });
  assert.equal((added[1] as { max_loss: number }).max_loss, 30);
  const state = stateOf(dir);
  assert.deepEqual({ max_loss: state.risk!.max_loss, planned: state.risk!.planned }, { max_loss: 30, planned: 100 });
  assert.ok(state.risk!.halted_at);
}));

test('the flag cannot loosen the loss limit: the brief\'s stays', () => scratch(async dir => {
  const ledger = new Ledger(dir);
  ORDER.forEach((arm, i) => lost(ledger, i, arm));
  const said = await runUntil(dir, deskWith(() => ({ trading: true, max_loss: 5000 })), /is on in Flagsmith/, { max_loss: 30, over: 50 });
  assert.match(said[0]!, /asks for a loss limit of 5000, looser than the brief's 30\. The brief's stays/);
  const added = linesOf(dir).slice(-2);
  assert.deepEqual(added.map(l => l.t), ['limit', 'halt']);
  assert.equal('from' in added[0]!, false);
  assert.equal((added[1] as { max_loss: number }).max_loss, 30, 'stopped by the brief\'s limit');
  assert.equal(stateOf(dir).risk!.planned, undefined);
}));

test('when Flagsmith does not answer, the tighter limit it last served stands', () => scratch(async dir => {
  const ledger = new Ledger(dir);
  ledger.add({ t: 'limit', at: iso(T0 - 100), max_loss: 30, over: 50, from: FLAG });
  ORDER.forEach((arm, i) => lost(ledger, i, arm));
  await runUntil(dir, deskWith(() => { throw new Error('no route to host'); }), /loss limit stopped every version/, { max_loss: 100, over: 50 });
  const added = linesOf(dir).at(-1) as { t: string; max_loss: number };
  assert.deepEqual([added.t, added.max_loss], ['halt', 30]);
  assert.equal(linesOf(dir).filter(l => l.t === 'limit').length, 1, 'no new limit line: the limit did not change');
}));

test('once the flag stops serving a tighter limit, the brief\'s is back', () => scratch(async dir => {
  new Ledger(dir).add({ t: 'limit', at: iso(T0 - 100), max_loss: 30, over: 50, from: FLAG });
  const said = await runUntil(dir, deskWith(() => ({ trading: true })), /is on in Flagsmith/, { max_loss: 100, over: 50 });
  assert.match(said[0]!, /The loss limit is now 100 paper dollars over 50 settled markets, as the brief states/);
  const last = linesOf(dir).at(-1)!;
  assert.deepEqual({ ...last, at: '' }, { t: 'limit', at: '', max_loss: 100, over: 50 });
}));
