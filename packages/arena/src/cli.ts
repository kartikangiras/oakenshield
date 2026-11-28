/*
 * oakenshield-arena: two agents each write a trading playbook, a Flagsmith experiment on five
 * minute markets decides which one trades. Paper money only: no order is placed.
 *
 *   scenarios                        the ready made briefs: venues, assets, costs and limits
 *   init <dir> --scenario <id> [--assets a,b] [--name "..."]
 *                                    start an arena of your own from a scenario
 *   debate [dir]                     run the agents and write the record and the plan
 *   show [dir]                       print the record
 *   facts [dir]                      print the fact sheet the agents would get now
 *   plan | audit | verdict [dir]     Flagsmith steps the agent runs on its own
 *   approve [dir] start|finish|stop  a person's decision, typed on their own terminal
 *   start | finish | stop [dir] --approve <code>
 *   run [dir] [--dry] [--windows n] [--serve]
 *                                    the runner: trades every live market with whatever the flag serves
 *   replay [dir] [--dry]             the same experiment on the recorded sessions the brief names
 *   resume [dir] [--dry]             a person restarts the arena after its loss limit stopped it
 *   limits [dir]                     make sure Flagsmith has the operator's flag, and say what it serves
 *   check [dir]                      the arena's own reading of its trade log, once the result was read
 *
 * Every Flagsmith write to the experiment is the flagsmith-duel skill's script
 * (skills/flagsmith-duel), so the engine and an agent using the skill do exactly the same thing.
 * `limits` creates one more flag, the operator's, through the same `flagsmith` CLI. The runner
 * only reads flags and sends events, through Flagsmith's Node SDK.
 *
 * The runner's own files (trade log, state, restarts, lock) go to ARENA_DATA_DIR when it is set:
 * on a host that replaces its disk with every deploy, that is where the volume is mounted.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { claude } from '@oakenshield/duel';
import { AGENT_KEYS, languageOf, namesOf, rivalOf, tapeText } from './agents.ts';
import type { Brief } from './agents.ts';
import { check } from './check.ts';
import { coinOf, debate, planOf } from './debate.ts';
import type { ArenaRecord } from './debate.ts';
import { flagsmithDesk, localDesk } from './desk.ts';
import { factSheet, loadPast } from './history.ts';
import { alone, dataOf, serve } from './host.ts';
import { Ledger } from './ledger.ts';
import type { ArenaState } from './ledger.ts';
import { ASSETS } from './playbook.ts';
import type { Playbook } from './playbook.ts';
import { replay } from './replay.ts';
import { run } from './runner.ts';
import { SCENARIOS, scenarioOf } from './scenarios.ts';
import { driverOf } from './venue.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const SKILL = join(ROOT, 'skills/flagsmith-duel/scripts/duel.mjs');
const STEPS = ['plan', 'approve', 'start', 'audit', 'verdict', 'finish', 'stop'];
const DEFAULT_DIR = 'arenas/up-or-down';

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const writeJson = (path: string, value: unknown) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const out = (line = '') => process.stdout.write(line + '\n');
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const sleep = (ms: number) => new Promise(done => setTimeout(done, ms));

const seconds = (date: string) => Math.floor(Date.parse(date) / 1000);

function loadBrief(dir: string): Brief {
  const file = join(dir, 'brief.json');
  if (!existsSync(file)) throw new Error(`${file} does not exist. To start an arena from a scenario: init ${dir} --scenario <id> (the list: scenarios)`);
  const brief = readJson<Brief>(file);
  const v = brief.venue;
  if (v.kind !== undefined && v.kind !== 'polymarket' && v.kind !== 'position') throw new Error('brief.json: venue.kind is "polymarket" or "position".');
  if (!Array.isArray(v.assets) || !v.assets.length || !(v.stake > 0)) throw new Error('brief.json: the venue needs assets and a stake above 0.');
  if (v.kind === 'position') {
    if (v.source !== undefined && v.source !== 'binance' && v.source !== 'yahoo') throw new Error('brief.json: venue.source is "binance" (crypto spot) or "yahoo" (US shares and funds).');
    const odd = [...v.assets, ...(v.leader ? [v.leader] : [])].filter(a => !/^[a-z][a-z0-9.]{0,9}$/.test(a));
    if (odd.length) throw new Error(`brief.json: assets are symbols in lower case, such as aapl or brk.b. Not: ${odd.join(', ')}.`);
    if (v.cost_bps !== undefined && !(v.cost_bps >= 0)) throw new Error('brief.json: venue.cost_bps is what a trade costs a side, in hundredths of a percent, 0 or more.');
    if (v.replay) {
      const from = seconds(v.replay.from), to = seconds(v.replay.to);
      if (!(from < to)) throw new Error('brief.json: venue.replay needs "from" before "to", both as dates such as 2026-11-23.');
      // The agents may not have seen what the experiment trades.
      if (!brief.past.end || seconds(brief.past.end) > from) throw new Error('brief.json: a replay needs past.end at or before venue.replay.from, so the agents never see the sessions the experiment trades.');
    }
  } else {
    const unknown = v.assets.filter(a => !ASSETS.includes(a));
    if (unknown.length) throw new Error(`brief.json names assets without five minute markets on Polymarket: ${unknown.join(', ')}.`);
    if (v.replay) throw new Error('brief.json: Polymarket\'s order books are not recorded, so its markets cannot be replayed.');
  }
  if (brief.past.end !== undefined && Number.isNaN(Date.parse(brief.past.end))) throw new Error('brief.json: past.end is a date such as 2026-11-23.');
  const r = brief.risk;
  if (r && !(r.max_loss > 0 && Number.isInteger(r.over) && r.over > 0)) throw new Error('brief.json: risk needs max_loss above 0 and over as a whole number of markets.');
  if (r?.flag !== undefined && (!/^[a-z][a-z0-9_]*$/.test(r.flag) || r.flag === brief.flag)) throw new Error('brief.json: risk.flag is a flag of its own, in lower case letters, digits and underscores.');
  return brief;
}

/** `named` is the brief on disk: its names are the ones shown, so a desk can rename its agents after they have run. */
function show(record: ArenaRecord, named?: Brief): void {
  const b = record.brief;
  out(record.name);
  out(`Goal: ${b.goal}`);
  out(`Measured: ${b.event.key}. Flag ${b.flag} in ${b.environment}. Paper money: ${b.venue.stake} dollars a market.`);
  if (b.venue.replay) out(`A replay of recorded sessions, ${b.venue.replay.from} to ${b.venue.replay.to}. The agents saw nothing from them.`);
  out(`The agents saw ${record.past.seen} past markets (up won ${pct(record.past.up_seen)}); ${record.past.held} newer ones were held back (up won ${pct(record.past.up_held)}).`);
  const names = { ...namesOf(b), ...Object.fromEntries(AGENT_KEYS.map(k => [k, record.agents[k].name])), ...(named?.control?.name ? { control: named.control.name } : {}) };
  for (const k of AGENT_KEYS) if (named?.agents?.[k]?.name) names[k] = named.agents[k].name;
  for (const k of AGENT_KEYS) {
    const a = record.agents[k];
    out();
    out(`${names[k]} (${a.stance.toLowerCase()})`);
    const p = record.proposals[k];
    if (!p?.playbook) { out(`  Forfeits: the referee rejected its playbook. ${p?.referee.map(x => x.message).join(' ') ?? ''}`); continue; }
    out(`  Proposed:  "${p.playbook.name}", right on ${pct(p.seen!.rate)} of the markets it was shown${p.repaired ? ' (after one rejection by the referee)' : ''}`);
    for (const line of record.attacks[rivalOf(k)]?.attacks ?? []) out(`  Attacked:  ${line}`);
    const r = record.revisions[k];
    if (r) out(`  Revision:  ${r.changed}`);
    const f = record.finalists[k];
    if (!f) continue;
    out(`  Enters:    ${tapeText(f.playbook, f.seen).split('\n').join('\n             ')}`);
    out(`  Held out:  right on ${pct(f.held.rate)} of ${f.held.markets} markets it never saw`);
    out(`  Claims:    ${f.hypothesis}`);
    if (f.predicts) out(`  Predicts:  ${names.control.toLowerCase()} ${pct(f.predicts.control)}, ${names.agent_a} ${pct(f.predicts.agent_a)}, ${names.agent_b} ${pct(f.predicts.agent_b)}`);
  }
  out();
  out(`The coin: right on ${pct(record.coin.held.rate)} of the held out markets.${record.agreement === null ? '' : ` The two playbooks make the same call on ${pct(record.agreement)} of them.`}`);
  out(`${record.usage.calls} model calls, ${record.usage.seconds} s, ${record.usage.tokens.in + record.usage.tokens.out} tokens (${record.model}).`);
  for (const s of record.steps) out(`${s.at.slice(0, 16).replace('T', ' ')}  ${s.step}: ${summary(s.line)}`);
}

