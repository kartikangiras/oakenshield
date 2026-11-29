import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import type { DeskFlags, DeskMarket, DeskView, DeskWindow, Seat } from '../../../server/src/api-types.ts';
import type { Side, Trader } from '../../../../packages/arena/src/playbook.ts';
import { cx, ErrorState, Skeleton } from '../components/ui.tsx';
import { api, ApiError } from '../lib/api.ts';
import { leaderName, whyOf } from '../lib/arena-words.ts';
import { useLocalStorage } from '../lib/hooks.ts';
import '../lib/desk.css';

/*
 * The trading desk. A visitor picks a mode, a market and the agents, and watches them trade it on
 * paper: the playbooks an arena sealed, called on every five minute market from public prices, with
 * their positions, fills and profit the way an exchange shows them. The visitor can trade beside them.
 * Nothing leaves the page but the request for prices: no order, no Flagsmith event, no arena file.
 * Its operator runs it from Flagsmith: a kill switch, a switch per seat, and a dealer that can deal
 * each market to one seat the way the arenas' flags do.
 */

type Mode = 'demo' | 'live';
type Who = Seat | 'you';
const SEATS: Seat[] = ['agent_a', 'agent_b', 'control'];
const WHO: Who[] = [...SEATS, 'you'];
const COLOR: Record<Who, string> = { agent_a: 'var(--brand-1)', agent_b: 'var(--accent)', control: 'var(--coin, var(--text-3))', you: 'var(--text)' };
const MARKETS: Record<DeskMarket, { label: string; assets: string[] }> = {
  stocks: { label: 'US stocks', assets: ['aapl', 'msft', 'nvda', 'amzn', 'googl', 'meta', 'tsla', 'jpm'] },
  crypto: { label: 'Crypto', assets: ['btc', 'eth', 'sol', 'xrp', 'doge'] },
};
const STAKES = [1_000, 10_000, 100_000];
const POLL = 20_000;
/** In the replay, how long one minute of the market takes on screen. */
const SPEEDS = [{ label: '1×', ms: 400 }, { label: '4×', ms: 100 }];
const W5 = 300;

/* ---------- words and numbers ---------- */

