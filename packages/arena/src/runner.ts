/*
 * The runner: every five minutes, for every asset, one live market. It reads the prices, asks the
 * desk which version trades this market, makes that version's call, fills it on paper the way
 * the venue fills (on Polymarket from the real order book), and five minutes later settles it the
 * way the venue settles (on Polymarket against its own resolution).
 *
 * The order of those steps is the experiment's hygiene. A market is dropped for missing prices
 * or a thin book before any version is asked for it, so a skip cannot favour one. After a version
 * is asked, the market counts whatever happens.
 */
import { join } from 'node:path';
import type { Desk, Limits } from './desk.ts';
import { Ledger, summarize, writeAtomic } from './ledger.ts';
import type { ArenaState, Phase, Trade } from './ledger.ts';
import { decide, parseTrader } from './playbook.ts';
import type { Asset } from './playbook.ts';
import { LOOKBACK_MINUTES, WINDOW, signalsAt } from './signals.ts';
import type { Candle } from './signals.ts';
import { driverOf } from './venue.ts';
import type { Listing, Venue, VenueDriver } from './venue.ts';

export type { Venue } from './venue.ts';
export interface EventNames { placed: string; won: string; profit?: string }
/** The loss limit: `max_loss` paper dollars over the last `over` settled markets, all versions together. */
export interface Risk { max_loss: number; over: number }

export interface RunnerOptions {
  dir: string;
  desk: Desk;
  venue: Venue;
  /** Where the markets, the fills and the settlements come from. Left out, it is the one the venue names. */
  driver?: VenueDriver;
  /** The arms the way the plan lists them, control first. */
  order: string[];
  events: EventNames;
  /** True for a rehearsal without Flagsmith. */
  dry?: boolean;
  /** Stop after this many windows. */
  windows?: number;
  /**
   * The sample every version needs. Once each has it the runner opens nothing more until
   * `decided` says the result was read, so the experiment ends at the size fixed in advance.
   */
  target?: number;
  decided?: () => boolean;
  /**
   * The circuit breaker. Once the limit is reached the runner opens nothing for any version, so
   * the halt cannot favour one, and it stays that way through restarts of the runner until
   * `restarted` names the person who approved trading again after that halt.
   *
   * This limit is the ceiling. When the desk has an operator's flag, the flag can pause every
   * version and serve a tighter limit, in about half a minute and from anywhere. It cannot loosen
   * the limit: that takes a change to the brief and a restart of the runner.
   */
  risk?: Risk;
  restarted?: (haltedAt: string) => string | null;
  say?: (line: string) => void;
  /** Called with the new state after every change, on top of the state file. */
  publish?: (state: ArenaState) => Promise<void>;
  signal?: AbortSignal;
}

/** An event Flagsmith has not confirmed after this long is sent again. */
const RESEND_AFTER = 180;
/** How often the operator's flag is asked, in seconds, and how long its answer may take before the last one stands. */
const ASK_EVERY = 20;
const ASK_WAIT = 4000;

const clock = () => Date.now() / 1000;
const hhmm = (t: number) => new Date(t * 1000).toISOString().slice(11, 16);
/** A share of a binary market costs cents; a share of a company or a coin costs whatever it costs. */
const priced = (x: number) => (x >= 1 ? x.toFixed(2) : String(Number(x.toPrecision(4))));
const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>(done => {
  if (signal?.aborted) return done();
  const timer = setTimeout(done, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); done(); }, { once: true });
});

