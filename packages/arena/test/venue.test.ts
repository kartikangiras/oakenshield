import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Candle } from '../src/signals.ts';
import { closeAt, driverOf, position } from '../src/venue.ts';

const T0 = Date.UTC(2026, 10, 20, 12, 0, 0) / 1000;
const minute = (t: number, c: number): Candle => ({ t, o: c, h: c, l: c, c, v: 10 });

test('a long position gains what the price gained and a short one what it lost, less the cost both ways', () => {
  const open = { price: 200, shares: 50, cost: 10_000, fee: 2 };
  assert.deepEqual(closeAt({ ...open, side: 'up' }, 201), { winner: 'up', payout: 10_050, profit: 48, exit: 201 });
  assert.deepEqual(closeAt({ ...open, side: 'down' }, 201), { winner: 'up', payout: 9_950, profit: -52, exit: 201 });
  assert.deepEqual(closeAt({ ...open, side: 'down' }, 199), { winner: 'down', payout: 10_050, profit: 48, exit: 199 });
});

test('a price that did not move counts as up, and both sides pay the cost', () => {
  const open = { price: 200, shares: 50, cost: 10_000, fee: 2 };
  assert.equal(closeAt({ ...open, side: 'up' }, 200).winner, 'up');
  assert.equal(closeAt({ ...open, side: 'up' }, 200).profit, -2);
  assert.equal(closeAt({ ...open, side: 'down' }, 200).profit, -2);
});

test('a position is filled at the close of the minute before the window and settled at the close of its last minute', async () => {
  const v = position({ kind: 'position', source: 'binance', assets: ['eth'], stake: 1000, cost_bps: 2 });
  const own = [minute(T0 - 60, 250), minute(T0, 251), minute(T0 + 240, 252.5)];
  const listing = await v.find('eth', T0);
  assert.deepEqual(listing, { slug: `eth-5m-${T0}`, asset: 'eth', start: T0, end: T0 + 300, condition: 'binance:eth' });
  const fills = await v.quote(listing!, own);
  assert.ok(typeof fills !== 'string');
  assert.deepEqual(fills.up, { shares: 4, cost: 1000, fee: 0.4, price: 250, top: 250 });
  assert.deepEqual(fills.down, fills.up, 'either side costs the same');

  const trade = { t: 'open' as const, at: '', slug: listing!.slug, asset: 'eth', start: T0, end: T0 + 300, condition: listing!.condition, arm: 'control', phase: 'dry' as const, side: 'down' as const, rule: 0, signals: {} as never, ...fills.down };
  assert.deepEqual(await v.settle(trade, own), { winner: 'up', payout: 990, profit: -10.4, exit: 252.5 });
  assert.equal(await v.settle(trade, own.slice(0, 2)), null, 'no price for the end yet');
  assert.equal(await v.quote(listing!, own.slice(1)), 'no price at the open');
});

test('the leader names the two leader signals, and a brief without a kind is Polymarket', () => {
  const crypto = position({ kind: 'position', assets: ['eth'], stake: 1000 });
  assert.equal(crypto.leader, 'btc');
  assert.ok(crypto.language.signals.includes('btc_ret_5m'));
  const stocks = position({ kind: 'position', source: 'yahoo', assets: ['aapl', 'msft'], stake: 10_000 });
  assert.equal(stocks.leader, 'spy');
  assert.ok(stocks.language.signals.includes('lead_ret_15m') && !stocks.language.signals.includes('btc_ret_15m'));
  assert.deepEqual(stocks.language.assets, ['aapl', 'msft']);
  // The decision waits for the minute before the window to close.
  assert.ok(stocks.lead < 0 && crypto.lead < 0);

  const poly = driverOf({ assets: ['btc'], stake: 10 });
  assert.equal(poly.kind, 'polymarket');
  assert.equal(poly.slug('btc', T0), `btc-updown-5m-${T0}`);
  assert.ok(poly.lead > 0);
});

test('a stock venue has no market outside the regular session', async () => {
  const v = position({ kind: 'position', source: 'yahoo', assets: ['aapl'], stake: 10_000 });
  const friday = Date.UTC(2026, 10, 20, 16, 0, 0) / 1000; // 11:00 in New York
  assert.equal(v.trades(friday), true);
  assert.equal(v.trades(friday + 86_400), false, 'Saturday');
  assert.equal(await v.find('aapl', friday + 86_400), null);
  assert.equal((await v.find('aapl', friday))!.condition, 'yahoo:aapl');
});
