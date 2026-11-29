/*
 * The trading desk: a visitor picks a market, and the arenas' sealed traders call it from public
 * one minute prices. Paper only. It reads two public price feeds and writes nothing: no Flagsmith
 * call, no order, no arena file. A desk market is not an experiment's market and its paper profit
 * is nobody's result; the experiments' results are the arenas' own files.
 */
import { getJson } from '../../../packages/arena/src/net.ts';
import { decide, parseTrader, SIGNALS } from '../../../packages/arena/src/playbook.ts';
import type { Side, SignalName, Signals, Trader } from '../../../packages/arena/src/playbook.ts';
import { byMinute, priceAt, signalsAt, WINDOW } from '../../../packages/arena/src/signals.ts';
import type { Candle } from '../../../packages/arena/src/signals.ts';
import { sessionOf, tidy } from '../../../packages/arena/src/stocks.ts';
import type { DeskMarket, DeskView, DeskWindow, Seat } from './api-types.ts';
import type { Operator } from './operator.ts';

/** The two markets a visitor picks from, and the arena whose sealed traders call each one. */
const MARKETS: Record<DeskMarket, { arena: string; assets: string[]; leader: string; stake: number; fee: number }> = {
  // The stock arena's own terms: 10,000 paper dollars, one hundredth of a percent a side.
  stocks: { arena: 'us-large-caps', assets: ['aapl', 'msft', 'nvda', 'amzn', 'googl', 'meta', 'tsla', 'jpm'], leader: 'spy', stake: 10_000, fee: 2 },
  // A spot position in place of the crypto arena's Polymarket contract, at two hundredths of a percent a side.
  crypto: { arena: 'up-or-down', assets: ['btc', 'eth', 'sol', 'xrp', 'doge'], leader: 'btc', stake: 10_000, fee: 4 },
};
export const deskMarkets = () => Object.fromEntries(Object.entries(MARKETS).map(([k, m]) => [k, m.assets])) as Record<DeskMarket, string[]>;

/** Minutes of prices before the first market shown: the signals look back an hour. */
const LOOKBACK = 65;
/** The crypto desk shows the last three hours of markets. */
const CRYPTO_HOURS = 3;
/** A feed is asked again at most this often for one market; everyone in between gets the same answer. */
const FRESH_MS = 20_000;

const YAHOO = process.env.ARENA_STOCKS_URL ?? 'https://query1.finance.yahoo.com';
const BINANCE = (process.env.ARENA_SPOT_URLS ?? 'https://data-api.binance.vision,https://api.binance.com').split(',');
const COINBASE = 'https://api.exchange.coinbase.com';

interface Chart { chart?: { result?: { timestamp?: number[]; indicators?: { quote?: { open?: (number | null)[]; high?: (number | null)[]; low?: (number | null)[]; close?: (number | null)[]; volume?: (number | null)[] }[] } }[] | null } }
const cents = (x: number) => Math.round(x * 1e4) / 1e4;

/** Yahoo's one minute prices for the last five days, which always holds the latest regular session. */
async function yahooDays(asset: string, now: number): Promise<Candle[]> {
  const from = now - 5 * 86_400;
  const body = await getJson<Chart>(`${YAHOO}/v8/finance/chart/${asset.toUpperCase()}?interval=1m&period1=${from}&period2=${now}`, { tries: 3 });
  const x = body.chart?.result?.[0];
  const q = x?.indicators?.quote?.[0];
  if (!x || !q) throw new Error(`no one minute prices for ${asset.toUpperCase()}`);
  const rows: Candle[] = [];
  (x.timestamp ?? []).forEach((t, i) => {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
    if (o == null || h == null || l == null || c == null) return;
    rows.push({ t, o: cents(o), h: cents(h), l: cents(l), c: cents(c), v: q.volume?.[i] ?? 0 });
  });
  return tidy(rows, from, now + 60, now);
}

