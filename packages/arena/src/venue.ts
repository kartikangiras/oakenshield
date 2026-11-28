/*
 * A venue: where the arena's markets come from, what a paper trade costs there and how it is
 * settled. The agents, the runner and the replay only talk to this interface, so a desk adds its
 * own venue as one driver: its prices, its fills, its settlement. The experiment around it (the
 * flag, the split, the rule, the limits, the approvals) stays the same.
 *
 * Two kinds ship. `polymarket` is a binary contract: a share pays one dollar when its side wins,
 * filled from the real order book and settled by Polymarket's own resolution. `position` is a
 * directional paper position held for the five minutes: bought or sold short at the last one
 * minute close before the window, closed at the close five minutes later, less a cost a side.
 */
import { asks, findMarket, resolution, slugOf } from './market.ts';
import type { Market } from './market.ts';
import type { OpenLine } from './ledger.ts';
import { fill, settle } from './paper.ts';
import type { Fill } from './paper.ts';
import { ASSETS, signalNames } from './playbook.ts';
import type { Asset, Language, Side } from './playbook.ts';
import { WINDOW, byMinute, priceAt } from './signals.ts';
import type { Candle } from './signals.ts';
import { candles as binance, history as binanceHistory } from './spot.ts';
import { sessionOf, yahoo, yahooHistory } from './stocks.ts';

export type VenueKind = 'polymarket' | 'position';
export type Source = 'binance' | 'yahoo';

/** The venue the way a brief states it. Left out, `kind` is polymarket. */
export interface Venue {
  kind?: VenueKind;
  assets: Asset[];
  /** Paper dollars spent on every market. */
  stake: number;
  /** Polymarket: a market is skipped when either side would cost more than this per share, as it is no longer an even bet. */
  max_price?: number;
  /** Position: where the one minute prices come from. */
  source?: Source;
  /** Position: the asset whose moves the two leader signals follow. It need not be traded. */
  leader?: Asset;
  /** Position: what a trade costs a side, in hundredths of a percent of the stake. It is charged on the way in and on the way out. */
  cost_bps?: number;
  /** A replay trades these recorded sessions and no live market: ISO dates, `to` exclusive. */
  replay?: { from: string; to: string };
}

/** One market: an asset and its five minutes. */
export interface Listing {
  /** The market's name, and the identity the experiment buckets. */
  slug: string;
  asset: Asset;
  start: number;
  end: number;
  /** What settles it: Polymarket's condition id, or the symbol the venue prices. */
  condition: string;
}
export interface Outcome { winner: Side; payout: number; profit: number; exit?: number }

export interface VenueDriver {
  kind: VenueKind;
  /** Where its prices come from, for the record. */
  source: 'polymarket' | Source;
  leader: Asset;
  /** How the leader's two signals are named: btc_ when it is bitcoin, lead_ otherwise. */
  named: 'btc' | 'lead';
  /** The assets and signals a playbook may name here. */
  language: Language;
  /**
   * Seconds before a market opens that its trade is decided. Negative when the venue fills at the
   * price the window opens at, which is only known once the minute before it has closed.
   */
  lead: number;
  /** A quote taken later than this after the open is not an opening trade any more. */
  late: number;
  /** Seconds after the window ends before the venue can settle it, and how long to keep asking. */
  settleAfter: number;
  giveUp: number;
  /** Why a trade is voided when the venue never settled it. */
  unsettled: string;
  slug(asset: Asset, start: number): string;
  /** False when the venue has no market for the window that opens at `start`: an exchange outside its session. */
  trades(start: number): boolean;
  /** The last `limit` one minute candles, oldest first, ending now. */
  candles(asset: Asset, limit: number): Promise<Candle[]>;
  /** Every one minute candle from `from` up to `to`, oldest first. */
  history(asset: Asset, from: number, to: number): Promise<Candle[]>;
  /** The market on `asset` for the five minutes from `start`. Null when the venue lists none. */
  find(asset: Asset, start: number): Promise<Listing | null>;
  /** What the stake buys on either side right now. A string is the reason the market is skipped. */
  quote(listing: Listing, own: Candle[]): Promise<Record<Side, Fill> | string>;
  /** How an open trade ended. Null until the venue knows. */
  settle(trade: OpenLine, own?: Candle[]): Promise<Outcome | null>;
}