export async function run(o: RunnerOptions): Promise<void> {
  const say = o.say ?? (() => {});
  const ledger = new Ledger(o.dir);
  const venue = o.driver ?? driverOf(o.venue);
  const price = venue.kind === 'polymarket' ? (x: number) => x.toFixed(2) : priced;
  const markets = new Map<string, Listing | null>();
  let note = '';
  const stopped = () => o.signal?.aborted === true;
  const ceiling = o.risk;
  const flag = o.desk.limits;
  let risk = ceiling;
  // Until the flag answers, the tighter limit it last served stands, as the trade log remembers it.
  if (ceiling && flag && ledger.limit?.from === flag.flag && ledger.limit.over === ceiling.over && ledger.limit.max_loss < ceiling.max_loss) {
    risk = { max_loss: ledger.limit.max_loss, over: ceiling.over };
  }
  let heard = '', asked = 0, loose = 0;

  let published = 0;
  const publish = async () => {
    published = clock();
    const state: ArenaState = {
      ...summarize(ledger.trades.values(), o.order, ledger.skipped),
      ...(risk ? { risk: {
        max_loss: risk.max_loss, over: risk.over, lost: ledger.lost(risk.over),
        ...(ledger.halted ? { halted_at: ledger.halted.at } : {}),
        ...(ceiling && risk.max_loss < ceiling.max_loss ? { planned: ceiling.max_loss } : {}),
      } } : {}),
      ...(flag ? { limits: { flag: flag.flag, ...(heard ? { heard_at: heard } : {}), ...(ledger.paused ? { paused_at: ledger.paused.at } : {}) } } : {}),
      ...(note ? { note } : {}),
    };
    writeAtomic(join(o.dir, 'state.json'), state);
    await o.publish?.(state).catch(() => {});
  };
  /** The page shows when the runner was last heard from, so it speaks up even when nothing changed. */
  const beat = async () => { if (clock() - published > 60) await publish(); };

  /** The circuit breaker: looks at the loss limit after every settlement. Once tripped it stays tripped. */
  const trip = () => {
    if (!risk || ledger.halted) return;
    const lost = ledger.lost(risk.over);
    if (lost >= risk.max_loss) ledger.add({ t: 'halt', at: new Date().toISOString(), lost, max_loss: risk.max_loss, over: risk.over });
  };
  /** Writes the limit in force to the trade log, unless it is the one the log last recorded. */
  const noteLimit = () => {
    if (!risk || (ledger.limit?.max_loss === risk.max_loss && ledger.limit.over === risk.over)) return;
    const served = flag && ceiling && risk.max_loss < ceiling.max_loss;
    ledger.add({ t: 'limit', at: new Date().toISOString(), max_loss: risk.max_loss, over: risk.over, ...(served ? { from: flag.flag } : {}) });
  };
  /**
   * Asks the operator's flag, at most every `ASK_EVERY` seconds. When Flagsmith does not answer,
   * what it last said stands. Returns the answer: null when the flag does not exist.
   */
  const ask = async (now = false): Promise<Limits | null | undefined> => {
    if (!flag || (!now && clock() - asked < ASK_EVERY)) return undefined;
    asked = clock();
    let l: Limits | null;
    try { l = await Promise.race([flag.read(), sleep(ASK_WAIT, o.signal).then(() => { throw new Error('no answer'); })]); } catch { return undefined; }
    heard = new Date().toISOString();
    let changed = false;
    if (ceiling && risk) {
      const wants = l?.max_loss;
      const looser = wants !== undefined && wants > ceiling.max_loss ? wants : 0;
      if (looser && looser !== loose) say(`  The flag ${flag.flag} asks for a loss limit of ${looser}, looser than the brief's ${ceiling.max_loss}. The brief's stays: loosening it takes a change to brief.json and a restart of the runner.`);
      loose = looser;
      const max = Math.min(wants ?? ceiling.max_loss, ceiling.max_loss);
      if (max !== risk.max_loss) {
        risk = { max_loss: max, over: ceiling.over };
        say(`${hhmm(clock())}  The loss limit is now ${max} paper dollars over ${ceiling.over} settled markets, ${max < ceiling.max_loss ? `served by the flag ${flag.flag}` : 'as the brief states'}.`);
        noteLimit();
        trip();
        changed = true;
      }
    }
    const off = l !== null && !l.trading;
    if (off !== (ledger.paused !== null)) {
      ledger.add(off ? { t: 'pause', at: heard, flag: flag.flag } : { t: 'unpause', at: heard });
      changed = true;
    }
    if (changed) await publish();
    return l;
  };

  const market = async (asset: Asset, start: number): Promise<Listing | null> => {
    const slug = venue.slug(asset, start);
    if (!markets.has(slug)) {
      try { markets.set(slug, await venue.find(asset, start)); } catch { return null; } // not cached: asked again later
    }
    return markets.get(slug) ?? null;
  };

  const sent = new Map<string, number>();
  const fresh = (key: string) => {
    const last = sent.get(key);
    if (last !== undefined && clock() - last < RESEND_AFTER) return false;
    sent.set(key, clock());
    return true;
  };
  const send = (name: string, slug: string, value?: number, again = false) => {
    if (again || (!o.desk.acked(name, slug) && fresh(`${name}|${slug}`))) o.desk.event(name, slug, value);
  };
  /** The events one trade owes Flagsmith: that it was placed, that it won, and what it made. */
  const owed = (t: Trade): [string, number?][] => [
    [o.events.placed],
    ...(t.settle?.won ? [[o.events.won] as [string]] : []),
    ...(t.settle && o.events.profit ? [[o.events.profit, t.settle.profit] as [string, number]] : []),
  ];
  /** Tells Flagsmith how settled trades went, and notes the ones it has confirmed. */
  const report = async () => {
    const due = ledger.unreported();
    if (!due.length) return;
    for (const t of due) {
      // Flagsmith counts an outcome only after the market's exposure. When that never arrived (a
      // lost batch, or a runner that was stopped), ask for the seat again and send it all in order.
      const again = !o.desk.exposed(t.slug) && fresh(`seat|${t.slug}`);
      if (again) await o.desk.seat(t.slug).catch(() => {});
      for (const [name, value] of owed(t)) send(name, t.slug, value, again);
    }
    await o.desk.flush();
    const done = due.filter(t => owed(t).every(([name]) => o.desk.acked(name, t.slug)));
    if (done.length) ledger.add({ t: 'reported', at: new Date().toISOString(), slugs: done.map(t => t.slug) });
    if (done.length < due.length) say(`  Flagsmith has not confirmed ${due.length - done.length} outcomes yet; they are sent again`);
  };

  const settleDue = async () => {
    const now = clock();
    const due = ledger.pending().filter(t => t.end + venue.settleAfter <= now);
    await Promise.all(due.map(async t => {
      let ended;
      try { ended = await venue.settle(t); } catch { return; }
      const at = new Date().toISOString();
      if (!ended) {
        if (now - t.end > venue.giveUp) ledger.add({ t: 'void', at, slug: t.slug, why: venue.unsettled });
        return;
      }
      const { winner, payout, profit, exit } = ended;
      const won = winner === t.side;
      ledger.add({ t: 'settle', at, slug: t.slug, winner, won, payout, profit, ...(exit === undefined ? {} : { exit }) });
      say(`${hhmm(now)}  ${t.asset.padEnd(4)} ${t.arm.padEnd(8)} said ${t.side.padEnd(4)} at ${price(t.price)}, ${exit === undefined ? 'resolved' : `closed at ${price(exit)}:`} ${winner.padEnd(4)}  ${exit === undefined ? (won ? 'won ' : 'lost') : (won ? 'right' : 'wrong')} ${profit >= 0 ? '+' : ''}${profit.toFixed(2)}`);
    }));
    trip();
    await report();
    if (due.length) await publish();
  };

  const openWindow = async (start: number) => {
    const prices = new Map<Asset, Candle[]>();
    await Promise.all([...new Set<Asset>([...o.venue.assets, venue.leader])].map(async a => {
      try { prices.set(a, await venue.candles(a, LOOKBACK_MINUTES + 8)); } catch { /* the asset sits this window out */ }
    }));
    const at = () => new Date().toISOString();
    let opened = 0, off = false;
    await Promise.all(o.venue.assets.map(async asset => {
      const slug = venue.slug(asset, start);
      if (ledger.trades.has(slug)) return;
      const skip = (why: string) => { ledger.add({ t: 'skip', at: at(), slug, why }); };
      const m = await market(asset, start);
      if (!m) return skip('no market');
      const own = prices.get(asset), leader = prices.get(venue.leader);
      const signals = own && leader ? signalsAt(own, leader, start, venue.named) : null;
      if (!signals) return skip('no prices');
      const fills = await venue.quote(m, own!);
      if (typeof fills === 'string') return skip(fills);
      if (clock() > start + venue.late) return skip('too late');
      // From here on the market belongs to a version.
      let seat;
      try { seat = await o.desk.seat(slug); } catch { return skip('Flagsmith did not answer'); }
      if (!seat.enabled) { off = true; return; }
      const trader = parseTrader(seat.value, venue.language);
      if (!trader) { say(`  ${slug}: ${seat.arm} is not a trader the runner can read, so it placed nothing`); return; }
      const call = decide(trader, signals, asset, slug);
      const f = fills[call.side];
      const phase: Phase = o.dry ? 'dry' : seat.enrolled ? 'experiment' : 'after';
      ledger.add({ t: 'open', at: at(), slug, asset, start, end: m.end, condition: m.condition, arm: seat.arm, phase, side: call.side, rule: call.rule, signals, price: f.price, top: f.top, shares: f.shares, cost: f.cost, fee: f.fee });
      if (phase === 'experiment') { sent.set(`seat|${slug}`, clock()); send(o.events.placed, slug); }
      opened++;
      say(`${hhmm(clock())}  ${asset.padEnd(4)} ${seat.arm.padEnd(8)} says ${call.side.padEnd(4)} at ${price(f.price)}${call.rule ? `  (rule ${call.rule})` : ''}`);
    }));
    await o.desk.flush();
    note = off ? `The flag is off, so nothing trades (${hhmm(start)} UTC).` : '';
    if (off && !opened) say(`${hhmm(clock())}  the flag is off: no trades for the ${hhmm(start)} markets`);
    if (opened) say(`       so far ${o.order.map(arm => `${arm} ${have(arm)}`).join(', ')}${o.target ? `; each needs ${o.target}` : ''}`);
    await publish();
  };

  const have = (arm: string) => [...ledger.trades.values()].filter(t => t.arm === arm && t.phase !== 'after').length;
  const full = () => o.target !== undefined && !o.decided?.() && o.order.every(arm => have(arm) >= o.target!);
  /** Holds the runner while the experiment has its sample and nobody has read the result. */
  const hold = async () => {
    let said = 0;
    while (!stopped() && full()) {
      const left = ledger.pending().length + ledger.unreported().length;
      if (said === 0 || (said === 1 && !left)) {
        note = left
          ? `Every version has its ${o.target} markets. The last ${left} are being settled; nothing new is traded.`
          : `Every version has its ${o.target} markets and Flagsmith has every outcome. Nothing is traded until the result is read.`;
        say(`${hhmm(clock())}  ${note}${left ? '' : ' In two minutes: npm run arena -- verdict'}`);
        said = left ? 1 : 2;
        await publish();
      }
      await settleDue().catch(trouble);
      await beat();
      await ask();
      await sleep(10_000, o.signal);
    }
  };

  /** Holds the runner while the loss limit has stopped the arena. Open trades are still settled and reported. */
  const halt = async () => {
    let said = false;
    while (!stopped() && ledger.halted) {
      const h = ledger.halted;
      const by = o.restarted?.(h.at);
      if (by) {
        ledger.add({ t: 'resume', at: new Date().toISOString(), halted_at: h.at, by });
        note = '';
        say(`${hhmm(clock())}  Restarted by ${by}. Every version trades again and losses are counted from here.`);
        await publish();
        return;
      }
      if (!said) {
        note = `The loss limit stopped every version at ${h.at.slice(11, 16)} UTC: ${h.lost.toFixed(2)} paper dollars lost within ${h.over} settled markets, and the limit is ${h.max_loss}. Nothing is traded until a person restarts the arena.`;
        say(`${hhmm(clock())}  ${note} In your own terminal: npm run arena -- resume`);
        said = true;
        await publish();
      }
      await settleDue().catch(trouble);
      await beat();
      await ask();
      await sleep(10_000, o.signal);
    }
  };

  /** Holds the runner while the operator's flag is off. Nothing latches: it trades again once the flag is on. */
  const pause = async () => {
    let said = false;
    while (!stopped() && ledger.paused && !ledger.halted) {
      if (!said) {
        note = `Paused from Flagsmith at ${ledger.paused.at.slice(11, 16)} UTC: the flag ${ledger.paused.flag} is off. Nothing is traded for any version until it is on again.`;
        say(`${hhmm(clock())}  ${note}`);
        said = true;
        await publish();
      }
      await settleDue().catch(trouble);
      await beat();
      await sleep(10_000, o.signal);
      await ask(true);
    }
    if (said && !ledger.paused && !stopped()) {
      note = '';
      say(`${hhmm(clock())}  The flag is on again. Every version trades from the next market.`);
      await publish();
    }
  };

  // The runner trades for hours. One window that goes wrong is said and left behind, not fatal.
  const trouble = (e: unknown) => say(`  ${hhmm(clock())}  ${e instanceof Error ? e.message : String(e)}; carrying on`);

  if (flag) {
    const l = await ask(true);
    say(l === undefined ? `  The flag ${flag.flag} did not answer. Until it does, what it last said stands.`
      : l === null ? `  This environment has no flag called ${flag.flag}, so only the brief's limit applies.`
      : `  The flag ${flag.flag} is ${l.trading ? 'on' : 'off'} in Flagsmith. Off pauses every version; its value can tighten the loss limit.`);
  }
  noteLimit();
  trip();
  await report();
  await publish();
  let shut = false;
  for (let done = 0; !stopped() && (o.windows === undefined || done < o.windows);) {
    await hold();
    await halt();
    await pause();
    if (stopped()) break;
    if (ledger.halted || ledger.paused) continue; // one hold ended as another began
    const start = Math.ceil((clock() + venue.lead) / WINDOW) * WINDOW;
    const closed = !venue.trades(start);
    if (closed !== shut) {
      shut = closed;
      note = closed ? `The exchange is closed (${hhmm(clock())} UTC). Trading starts again with its next session.` : '';
      say(`${hhmm(clock())}  ${closed ? note : 'The session is open. Every version trades from the next market.'}`);
      await publish();
    }
    // Polymarket lists its markets a day ahead, so the lookups never wait for the last moment.
    if (!closed) await Promise.all(o.venue.assets.flatMap(a => [market(a, start), market(a, start + WINDOW)]));
    while (!stopped() && !ledger.halted && !ledger.paused && clock() < start - venue.lead) {
      // Settling waits on the venue; it never starts so late that it could hold up the next decision.
      if (start - venue.lead - clock() > 12) { await settleDue().catch(trouble); await beat(); await ask(); }
      await sleep(Math.min(10_000, Math.max(0, (start - venue.lead - clock()) * 1000)), o.signal);
    }
    if (stopped()) break;
    if (ledger.halted || ledger.paused) continue; // stopped while waiting: back to the top, where the runner holds
    if (closed) continue;
    await openWindow(start).catch(trouble);
    done++;
    for (const k of markets.keys()) if (Number(k.slice(k.lastIndexOf('-') + 1)) < start - WINDOW) markets.delete(k);
  }
  // Rehearsals wait for their last trades to resolve; a stopped runner settles the rest when it next starts.
  while (!stopped() && o.windows !== undefined && ledger.pending().length) { await settleDue(); await sleep(5000, o.signal); }
  await report();
  await publish();
  await o.desk.close().catch(() => {});
}
