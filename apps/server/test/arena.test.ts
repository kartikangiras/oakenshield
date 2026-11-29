import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.ts';

const root = mkdtempSync(join(tmpdir(), 'arenas-'));
const put = (id: string, file: string, body: unknown) => {
  mkdirSync(join(root, id), { recursive: true });
  writeFileSync(join(root, id, file), JSON.stringify(body));
};
let base = '';
let close: () => void;

before(async () => {
  const { server } = createApp({ ingestToken: 'secret', arenaDir: join(root, 'up-or-down') });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => close());

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const get = async (path: string): Promise<{ status: number; body: Json }> => {
  const res = await fetch(base + path);
  return { status: res.status, body: await res.json() };
};
const push = async (path: string, body: unknown, token = 'secret'): Promise<{ status: number; body: Json }> => {
  const res = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

const polymarket = { assets: ['btc', 'eth'], stake: 10, max_price: 0.65 };
const stocks = { kind: 'position', source: 'yahoo', assets: ['aapl', 'msft'], stake: 10000, cost_bps: 1, replay: { from: '2026-11-23', to: '2026-11-28' } };

describe('Arenas', () => {
  it('has no arena until one is written', async () => {
    assert.deepEqual((await get('/api/arenas')).body, { arenas: [] });
    assert.equal((await get('/api/arena')).body, null);
    assert.equal((await get('/api/arena?id=us-large-caps')).status, 404);
  });

  it('serves the default arena with its names and venue', async () => {
    const brief = { name: 'Up or down', venue: polymarket, risk: { max_loss: 600, over: 100, flag: 'arena_trading' } };
    put('up-or-down', 'brief.json', brief);
    put('up-or-down', 'record.json', { name: 'Up or down', brief, agents: { agent_a: { name: 'Agent A' }, agent_b: { name: 'Agent B' } } });
    put('up-or-down', 'duel.seal.json', { experiment: 1687, started_at: '2026-11-28T13:41:29Z' });
    const { body } = await get('/api/arena');
    assert.equal(body.id, 'up-or-down');
    assert.equal(body.record.name, 'Up or down');
    // The record keeps what the debate called them; the page is told what they are called now.
    assert.deepEqual(body.names, { control: 'Coin', agent_a: 'Agent A', agent_b: 'Agent B' });
    assert.deepEqual(body.venue, { kind: 'polymarket', source: 'polymarket', leader: 'btc', stake: 10, cost_bps: null, replay: null });
    assert.deepEqual(body.limit, { max_loss: 600, over: 100, flag: 'arena_trading' });
    assert.deepEqual((await get('/api/arena?id=up-or-down')).body, body);
  });

  it('takes the names from the brief beside the record, which is never rewritten', async () => {
    const brief = { name: 'Up or down', venue: polymarket, agents: { agent_a: { name: 'Flagbearer' }, agent_b: { name: 'Turncoat' } }, control: { name: 'Coin' } };
    put('up-or-down', 'brief.json', brief);
    assert.deepEqual((await get('/api/arena')).body.names, { control: 'Coin', agent_a: 'Flagbearer', agent_b: 'Turncoat' });
  });

  it('lists the arenas beside the default one and says how far each has come', async () => {
    put('us-large-caps', 'brief.json', { name: 'US large caps', venue: stocks });
    put('crypto-spot', 'brief.json', { name: 'Crypto spot', venue: { kind: 'position', assets: ['btc'], stake: 1000, cost_bps: 7.5 } });
    put('crypto-spot', 'record.json', { name: 'Crypto spot', brief: { venue: { kind: 'position', assets: ['btc'], stake: 1000, cost_bps: 7.5 } }, agents: {} });
    // Not arenas: a rehearsal directory, a name outside the pattern, a directory with neither file.
    put('dry', 'record.json', { name: 'Rehearsal' });
    put('Not_An_Arena', 'record.json', { name: 'No' });
    mkdirSync(join(root, 'empty'), { recursive: true });
    const { body } = await get('/api/arenas');
    assert.deepEqual(body.arenas.map((a: Json) => [a.id, a.status, a.experiment]), [
      ['up-or-down', 'running', 1687],
      ['crypto-spot', 'ready', null],
      ['us-large-caps', 'draft', null],
    ]);
    assert.deepEqual(body.arenas[2], {
      id: 'us-large-caps', name: 'US large caps', kind: 'position', source: 'yahoo', assets: ['aapl', 'msft'],
      replay: { from: '2026-11-23', to: '2026-11-28' }, status: 'draft', experiment: null,
    });
    assert.equal(body.arenas[1].source, 'binance');
    assert.equal((await get('/api/arena?id=dry')).status, 404);
    assert.equal((await get('/api/arena?id=empty')).status, 404);
    assert.equal((await get('/api/arena?id=..')).status, 404);
  });

  it('serves a draft with no record, and a position venue with what a brief leaves out filled in', async () => {
    const draft = (await get('/api/arena?id=us-large-caps')).body;
    assert.equal(draft.record, null);
    assert.deepEqual(draft.names, { control: 'Coin', agent_a: 'Flagbearer', agent_b: 'Turncoat' });
    assert.deepEqual(draft.venue, { kind: 'position', source: 'yahoo', leader: 'spy', stake: 10000, cost_bps: 1, replay: { from: '2026-11-23', to: '2026-11-28' } });
    const spot = (await get('/api/arena?id=crypto-spot')).body;
    assert.deepEqual(spot.venue, { kind: 'position', source: 'binance', leader: 'btc', stake: 1000, cost_bps: 7.5, replay: null });
  });

  it('keeps what a runner pushes apart, one set per arena', async () => {
    assert.equal((await push('/api/arena/state', { state: { open: 1 } }, 'wrong')).status, 401);
    assert.equal((await push('/api/arena/state?id=nowhere', { state: { open: 1 } })).status, 404);
    // The runner that is trading today names no arena.
    assert.equal((await push('/api/arena/state', { state: { open: 3 }, secret: { key: 'no' } })).status, 200);
    assert.equal((await push('/api/arena/state?id=crypto-spot', { state: { open: 5, recorded: { from: '2026-11-20', to: '2026-11-21' } } })).status, 200);
    const first = (await get('/api/arena')).body;
    assert.equal(first.state.open, 3);
    assert.equal(first.secret, undefined);
    assert.ok(first.heard_at);
    const spot = (await get('/api/arena?id=crypto-spot')).body;
    assert.equal(spot.state.open, 5);
    // A state that trades recorded sessions makes the arena a replay. Its last day is one it traded; the range ends the day after.
    assert.deepEqual(spot.venue.replay, { from: '2026-11-20', to: '2026-11-22' });
    assert.equal((await get('/api/arena?id=us-large-caps')).body.heard_at, null);
  });

  it('reads a pushed brief before the copy on disk, and a verdict decides the arena', async () => {
    await push('/api/arena/state', { brief: { name: 'Up or down', venue: polymarket, agents: { agent_a: { name: 'Standard' } }, risk: { max_loss: 300, over: 50 } }, verdict: { state: 'decided' } });
    const { body } = await get('/api/arena');
    assert.equal(body.names.agent_a, 'Standard');
    assert.equal(body.names.agent_b, 'Agent B');
    assert.deepEqual(body.limit, { max_loss: 300, over: 50 });
    assert.equal((await get('/api/arenas')).body.arenas[0].status, 'decided');
  });

  it('opens on the arena named for it, while a runner that names none still reports to the default one', async () => {
    const { server } = createApp({ ingestToken: 'secret', arenaDir: join(root, 'up-or-down'), primaryArena: 'us-large-caps' });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    const was = base;
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      assert.equal((await get('/api/arena')).body.id, 'us-large-caps');
      assert.deepEqual((await get('/api/arenas')).body.arenas.map((a: Json) => a.id), ['us-large-caps', 'crypto-spot', 'up-or-down']);
      assert.equal((await push('/api/arena/state', { state: { open: 7 } })).status, 200);
      assert.equal((await get('/api/arena?id=up-or-down')).body.state.open, 7);
      assert.equal((await get('/api/arena')).body.state, null);
    } finally {
      base = was;
      server.close();
    }
  });

  it('opens on the default arena when the one named for it does not exist', async () => {
    const { server } = createApp({ arenaDir: join(root, 'up-or-down'), primaryArena: 'us-sectors' });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    const was = base;
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      assert.equal((await get('/api/arena')).body.id, 'up-or-down');
      assert.equal((await get('/api/arenas')).body.arenas[0].id, 'up-or-down');
    } finally {
      base = was;
      server.close();
    }
  });
});