function summary(line: Record<string, unknown>): string {
  if (line.error) return String(line.error);
  if (line.drift) return `seal broken: ${(line.drift as string[]).join('; ')}`;
  if (line.why) return `${line.state}: ${line.why}`;
  if (line.state === 'collecting') return `collecting: ${JSON.stringify(line.visitors)} of ${line.need} markets per arm${line.counted_at ? `, counted at ${String(line.counted_at).slice(11, 19)} UTC` : ''}`;
  if (line.will) return `would ${(line.will as string[]).join(', ')}`;
  if (line.served) return `experiment ${line.experiment} is ${line.status}; test identities got ${JSON.stringify(line.served)}`;
  if (line.serving) return `${line.status}; ${line.checked}`;
  if (line.sealed) return `sealed, ${line.status}`;
  if (line.approved !== undefined) return line.approved ? `${line.approved} approved, code ${line.code}` : 'refused';
  return JSON.stringify(line);
}

/** The arena's directory the way a person would type it after a command: nothing for the first arena, a short path for any other. */
const named = (dir: string): string => (resolve(dir) === resolve(ROOT, DEFAULT_DIR) ? '' : ` ${relative(process.cwd(), dir) || '.'}`);

/** Runs one step of the skill's script on this arena's plan and adds its answer to the record. */
function step(dir: string, name: string, args: string[]): number {
  const plan = join(dir, 'duel.json');
  const interactive = name === 'approve';
  const done = spawnSync(process.execPath, [SKILL, name, plan, ...args], { encoding: 'utf8', stdio: [interactive ? 'inherit' : 'ignore', 'pipe', 'inherit'] });
  const text = done.stdout.trim();
  let line: Record<string, unknown>;
  try { line = JSON.parse(text) as Record<string, unknown>; } catch { out(text); return done.status ?? 1; }
  const recordPath = join(dir, 'record.json');
  if (existsSync(recordPath)) {
    const record = readJson<ArenaRecord>(recordPath);
    record.steps.push({ at: new Date().toISOString(), step: name, line });
    writeJson(recordPath, record);
  }
  out(`${name}: ${summary(line)}`);
  if (line.approve && name === 'plan') out(`A person decides the start. In your own terminal: npm run arena -- approve${named(dir)} start`);
  if (line.approve && name === 'verdict') out(`A person decides the rollout. In your own terminal: npm run arena -- approve${named(dir)} finish`);
  const briefPath = join(dir, 'brief.json');
  const recorded = existsSync(briefPath) && Boolean(readJson<Brief>(briefPath).venue?.replay);
  const then = recorded ? `Trade the recorded sessions: npm run arena -- replay${named(dir)}.` : `Keep the runner going: npm run arena -- run${named(dir)}.`;
  if (line.next) out(`next: ${String(line.next).replace(/^Send visitors\./, then)}`);
  return done.status ?? 1;
}

