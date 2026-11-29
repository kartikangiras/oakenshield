import './deal-viz.css';

/*
 * The flag at work, one market at a time: a market comes in, the switch goes to the version the
 * flag served, that version makes its call, and the market settles. It replays trades the arena
 * really made, oldest first, and starts again at the end.
 *
 * Plain DOM, no framework, because two pages use it: the landing page (landing.ts) and the
 * dashboard (pages/Arena.tsx). Colours come from the page: --deal-1, --deal-2, … for the versions
 * in the switch's order, --deal-gain and --deal-loss for how a market settled.
 */

export interface DealRow {
  asset: string;
  /** When the market opened, in seconds. */
  start: number;
  /** The version the flag served. */
  arm: string;
  side: 'up' | 'down';
  won: boolean;
  profit: number;
  /** Why the version made that call, in a sentence. */
  why?: string;
}

export interface DealOptions {
  /** Settled trades, oldest first. */
  rows: DealRow[];
  /** The versions in the switch's order, with the names people know them by. */
  arms: { key: string; label: string }[];
  /** What a call is called on this venue: Up and Down, or Long and Short. */
  sides: { up: string; down: string };
  /** What is being replayed, in a line under the switch. */
  caption: string;
}

/** How long one market stays, and when each of its steps begins, in milliseconds. */
const CYCLE = 2600;
const STEPS = [0, 460, 1040, 1560];
const TRAIL = 32;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
  const node = document.createElement(tag);
  node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
const when = (seconds: number) => {
  const d = new Date(seconds * 1000);
  return `${d.toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })}, ${d.toISOString().slice(11, 16)} UTC`;
};
const money = (v: number) => `${v < 0 ? '−' : '+'}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function mountDeal(root: HTMLElement, opt: DealOptions): { destroy(): void } {
  const { rows, arms } = opt;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const deal = el('div', 'deal');
  deal.setAttribute('role', 'img');
  deal.setAttribute('aria-label', `${opt.caption} The flag deals each market to one version, the version makes its call and the market settles.`);
  deal.style.setProperty('--deal-n', String(arms.length));

  const count = el('span', 'deal-count');
  const top = el('div', 'deal-top');
  top.append(el('span', 'deal-title', 'The flag deals'), count);

  const asset = el('b', 'deal-asset');
  const time = el('span', 'deal-time');
  const market = el('div', 'deal-market');
  market.append(el('span', 'deal-label', 'Market'), asset, time);

  const names = el('div', 'deal-names');
  const labels = arms.map((a, i) => {
    const name = el('span', 'deal-name', a.label);
    name.style.setProperty('--c', `var(--deal-${i + 1})`);
    names.append(name);
    return name;
  });
  const knob = el('span', 'deal-knob');
  const track = el('div', 'deal-track');
  track.append(...arms.map(() => el('span', 'deal-slot')), knob);
  const why = el('p', 'deal-why');
  const flag = el('div', 'deal-switch');
  flag.append(names, track, why);

  const side = el('b', 'deal-side');
  const out = el('span', 'deal-out');
  const call = el('div', 'deal-call');
  call.append(el('span', 'deal-label', 'Call'), side, out);

  const row = el('div', 'deal-row');
  row.append(market, flag, call);
  const trail = el('div', 'deal-trail');
  deal.append(top, row, trail, el('p', 'deal-caption', opt.caption));
  root.replaceChildren(deal);

  const place = (arm: string) => Math.max(0, arms.findIndex(a => a.key === arm));
  const pip = (t: DealRow) => {
    const dot = el('i', t.won ? 'deal-won' : 'deal-lost');
    dot.style.setProperty('--c', `var(--deal-${place(t.arm) + 1})`);
    trail.append(dot);
    while (trail.childElementCount > TRAIL) trail.firstElementChild?.remove();
  };
  /** Everything a step shows. Steps before it stay; a later one is hidden by the stylesheet. */
  const show = (i: number, step: number) => {
    const t = rows[i]!;
    const at = place(t.arm);
    if (step === 0) {
      asset.textContent = t.asset.toUpperCase();
      time.textContent = when(t.start);
      count.textContent = `Trade ${i + 1} of ${rows.length}`;
      why.textContent = t.why ?? '';
      side.textContent = t.side === 'up' ? opt.sides.up : opt.sides.down;
      side.dataset.side = t.side;
      out.textContent = `${t.won ? 'Won' : 'Lost'} ${money(t.profit)}`;
      deal.dataset.won = String(t.won);
      if (i === 0) trail.replaceChildren();
    }
    if (step === 1) {
      deal.style.setProperty('--deal-at', String(at));
      deal.style.setProperty('--deal-c', `var(--deal-${at + 1})`);
      labels.forEach((name, n) => name.classList.toggle('on', n === at));
    }
    if (step === 3) pip(t);
    deal.dataset.step = String(step);
  };

  let timers: number[] = [];
  let index = 0;
  let running = false;
  const stop = () => { timers.forEach(clearTimeout); timers = []; running = false; };
  const play = () => {
    if (running || !rows.length) return;
    running = true;
    const next = () => {
      const i = index;
      timers = STEPS.map((ms, step) => window.setTimeout(() => show(i, step), ms));
      timers.push(window.setTimeout(() => { index = (i + 1) % rows.length; next(); }, CYCLE));
    };
    next();
  };

  // Without motion it is the latest trade, settled, with the ones before it in the trail.
  if (still || !('IntersectionObserver' in window)) {
    const last = rows.length - 1;
    if (last >= 0) {
      for (const t of rows.slice(-TRAIL, -1)) pip(t);
      for (let step = 0; step < STEPS.length; step++) show(last, step);
    }
    return { destroy() { root.replaceChildren(); } };
  }

  // It plays while it is on screen and the tab is in view.
  let inView = false;
  const sync = () => { if (inView && document.visibilityState === 'visible') play(); else stop(); };
  const seen = new IntersectionObserver(entries => { inView = entries.some(e => e.isIntersecting); sync(); }, { threshold: 0.3 });
  seen.observe(deal);
  document.addEventListener('visibilitychange', sync);
  if (rows.length) show(0, 0);

  return {
    destroy() {
      stop();
      seen.disconnect();
      document.removeEventListener('visibilitychange', sync);
      root.replaceChildren();
    },
  };
}
