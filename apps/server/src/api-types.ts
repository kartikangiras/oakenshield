/*
 * What the server sends the pages. The dashboard and the landing page import these types, so the
 * two sides cannot drift apart.
 */

/**
 * A trading arena. The server passes its parts on unread: the record belongs to the arena package,
 * the seal, verdict and approvals to the flagsmith-duel skill, and the state (totals, the feed of
 * paper trades, one character per settled market) to the arena's runner.
 */
export interface ArenaView {
  /** The arena's directory name. */
  id: string;
  /** Null while the arena is a draft: a brief the agents have not debated yet. */
  record: unknown;
  seal: unknown;
  verdict: unknown;
  approvals: unknown;
  state: unknown;
  /** The arena's own reading of its trade log, grouped by five minute window. Null until the result has been read. */
  check: unknown;
  /**
   * The operator's loss limit from the brief: paper dollars lost over the last `over` settled markets.
   * `flag` names the Flagsmith flag that can pause the arena and tighten the limit. Null when the brief sets none.
   */
  limit: { max_loss: number; over: number; flag?: string } | null;
  /** What each version is called. The keys never change; a brief may rename what they show as. */
  names: { control: string; agent_a: string; agent_b: string };
  /**
   * Where the markets come from. `polymarket` is a binary contract filled from the order book;
   * `position` is a paper position of `stake` dollars held for the five minutes, at `cost_bps` a side.
   * `leader` is the asset the two leader signals follow. `replay` names the recorded sessions when the
   * arena trades past markets instead of live ones: ISO dates, `to` the day after the last one.
   */
  venue: {
    kind: ArenaKind;
    source: ArenaSource;
    leader: string;
    stake: number;
    cost_bps: number | null;
    replay: { from: string; to: string } | null;
  };
  /** When the runner last sent its state to this server. Null when it never has since the server started. */
  heard_at: string | null;
}

export type ArenaKind = 'polymarket' | 'position';
export type ArenaSource = 'polymarket' | 'binance' | 'yahoo';

/** One row of the list the Arena page switches between. */
export interface ArenaSummary {
  id: string;
  name: string;
  kind: ArenaKind;
  source: ArenaSource;
  assets: string[];
  /** The recorded sessions a replay trades: ISO dates, `to` the day after the last one. Null when the arena trades live markets. */
  replay: { from: string; to: string } | null;
  /** draft: a brief, no debate yet. ready: the playbooks are written and the start waits for a person. */
  status: 'draft' | 'ready' | 'running' | 'decided';
  /** The Flagsmith experiment, once a person has started it. */
  experiment: number | null;
}

export interface Health {
  ok: true;
  version: string;
  startedAt: string;
  /** How many arenas the server can show. */
  arenas: number;
  /** False when no token is configured, so no runner can report its state. */
  ingestProtected: boolean;
}