/** Two plain playbooks for a rehearsal before the agents have written theirs. */
const sample = (name: string, first: 'up' | 'down'): Playbook => ({
  version: 1, kind: 'playbook', name,
  rules: [{ when: [{ signal: 'ret_5m', op: '>', value: 0 }], side: first }],
  otherwise: first === 'up' ? 'down' : 'up',
});

/** A person's word that trading may go on after a halt, kept beside the trade log. */
interface Restart { halted_at: string; at: string; by: string }
const RESTARTS = 'restarts.json';
const restartedIn = (at: string) => (haltedAt: string): string | null => {
  try { return readJson<Restart[]>(join(at, RESTARTS)).find(r => r.halted_at === haltedAt)?.by ?? null; } catch { return null; }
};

/** A person's decision to trade again after the loss limit stopped the arena, typed on their own terminal. */
async function resume(dir: string, at: string): Promise<void> {
  const halted = new Ledger(at).halted;
  if (!halted) { out('resume: the loss limit has not stopped this arena, so there is nothing to restart.'); return; }
  if (restartedIn(at)(halted.at)) { out('resume: already approved. The runner picks it up when it runs: npm run arena -- run'); return; }
  // Same terms as the skill's approve: the question goes to stderr, the answer comes from a terminal.
  if (!process.stdin.isTTY || !process.stderr.isTTY) throw new Error('resume only works when a person runs it in a terminal.');
  const name = loadBrief(dir).environment;
  process.stderr.write(`\nThe loss limit stopped every version at ${halted.at.slice(11, 16)} UTC: ${halted.lost.toFixed(2)} paper dollars lost within ${halted.over} settled markets (the limit is ${halted.max_loss}).\nRestarting lets every version trade again, with losses counted from zero.\n`);
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const typed = (await rl.question(`Type the environment's name (${name}) to restart, anything else to leave it stopped: `).catch(() => '')).trim();
  rl.close();
  if (typed !== name) { out('resume: refused. The arena stays stopped.'); process.exitCode = 1; return; }
  const file = join(at, RESTARTS);
  const all = existsSync(file) ? readJson<Restart[]>(file) : [];
  all.push({ halted_at: halted.at, at: new Date().toISOString(), by: process.env.USER ?? 'unknown' });
  writeJson(file, all);
  out('resume: approved. A runner that is going picks it up within ten seconds; otherwise: npm run arena -- run');
}

