/*
 * The arena's files in plain words, for the two pages that show them: the dashboard's Arena page
 * and the landing page. Types only from packages/arena, so nothing of the runner is bundled.
 */
import type { Condition, Rule } from '../../../../packages/arena/src/playbook.ts';

const SIGNAL: Record<string, [label: string, unit: string]> = {
  ret_1m: ['the 1 minute change', '%'],
  ret_5m: ['the 5 minute change', '%'],
  ret_15m: ['the 15 minute change', '%'],
  ret_60m: ['the 60 minute change', '%'],
  btc_ret_5m: ["Bitcoin's 5 minute change", '%'],
  btc_ret_15m: ["Bitcoin's 15 minute change", '%'],
  streak: ['the run of five minute steps in one direction', ''],
  range_15m: ['the 15 minute range', '%'],
  volume_ratio: ["volume against the hour's average", '×'],
  hour_utc: ['the hour (UTC)', ''],
};
/** The asset the two leader signals follow, as a reader knows it: Bitcoin, SPY. */
export const leaderName = (leader: string | undefined) => (!leader ? 'the leader' : leader === 'btc' ? 'Bitcoin' : leader.toUpperCase());
/** A venue whose leader is not bitcoin names its two leader signals lead_. */
const labelOf = (signal: string, leader?: string): [label: string, unit: string] => {
  const lead = /^lead_ret_(\d+)m$/.exec(signal);
  return lead ? [`${leaderName(leader)}'s ${lead[1]} minute change`, '%'] : SIGNAL[signal] ?? [signal, ''];
};
const OP: Record<Condition['op'], string> = { '>': 'above', '>=': 'at least', '<': 'under', '<=': 'at most' };
const amount = (v: number, unit: string) => `${v < 0 ? '−' : ''}${Math.abs(v)}${unit}`;

/** A rule's conditions as a sentence. Two bounds on one signal read as a range. `leader` is the venue's leading asset. */
export function inWords(rule: Rule, leader?: string): string {
  const bySignal = new Map<string, Condition[]>();
  for (const c of rule.when) bySignal.set(c.signal, [...(bySignal.get(c.signal) ?? []), c]);
  const said = [...bySignal].map(([signal, cs]) => {
    const [label, unit] = labelOf(signal, leader);
    const low = cs.find(c => c.op === '>' || c.op === '>=');
    const high = cs.find(c => c.op === '<' || c.op === '<=');
    if (cs.length === 2 && low && high) return `${label} is from ${amount(low.value, unit)} to ${amount(high.value, unit)}`;
    return cs.map(c => `${label} is ${OP[c.op]} ${amount(c.value, unit)}`).join(' and ');
  });
  const only = rule.assets?.length ? `For ${rule.assets.map(a => a.toUpperCase()).join(', ')}: when ` : 'When ';
  return `${only}${said.join(', and ')}`;
}

/** What each version is called. The keys are Flagsmith's and never change; the names are for people. */
/** Why a version made its call: the rule of its playbook that fitted, in plain words. The coin has no playbook. */
export function whyOf(playbook: { rules: Rule[] } | undefined, rule: number, leader?: string): string {
  if (!playbook) return 'One bit of a hash of the seed and the market';
  const fitted = playbook.rules[rule - 1];
  if (!fitted) return 'No rule fitted, so its otherwise call';
  const words = inWords(fitted, leader);
  return `Rule ${rule}: ${words.charAt(0).toLowerCase()}${words.slice(1)}`;
}

export interface Names { control: string; agent_a: string; agent_b: string }
/** The names as they come, for a page that has not heard from the server. */
export const NAMES: Names = { control: 'Coin', agent_a: 'Flagbearer', agent_b: 'Turncoat' };
export const nameOf = (names: Names, k: string) => (names as unknown as Record<string, string | undefined>)[k] ?? k;

/**
 * The skill writes its reasons with the versions' keys, and a record written before the agents
 * were named calls them Agent A and Agent B. The page uses the names they have now.
 */
export const named = (text: string, names: Names = NAMES) => text
  .replace(/\bagent_a\b|\bAgent A\b/g, names.agent_a).replace(/\bagent_b\b|\bAgent B\b/g, names.agent_b)
  .replace(/\bControl\b/g, 'The coin').replace(/\b(the )?control( version)?\b/g, 'the coin')
  .replace(/\b100\.0% chance/g, 'above 99.9% chance').replace(/\bchi-square\b/g, 'chi square');

/**
 * The share of calls a version needs right to lose nothing, at the prices and fees it paid:
 * a right call pays one dollar a share. Null until a market has settled, and for a state written
 * before the runner counted shares.
 */
export const breakEven = (t: { staked: number; fees: number; shares?: number }) => (t.shares ? (t.staked + t.fees) / t.shares : null);

/** The runner publishes at least once a minute. After three minutes without a word the page says so. */
const QUIET_AFTER = 3 * 60_000;
export interface Heartbeat { at: string; live: boolean; minutes: number }
/** `heardAt` is when the server last got a push; before any push it falls back to the state's own time. */
export function heartbeat(heardAt: string | null | undefined, updatedAt: string | undefined, now = Date.now()): Heartbeat | null {
  const at = heardAt ?? updatedAt;
  if (!at) return null;
  const quiet = now - Date.parse(at);
  return { at, live: quiet <= QUIET_AFTER, minutes: Math.max(0, Math.floor(quiet / 60_000)) };
}
