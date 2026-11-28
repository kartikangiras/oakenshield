import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localDesk } from '../src/desk.ts';
import type { Desk } from '../src/desk.ts';
import { Ledger } from '../src/ledger.ts';
import type { ArenaState } from '../src/ledger.ts';
import type { Asset } from '../src/playbook.ts';
import { replay } from '../src/replay.ts';
import type { ReplayOptions } from '../src/replay.ts';
import type { Candle } from '../src/signals.ts';
import { closeAt, position } from '../src/venue.ts';
import type { Venue, VenueDriver } from '../src/venue.ts';

const T0 = Date.UTC(2026, 10, 20, 12, 0, 0) / 1000;
const iso = (t: number) => new Date(t * 1000).toISOString();
const ORDER = ['control', 'agent_a', 'agent_b'];
const COIN = '{"version":1,"kind":"coin","seed":"test"}';
const EVENTS = { placed: 'trade_placed', won: 'trade_won', profit: 'paper_profit' };
const VENUE: Venue = { kind: 'position', source: 'binance', leader: 'btc', assets: ['eth', 'sol'], stake: 1000, cost_bps: 1 };

/** A recording: one minute prices that wander, from two hours before T0. `holes` are minutes the feed never had. */
function recording(venue: Venue, holes: Record<Asset, number[]> = {}): VenueDriver {
  const rows = (asset: Asset): Candle[] => {
    const k = [...asset].reduce((n, ch) => n + ch.charCodeAt(0), 0);
    const out: Candle[] = [];
    for (let t = T0 - 7200; t < T0 + 7200; t += 60) {
      if (holes[asset]?.includes(t)) continue;
      const c = Math.round((100 + k / 10 + 3 * Math.sin((t + k * 37) / 400) + Math.sin((t + k) / 90)) * 100) / 100;
      out.push({ t, o: c, h: c + 0.05, l: c - 0.05, c, v: 10 + (t / 60) % 7 });
    }
    return out;
  };
  return { ...position(venue), history: async (asset, from, to) => rows(asset).filter(c => c.t >= from && c.t < to) };
}

/** Three coins: what a version trades with does not matter here, only that every market is traded. */
const coins = () => localDesk({ control: COIN, versions: { agent_a: { value: COIN }, agent_b: { value: COIN } }, split: { control: 34, agent_a: 33, agent_b: 33 } });
function arena(o: Partial<ReplayOptions> = {}): ReplayOptions {
  return { dir: mkdtempSync(join(tmpdir(), 'arena-replay-')), desk: coins(), venue: VENUE, driver: recording(VENUE), from: T0, to: T0 + 1800, order: ORDER, events: EVENTS, dry: true, ...o };
}
const stateOf = (dir: string) => JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')) as ArenaState;

test('a replay trades every recorded market once, at the recorded prices and times', async () => {
  const o = arena();
  try {
    const end = await replay(o);
    assert.deepEqual(end, { ended: 'short', markets: 12, unconfirmed: 0 });
    const ledger = new Ledger(o.dir);
    const first = ledger.trades.get(`eth-5m-${T0}`)!;
    assert.equal(first.at, iso(T0), 'opened at the recorded start');
    assert.equal(first.settle!.at, iso(T0 + 300), 'settled at the recorded end');
    assert.equal(first.phase, 'dry');
    assert.equal(first.cost, 1000);
    assert.equal(first.fee, 0.2);
    assert.deepEqual({ winner: first.settle!.winner, payout: first.settle!.payout, profit: first.settle!.profit, exit: first.settle!.exit }, closeAt(first, first.settle!.exit!));
    assert.equal(first.settle!.won, first.settle!.winner === first.side);

    const state = stateOf(o.dir);
    assert.deepEqual(state.recorded, { from: '2026-11-20', to: '2026-11-20' });
    assert.match(state.note!, /Every recorded market of the sessions is traded/);
    assert.equal(ORDER.reduce((n, arm) => n + (state.arms[arm]?.settled ?? 0), 0), 12);
    assert.equal(state.feed[0]!.exit, ledger.trades.get(state.feed[0]!.slug)!.settle!.exit);

    // Run again, it finds every market in its log and adds nothing.
    const before = readFileSync(ledger.file, 'utf8');
    assert.equal((await replay({ ...o, desk: coins() })).markets, 12);
    assert.equal(readFileSync(ledger.file, 'utf8'), before);
  } finally { rmSync(o.dir, { recursive: true, force: true }); }
});

test('a replay stops once every version has its sample', async () => {
  const o = arena({ to: T0 + 7000, target: 3 });
  try {
    const said: string[] = [];
    const end = await replay({ ...o, say: line => said.push(line) });
    assert.equal(end.ended, 'complete');
    const ledger = new Ledger(o.dir);
    const have = (arm: string) => [...ledger.trades.values()].filter(t => t.arm === arm).length;
    assert.ok(ORDER.every(arm => have(arm) >= 3));
    assert.ok(end.markets < 40, 'it did not trade the rest of the recording');
    assert.match(said.at(-1)!, /Every version has its 3 recorded markets/);
  } finally { rmSync(o.dir, { recursive: true, force: true }); }
});