/**
 * The operator's flag. Created on and with the brief's limit, so making it changes nothing: from
 * then on a person, or an agent, can pause every version or tighten the limit in Flagsmith.
 */
async function limits(dir: string): Promise<void> {
  const brief = loadBrief(dir);
  const risk = brief.risk;
  if (!risk?.flag) throw new Error('brief.json names no flag for the limits. Add "flag" to its "risk".');
  const flagsmith = (args: string[]) => {
    const done = spawnSync(process.env.FLAGSMITH_BIN ?? 'flagsmith', ['--no-input', ...(brief.project ? ['-p', String(brief.project)] : []), ...args, '--json'], { encoding: 'utf8' });
    if (done.error) throw new Error('The flagsmith CLI is not installed (brew install Flagsmith/tap/flagsmith).');
    return done;
  };
  const value = JSON.stringify({ max_loss: risk.max_loss });
  const had = flagsmith(['feature', 'get', risk.flag]).status === 0;
  if (had) out(`limits: the project has the flag ${risk.flag}.`);
  else {
    const made = flagsmith(['feature', 'create', risk.flag, '--value', value, '--enabled', '--description', `The operator's switch for the trading arena. Off pauses every version; the value can tighten the loss limit, never loosen it.`]);
    if (made.status !== 0) throw new Error(`flagsmith feature create: ${made.stderr.split('\n').find(l => l.trim())?.replace(/^Error:\s*/, '') ?? 'failed'}`);
    out(`limits: created the flag ${risk.flag}: on, with the value ${value}. Every environment of the project gets it; only the arena's runner reads it.`);
  }
  const sealPath = join(dir, 'duel.seal.json');
  if (!existsSync(sealPath)) { out(`${brief.environment} does not exist yet. When start creates it, it gets the flag the way the project holds it.`); return; }
  const seal = readJson<Seal>(sealPath);
  const desk = flagsmithDesk({ environmentKey: seal.environment.key, flag: brief.flag, limits: risk.flag, ...(process.env.ARENA_FLAGSMITH_API ? { apiUrl: process.env.ARENA_FLAGSMITH_API } : {}) });
  // A flag made a moment ago takes a few seconds to reach the SDK's endpoint.
  let now = await desk.limits!.read();
  for (let i = 0; !had && !now && i < 5; i++) { await sleep(3000); now = await desk.limits!.read(); }
  await desk.close().catch(() => {});
  const key = seal.environment.key;
  if (!now) out(`${seal.environment.name} does not serve it, so only the brief's limit applies.`);
  else if (!now.trading) out(`In ${seal.environment.name} it is off: every version is paused. To trade again: flagsmith flag enable ${risk.flag} -e ${key}`);
  else {
    const max = now.max_loss;
    out(`In ${seal.environment.name} it is on. Loss limit: ${max === undefined || max >= risk.max_loss ? `the brief's ${risk.max_loss}` : `${max}, tighter than the brief's ${risk.max_loss}`} paper dollars over ${risk.over} settled markets.`
      + (max !== undefined && max > risk.max_loss ? ` The flag asks for ${max}, which is looser, so the runner ignores it.` : ''));
    out(`To pause every version:  flagsmith flag disable ${risk.flag} -e ${key}`);
    out(`To tighten the limit:    flagsmith flag update ${risk.flag} -e ${key} --value '{"max_loss":${Math.round(risk.max_loss * 0.75)}}'`);
    out('Both can be done in Flagsmith\'s dashboard too. The runner follows in about half a minute.');
  }
}

