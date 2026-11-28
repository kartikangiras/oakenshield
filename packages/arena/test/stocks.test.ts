import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Candle } from '../src/signals.ts';
import { sessionOf, tidy } from '../src/stocks.ts';

const at = (y: number, m: number, d: number, h: number, min: number) => Date.UTC(y, m - 1, d, h, min, 0) / 1000;
const minute = (t: number, c = 100): Candle => ({ t, o: c, h: c, l: c, c, v: 5 });

test('a day\'s first market opens at 10:35 in New York and its last at 15:55', () => {
  // 20 November 2026 is a Friday; New York is five hours behind UTC in winter.
  assert.equal(sessionOf(at(2026, 11, 20, 15, 30)), false, '10:30: the signals have no hour of prices yet');
  assert.equal(sessionOf(at(2026, 11, 20, 15, 35)), true, '10:35');
  assert.equal(sessionOf(at(2026, 11, 20, 20, 55)), true, '15:55');
  assert.equal(sessionOf(at(2026, 11, 20, 21, 0)), false, '16:00: the session is over');
  assert.equal(sessionOf(at(2026, 11, 21, 16, 0)), false, 'Saturday');
  assert.equal(sessionOf(at(2026, 11, 22, 16, 0)), false, 'Sunday');
});

test('the session follows New York\'s clock through the summer', () => {
  // 15 July 2026 is a Wednesday; New York is four hours behind UTC in summer.
  assert.equal(sessionOf(at(2026, 7, 15, 14, 35)), true, '10:35');
  assert.equal(sessionOf(at(2026, 7, 15, 14, 30)), false);
  assert.equal(sessionOf(at(2026, 7, 15, 19, 55)), true, '15:55');
  assert.equal(sessionOf(at(2026, 7, 15, 20, 55)), false, '16:55');
});

test('a short hole in the feed is filled flat and a long one stays a hole', () => {
  const t = at(2026, 11, 20, 16, 0);
  const rows = [minute(t, 100), minute(t + 180, 101), minute(t + 600, 102)];
  const out = tidy(rows, t, t + 3600, t + 7200);
  assert.deepEqual(out.map(c => (c.t - t) / 60), [0, 1, 2, 3, 10]);
  assert.deepEqual(out.slice(1, 3).map(c => [c.c, c.v]), [[100, 0], [100, 0]], 'nobody traded, so the last price stands');
});

test('the feed\'s stray rows are dropped: the minute still open, one off the minute, one twice', () => {
  const t = at(2026, 11, 20, 16, 0);
  const rows = [minute(t), minute(t), minute(t + 60), minute(t + 97), minute(t + 120)];
  const out = tidy(rows, t, t + 3600, t + 150);
  assert.deepEqual(out.map(c => c.t - t), [0, 60], 'the minute from 120 has not closed at 150');
  assert.deepEqual(tidy(rows, t + 60, t + 120, t + 7200).map(c => c.t - t), [60], 'only the period asked for');
});
