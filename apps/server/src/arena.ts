import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { ArenaSummary, ArenaView } from './api-types.ts';

const read = (path: string): unknown => {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
};
type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Json : null);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const amount = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const span = (v: unknown): { from: string; to: string } | null => {
  const o = obj(v);
  const from = text(o?.from), to = text(o?.to);
  return from && to ? { from, to } : null;
};

const nextDay = (date: string) => {
  const ms = Date.parse(date);
  return Number.isNaN(ms) ? date : new Date(ms + 86_400_000).toISOString().slice(0, 10);
};

/** The loss limit as the brief beside the record states it. The runner's state carries the one it really trades under. */
function limitOf(brief: unknown): ArenaView['limit'] {
  const risk = (brief as { risk?: { max_loss?: unknown; over?: unknown; flag?: unknown } } | null)?.risk;
  if (!risk || typeof risk.max_loss !== 'number' || typeof risk.over !== 'number') return null;
  return { max_loss: risk.max_loss, over: risk.over, ...(typeof risk.flag === 'string' ? { flag: risk.flag } : {}) };
}

/** The venue as the brief states it, with what the arena package fills in when a field is left out. */
function venueOf(brief: unknown, state: unknown): ArenaView['venue'] & { assets: string[] } {
  const v = obj(obj(brief)?.venue) ?? {};
  const assets = Array.isArray(v.assets) ? v.assets.filter((a): a is string => typeof a === 'string') : [];
  // A state that trades recorded sessions is a replay, whatever the brief beside it says today. It names
  // the first and the last day it traded; a brief's range ends the day after its last day.
  const traded = span(obj(state)?.recorded);
  const replay = span(v.replay) ?? (traded && { from: traded.from, to: nextDay(traded.to) });
  const stake = amount(v.stake) ?? 0;
  if (v.kind !== 'position') return { kind: 'polymarket', source: 'polymarket', leader: 'btc', stake, cost_bps: null, replay, assets };
  const source = v.source === 'yahoo' ? 'yahoo' : 'binance';
  return { kind: 'position', source, leader: text(v.leader) ?? (source === 'yahoo' ? 'spy' : 'btc'), stake, cost_bps: amount(v.cost_bps), replay, assets };
}

const FILES = {
  record: 'record.json', seal: 'duel.seal.json', verdict: 'duel.verdict.json', approvals: 'duel.approvals.json',
  state: 'state.json', check: 'check.json', brief: 'brief.json',
} as const;
type Part = keyof typeof FILES;
const PARTS = Object.keys(FILES) as Part[];
const ID = /^[a-z0-9][a-z0-9-]*$/;

/**
 * The trading arenas: one directory each, side by side. An arena's files are the arena CLI's (brief,
 * record, check), the flagsmith-duel skill's (seal, verdict, approvals) and the runner's (state). A
 * runner trades on another machine than this server, so it also pushes what it has; a pushed part is
 * newer than the copy deployed with the code. The directory the server is pointed at is the default
 * arena, and its neighbours are the others. One of them can be named as the arena the pages open on.
 */
export class Arenas {
  private root: string | undefined;
  private first: string;
  private pushed = new Map<string, Partial<Record<Part, unknown>>>();
  /** When each arena's runner was last heard from. */
  private heard = new Map<string, string>();
  private primary: string | undefined;

  constructor(dir: string | undefined, primary?: string) {
    this.root = dir ? dirname(dir) : undefined;
    this.first = dir ? basename(dir) : 'up-or-down';
    this.primary = primary;
  }

  /** The arena a runner that names none reports to. */
  get own(): string { return this.first; }

  /** The arena the pages open on: the one named for it once it has a brief or a record, the default one until then. */
  private front(): string {
    const id = this.primary;
    return id && this.has(id) && (this.part(id, 'record') || this.part(id, 'brief')) ? id : this.first;
  }

  private part(id: string, part: Part): unknown {
    return this.pushed.get(id)?.[part] ?? (this.root ? read(join(this.root, id, FILES[part])) : null);
  }

  /** The default arena is always known, so its runner can push before anything is deployed. Any other needs a brief or a record. */
  has(id: string): boolean {
    if (id === this.first) return true;
    if (!this.root || !ID.test(id) || id === 'dry') return false;
    return existsSync(join(this.root, id, FILES.brief)) || existsSync(join(this.root, id, FILES.record));
  }

  /** The id a request names, or the arena the pages open on. Undefined when there is no such arena. */
  resolve(id: string | null): string | undefined {
    return id === null ? this.front() : this.has(id) ? id : undefined;
  }

  /** Takes what a runner sent. Unknown keys are dropped, so a push can never add to the view. */
  push(id: string, body: unknown): void {
    if (!body || typeof body !== 'object') return;
    this.heard.set(id, new Date().toISOString());
    const parts = this.pushed.get(id) ?? {};
    for (const k of PARTS) {
      const v = (body as Json)[k];
      if (v && typeof v === 'object') parts[k] = v;
    }
    this.pushed.set(id, parts);
  }

  /** Null until the arena has a record or a brief. A brief alone is a draft: the view says what is waiting. */
  view(id: string): ArenaView | null {
    const record = obj(this.part(id, 'record'));
    const brief = obj(this.part(id, 'brief'));
    if (!record && !brief) return null;
    const state = this.part(id, 'state');
    const agent = (k: string) => text(obj(obj(brief?.agents)?.[k])?.name) ?? text(obj(obj(record?.agents)?.[k])?.name);
    const { assets: _assets, ...venue } = venueOf(record?.brief ?? brief, state);
    return {
      id,
      record,
      seal: this.part(id, 'seal'),
      verdict: this.part(id, 'verdict'),
      approvals: this.part(id, 'approvals'),
      state,
      check: this.part(id, 'check'),
      names: {
        control: text(obj(brief?.control)?.name) ?? text(obj(obj(record?.brief)?.control)?.name) ?? 'Coin',
        agent_a: agent('agent_a') ?? 'Flagbearer',
        agent_b: agent('agent_b') ?? 'Turncoat',
      },
      venue,
      limit: limitOf(brief),
      heard_at: this.heard.get(id) ?? null,
    };
  }

  /** Every arena, the one the pages open on first and the rest by name. */
  list(): ArenaSummary[] {
    const ids = new Set([this.first]);
    if (this.root) {
      try {
        for (const d of readdirSync(this.root, { withFileTypes: true })) if (d.isDirectory() && this.has(d.name)) ids.add(d.name);
      } catch { /* No arenas directory: only what was pushed. */ }
    }
    const rows: ArenaSummary[] = [];
    for (const id of ids) {
      const record = obj(this.part(id, 'record'));
      const brief = obj(this.part(id, 'brief'));
      if (!record && !brief) continue;
      const seal = obj(this.part(id, 'seal'));
      const started = !!text(seal?.started_at);
      const { kind, source, replay, assets } = venueOf(record?.brief ?? brief, this.part(id, 'state'));
      rows.push({
        id,
        name: text(record?.name) ?? text(brief?.name) ?? id,
        kind, source, assets, replay,
        status: !record ? 'draft' : !started ? 'ready' : obj(this.part(id, 'verdict')) ? 'decided' : 'running',
        experiment: started ? amount(seal?.experiment) : null,
      });
    }
    const front = this.front();
    const rank = (a: ArenaSummary) => (a.id === front ? 0 : 1);
    return rows.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  }
}
