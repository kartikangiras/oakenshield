/*
 * The trading desk's operator, in Flagsmith. One environment (Desk) holds four switches and a
 * dealer: desk_open closes the whole desk, desk_flagbearer, desk_turncoat and desk_coin seat or
 * unseat each trader, and desk_dealer deals a market to one seat when a visitor lets the flag deal.
 * The server reads them with the environment's client side key, which is public by design; it
 * sends Flagsmith nothing but the market's name as the identity to deal, and no visitor's data.
 */
import { readFileSync } from 'node:fs';
import type { DeskFlags, Seat } from './api-types.ts';

const EDGE = process.env.OAKENSHIELD_FLAGSMITH_URL ?? 'https://edge.api.flagsmith.com/api/v1';
const SWITCHES: Record<Seat, string> = { agent_a: 'desk_flagbearer', agent_b: 'desk_turncoat', control: 'desk_coin' };
/** The switches are read again at most this often, so a change in Flagsmith reaches the page within about half a minute. */
const FRESH_MS = 10_000;
/** A market is dealt once. The oldest deals are forgotten past this many. */
const KEEP = 20_000;
const SEATS = new Set<string>(['agent_a', 'agent_b', 'control']);

interface Row { feature?: { name?: string }; enabled?: boolean; feature_state_value?: unknown }
type Get = (url: string, key: string) => Promise<unknown>;

const edgeGet: Get = async (url, key) => {
  const res = await fetch(url, { headers: { 'x-environment-key': key, accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`${res.status} from Flagsmith`);
  return res.json();
};

/** The Desk environment named beside the server, or by OAKENSHIELD_DESK_FLAGSMITH. Null when there is none. */
export function deskEnvironment(file = new URL('../desk.flagsmith.json', import.meta.url)): { name: string; key: string } | null {
  let name = 'Desk', key = process.env.OAKENSHIELD_DESK_FLAGSMITH ?? '';
  try {
    const f = JSON.parse(readFileSync(file, 'utf8')) as { environment?: string; key?: string };
    name = f.environment ?? name;
    key ||= f.key ?? '';
  } catch { /* no file: only the variable */ }
  return key ? { name, key } : null;
}

export class Operator {
  private env: { name: string; key: string } | null;
  private get: Get;
  private kept: { at: number; flags: Promise<DeskFlags | null> } | null = null;
  private dealt = new Map<string, Promise<Seat | null>>();

  constructor(env: { name: string; key: string } | null, get: Get = edgeGet) {
    this.env = env;
    this.get = get;
  }

  /** The switches as Flagsmith serves them now. Null without an environment, or when Flagsmith does not answer. */
  flags(): Promise<DeskFlags | null> {
    const env = this.env;
    if (!env) return Promise.resolve(null);
    if (this.kept && Date.now() - this.kept.at < FRESH_MS) return this.kept.flags;
    const flags = this.get(`${EDGE}/flags/`, env.key).then(rows => {
      const on = new Map((rows as Row[]).map(r => [r.feature?.name, r.enabled === true]));
      // A switch that does not exist yet leaves the desk as it would be without Flagsmith: open, every seat on, no dealer.
      const flag = (name: string, absent: boolean) => on.get(name) ?? absent;
      return {
        environment: env.name,
        open: flag('desk_open', true),
        seats: { agent_a: flag(SWITCHES.agent_a, true), agent_b: flag(SWITCHES.agent_b, true), control: flag(SWITCHES.control, true) },
        dealer: flag('desk_dealer', false),
        at: new Date().toISOString(),
      };
    }, () => null);
    this.kept = { at: Date.now(), flags };
    return flags;
  }

  /** The seat Flagsmith deals `market` to: the dealer's value for the market as an identity. Null when it does not say. */
  deal(market: string): Promise<Seat | null> {
    const env = this.env;
    if (!env) return Promise.resolve(null);
    let seat = this.dealt.get(market);
    if (!seat) {
      seat = this.get(`${EDGE}/identities/?identifier=${encodeURIComponent(market)}`, env.key).then(body => {
        const row = ((body as { flags?: Row[] }).flags ?? []).find(r => r.feature?.name === 'desk_dealer');
        const v = row?.enabled ? row.feature_state_value : null;
        if (typeof v !== 'string' || !SEATS.has(v)) throw new Error('no deal');
        return v as Seat;
      });
      this.dealt.set(market, seat);
      if (this.dealt.size > KEEP) this.dealt.delete(this.dealt.keys().next().value!);
      // A failed deal is asked again next time rather than kept.
      seat.catch(() => this.dealt.delete(market));
    }
    return seat.catch(() => null);
  }

  /** Deals several markets, a few at a time. */
  async dealAll(markets: string[]): Promise<(Seat | null)[]> {
    const out: (Seat | null)[] = new Array(markets.length).fill(null);
    let next = 0;
    const worker = async () => { while (next < markets.length) { const i = next++; out[i] = await this.deal(markets[i]!); } };
    await Promise.all(Array.from({ length: 6 }, worker));
    return out;
  }
}
