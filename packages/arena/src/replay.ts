/*
 * The replay: the same experiment on recorded sessions. An exchange is open six and a half hours
 * a day, five days a week; a desk that wants an answer on a Saturday, or wants a new playbook
 * judged on last week before it sees a live market, trades the recording. Every recorded market
 * goes through exactly what a live one does: the desk says which version trades it, the version
 * makes its call from the prices up to that minute, the position opens at the recorded price and
 * closes at the recorded price five minutes later, and Flagsmith hears every outcome.
 *
 * What makes it an experiment and not a backtest: the sessions are newer than anything the agents
 * were shown, Flagsmith assigns every market, the rule is fixed before the first one, and the
 * result is read once. What it is not: live. The trade log carries the recorded times and the
 * state says so.
 *
 * Only a venue that settles on recorded prices can be replayed. Polymarket's order books are not
 * recorded, so its markets are traded live or not at all.
 */
import { join } from 'node:path';
import type { Desk } from './desk.ts';
import { Ledger, summarize, writeAtomic } from './ledger.ts';
import type { ArenaState, Phase, Trade } from './ledger.ts';
import { decide, parseTrader } from './playbook.ts';
import type { Asset } from './playbook.ts';
import type { EventNames, Risk } from './runner.ts';
import { LOOKBACK_MINUTES, WINDOW, byMinute, priceAt, signalsAt } from './signals.ts';
import type { Candle } from './signals.ts';
import { closeAt, driverOf } from './venue.ts';
import type { Venue, VenueDriver } from './venue.ts';

export interface ReplayOptions {
  dir: string;
  desk: Desk;
  venue: Venue;
  driver?: VenueDriver;
  /** The recorded period, in seconds: markets that open from `from` and close by `to`. */
  from: number;
  to: number;
  /** The arms the way the plan lists them, control first. */
  order: string[];
  events: EventNames;
  /** True for a rehearsal without Flagsmith. */
  dry?: boolean;
  /** The sample every version needs. The replay stops there, so the experiment ends at the size fixed in advance. */
  target?: number;
  /** The same circuit breaker the runner has: once the limit is reached nothing more is traded until a person restarts. */
  risk?: Risk;
  restarted?: (haltedAt: string) => string | null;
  /** Milliseconds between a window's exposures and its outcomes. Flagsmith counts an outcome only after the market's exposure. */
  gap?: number;
  say?: (line: string) => void;
  publish?: (state: ArenaState) => Promise<void>;
  signal?: AbortSignal;
}

export interface ReplayEnd {
  /** 'complete': every version has its sample. 'short': the recording ended first. 'halted': the loss limit. 'off': the flag is off or the experiment is not running. */
  ended: 'complete' | 'short' | 'halted' | 'off' | 'stopped';
  markets: number;
  /** Settled markets of the experiment Flagsmith has not confirmed. */
  unconfirmed: number;
}

const iso = (t: number) => new Date(t * 1000).toISOString();
const day = (t: number) => iso(t).slice(0, 10);
const stamp = (t: number) => iso(t).slice(5, 16).replace('T', ' ');
const sleep = (ms: number) => new Promise<void>(done => setTimeout(done, ms));

