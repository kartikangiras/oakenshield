/*
 * Stock prices: one minute bars for US shares and funds from Yahoo's public chart endpoint, and
 * the hours of the regular session. No key, no account. It is a demonstration feed: it serves
 * one minute bars for the last 30 days only and promises nothing. A desk that trades for real
 * points the position venue at its own feed.
 */
import { getJson } from './net.ts';
import type { Asset } from './playbook.ts';
import { LOOKBACK_MINUTES, WINDOW } from './signals.ts';
import type { Candle } from './signals.ts';

const HOST = process.env.ARENA_STOCKS_URL ?? 'https://query1.finance.yahoo.com';
const symbol = (asset: Asset) => asset.toUpperCase().replace('.', '-');

/** The regular session in New York: 9:30 to 16:00, Monday to Friday. */
const OPEN = 9 * 60 + 30, CLOSE = 16 * 60;
const clock = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function newYork(t: number): { weekday: string; minute: number } {
  const parts = Object.fromEntries(clock.formatToParts(new Date(t * 1000)).map(p => [p.type, p.value]));
  return { weekday: parts.weekday!, minute: Number(parts.hour) * 60 + Number(parts.minute) };
}

/**
 * Whether the five minutes from `start` can be traded: inside the regular session, and late
 * enough in it that the signals have their hour of prices. So a day's first market opens at
 * 10:35 and its last at 15:55. Holidays and early closes are not known here: on those the feed
 * has no prices and the market is skipped for that.
 */
export function sessionOf(start: number): boolean {
  const { weekday, minute } = newYork(start);
  if (weekday === 'Sat' || weekday === 'Sun') return false;
  return minute - OPEN >= Math.ceil((LOOKBACK_MINUTES + 1) / 5) * 5 && minute + WINDOW / 60 <= CLOSE;
}

/** The feed sends single precision numbers, so 346.53 arrives as 346.5299072265625. */
const cents = (x: number) => Math.round(x * 1e4) / 1e4;

interface Chart { chart?: { result?: { timestamp?: number[]; indicators?: { quote?: { open?: (number | null)[]; high?: (number | null)[]; low?: (number | null)[]; close?: (number | null)[]; volume?: (number | null)[] }[] } }[] | null; error?: { description?: string } | null } }

/** A minute nobody traded in keeps the last price. Longer holes stay holes, and a market that needs one of them is skipped. */
const FILL = 3;

/** The feed's rows as closed one minute candles: nulls and the stray row for "now" dropped, short gaps filled flat. */
export function tidy(rows: Candle[], from: number, to: number, now = Date.now() / 1000): Candle[] {
  const seen = new Map<number, Candle>();
  for (const c of rows) if (c.t % 60 === 0 && c.t >= from && c.t < to && c.t + 60 <= now && !seen.has(c.t)) seen.set(c.t, c);
  const sorted = [...seen.values()].sort((a, b) => a.t - b.t);
  const out: Candle[] = [];
  for (const c of sorted) {
    const last = out.at(-1);
    if (last && c.t - last.t > 60 && c.t - last.t <= 60 * (FILL + 1)) {
      for (let t = last.t + 60; t < c.t; t += 60) out.push({ t, o: last.c, h: last.c, l: last.c, c: last.c, v: 0 });
    }
    out.push(c);
  }
  return out;
}

async function chart(asset: Asset, from: number, to: number): Promise<Candle[]> {
  let body: Chart;
  try { body = await getJson<Chart>(`${HOST}/v8/finance/chart/${symbol(asset)}?interval=1m&period1=${from}&period2=${to}`, { tries: 3 }); }
  catch (e) { throw new Error(`no one minute prices for ${symbol(asset)} (${e instanceof Error ? e.message : String(e)}). The feed serves the last 30 days only.`); }
  const x = body.chart?.result?.[0];
  const q = x?.indicators?.quote?.[0];
  if (!x || !q) throw new Error(`no one minute prices for ${symbol(asset)}${body.chart?.error?.description ? `: ${body.chart.error.description}` : ''}`);
  const rows: Candle[] = [];
  (x.timestamp ?? []).forEach((t, i) => {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
    if (o == null || h == null || l == null || c == null) return;
    rows.push({ t, o: cents(o), h: cents(h), l: cents(l), c: cents(c), v: q.volume?.[i] ?? 0 });
  });
  return tidy(rows, from, to);
}

/** The last `limit` one minute candles of the session, oldest first, ending now. */
export const yahoo = (asset: Asset, limit: number): Promise<Candle[]> => {
  const now = Math.floor(Date.now() / 1000);
  return chart(asset, now - (limit + 4) * 60, now + 60);
};

const DAYS = 7 * 86400;
const kept = new Map<string, Promise<Candle[]>>();
/** Every one minute candle from `from` up to `to`, oldest first, asked for a week at a time. Kept for the life of the process. */
export function yahooHistory(asset: Asset, from: number, to: number): Promise<Candle[]> {
  const key = `${asset}|${from}|${to}`;
  let all = kept.get(key);
  if (!all) {
    all = (async () => {
      const out: Candle[] = [];
      for (let a = from; a < to; a += DAYS) out.push(...await chart(asset, a, Math.min(to, a + DAYS)));
      return out;
    })();
    kept.set(key, all);
    all.catch(() => kept.delete(key));
  }
  return all;
}