/** The last `limit` closed one minute candles of a crypto asset: Binance first, Coinbase when Binance does not answer. */
async function spot(asset: string, limit: number, now: number): Promise<{ candles: Candle[]; feed: string }> {
  const closed = (rows: Candle[]) => rows.filter(c => c.t + 60 <= now).sort((a, b) => a.t - b.t);
  for (const host of BINANCE) {
    try {
      const rows = await getJson<[number, string, string, string, string, string][]>(`${host}/api/v3/klines?symbol=${asset.toUpperCase()}USDT&interval=1m&limit=${limit}`, { tries: 2 });
      return { candles: closed(rows.map(r => ({ t: r[0] / 1000, o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] }))), feed: 'Binance spot, one minute prices' };
    } catch { /* the next host */ }
  }
  // Coinbase sends at most 300 rows, newest first: [time, low, high, open, close, volume].
  const rows = await getJson<[number, number, number, number, number, number][]>(`${COINBASE}/products/${asset.toUpperCase()}-USD/candles?granularity=60`, { tries: 2 });
  return { candles: closed(rows.map(r => ({ t: r[0], o: r[3], h: r[2], l: r[1], c: r[4], v: r[5] }))).slice(-limit), feed: 'Coinbase spot, one minute prices' };
}

const newYorkDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const dayOf = (t: number) => newYorkDay.format(new Date(t * 1000));

/** The traders an arena sealed: its two playbooks and its coin, as its record holds them. */
export type SealedTraders = (arena: string) => { traders: Partial<Record<Seat, Trader>>; names: Record<Seat, string> } | null;

/** The record's finalists and coin as traders. Null when the arena has no record. */
export function tradersOf(record: unknown): Partial<Record<Seat, Trader>> | null {
  const r = record as { finalists?: Record<string, { playbook?: unknown } | undefined>; coin?: { trader?: unknown }; brief?: { venue?: { assets?: string[] } } } | null;
  if (!r?.finalists) return null;
  const out: Partial<Record<Seat, Trader>> = {};
  // The record's traders were refereed when they were written, so here every signal and the venue's assets pass.
  const lang = { assets: r.brief?.venue?.assets ?? [], signals: Object.keys(SIGNALS) as SignalName[] };
  for (const k of ['agent_a', 'agent_b'] as const) {
    const t = parseTrader(r.finalists[k]?.playbook, lang);
    if (t) out[k] = t;
  }
  const coin = parseTrader(r.coin?.trader, lang);
  if (coin) out.control = coin;
  return out;
}

/** A market's name on its arena's venue, which is what the coin flips on, so the desk's coin flips as the arena's did. */
const marketName = (market: DeskMarket, asset: string, start: number) => (market === 'stocks' ? `${asset}-5m-${start}` : `${asset}-updown-5m-${start}`);

/** Every five minute market in the span whose signals can be computed, with each trader's call and, once it has closed, its exit. */
export function windowsOf(market: DeskMarket, asset: string, own: Candle[], leader: Candle[], starts: number[], traders: Partial<Record<Seat, Trader>>, now: number): DeskWindow[] {
  const m = byMinute(own), b = byMinute(leader);
  const out: DeskWindow[] = [];
  for (const start of starts) {
    const open = priceAt(m, start);
    const signals = signalsAt(m, b, start, market === 'stocks' ? 'lead' : 'btc') as Signals | null;
    if (!open || !signals) continue;
    const end = start + WINDOW;
    const close = end <= now ? priceAt(m, end) ?? null : null;
    // A closed market without its last minute is left out rather than settled on a guess.
    if (end <= now && close === null) continue;
    const calls: DeskWindow['calls'] = {};
    for (const [seat, trader] of Object.entries(traders) as [Seat, Trader][]) {
      const call = decide(trader, signals, asset, marketName(market, asset, start));
      calls[seat] = { side: call.side as Side, rule: call.rule };
    }
    out.push({ start, end, open, close, signals, calls });
  }
  return out;
}