/** A desk that writes down what it is asked, and takes what is flushed unless told to lose it. */
function watched(lose = 0): { desk: Desk; log: string[] } {
  const inner = coins();
  const log: string[] = [];
  const waiting: string[] = [];
  const took = new Set<string>();
  let lost = lose;
  const desk: Desk = {
    async seat(market) { log.push(`seat ${market}`); waiting.push(`exposure|${market}`); return { ...(await inner.seat(market)), enrolled: true }; },
    event(name, market) { log.push(`event ${name} ${market}`); waiting.push(`${name}|${market}`); },
    async flush() {
      log.push('flush');
      const batch = waiting.splice(0);
      if (batch.some(k => !k.startsWith('exposure|')) && lost-- > 0) return; // a batch of outcomes Flagsmith never got
      for (const k of batch) took.add(k);
    },
    acked: (name, market) => took.has(`${name}|${market}`),
    exposed: market => took.has(`exposure|${market}`),
    async close() {},
  };
  return { desk, log };
}

test('Flagsmith hears of a market\'s exposure before it hears of its outcome', async () => {
  const { desk, log } = watched();
  const o = arena({ desk, dry: false, to: T0 + 900 });
  try {
    const end = await replay(o);
    assert.deepEqual(end, { ended: 'short', markets: 6, unconfirmed: 0 });
    for (const t of new Ledger(o.dir).trades.values()) {
      const seat = log.indexOf(`seat ${t.slug}`), placed = log.indexOf(`event trade_placed ${t.slug}`);
      assert.ok(seat >= 0 && placed > seat);
      assert.ok(log.slice(seat, placed).includes('flush'), `${t.slug}: the exposure was sent before the outcome`);
      assert.equal(t.phase, 'experiment');
      assert.equal(t.reported, true);
      assert.equal(log.includes(`event trade_won ${t.slug}`), t.settle!.won);
      assert.ok(log.includes(`event paper_profit ${t.slug}`));
    }
  } finally { rmSync(o.dir, { recursive: true, force: true }); }
});

test('outcomes Flagsmith never confirmed are sent again', async () => {
  const { desk, log } = watched(1);
  const o = arena({ desk, dry: false, to: T0 + 600 });
  try {
    const said: string[] = [];
    const end = await replay({ ...o, say: line => said.push(line) });
    assert.equal(end.unconfirmed, 0);
    assert.ok(said.some(line => /has not confirmed 2 outcomes yet/.test(line)));
    const slug = `eth-5m-${T0}`;
    assert.equal(log.filter(line => line === `event trade_placed ${slug}`).length, 2);
    assert.equal(new Ledger(o.dir).trades.get(slug)!.reported, true);
  } finally { rmSync(o.dir, { recursive: true, force: true }); }
});

test('a market the recording cannot settle is skipped before any version is asked', async () => {
  const { desk, log } = watched();
  // The last minute of sol's second window is missing, and with it more than the feed fills.
  const hole = [T0 + 540, T0 + 480, T0 + 420, T0 + 360, T0 + 300];
  const o = arena({ desk, dry: false, to: T0 + 600, driver: recording(VENUE, { sol: hole }) });
  try {
    await replay(o);
    const ledger = new Ledger(o.dir);
    const slug = `sol-5m-${T0 + 300}`;
    assert.equal(ledger.trades.has(slug), false);
    assert.deepEqual(ledger.lines.flatMap(l => (l.t === 'skip' ? [[l.slug, l.why, l.at]] : [])), [[slug, 'no price at the end of the window', iso(T0 + 300)]]);
    assert.equal(log.includes(`seat ${slug}`), false, 'no version was charged with it');
    assert.equal(ledger.trades.size, 3);
  } finally { rmSync(o.dir, { recursive: true, force: true }); }
});

test('the loss limit stops a replay, and only a person\'s restart lets it trade on', async () => {
  // A cost no five minute move covers, so every market loses.
  const venue = { ...VENUE, cost_bps: 300 };
  const o = arena({ venue, driver: recording(venue), risk: { max_loss: 50, over: 100 } });
  try {
    const first = await replay(o);
    assert.deepEqual({ ended: first.ended, markets: first.markets }, { ended: 'halted', markets: 2 });
    assert.match(stateOf(o.dir).note!, /The loss limit stopped every version at the recorded market of 11-20 12:00 UTC/);
    assert.ok(stateOf(o.dir).risk!.halted_at);

    assert.equal((await replay({ ...o, desk: coins(), restarted: () => null })).markets, 2, 'still stopped');

    const again = await replay({ ...o, desk: coins(), restarted: () => 'a person' });
    assert.deepEqual({ ended: again.ended, markets: again.markets }, { ended: 'halted', markets: 4 }, 'one more window, and it lost as much');
    const ledger = new Ledger(o.dir);
    const resume = ledger.lines.find(l => l.t === 'resume')!;
    // The log runs on recorded time, so losses are counted from the last recorded market and not from today.
    assert.equal(resume.at, iso(T0 + 300));
    assert.equal(ledger.lines.filter(l => l.t === 'halt').length, 2);
  } finally { rmSync(o.dir, { recursive: true, force: true }); }
});

test('a replay asks for a venue that settles on recorded prices, and trades nothing while the flag is off', async () => {
  const o = arena();
  try {
    await assert.rejects(replay({ ...o, venue: { assets: ['btc'], stake: 10 }, driver: undefined as never }), /Only a venue that settles on recorded prices/);
    const off: Desk = { ...coins(), seat: async () => ({ arm: 'control', value: COIN, enabled: false, enrolled: false }) };
    const end = await replay({ ...o, desk: off, dry: false });
    assert.deepEqual(end, { ended: 'off', markets: 0, unconfirmed: 0 });
    assert.match(stateOf(o.dir).note!, /The flag is off or its experiment is not running/);
  } finally { rmSync(o.dir, { recursive: true, force: true }); }
});