const money = (x: number) => `${x < 0 ? '−' : '+'}$${Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const plain = (x: number) => `$${x.toLocaleString('en-US')}`;
const price = (p: number) => p.toLocaleString('en-US', { minimumFractionDigits: p < 1 ? 4 : 2, maximumFractionDigits: p < 1 ? 4 : 2 });
const percent = (x: number) => (Math.abs(x) < 0.005 ? '0.00%' : `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(2)}%`);
const short = (x: number) => (x >= 1000 ? `$${x / 1000}K` : `$${x}`);
const zoneOf = (m: DeskMarket) => (m === 'stocks' ? 'America/New_York' : 'UTC');
const zoneName = (m: DeskMarket) => (m === 'stocks' ? 'New York time' : 'UTC');
const clocks = new Map<string, Intl.DateTimeFormat>();
const clock = (t: number, m: DeskMarket) => {
  const z = zoneOf(m);
  let f = clocks.get(z);
  if (!f) { f = new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: '2-digit', minute: '2-digit' }); clocks.set(z, f); }
  return f.format(new Date(t * 1000));
};
const dayName = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const sideWord = (s: Side) => (s === 'up' ? 'Up' : 'Down');
const nameOf = (view: DeskView, who: Who) => (who === 'you' ? 'You' : view.names[who]);
/** A playbook's name says whose it is before a colon; the card already does, so it keeps what follows. */
const aboutOf = (t: Trader | undefined) => {
  if (!t) return 'Not sealed';
  if (t.kind === 'coin') return 'A coin flip per market, from a seed published before the start.';
  const idea = t.name.replace(/^[^:]+:\s*/, '');
  return `${idea.charAt(0).toUpperCase()}${idea.slice(1)}. ${t.rules.length} rules, otherwise ${sideWord(t.otherwise).toLowerCase()}.`;
};

const SIGNALS: [key: string, label: string, unit: string][] = [
  ['ret_5m', '5 minute change', '%'], ['ret_15m', '15 minute change', '%'], ['ret_60m', '60 minute change', '%'],
  ['lead_ret_5m', 'LEAD 5 minute change', '%'], ['btc_ret_5m', 'Bitcoin 5 minute change', '%'],
  ['streak', 'Run of five minute steps', ''], ['range_15m', '15 minute range', '%'], ['volume_ratio', 'Volume against the hour', '×'],
];

/* ---------- the market, and what each seat did on it ---------- */

interface Fill { w: DeskWindow; who: Who; side: Side; rule: number; state: 'open' | 'won' | 'lost'; exit: number; pnl: number }

/** Every position the seats hold or held by the time `tc`: a seat trades a market when it was on as the market opened. */
function fillsAt(view: DeskView, tc: number, stake: number, wasOn: (who: Seat, t: number) => boolean, mine: Record<number, Side>, mark: number | null, dealt: boolean): Fill[] {
  const fee = (view.fee * stake) / view.stake;
  const out: Fill[] = [];
  for (const w of view.windows) {
    if (w.start > tc) break;
    const settled = w.close !== null && w.end <= tc;
    const exit = settled ? w.close! : mark ?? w.open;
    for (const who of WHO) {
      // When the flag deals, a seat trades only the markets Flagsmith dealt to it.
      const seated = who !== 'you' && wasOn(who, w.start) && (!dealt || w.dealt === who);
      const call = who === 'you' ? (mine[w.start] ? { side: mine[w.start]!, rule: 0 } : undefined) : seated ? w.calls[who] : undefined;
      if (!call) continue;
      const dir = call.side === 'up' ? 1 : -1;
      // A tie is up, the arenas' rule.
      const right = (exit >= w.open) === (call.side === 'up');
      out.push({ w, who, side: call.side, rule: call.rule, state: settled ? (right ? 'won' : 'lost') : 'open', exit, pnl: stake * dir * (exit / w.open - 1) - fee });
    }
  }
  return out;
}

interface Score { pnl: number; settled: number; won: number; open: number }
function scores(fills: Fill[]): Record<Who, Score> {
  const s = Object.fromEntries(WHO.map(w => [w, { pnl: 0, settled: 0, won: 0, open: 0 }])) as Record<Who, Score>;
  for (const f of fills) {
    const r = s[f.who];
    r.pnl += f.pnl;
    if (f.state === 'open') r.open++;
    else { r.settled++; if (f.state === 'won') r.won++; }
  }
  return s;
}

/* ---------- data ---------- */

function useDesk(market: DeskMarket, asset: string, mode: Mode) {
  const [view, setView] = useState<DeskView>();
  const [error, setError] = useState<Error>();
  const [nonce, setNonce] = useState(0);
  const shown = useRef('');
  useEffect(() => {
    let alive = true;
    const key = `${market}:${asset}`;
    if (shown.current !== key) { setView(undefined); shown.current = key; }
    setError(undefined);
    const load = () => api.desk(market, asset).then(v => { if (alive) { setView(v); setError(undefined); } }, (e: unknown) => { if (alive) setError(e instanceof Error ? e : new Error(String(e))); });
    load();
    // Asked again in the replay too, so a desk reopened or a dealer switched on in Flagsmith shows without a reload.
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, POLL);
    return () => { alive = false; clearInterval(t); };
  }, [market, asset, mode, nonce]);
  return { view, error, retry: () => setNonce(n => n + 1) };
}

const FLAGS_POLL = 15_000;
/** The desk's switches in Flagsmith, asked for again while the tab is in view. Undefined until the first answer. */
function useFlags() {
  const [flags, setFlags] = useState<DeskFlags | null>();
  useEffect(() => {
    let alive = true;
    const load = () => { api.deskFlags().then(f => { if (alive) setFlags(f); }, () => { if (alive) setFlags(null); }); };
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, FLAGS_POLL);
    return () => { alive = false; clearInterval(t); };
  }, []);
  return flags;
}

const FLAG_OF: Record<Seat, string> = { agent_a: 'desk_flagbearer', agent_b: 'desk_turncoat', control: 'desk_coin' };

/** What Flagsmith serves the desk now, flag by flag. */
function Operated({ flags }: { flags: DeskFlags | null | undefined }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t); }, []);
  if (flags === undefined) return <section className="desk-flags"><span className="desk-flags-h">Operated from Flagsmith</span><span className="desk-note">Reading the switches…</span></section>;
  if (flags === null) return <section className="desk-flags"><span className="desk-flags-h">Operated from Flagsmith</span><span className="desk-note">Flagsmith did not answer, so the desk runs as it would without it: open, every seat on, no dealer.</span></section>;
  const rows: [string, boolean][] = [['desk_open', flags.open], ...SEATS.map(s => [FLAG_OF[s], flags.seats[s]] as [string, boolean]), ['desk_dealer', flags.dealer]];
  const ago = Math.max(0, Math.round((Date.now() - Date.parse(flags.at)) / 1000));
  return (
    <section className="desk-flags" aria-label="The desk's switches in Flagsmith">
      <span className="desk-flags-h">Operated from Flagsmith<span>{flags.environment} environment</span></span>
      <ul>{rows.map(([name, on]) => <li key={name} className={cx(on ? 'on' : 'off')}><i />{name}<b>{on ? 'on' : 'off'}</b></li>)}</ul>
      <span className="desk-note">Read {ago} s ago. A change in Flagsmith reaches this page within half a minute, without a deploy.</span>
    </section>
  );
}

/** The width an element has, kept up to date. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- the chart: prices, each seat's calls, and the profit they add up to ---------- */

interface ChartProps {
  view: DeskView;
  tc: number;
  fills: Fill[];
  on: Record<Who, boolean>;
  focus: number | null;
  onFocus: (start: number | null, pin?: boolean) => void;
}

function Chart({ view, tc, fills, on, focus, onFocus }: ChartProps) {
  const [box, width] = useWidth<HTMLDivElement>();
  const W = Math.max(width, 280);
  const narrow = W < 600;
  const right = narrow ? 60 : 88;
  const plotW = W - right;
  const H1 = narrow ? 200 : 260, LANE = 16, H2 = LANE * WHO.length + 8, H3 = narrow ? 80 : 104, AXIS = 24, GAP = 16;
  const y2 = H1 + GAP, y3 = y2 + H2 + GAP, H = y3 + H3 + AXIS;

  const all = view.candles;
  const x0 = all[0]?.t ?? 0;
  const x1 = Math.max((all.at(-1)?.t ?? x0) + 60, view.windows.at(-1)?.end ?? x0 + 60);
  const x = (t: number) => ((t - x0) / Math.max(1, x1 - x0)) * plotW;
  const step = (60 / Math.max(1, x1 - x0)) * plotW;
  const shown = all.filter(c => c.t + 60 <= tc);
  let lo = Infinity, hi = -Infinity;
  for (const c of all) { lo = Math.min(lo, c.l); hi = Math.max(hi, c.h); }
  const pad = (hi - lo) * 0.08 || hi * 0.001 || 1;
  lo -= pad; hi += pad;
  const y = (p: number) => 8 + (1 - (p - lo) / (hi - lo)) * (H1 - 16);

  // The profit each seat has banked, market by market.
  const curves = new Map<Who, { t: number; v: number }[]>();
  for (const who of WHO) curves.set(who, [{ t: view.windows[0]?.start ?? x0, v: 0 }]);
  for (const f of fills) {
    if (f.state === 'open') continue;
    const c = curves.get(f.who)!;
    c.push({ t: f.w.end, v: c.at(-1)!.v + f.pnl });
  }
  let elo = 0, ehi = 0;
  for (const c of curves.values()) for (const p of c) { elo = Math.min(elo, p.v); ehi = Math.max(ehi, p.v); }
  const epad = (ehi - elo) * 0.12 || 10;
  const ey = (v: number) => y3 + 4 + (1 - (v - (elo - epad)) / (ehi - elo + 2 * epad)) * (H3 - 8);

  const ticks = Array.from({ length: 4 }, (_, i) => lo + ((i + 0.5) / 4) * (hi - lo));
  const every = (x1 - x0) / 60 > 240 ? 3600 : 1800;
  const times: number[] = [];
  // A label too close to an edge would be cut in half.
  for (let t = Math.ceil(x0 / every) * every; t < x1; t += every) if (x(t) > 24 && x(t) < plotW - 16) times.push(t);
  const fillsBy = new Map<string, Fill>();
  for (const f of fills) fillsBy.set(`${f.w.start}:${f.who}`, f);
  const last = shown.at(-1);
  const sel = focus !== null ? view.windows.find(w => w.start === focus) : undefined;

  const at = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = x0 + ((e.clientX - r.left) / plotW) * (x1 - x0);
    const w = view.windows.find(w => w.start <= t && t < w.end && w.start <= tc);
    return w?.start ?? null;
  };
  const key = (e: KeyboardEvent<SVGSVGElement>) => {
    const placed = view.windows.filter(w => w.start <= tc);
    if (!placed.length || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    const i = placed.findIndex(w => w.start === focus);
    const j = i < 0 ? placed.length - 1 : Math.min(placed.length - 1, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1)));
    onFocus(placed[j]!.start, true);
  };

  return (
    <div ref={box} className="desk-chart">
      <svg width={W} height={H} role="img" tabIndex={0} onKeyDown={key}
        aria-label={`${view.asset.toUpperCase()} one minute prices with each seat's calls and banked paper profit. Use the arrow keys to move between markets.`}
        onPointerMove={e => onFocus(at(e))} onPointerLeave={() => onFocus(null)} onClick={e => { const s = at(e); if (s !== null) onFocus(s, true); }}>
        {/* Five minute markets as bands, the one in focus marked. */}
        {view.windows.filter(w => w.start <= tc).map(w => (
          <rect key={w.start} x={x(w.start)} y={0} width={Math.max(1, x(w.end) - x(w.start))} height={y3 + H3}
            className={cx('desk-band', (w.start / W5) % 2 === 0 && 'even', w.start === focus && 'on')} />
        ))}
        {ticks.map(p => (
          <g key={p}>
            <line x1={0} x2={plotW} y1={y(p)} y2={y(p)} className="desk-grid" />
            <text x={plotW + (narrow ? 4 : 8)} y={y(p) + 4} className="desk-axis">{price(p)}</text>
          </g>
        ))}
        {shown.map(c => {
          const up = c.c >= c.o;
          const cx0 = x(c.t) + step / 2;
          const bw = Math.max(1, step * 0.64);
          return (
            <g key={c.t} className={up ? 'desk-up' : 'desk-down'}>
              <line x1={cx0} x2={cx0} y1={y(c.h)} y2={y(c.l)} />
              <rect x={cx0 - bw / 2} y={Math.min(y(c.o), y(c.c))} width={bw} height={Math.max(1, Math.abs(y(c.o) - y(c.c)))} />
            </g>
          );
        })}
        {sel && (
          <g className="desk-entry">
            <line x1={x(sel.start)} x2={x(Math.min(sel.end, tc))} y1={y(sel.open)} y2={y(sel.open)} />
            {sel.close !== null && sel.end <= tc && <circle cx={x(sel.end)} cy={y(sel.close)} r={4} />}
          </g>
        )}
        {last && (
          <g className="desk-last">
            <line x1={0} x2={plotW} y1={y(last.c)} y2={y(last.c)} />
            <rect x={plotW + 2} y={y(last.c) - 10} width={right - 4} height={20} rx={2} />
            <text x={plotW + (narrow ? 4 : 8)} y={y(last.c) + 4}>{price(last.c)}</text>
          </g>
        )}

        {/* One lane per seat: a triangle for each call, filled when it was right, hollow when wrong, pulsing while open. */}
        {WHO.map((who, i) => {
          const ly = y2 + 4 + i * LANE + LANE / 2;
          return (
            <g key={who} opacity={on[who] || who === 'you' ? 1 : 0.4}>
              <line x1={0} x2={plotW} y1={ly} y2={ly} className="desk-lane" />
              {view.windows.filter(w => w.start <= tc).map(w => {
                const f = fillsBy.get(`${w.start}:${who}`);
                if (!f) return null;
                const cx0 = (x(w.start) + x(w.end)) / 2;
                const s = Math.min(5, Math.max(3, (x(w.end) - x(w.start)) / 3));
                const d = f.side === 'up' ? `M${cx0} ${ly - s}L${cx0 + s} ${ly + s}L${cx0 - s} ${ly + s}Z` : `M${cx0} ${ly + s}L${cx0 + s} ${ly - s}L${cx0 - s} ${ly - s}Z`;
                return <path key={w.start} d={d} className={cx('desk-call', f.state)} style={{ color: COLOR[who] }} />;
              })}
              <text x={plotW + (narrow ? 4 : 8)} y={ly + 4} className="desk-axis" style={{ fill: COLOR[who] }}>{narrow ? nameOf(view, who).slice(0, 4) : nameOf(view, who)}</text>
            </g>
          );
        })}

        {/* Banked paper profit per seat. */}
        <line x1={0} x2={plotW} y1={ey(0)} y2={ey(0)} className="desk-zero" />
        <text x={plotW + (narrow ? 4 : 8)} y={ey(0) + 4} className="desk-axis">$0</text>
        {WHO.map(who => {
          const c = curves.get(who)!;
          if (c.length < 2) return null;
          const d = c.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${ey(p.v).toFixed(1)}`).join('');
          return <path key={who} d={d} className="desk-curve" style={{ stroke: COLOR[who] }} opacity={on[who] || who === 'you' ? 1 : 0.4} />;
        })}

        {times.map(t => (
          <text key={t} x={x(t)} y={H - 6} className="desk-axis" textAnchor="middle">{clock(t, view.market)}</text>
        ))}
        {tc < x1 && tc > x0 && <line x1={x(tc)} x2={x(tc)} y1={0} y2={y3 + H3} className="desk-now" />}
      </svg>
    </div>
  );
}

/* ---------- the page ---------- */

export function DeskPage({ start }: { start?: string }) {
  const [mode, setMode] = useLocalStorage<Mode>('oak-desk-mode', 'demo');
  const [market, setMarket] = useLocalStorage<DeskMarket>('oak-desk-market', 'stocks');
  const [picked, setPicked] = useLocalStorage<string>('oak-desk-asset', 'aapl');
  // `#/desk/stocks` or `#/desk/crypto` opens the desk on that market, as the arena pages link to it.
  useEffect(() => {
    if ((start === 'stocks' || start === 'crypto') && start !== market) { setMarket(start); setPicked(MARKETS[start].assets[0]!); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);
  const asset = MARKETS[market].assets.includes(picked) ? picked : MARKETS[market].assets[0]!;
  const { view, error, retry } = useDesk(market, asset, mode);
  const flags = useFlags();
  const [dealing, setDealing] = useLocalStorage<'all' | 'flag'>('oak-desk-dealing', 'flag');
  // Flagsmith's seat switches and the dealer win over the page's: a seat switched off there is not at the desk.
  const allowed: Record<Seat, boolean> = { agent_a: flags?.seats.agent_a ?? true, agent_b: flags?.seats.agent_b ?? true, control: flags?.seats.control ?? true };
  const canDeal = !!flags?.dealer && !!view?.windows.some(w => w.dealt);
  const dealt = dealing === 'flag' && canDeal;
  const closed = flags?.open === false || (error instanceof ApiError && error.status === 503);

  const [stake, setStake] = useState(10_000);
  // Seats start on. A switch changes the markets that open after it, the way a desk changes its orders, never a fill.
  const [base, setBase] = useState<Record<Seat, boolean>>({ agent_a: true, agent_b: true, control: true });
  const [changes, setChanges] = useState<{ who: Seat; at: number; on: boolean }[]>([]);
  const [mine, setMine] = useState<Record<number, Side>>({});
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);

  // The clock the desk runs on: now for real markets, the replay's own clock for the demo.
  const [now, setNow] = useState(() => Date.now() / 1000);
  const [tc, setTc] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0);
  const firstOf = (v: DeskView) => (v.windows[0]?.start ?? v.candles[0]?.t ?? 0) - 60;
  // The replay ends with the last market that settled, so it never stops on an open position.
  const endOf = (v: DeskView) => v.windows.filter(w => w.close !== null).at(-1)?.end ?? (v.candles.at(-1)?.t ?? 0) + 60;

  const restart = (v: DeskView | undefined, play: boolean) => {
    setChanges([]); setMine({}); setPinned(null);
    setBase(b => ({ ...b, ...current }));
    if (v) setTc(firstOf(v));
    setPlaying(play);
  };
  // A new market, or a new mode, starts the desk again.
  const loaded = view ? `${view.market}:${view.asset}` : '';
  useEffect(() => {
    if (!view) return;
    setChanges([]); setMine({}); setPinned(null); setBase(current);
    if (mode === 'demo') { setTc(reduced() ? endOf(view) : firstOf(view)); setPlaying(!reduced()); } else setPlaying(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, mode]);

  useEffect(() => {
    if (mode !== 'live') return;
    const t = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(t);
  }, [mode]);
  useEffect(() => {
    if (mode !== 'demo' || !playing || !view) return;
    const end = endOf(view);
    const t = setInterval(() => setTc(c => {
      if (c + 60 >= end) { setPlaying(false); return end; }
      return c + 60;
    }), SPEEDS[speed]!.ms);
    return () => clearInterval(t);
  }, [mode, playing, speed, view]);

  const clockAt = view ? (mode === 'live' ? Math.max(now, (view.candles.at(-1)?.t ?? 0) + 60) : tc) : 0;
  const wasOn = (who: Seat, t: number) => {
    if (!allowed[who]) return false;
    let v = base[who];
    for (const c of changes) if (c.who === who && c.at < t) v = c.on;
    return v;
  };
  const current: Record<Seat, boolean> = { agent_a: wasOn('agent_a', Infinity), agent_b: wasOn('agent_b', Infinity), control: wasOn('control', Infinity) };
  // What the visitor's own switches say, before Flagsmith's.
  const chosen = (who: Seat) => { let v = base[who]; for (const c of changes) if (c.who === who) v = c.on; return v; };
  const onNow: Record<Who, boolean> = { ...current, you: true };
  const flip = (who: Seat) => setChanges(c => [...c, { who, at: clockAt, on: !chosen(who) }]);

  const mark = view ? (view.candles.filter(c => c.t + 60 <= clockAt).at(-1)?.c ?? null) : null;
  const fills = useMemo(() => (view ? fillsAt(view, clockAt, stake, wasOn, mine, mark, dealt) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view, clockAt, stake, changes, base, mine, mark, dealt, allowed.agent_a, allowed.agent_b, allowed.control]);
  const score = scores(fills);
  const total = WHO.reduce((s, w) => s + score[w].pnl, 0);

  const placed = view ? view.windows.filter(w => w.start <= clockAt) : [];
  const focus = pinned ?? hover ?? placed.at(-1)?.start ?? null;
  const shownWindow = view?.windows.find(w => w.start === focus);
  // Your order goes into the next market to open.
  const next = Math.floor(clockAt / W5) * W5 + W5;
  const nextExists = !!view && (mode === 'live' ? !!view.live : view.windows.some(w => w.start === next));
  const order = (side: Side) => setMine(m => ({ ...m, [next]: side }));
  const pending = mine[next];

  const sessionDone = !!view && mode === 'demo' && clockAt >= endOf(view);
  const shut = !!view && !view.live;

  return (
    <div className="desk fade-in">
      <header className="page-hd">
        <div>
          <h1 className="page-title">Trading desk</h1>
          <div className="page-sub">Pick a market and switch the agents on. They call every five minute market with the playbooks their arena sealed, and trade it on paper. You can trade beside them. Nothing here places an order, and nothing you do is sent to Flagsmith.</div>
        </div>
        <div className="row wrap">
          <span className="chip"><span className="dot" />Paper money</span>
          <span className={cx('chip', mode === 'live' && !shut && 'desk-live')}><span className="dot" />{mode === 'demo' ? 'Replay of real prices' : shut ? 'Market closed' : 'Live prices'}</span>
        </div>
      </header>

      <Operated flags={flags} />

      {closed && (
        <section className="card desk-closed">
          <div className="desk-ticker">The desk is closed</div>
          <p className="desk-note">Its operator switched <span className="mono">desk_open</span> off in Flagsmith, so the server stops asking for prices and nobody trades. It opens again within half a minute of the flag going back on. The arenas are not affected.</p>
        </section>
      )}

      {!closed && <div className="desk-steps">
        <section className="desk-step">
          <div className="desk-step-h"><b>1</b>Mode</div>
          <div className="desk-seg" role="radiogroup" aria-label="Mode">
            {([['demo', 'Demo replay'], ['live', 'Real markets']] as const).map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={mode === k} className={cx(mode === k && 'on')} onClick={() => setMode(k)}>{label}</button>
            ))}
          </div>
          <p className="desk-note">{mode === 'demo'
            ? 'The latest markets replayed at speed, five minutes in two seconds, so you see every step of a trade.'
            : 'Prices as they trade now. A new market opens every five minutes and the page follows it.'}</p>
        </section>

        <section className="desk-step">
          <div className="desk-step-h"><b>2</b>Market</div>
          <div className="desk-seg" role="radiogroup" aria-label="Market">
            {(Object.keys(MARKETS) as DeskMarket[]).map(k => (
              <button key={k} type="button" role="radio" aria-checked={market === k} className={cx(market === k && 'on')} onClick={() => { setMarket(k); setPicked(MARKETS[k].assets[0]!); }}>{MARKETS[k].label}</button>
            ))}
          </div>
          <div className="desk-assets" role="radiogroup" aria-label="Asset">
            {MARKETS[market].assets.map(a => (
              <button key={a} type="button" role="radio" aria-checked={asset === a} className={cx('desk-asset', asset === a && 'on')} onClick={() => setPicked(a)}>{a.toUpperCase()}</button>
            ))}
          </div>
        </section>

        <section className="desk-step desk-step-wide">
          <div className="desk-step-h"><b>3</b>Agents<span className="desk-step-sub">A switch counts from the next market to open</span></div>
          <div className="desk-seg sm desk-dealing" role="radiogroup" aria-label="Who trades each market">
            <button type="button" role="radio" aria-checked={!dealt} className={cx(!dealt && 'on')} onClick={() => setDealing('all')}>Every agent that is on</button>
            <button type="button" role="radio" aria-checked={dealt} className={cx(dealt && 'on')} disabled={!canDeal} onClick={() => setDealing('flag')} title={canDeal ? 'Flagsmith deals each market to one seat, the market\'s name its identity' : 'desk_dealer is off in Flagsmith'}>The flag deals</button>
          </div>
          <p className="desk-note">{dealt ? 'Flagsmith deals each market to one of the three, the way it dealt the arenas\' markets: desk_dealer, with the market\'s name as the identity.' : canDeal ? 'Or let Flagsmith deal each market to one of them, as in the arenas.' : 'The flag can deal once desk_dealer is on in Flagsmith.'}</p>
          <div className="desk-seats">
            {SEATS.map(who => {
              const s = score[who];
              return (
                <div key={who} className={cx('desk-seat', !current[who] && 'off')} style={{ ['--seat' as string]: COLOR[who] }}>
                  <div className="desk-seat-top">
                    <span className="desk-seat-name"><i />{view?.names[who] ?? who}</span>
                    <button type="button" role="switch" aria-checked={current[who]} aria-label={`${view?.names[who] ?? who} trades`} className="desk-switch" onClick={() => flip(who)} disabled={!view || !allowed[who]}><span /></button>
                  </div>
                  <div className="desk-seat-about">{view ? aboutOf(view.traders[who]) : ' '}</div>
                  <div className={cx('desk-seat-pnl', s.pnl > 0 && 'gain', s.pnl < 0 && 'loss')}>{view ? money(s.pnl) : '$0.00'}</div>
                  <div className="desk-seat-meta">{s.settled ? `${s.won} of ${s.settled} right` : 'No settled trade yet'}{s.open ? ' · 1 open' : ''}{!allowed[who] ? ' · switched off in Flagsmith' : !current[who] ? ' · sitting out' : ''}</div>
                </div>
              );
            })}
          </div>
        </section>

      </div>}

      {!closed && error && !view && <ErrorState error={error} onRetry={retry} />}
      {!closed && !error && !view && <div className="card"><Skeleton h={480} /></div>}
      {!closed && view && (
        <>
          <section className="card desk-board">
            <div className="desk-board-h">
              <div>
                <div className="desk-ticker">{view.asset.toUpperCase()}<span>{market === 'stocks' ? 'US stock' : 'Crypto spot'}</span></div>
                <div className="desk-sub">
                  {view.feed}. Times are {zoneName(market)}. {leaderName(view.leader)} leads.{' '}
                  {market === 'stocks' && view.session && (view.live ? 'Today\'s session.' : `New York is closed: the latest session, ${dayName(view.session)}, as it ended.`)}
                  {error && <span className="desk-warn"> The feed did not answer the last time; the page keeps what it had.</span>}
                </div>
              </div>
              <div className="desk-total">
                <span>Desk</span>
                <b className={cx(total > 0 && 'gain', total < 0 && 'loss')}>{money(total)}</b>
                <span>{fills.length} positions</span>
              </div>
            </div>
            {mode === 'demo' && (
              <div className="desk-player">
                <button type="button" className="btn sm primary" onClick={() => (sessionDone ? restart(view, true) : setPlaying(p => !p))}>{sessionDone ? 'Replay again' : playing ? 'Pause' : 'Play'}</button>
                <button type="button" className="btn sm" disabled={sessionDone} onClick={() => { setPlaying(false); setTc(c => Math.min(endOf(view), Math.floor(c / W5) * W5 + W5)); }}>Next five minutes</button>
                <button type="button" className="btn sm" onClick={() => { setPlaying(false); setTc(endOf(view)); }}>Skip to the end</button>
                <div className="desk-seg sm" role="radiogroup" aria-label="Speed">
                  {SPEEDS.map((s, i) => <button key={s.label} type="button" role="radio" aria-checked={speed === i} className={cx(speed === i && 'on')} onClick={() => setSpeed(i)}>{s.label}</button>)}
                </div>
                <span className="desk-clock mono">{clock(clockAt, market)}</span>
              </div>
            )}
            {mode === 'live' && (
              <div className="desk-player">
                <span className="desk-clock mono">{clock(clockAt, market)}</span>
                <span className="desk-note">{shut ? (market === 'stocks' ? 'The desk trades US stocks from 10:35 to 15:55 New York time, Monday to Friday. Replay the session, or switch to crypto for markets that trade now.' : 'The feed has no recent prices.') : `The next market opens in ${Math.max(0, Math.ceil(next - now))} seconds. Prices refresh every 20 seconds.`}</span>
              </div>
            )}
            <div className="desk-board-body">
              <Chart view={view} tc={clockAt} fills={fills} on={onNow} focus={focus} onFocus={(s, pin) => (pin ? setPinned(p => (p === s ? null : s)) : setHover(s))} />
              <section className="desk-step desk-ticket" aria-label="Order ticket">
                <div className="desk-step-h"><b>4</b>Trade</div>
                <div className="desk-label">Each position</div>
                <div className="desk-seg" role="radiogroup" aria-label="Paper dollars per position">
                  {STAKES.map(s => <button key={s} type="button" role="radio" aria-checked={stake === s} className={cx(stake === s && 'on')} onClick={() => setStake(s)} aria-label={`${plain(s)} paper dollars`}>{short(s)}</button>)}
                </div>
                <div className="desk-label">Your call on the {view && nextExists ? clock(next, market) : 'next'} market</div>
                <div className="desk-order">
                  <button type="button" className={cx('btn', pending === 'up' && 'desk-picked')} disabled={!nextExists} onClick={() => order('up')}>Up, long</button>
                  <button type="button" className={cx('btn', pending === 'down' && 'desk-picked')} disabled={!nextExists} onClick={() => order('down')}>Down, short</button>
                </div>
                <p className="desk-note">{!view ? ' ' : pending ? `Your order: ${sideWord(pending).toLowerCase()} at the ${clock(next, market)} open.` : nextExists ? 'Your order fills at the next open, like theirs.' : mode === 'live' ? 'No market opens until the session does.' : 'The replay has no market left.'}
                  {pending && <button type="button" className="desk-link" onClick={() => setMine(m => { const n = { ...m }; delete n[next]; return n; })}>Cancel</button>}</p>
                <div className="desk-you">You <b className={cx(score.you.pnl > 0 && 'gain', score.you.pnl < 0 && 'loss')}>{money(score.you.pnl)}</b><span>{score.you.settled ? `${score.you.won} of ${score.you.settled} right` : 'no trade yet'}</span></div>
              </section>
            </div>
            <div className="desk-legend">
              {WHO.map(who => <span key={who} style={{ ['--seat' as string]: COLOR[who] }}><i />{nameOf(view, who)}</span>)}
              <span className="desk-legend-key">▲ up, ▼ down. Filled: right. Hollow: wrong. The lowest panel is the paper profit each one has banked.</span>
            </div>
          </section>

          <div className="desk-grid2">
            <section className="card">
              <div className="card-head">
                <div className="card-title">{shownWindow ? `The ${clock(shownWindow.start, market)} market` : 'No market yet'}</div>
                <div className="card-sub">{shownWindow ? (pinned !== null ? 'Pinned. Click it again to follow the latest.' : 'Point at a market on the chart to read it.') : 'The first market opens once the signals have their hour of prices.'}</div>
              </div>
              {shownWindow && <Sheet view={view} w={shownWindow} tc={clockAt} dealing={dealt} fills={fills.filter(f => f.w.start === shownWindow.start)} />}
            </section>
            <section className="card">
              <div className="card-head">
                <div className="card-title">Orders and fills</div>
                <div className="card-sub">Newest first. Each position closes five minutes after it opens.</div>
              </div>
              <Blotter view={view} fills={fills} />
            </section>
          </div>

          <p className="desk-foot">
            The desk calls each market with the playbooks the {market === 'stocks' ? 'stock' : 'crypto'} arena sealed, from the same signals its runner reads, and settles on the price five minutes later: up when it is at or above the opening price.
            A position is {plain(stake)} paper dollars, long for up and short for down, and a round trip costs {money((view.fee * stake) / view.stake).slice(1)}.
            {market === 'crypto' && ' Here crypto is a spot position, not the Polymarket contract the crypto arena trades.'}
            {' '}A desk market is not one of an experiment's markets and its paper profit is not a result: in the arenas a Flagsmith flag deals each market to one of the three and an experiment decides. <a href={`#/arena/${view.arena}`}>See how the {market === 'stocks' ? 'stock' : 'crypto'} arena decided</a>.
          </p>
        </>
      )}
    </div>
  );
}

/** One market up close: what the traders read, and what each one did with it. */
function Sheet({ view, w, tc, fills, dealing }: { view: DeskView; w: DeskWindow; tc: number; fills: Fill[]; dealing: boolean }) {
  const settled = w.close !== null && w.end <= tc;
  const move = settled ? (w.close! / w.open - 1) * 100 : null;
  const sig = w.signals as unknown as Record<string, number | undefined>;
  return (
    <div className="card-pad stack">
      <div className="desk-facts">
        <span>Opened <b>{price(w.open)}</b></span>
        <span>{settled ? <>Closed <b>{price(w.close!)}</b> <span className={cx(move! >= 0 ? 'gain' : 'loss')}>{percent(move!)}</span></> : 'Open: closes at ' + clock(w.end, view.market)}</span>
        {settled && <span>Resolved <b>{move! >= 0 ? 'Up' : 'Down'}</b></span>}
        {w.dealt && <span>Flagsmith dealt it to <b>{view.names[w.dealt]}</b></span>}
      </div>
      <div className="desk-signals">
        {SIGNALS.filter(([k]) => sig[k] !== undefined).map(([k, label, unit]) => (
          <div key={k}><span>{label.replace('LEAD', leaderName(view.leader))}</span><b className="mono">{unit === '%' ? percent(sig[k]!) : unit ? `${sig[k]!.toFixed(2)}${unit}` : sig[k]}</b></div>
        ))}
      </div>
      <ul className="desk-calls">
        {WHO.map(who => {
          const f = fills.find(x => x.who === who);
          const call = who === 'you' ? undefined : w.calls[who];
          const t = who === 'you' ? undefined : view.traders[who];
          const why = who === 'you' ? 'Your own call' : whyOf(t?.kind === 'playbook' ? t : undefined, call?.rule ?? 0, view.leader);
          return (
            <li key={who} style={{ ['--seat' as string]: COLOR[who] }} className={cx(!f && 'idle')}>
              <span className="desk-calls-who"><i />{nameOf(view, who)}</span>
              <b>{f ? sideWord(f.side) : who === 'you' ? 'No order' : call ? `${sideWord(call.side)}, ${dealing && w.dealt !== who ? 'not dealt' : 'sat out'}` : 'No call'}</b>
              <span className="desk-calls-why">{who === 'you' && !f ? 'Place a call on the next market to trade beside them' : why}</span>
              <span className={cx('desk-calls-pnl mono', f && f.pnl > 0 && 'gain', f && f.pnl < 0 && 'loss')}>{f ? `${money(f.pnl)}${f.state === 'open' ? ' open' : ''}` : ''}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Blotter({ view, fills }: { view: DeskView; fills: Fill[] }) {
  const rows = [...fills].reverse().slice(0, 60);
  if (!rows.length) return <div className="card-pad desk-note">No order yet. The first one fills when the first market opens.</div>;
  return (
    <div className="desk-blotter">
      <table className="table">
        <thead><tr><th>Market</th><th>Who</th><th>Side</th><th className="num">Entry</th><th className="num">Exit</th><th className="num">Paper P&amp;L</th></tr></thead>
        <tbody>
          {rows.map(f => (
            <tr key={`${f.w.start}:${f.who}`} style={{ ['--seat' as string]: COLOR[f.who] }}>
              <td className="mono">{clock(f.w.start, view.market)}</td>
              <td><span className="desk-calls-who"><i />{nameOf(view, f.who)}</span></td>
              <td>{f.side === 'up' ? 'Long' : 'Short'}</td>
              <td className="num mono">{price(f.w.open)}</td>
              <td className="num mono">{f.state === 'open' ? <span className="desk-open">{price(f.exit)}</span> : price(f.exit)}</td>
              <td className={cx('num mono', f.pnl > 0 && 'gain', f.pnl < 0 && 'loss')}>{money(f.pnl)}{f.state === 'open' ? ' open' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