const round = (x: number, d = 4) => Math.round(x * 10 ** d) / 10 ** d;

export function polymarket(v: Venue): VenueDriver {
  const max = v.max_price ?? 0.65;
  return {
    kind: 'polymarket', source: 'polymarket', leader: 'btc', named: 'btc',
    language: { assets: ASSETS, signals: signalNames('btc') },
    // The newest minute a playbook reads closes a minute before the open; ten seconds later the
    // order books are still deep and close to even. Nearer to the open they thin out and lean.
    lead: 50, late: 40,
    // Polymarket resolves about 20 seconds after the window ends.
    settleAfter: 15, giveUp: 6 * 3600,
    unsettled: 'Polymarket had not resolved the market after six hours',
    slug: slugOf,
    trades: () => true,
    candles: (asset, limit) => binance(asset, limit),
    history: (asset, from, to) => binanceHistory(asset, Math.ceil((to - from) / 3600), to),
    find: findMarket,
    async quote(listing) {
      const m = listing as Market;
      let book;
      try { book = await Promise.all([asks(m.tokens.up), asks(m.tokens.down)]); } catch { return 'no order book'; }
      const up = fill(book[0], v.stake, m.fee, m.minShares), down = fill(book[1], v.stake, m.fee, m.minShares);
      if (!up || !down) return 'book too thin for the stake';
      if (up.price > max || down.price > max) return `not an even bet: up ${up.price}, down ${down.price}`;
      return { up, down };
    },
    async settle(t) {
      const winner = await resolution(t.condition);
      return winner ? { winner, ...settle(t, winner === t.side) } : null;
    },
  };
}

/** What a position is worth when it is closed at `exit`: a long gains what the price gained, a short what it lost. */
export function closeAt(t: Pick<OpenLine, 'side' | 'price' | 'shares' | 'cost' | 'fee'>, exit: number): Outcome {
  // A tie counts as up, the same way the past markets the agents studied were counted.
  const winner: Side = exit >= t.price ? 'up' : 'down';
  const payout = t.side === 'up' ? t.shares * exit : 2 * t.cost - t.shares * exit;
  return { winner, payout: round(payout), profit: round(payout - t.cost - t.fee), exit };
}

export function position(v: Venue): VenueDriver {
  const source = v.source ?? 'binance';
  const stocks = source === 'yahoo';
  const leader = v.leader ?? (stocks ? 'spy' : 'btc');
  const named = leader === 'btc' ? 'btc' : 'lead';
  const cost = (v.cost_bps ?? 0) / 1e4;
  const slug = (asset: Asset, start: number) => `${asset}-5m-${start}`;
  const candles = (asset: Asset, limit: number) => (stocks ? yahoo(asset, limit) : binance(asset, limit));
  const trades = (start: number) => !stocks || sessionOf(start);
  return {
    kind: 'position', source, leader, named,
    language: { assets: v.assets, signals: signalNames(leader) },
    // The fill is the close of the minute that ends as the window opens. A stock feed needs a few seconds more to show it.
    lead: stocks ? -20 : -4, late: 50,
    settleAfter: stocks ? 20 : 4, giveUp: 1800,
    unsettled: 'the venue had no price for the end of the window after half an hour',
    slug,
    trades,
    candles,
    history: (asset, from, to) => (stocks ? yahooHistory(asset, from, to) : binanceHistory(asset, Math.ceil((to - from) / 3600), to)),
    async find(asset, start) {
      if (!trades(start)) return null;
      return { slug: slug(asset, start), asset, start, end: start + WINDOW, condition: `${source}:${asset}` };
    },
    async quote(listing, own) {
      const price = priceAt(byMinute(own), listing.start);
      if (!price) return 'no price at the open';
      const f: Fill = { shares: round(v.stake / price, 8), cost: v.stake, fee: round(v.stake * cost * 2), price, top: price };
      return { up: f, down: f };
    },
    async settle(t, own) {
      const exit = priceAt(byMinute(own ?? await candles(t.asset, 12)), t.end);
      return exit ? closeAt(t, exit) : null;
    },
  };
}

/** The driver a brief's venue asks for. */
export const driverOf = (v: Venue): VenueDriver => (v.kind === 'position' ? position(v) : polymarket(v));
