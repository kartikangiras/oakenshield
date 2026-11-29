import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { tradersOf, windowsOf } from '../src/desk.ts';
import type { Candle } from '../../../packages/arena/src/signals.ts';

const record = (id: string) => JSON.parse(readFileSync(new URL(`../../../arenas/${id}/record.json`, import.meta.url), 'utf8'));

/** A steady climb of one minute candles from `from`, `n` of them: every five minute market on it resolves up. */
const climb = (from: number, n: number, base = 100): Candle[] =>
  Array.from({ length: n }, (_, i) => ({ t: from + i * 60, o: base + i * 0.01, h: base + i * 0.01 + 0.02, l: base + i * 0.01 - 0.01, c: base + (i + 1) * 0.01, v: 1000 }));

describe('trading desk', () => {
  it('seats the two sealed playbooks and the coin of each arena', () => {
    for (const id of ['us-large-caps', 'up-or-down']) {
      const t = tradersOf(record(id));
      assert.equal(t?.agent_a?.kind, 'playbook', id);
      assert.equal(t?.agent_b?.kind, 'playbook', id);
      assert.equal(t?.control?.kind, 'coin', id);
    }
    assert.equal(tradersOf(null), null);
  });

  it('calls every market whose signals have their hour, settles the closed ones and leaves the open one open', () => {
    const traders = tradersOf(record('up-or-down'))!;
    const from = 1_795_900_000 - (1_795_900_000 % 300);
    const candles = climb(from, 120);
    const now = from + 120 * 60;
    const starts: number[] = [];
    for (let s = from + 65 * 60 - ((from + 65 * 60) % 300) + 300; s <= now; s += 300) starts.push(s);
    const windows = windowsOf('crypto', 'btc', candles, candles, starts, traders, now);
    assert.ok(windows.length >= 9);
    for (const w of windows.slice(0, -1)) {
      assert.ok(w.close !== null && w.close > w.open, 'a closed market on a climb settles up');
      assert.deepEqual(Object.keys(w.calls).sort(), ['agent_a', 'agent_b', 'control']);
    }
    assert.equal(windows.at(-1)!.close, null, 'the market that opened at the last minute is still open');
    // The coin flips on the market's name in its arena, so the desk's coin is the arena's coin.
    const again = windowsOf('crypto', 'btc', candles, candles, starts, traders, now);
    assert.deepEqual(again.map(w => w.calls.control), windows.map(w => w.calls.control));
  });

  it('skips a market whose last minute is missing instead of settling it on a guess', () => {
    const traders = tradersOf(record('us-large-caps'))!;
    const from = 1_795_900_000 - (1_795_900_000 % 300);
    const candles = climb(from, 100).filter(c => c.t !== from + 94 * 60);
    const start = from + 90 * 60;
    const windows = windowsOf('stocks', 'aapl', candles, candles, [start - 300, start], traders, from + 100 * 60);
    assert.deepEqual(windows.map(w => w.start), [start - 300]);
  });
});