export async function replay(o: ReplayOptions): Promise<ReplayEnd> {
  const say = o.say ?? (() => {});
  const venue = o.driver ?? driverOf(o.venue);
  if (venue.kind !== 'position') throw new Error('Only a venue that settles on recorded prices can be replayed. Polymarket\'s markets are traded live: run');
  const ledger = new Ledger(o.dir);
  const stopped = () => o.signal?.aborted === true;
  let note = '';

  /** The first and the last recorded day a market was traded on; before the first trade, the days asked for. */
  const recorded = () => {
    const starts = [...ledger.trades.values()].map(t => t.start);
    return starts.length ? { from: day(Math.min(...starts)), to: day(Math.max(...starts)) } : { from: day(o.from), to: day(o.to - 1) };
  };
  const publish = async () => {
    const state: ArenaState = {
      ...summarize(ledger.trades.values(), o.order, ledger.skipped),
      ...(o.risk ? { risk: { max_loss: o.risk.max_loss, over: o.risk.over, lost: ledger.lost(o.risk.over), ...(ledger.halted ? { halted_at: ledger.halted.at } : {}) } } : {}),
      recorded: recorded(),
      ...(note ? { note } : {}),
    };
    writeAtomic(join(o.dir, 'state.json'), state);
    await o.publish?.(state).catch(() => {});
  };

  // A halt from an earlier run stands until a person has restarted the arena.
  if (ledger.halted) {
    const h = ledger.halted;
    const by = o.restarted?.(h.at);
    if (!by) {
      note = `The loss limit stopped every version: ${h.lost.toFixed(2)} paper dollars lost within ${h.over} settled markets, and the limit is ${h.max_loss}. Nothing more is traded until a person restarts the arena.`;
      say(`${note} In your own terminal: npm run arena -- resume`);
      await publish();
      return { ended: 'halted', markets: ledger.trades.size, unconfirmed: ledger.unreported().length };
    }
    // Losses are counted from the last recorded market that settled, not from the wall clock: the log runs on recorded time.
    const last = [...ledger.trades.values()].reduce((m, t) => (t.settle && t.settle.at > m ? t.settle.at : m), '');
    ledger.add({ t: 'resume', at: last || new Date().toISOString(), halted_at: h.at, by });
    say(`Restarted by ${by}. Every version trades again and losses are counted from here.`);
  }
  if (o.risk && !(ledger.limit?.max_loss === o.risk.max_loss && ledger.limit.over === o.risk.over)) {
    ledger.add({ t: 'limit', at: new Date().toISOString(), max_loss: o.risk.max_loss, over: o.risk.over });
  }

  const assets = [...new Set<Asset>([...o.venue.assets, venue.leader])];
  say(`Reading the recorded one minute prices of ${assets.length} symbols, ${day(o.from)} to ${day(o.to - 1)}.`);
  const prices = new Map<Asset, Map<number, Candle>>();
  const rows = new Map<Asset, Candle[]>();
  for (const a of assets) {
    const all = await venue.history(a, o.from - (LOOKBACK_MINUTES + 8) * 60, o.to);
    rows.set(a, all);
    prices.set(a, byMinute(all));
  }
  const leader = prices.get(venue.leader)!;

  const have = (arm: string) => [...ledger.trades.values()].filter(t => t.arm === arm && t.phase !== 'after').length;
  const full = () => o.target !== undefined && o.order.every(arm => have(arm) >= o.target!);
  const done = new Set(ledger.lines.flatMap(l => (l.t === 'skip' ? [l.slug] : [])));
  const owed = (t: Trade): [string, number?][] => [
    [o.events.placed],
    ...(t.settle?.won ? [[o.events.won] as [string]] : []),
    ...(t.settle && o.events.profit ? [[o.events.profit, t.settle.profit] as [string, number]] : []),
  ];
  /** Notes the settled trades whose events Flagsmith has taken, exposure included. */
  const confirm = () => {
    const taken = ledger.unreported().filter(t => o.desk.exposed(t.slug) && owed(t).every(([name]) => o.desk.acked(name, t.slug)));
    if (taken.length) ledger.add({ t: 'reported', at: new Date().toISOString(), slugs: taken.map(t => t.slug) });
  };

  let ended: ReplayEnd['ended'] = 'short';
  let said = '';
  for (let start = Math.ceil(o.from / WINDOW) * WINDOW; start + WINDOW <= o.to; start += WINDOW) {
    if (stopped()) { ended = 'stopped'; break; }
    if (full()) { ended = 'complete'; break; }
    if (!venue.trades(start)) continue;
    const end = start + WINDOW;
    // A day the exchange was closed has no prices at all: it is passed over, not counted as skipped markets.
    if (!o.venue.assets.some(a => priceAt(prices.get(a)!, start))) continue;
    if (day(start) !== said) { said = day(start); say(`${said}`); }

    const opened: Trade[] = [];
    let off = false;
    await Promise.all(o.venue.assets.map(async asset => {
      const slug = venue.slug(asset, start);
      if (ledger.trades.has(slug) || done.has(slug)) return;
      const skip = (why: string) => { ledger.add({ t: 'skip', at: iso(start), slug, why }); };
      const own = prices.get(asset)!;
      const signals = signalsAt(own, leader, start, venue.named);
      if (!signals) return skip('no prices');
      const exit = priceAt(own, end);
      // Known before any version is asked, so no version is charged with a market that cannot settle.
      if (!exit) return skip('no price at the end of the window');
      const listing = await venue.find(asset, start);
      if (!listing) return skip('no market');
      const fills = await venue.quote(listing, rows.get(asset)!);
      if (typeof fills === 'string') return skip(fills);
      let seat;
      try { seat = await o.desk.seat(slug); } catch { return; } // asked again when the replay next runs
      if (!seat.enabled || (!o.dry && !seat.enrolled)) { off = true; return; }
      const trader = parseTrader(seat.value, venue.language);
      if (!trader) { say(`  ${slug}: ${seat.arm} is not a trader the replay can read, so it placed nothing`); return; }
      const call = decide(trader, signals, asset, slug);
      const f = fills[call.side];
      const phase: Phase = o.dry ? 'dry' : 'experiment';
      ledger.add({ t: 'open', at: iso(start), slug, asset, start, end, condition: listing.condition, arm: seat.arm, phase, side: call.side, rule: call.rule, signals, price: f.price, top: f.top, shares: f.shares, cost: f.cost, fee: f.fee });
      const open = ledger.trades.get(slug)!;
      const { winner, payout, profit } = closeAt(open, exit);
      ledger.add({ t: 'settle', at: iso(end), slug, winner, won: winner === call.side, payout, profit, exit });
      opened.push(open);
    }));
    if (off) {
      note = 'The flag is off or its experiment is not running, so nothing is traded.';
      say(note);
      ended = 'off';
      break;
    }
    if (opened.length && !o.dry) {
      // The exposures go first and the outcomes a moment later, the order a live market gives them.
      await o.desk.flush();
      if (o.gap) await sleep(o.gap);
      for (const t of opened) for (const [name, value] of owed(t)) o.desk.event(name, t.slug, value);
      await o.desk.flush();
      confirm();
    }
    if (opened.length) {
      const won = opened.filter(t => t.settle!.won).length;
      say(`  ${stamp(start)}  ${opened.length} markets, ${won} called right   ${o.order.map(arm => `${arm} ${have(arm)}`).join(', ')}${o.target ? ` of ${o.target}` : ''}`);
    }
    if (o.risk && !ledger.halted) {
      const lost = ledger.lost(o.risk.over);
      if (lost >= o.risk.max_loss) {
        ledger.add({ t: 'halt', at: new Date().toISOString(), lost, max_loss: o.risk.max_loss, over: o.risk.over });
        note = `The loss limit stopped every version at the recorded market of ${stamp(start)} UTC: ${lost.toFixed(2)} paper dollars lost within ${o.risk.over} settled markets, and the limit is ${o.risk.max_loss}. Nothing more is traded until a person restarts the arena.`;
        say(`${note} In your own terminal: npm run arena -- resume, then replay again`);
        ended = 'halted';
        break;
      }
    }
    if (opened.length) await publish();
  }
  if (ended === 'short' && full()) ended = 'complete';

  // Flagsmith swallows a lost batch without a word, so whatever it has not confirmed is sent again, exposure first.
  for (let round = 0; !o.dry && !stopped() && ledger.unreported().length && round < 6; round++) {
    const due = ledger.unreported();
    say(`  Flagsmith has not confirmed ${due.length} outcomes yet; they are sent again`);
    for (const t of due) if (!o.desk.exposed(t.slug)) await o.desk.seat(t.slug).catch(() => {});
    await o.desk.flush();
    await sleep(o.gap ?? 0);
    for (const t of due) for (const [name, value] of owed(t)) if (!o.desk.acked(name, t.slug)) o.desk.event(name, t.slug, value);
    await o.desk.flush();
    confirm();
    if (ledger.unreported().length) await sleep(5000);
  }

  const unconfirmed = ledger.unreported().length;
  if (ended === 'complete') {
    note = o.dry ? `Every version has its ${o.target} recorded markets.`
      : unconfirmed ? `Every version has its ${o.target} recorded markets. Flagsmith has not confirmed ${unconfirmed} outcomes; run the replay again to send them.`
      : `Every version has its ${o.target} recorded markets and Flagsmith has every outcome. The result can be read.`;
  } else if (ended === 'short') {
    const counts = o.order.map(arm => `${arm} ${have(arm)}`).join(', ');
    note = o.target === undefined ? `Every recorded market of the sessions is traded: ${counts}.`
      : `The recorded sessions ended before every version had its ${o.target}: ${counts}.`;
  }
  if (ended === 'complete' || ended === 'short') say(note);
  await publish();
  await o.desk.close().catch(() => {});
  return { ended, markets: ledger.trades.size, unconfirmed };
}