export class Desk {
  private kept = new Map<string, { at: number; view: Promise<DeskView> }>();
  private sealed: SealedTraders;
  private operator: Operator | null;
  constructor(sealed: SealedTraders, operator: Operator | null = null) { this.sealed = sealed; this.operator = operator; }

  /** The market a visitor asked for. Throws on a market or asset the desk does not offer. */
  view(market: string, asset: string): Promise<DeskView> {
    const m = MARKETS[market as DeskMarket];
    if (!m || !m.assets.includes(asset)) throw new RangeError('No such market on the desk');
    const key = `${market}:${asset}`;
    const hit = this.kept.get(key);
    if (hit && Date.now() - hit.at < FRESH_MS) return hit.view;
    const view = this.build(market as DeskMarket, asset);
    this.kept.set(key, { at: Date.now(), view });
    view.catch(() => this.kept.delete(key));
    return view;
  }

  private async build(market: DeskMarket, asset: string): Promise<DeskView> {
    const terms = MARKETS[market];
    const sealed = this.sealed(terms.arena);
    if (!sealed) throw new Error(`The ${terms.arena} arena has no sealed traders on this server`);
    const now = Math.floor(Date.now() / 1000);
    let own: Candle[], leader: Candle[], feed: string, session: string | null = null, starts: number[] = [];
    if (market === 'stocks') {
      [own, leader] = await Promise.all([yahooDays(asset, now), yahooDays(terms.leader, now)]);
      if (!own.length) throw new Error(`no recent session for ${asset.toUpperCase()}`);
      // The latest session the feed has: today's while New York trades, the last one before it otherwise.
      session = dayOf(own.at(-1)!.t);
      own = own.filter(c => dayOf(c.t) === session);
      leader = leader.filter(c => dayOf(c.t) === session);
      const first = Math.ceil(own[0]!.t / WINDOW) * WINDOW;
      for (let s = first; s <= own.at(-1)!.t + 60 && s <= now; s += WINDOW) if (sessionOf(s)) starts.push(s);
      feed = 'Yahoo, one minute prices of the regular session';
    } else {
      const limit = CRYPTO_HOURS * 60 + LOOKBACK;
      const [a, b] = await Promise.all([spot(asset, limit, now), asset === terms.leader ? null : spot(terms.leader, limit, now)]);
      own = a.candles;
      leader = b?.candles ?? own;
      feed = a.feed;
      if (!own.length) throw new Error(`no recent prices for ${asset.toUpperCase()}`);
      const first = Math.ceil((own[0]!.t + LOOKBACK * 60) / WINDOW) * WINDOW;
      for (let s = first; s <= now; s += WINDOW) starts.push(s);
    }
    const windows = windowsOf(market, asset, own, leader, starts, sealed.traders, now);
    // Flagsmith deals each market to one seat, the market's name its identity, as in the arenas.
    const flags = (await this.operator?.flags()) ?? null;
    if (flags?.dealer && this.operator) {
      const seats = await this.operator.dealAll(windows.map(w => marketName(market, asset, w.start)));
      windows.forEach((w, i) => { if (seats[i]) w.dealt = seats[i]!; });
    }
    const last = own.at(-1)?.t ?? 0;
    // Live while the latest closed minute is a few minutes old and, for stocks, New York is in its session.
    const live = now - (last + 60) < 5 * 60 && (market === 'crypto' || sessionOf(Math.floor(now / WINDOW) * WINDOW));
    const shownFrom = windows[0] ? windows[0].start - 30 * 60 : last;
    return {
      market, asset, leader: terms.leader, arena: terms.arena, feed, live, session,
      stake: terms.stake, fee: terms.fee,
      names: sealed.names,
      traders: sealed.traders,
      candles: own.filter(c => c.t >= shownFrom),
      windows,
      flags,
      at: new Date(now * 1000).toISOString(),
    };
  }
}