/** The second reading: the trade log grouped by five minute window, written beside Flagsmith's verdict. */
function second(dir: string): void {
  const verdictPath = join(dir, 'duel.verdict.json');
  // It reads outcomes, so it waits for the one reading the rule allows. Nobody can decide early with it.
  if (!existsSync(verdictPath)) throw new Error('The result has not been read yet, and the check waits for it. First: verdict');
  const record = readJson<ArenaRecord>(join(dir, 'record.json'));
  const plan = readJson<Plan>(join(dir, 'duel.json'));
  const verdict = readJson<{ table?: Record<string, Record<string, { chance_to_win?: number }>> }>(verdictPath);
  const order = ['control', ...Object.keys(plan.versions)];
  const goal = verdict.table?.[record.brief.event.key] ?? {};
  const binary = record.brief.venue.kind !== 'position';
  const c = check(new Ledger(dataOf(dir)).trades.values(), order, Object.fromEntries(order.map(k => [k, goal[k]?.chance_to_win ?? null])), undefined, undefined, undefined, binary);
  writeJson(join(dir, 'check.json'), c);
  const points = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}`;
  out(`check: ${c.markets} settled markets in ${c.windows} five minute window${c.windows === 1 ? '' : 's'}; ${c.draws} draws of whole windows`);
  for (const k of order) {
    const a = c.arms[k]!, v = c.against_control[k], f = c.flagsmith[k];
    out(`  ${k.padEnd(8)} right on ${pct(a.rate)} of ${a.markets}, ${binary ? `breaks even at ${pct(a.break_even)}, ` : ''}paper profit ${a.profit.toFixed(2)}`
      + (v ? `; ${points(v.diff)} points on the coin (95% of draws between ${points(v.low)} and ${points(v.high)}), ahead in ${pct(v.chance_to_win)} of draws${f == null ? '' : `, Flagsmith says ${pct(f)}`}` : ''));
  }
  out('This is a second reading. Flagsmith\'s result and the rule fixed before the start decide.');
}

interface Plan { control: string; versions: Record<string, { value: string }>; split: Record<string, number> }
interface Seal { environment: { key: string; name: string }; started_at: string | null; experiment: number }

/** The arena's plan, or two plain playbooks and the coin for a rehearsal before the agents have written theirs. */
const planIn = (dir: string, brief: Brief): Plan => (existsSync(join(dir, 'duel.json')) ? readJson<Plan>(join(dir, 'duel.json')) : {
  control: JSON.stringify(coinOf(brief)),
  versions: { agent_a: { value: JSON.stringify(sample('Sample: with the move', 'up')) }, agent_b: { value: JSON.stringify(sample('Sample: against the move', 'down')) } },
  split: brief.split,
});
/** The server that shows the arenas tells them apart by their directory's name. */
const pushTo = (url: string, dir: string) => { const u = new URL(url); u.searchParams.set('id', basename(dir)); return u.href; };

/**
 * The replay: the recorded sessions the brief names, through the experiment Flagsmith runs.
 * `--dry` rehearses without Flagsmith, and on the held out sessions the record already scores:
 * what a rehearsal shows about the experiment's own sessions could not be unseen.
 */
async function rerun(dir: string, flags: Set<string>): Promise<void> {
  const dry = flags.has('--dry');
  const recordPath = join(dir, 'record.json');
  const sealPath = join(dir, 'duel.seal.json');
  const record = existsSync(recordPath) ? readJson<ArenaRecord>(recordPath) : null;
  const brief = record?.brief ?? loadBrief(dir);
  const r = brief.venue.replay;
  if (!r) throw new Error('This arena names no recorded sessions, so there is nothing to replay. It trades live: run');
  const risk = loadBrief(dir).risk;
  const limit = risk && { max_loss: risk.max_loss, over: risk.over };
  const plan = planIn(dir, brief);
  const order = ['control', ...Object.keys(plan.versions)];
  const used = Object.values(plan.split).reduce((n, x) => n + x, 0);
  const stop = new AbortController();
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => { out('\nStopping after this window. The replay goes on from there the next time it runs.'); stop.abort(); });
  const events = { placed: brief.placed, won: brief.event.key, ...(brief.watch[0] ? { profit: brief.watch[0].key } : {}) };
  const data = dataOf(dir);
  out(`Paper trading only, on recorded prices. ${brief.venue.stake} dollars a market on ${brief.venue.assets.join(', ')}; no order is ever placed.`);
  if (risk) out(`Loss limit: every version stops once ${risk.over} settled markets in a row have lost ${risk.max_loss} paper dollars between them. Only a person restarts it.`);

  if (dry) {
    const to = seconds(brief.past.end ?? r.from), from = to - brief.past.held_hours * 3600;
    const at = join(data, 'dry');
    mkdirSync(at, { recursive: true });
    out(`Rehearsal without Flagsmith, on the held out sessions before ${r.from}: the record already scores those, and the sessions of the experiment stay unseen. Trades go to ${at}/trades.jsonl.`);
    await alone(at, () => replay({
      dir: at, venue: brief.venue, from, to, order, events, dry: true, say: out, signal: stop.signal,
      ...(limit ? { risk: limit, restarted: restartedIn(at) } : {}),
      desk: localDesk({ control: plan.control, versions: plan.versions, split: { control: 100 - used, ...plan.split } }),
    }), { signal: stop.signal, say: out });
    return;
  }

  if (!record || !existsSync(join(dir, 'duel.json'))) throw new Error('This arena has no plan yet. First: debate. For a rehearsal without Flagsmith: replay --dry');
  if (!existsSync(sealPath) || !readJson<Seal>(sealPath).started_at) throw new Error('The experiment has not started. A person decides that: approve start, then start --approve <code>');
  if (existsSync(join(dir, 'duel.verdict.json'))) throw new Error('The result has been read, so this experiment is over. Nothing more is replayed into it.');
  const seal = readJson<Seal>(sealPath);
  out(`Experiment ${seal.experiment} in ${seal.environment.name}. Flagsmith decides which version trades each recorded market, ${r.from} to ${r.to}.`);
  const pushUrl = process.env.ARENA_PUSH_URL;
  const token = process.env.OAKENSHIELD_TOKEN;
  const part = (name: string): unknown => { try { return readJson(join(dir, name)); } catch { return null; } };
  const publish = pushUrl && token ? async (state: ArenaState) => {
    const body = { state, brief: part('brief.json'), record: part('record.json'), seal: part('duel.seal.json'), verdict: part('duel.verdict.json'), approvals: part('duel.approvals.json'), check: part('check.json') };
    await fetch(pushTo(pushUrl, dir), { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  } : undefined;
  if (data !== dir) mkdirSync(data, { recursive: true });
  const end = await alone(data, () => replay({
    dir: data, venue: brief.venue, from: seconds(r.from), to: Math.min(seconds(r.to), Math.floor(Date.now() / 1000)), order, events, say: out, signal: stop.signal,
    target: brief.rule.min_per_arm, gap: 1500, ...(publish ? { publish } : {}),
    ...(limit ? { risk: limit, restarted: restartedIn(data) } : {}),
    desk: flagsmithDesk({
      environmentKey: seal.environment.key, flag: brief.flag, warn: line => out(`  ${line}`),
      values: { control: plan.control, ...Object.fromEntries(Object.entries(plan.versions).map(([k, v]) => [k, v.value])) },
      ...(process.env.ARENA_FLAGSMITH_API ? { apiUrl: process.env.ARENA_FLAGSMITH_API } : {}),
      ...(process.env.ARENA_FLAGSMITH_EVENTS ? { eventsUrl: process.env.ARENA_FLAGSMITH_EVENTS } : {}),
    }),
  }), { signal: stop.signal, say: out });
  if (end?.ended === 'complete' && !end.unconfirmed) out(`In about five minutes, once Flagsmith has counted them: npm run arena -- verdict${named(dir)}`);
}

/** Writes a scenario's brief into a new directory. From there the brief is the desk's to edit. */
function init(dir: string, opts: Record<string, string>): void {
  const file = join(dir, 'brief.json');
  if (existsSync(file)) throw new Error(`${file} exists. An arena is started once; a new one needs a new directory.`);
  const scenario = scenarioOf(opts.scenario ?? '');
  if (!scenario) throw new Error(`init needs --scenario, one of: ${SCENARIOS.map(s => s.id).join(', ')}.`);
  const assets = opts.assets?.split(',').map(a => a.trim().toLowerCase()).filter(Boolean);
  const brief = scenario.brief(assets?.length ? { assets } : {});
  // Every arena is its own experiment: its own flag in its own environment, named after its directory.
  const id = basename(dir).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'arena';
  if (id !== scenario.id.replace(/-/g, '_')) {
    brief.flag = `trader_${id}`;
    brief.environment = opts.name ?? `Arena ${basename(dir)}`;
    if (brief.risk?.flag) brief.risk.flag = `${id}_trading`;
    brief.coin.seed = brief.coin.seed.replace(scenario.id, basename(dir));
  }
  if (opts.name) brief.name = opts.name;
  const project = Number(process.env.FLAGSMITH_PROJECT) || undefined;
  mkdirSync(dir, { recursive: true });
  const { name, ...rest } = brief;
  writeJson(file, { name, ...(project ? { project } : {}), ...rest });
  loadBrief(dir);
  const here = relative(process.cwd(), dir) || '.';
  out(`${join(here, 'brief.json')}: ${scenario.title}. ${brief.venue.assets.length} assets, ${brief.venue.stake} paper dollars a market.`);
  out(scenario.runs);
  out('The brief is yours to edit: the assets, the stake, the cost of a trade, the loss limit, and under "agents" the name, stance and conviction of either agent.');
  out(`Next: npm run arena -- debate ${here}`);
}

async function runner(dir: string, flags: Set<string>, windows: number | undefined): Promise<void> {
  const served = flags.has('--serve') ? serve(out) : null;
  try { await trade(dir, flags, windows, served?.say ?? out); } finally { served?.close(); }
}

async function trade(dir: string, flags: Set<string>, windows: number | undefined, out: (line?: string) => void): Promise<void> {
  const dry = flags.has('--dry');
  const recordPath = join(dir, 'record.json');
  const planPath = join(dir, 'duel.json');
  const sealPath = join(dir, 'duel.seal.json');
  const record = existsSync(recordPath) ? readJson<ArenaRecord>(recordPath) : null;
  // Once the agents have run, the record's copy of the brief is the one that was agreed on.
  const brief = record?.brief ?? loadBrief(dir);
  // The loss limit is the operator's and may be set after the agents have run, so it comes from the brief on disk.
  const risk = loadBrief(dir).risk;
  if (brief.venue.replay) throw new Error(`This arena trades recorded sessions (${brief.venue.replay.from} to ${brief.venue.replay.to}): replay. To trade the live session, take "replay" out of the brief's venue before the agents run.`);
  const plan = planIn(dir, brief);
  const order = ['control', ...Object.keys(plan.versions)];
  const used = Object.values(plan.split).reduce((n, x) => n + x, 0);
  const stop = new AbortController();
  // A terminal sends SIGINT, a host that replaces the container sends SIGTERM.
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => { out('\nStopping after this step. Open trades settle the next time the runner starts.'); stop.abort(); });
  // A stray rejection (a socket closing late, say) must not end hours of trading.
  process.on('unhandledRejection', e => out(`  ${e instanceof Error ? e.message : String(e)}; carrying on`));
  const common = {
    venue: brief.venue, order, say: out, signal: stop.signal, ...(windows === undefined ? {} : { windows }),
    events: { placed: brief.placed, won: brief.event.key, ...(brief.watch[0] ? { profit: brief.watch[0].key } : {}) },
  };
  out(`Paper trading only. ${brief.venue.stake} dollars a market on ${brief.venue.assets.join(', ')}; no order is ever placed.`);
  if (brief.venue.kind === 'position') out(`A position opens at the price the five minutes start at and closes at the price they end at${brief.venue.cost_bps ? `, less ${brief.venue.cost_bps / 100}% of the stake a side` : ''}. Prices: ${driverOf(brief.venue).source}.`);
  if (risk) out(`Loss limit: every version stops once ${risk.over} settled markets in a row have lost ${risk.max_loss} paper dollars between them. Only a person restarts it.`);
  const limit = risk && { max_loss: risk.max_loss, over: risk.over };

  const data = dataOf(dir);
  if (dry) {
    const at = join(data, 'dry');
    mkdirSync(at, { recursive: true });
    out(`Rehearsal without Flagsmith: markets are split by a hash of their name. Trades go to ${at}/trades.jsonl.`);
    await alone(at, () => run({ ...common, dir: at, dry: true, ...(limit ? { risk: limit, restarted: restartedIn(at) } : {}), desk: localDesk({ control: plan.control, versions: plan.versions, split: { control: 100 - used, ...plan.split } }) }), { signal: stop.signal, say: out });
    return;
  }

  if (!record || !existsSync(planPath)) throw new Error('This arena has no plan yet. First: debate. For a rehearsal without Flagsmith: run --dry');
  for (let waited = false; !stop.signal.aborted; waited = true) {
    if (existsSync(sealPath) && readJson<Seal>(sealPath).started_at) break;
    if (!waited) out('Waiting for the experiment to start (approve start, then start --approve <code>).');
    await sleep(3000);
  }
  if (stop.signal.aborted) return;
  const seal = readJson<Seal>(sealPath);
  out(`Experiment ${seal.experiment} in ${seal.environment.name}. Flagsmith decides which version trades each market.`);
  const pushUrl = process.env.ARENA_PUSH_URL;
  const token = process.env.OAKENSHIELD_TOKEN;
  // The server that shows the arena runs elsewhere, so it gets the state and the files beside it.
  const part = (name: string): unknown => { try { return readJson(join(dir, name)); } catch { return null; } };
  const publish = pushUrl && token ? async (state: ArenaState) => {
    const body = { state, brief: part('brief.json'), record: part('record.json'), seal: part('duel.seal.json'), verdict: part('duel.verdict.json'), approvals: part('duel.approvals.json'), check: part('check.json') };
    await fetch(pushTo(pushUrl, dir), { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  } : undefined;
  if (publish) out(`The state is also sent to ${new URL(pushUrl!).host} after every change.`);
  if (data !== dir) { mkdirSync(data, { recursive: true }); out(`The trade log and the runner's state are kept in ${data}.`); }
  await alone(data, () => run({
    ...common, dir: data, ...(publish ? { publish } : {}),
    target: brief.rule.min_per_arm, decided: () => existsSync(join(dir, 'duel.verdict.json')),
    ...(limit ? { risk: limit, restarted: restartedIn(data) } : {}),
    desk: flagsmithDesk({
      environmentKey: seal.environment.key, flag: brief.flag, warn: line => out(`  ${line}`),
      ...(risk?.flag ? { limits: risk.flag } : {}),
      values: { control: plan.control, ...Object.fromEntries(Object.entries(plan.versions).map(([k, v]) => [k, v.value])) },
      ...(process.env.ARENA_FLAGSMITH_API ? { apiUrl: process.env.ARENA_FLAGSMITH_API } : {}),
      ...(process.env.ARENA_FLAGSMITH_EVENTS ? { eventsUrl: process.env.ARENA_FLAGSMITH_EVENTS } : {}),
    }),
  }), { signal: stop.signal, say: out });
}

export async function main(argv = process.argv.slice(2)): Promise<void> {
  const [command = 'show', ...rest] = argv;
  let model = process.env.ARENA_MODEL ?? 'sonnet';
  let windows: number | undefined;
  const flags = new Set<string>();
  const words: string[] = []; // the arena's directory, and the step `approve` is for
  const passed: string[] = []; // flags that go to the skill's script
  const opts: Record<string, string> = {}; // what `init` takes
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (a === '--model') model = rest[++i] ?? model;
    else if (a === '--windows') windows = Number(rest[++i]) || undefined;
    else if (a === '--scenario' || a === '--assets' || a === '--name') opts[a.slice(2)] = rest[++i] ?? '';
    else if (a === '--approve') passed.push(a, rest[++i] ?? '');
    else if (a.startsWith('--')) { flags.add(a); passed.push(a); }
    else words.push(a);
  }
  // `approve` takes the step as its word; everything else takes the arena's directory.
  const dirArg = words.find(w => !['start', 'finish', 'stop'].includes(w));
  const dir = resolve(dirArg ?? join(ROOT, DEFAULT_DIR));
  const recordPath = join(dir, 'record.json');

  if (command === 'scenarios') {
    for (const s of SCENARIOS) {
      const b = s.brief();
      out(`${s.id}`);
      out(`  ${s.about}`);
      out(`  ${b.venue.assets.join(', ')}. ${b.venue.stake} paper dollars a market${b.venue.cost_bps === undefined ? '' : `, a side costs ${b.venue.cost_bps / 100}%`}${b.risk ? `; stops at ${b.risk.max_loss} lost over ${b.risk.over} markets` : ''}.`);
      out(`  ${s.runs}`);
      out();
    }
    out('To start one of your own: npm run arena -- init arenas/<name> --scenario <id> [--assets a,b,c]');
    return;
  }
  if (command === 'init') {
    if (!dirArg) throw new Error('init needs a directory for the new arena, such as arenas/my-desk.');
    init(dir, opts);
    return;
  }
  /** The past markets a brief gives its agents: its venue's prices, up to its `past.end` or to now. */
  const pastOf = (brief: Brief) => loadPast(brief.venue.assets, brief.past.hours, brief.past.held_hours, brief.past.end ? seconds(brief.past.end) : undefined, driverOf(brief.venue));
  if (command === 'facts') {
    const brief = loadBrief(dir);
    const past = await pastOf(brief);
    out(factSheet(past.seen, past.from, past.cut, languageOf(brief).signals));
    return;
  }
  if (command === 'debate') {
    if (existsSync(join(dir, 'duel.seal.json'))) throw new Error('This arena has started. Its record is closed; a new arena needs a new directory.');
    if (existsSync(recordPath) && !flags.has('--again')) throw new Error(`${recordPath} exists. Pass --again to run the agents again and replace it.`);
    const brief = loadBrief(dir);
    out(`Reading ${brief.past.hours} hours of prices for ${brief.venue.assets.length} assets.`);
    const past = await pastOf(brief);
    if (past.seen.length < 200 || past.held.length < 50) throw new Error(`The venue's prices give ${past.seen.length} past markets to study and ${past.held.length} to hold back. That is too few for a playbook to be judged on.`);
    const record = await debate(claude(model), brief, past, model, out);
    writeJson(recordPath, record);
    out();
    show(record);
    if (AGENT_KEYS.every(k => !record.finalists[k])) { out('\nBoth agents forfeited, so there is nothing to test.'); process.exitCode = 1; return; }
    writeJson(join(dir, 'duel.json'), planOf(record, Number(process.env.FLAGSMITH_PROJECT) || undefined));
    out();
    process.exitCode = step(dir, 'plan', []);
    return;
  }
  if (command === 'show') { show(readJson<ArenaRecord>(recordPath), existsSync(join(dir, 'brief.json')) ? readJson<Brief>(join(dir, 'brief.json')) : undefined); return; }
  if (command === 'run') { await runner(dir, flags, windows); return; }
  if (command === 'replay') { await rerun(dir, flags); return; }
  if (command === 'check') { second(dir); return; }
  if (command === 'limits') { await limits(dir); return; }
  if (command === 'resume') { await resume(dir, flags.has('--dry') ? join(dataOf(dir), 'dry') : dataOf(dir)); return; }
  if (STEPS.includes(command)) {
    process.exitCode = step(dir, command, [...words.filter(w => ['start', 'finish', 'stop'].includes(w)), ...passed]);
    return;
  }
  throw new Error(`Unknown command "${command}". One of: scenarios, init, debate, show, facts, run, replay, resume, limits, check, ${STEPS.join(', ')}.`);
}
