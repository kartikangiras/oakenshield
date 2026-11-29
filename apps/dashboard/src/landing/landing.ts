/*
 * Landing page behaviour: the menu, the switch between the arenas, the arena's scoreboard, the tape
 * of its latest paper trades, the flag dealing them one at a time, the verdict's chance bars, the
 * state of each scenario, scroll reveals, the current section in the nav,
 * the tagline that lights up word by word, numbers that count up, and the copy buttons. The page
 * reads this site's own server and nothing else: it sends no events and keeps nothing in the browser.
 */
import type { AgentKey } from '../../../../packages/arena/src/agents.ts';
import type { ArenaRecord } from '../../../../packages/arena/src/debate.ts';
import type { ArenaState } from '../../../../packages/arena/src/ledger.ts';
import type { Side } from '../../../../packages/arena/src/playbook.ts';
import type { ArenaSummary, ArenaView } from '../lib/api.ts';
import { NAMES, inWords, nameOf, named, whyOf } from '../lib/arena-words.ts';
import { mountDeal } from '../lib/deal-viz.ts';
import { mountDuelViz } from '../lib/duel-viz.ts';
import './landing.css';

document.documentElement.classList.add('js');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// The full screen menu (small screens).
const navWrap = document.querySelector<HTMLElement>('.nav-wrap');
const burger = document.querySelector<HTMLButtonElement>('.burger');
const menu = document.getElementById('menu');
if (navWrap && burger && menu) {
  menu.hidden = false;
  menu.inert = true;
  const setMenu = (open: boolean) => {
    navWrap.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.inert = !open;
    document.body.style.overflow = open ? 'hidden' : '';
  };
  burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', e => { if ((e.target as HTMLElement).closest('a')) setMenu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
}

// The arena, from the files the dashboard reads (GET /api/arena). The page ships with
// the debate's numbers written in; they are filled again from the record, so the two cannot drift.
// Once a person has started the experiment and markets have settled, the scoreboard replays them:
// one dot per market, in the order they settled. Before that it shows the backtest and the rule.
interface Seal { experiment: number; started_at: string | null }
interface Verdict {
  state: 'decided' | 'void'; winner: string | null; why: string; read_at: string;
  rule?: { win_above: number };
  table?: Record<string, Record<string, { chance_to_win?: number }>>;
}

const one = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector);
const say = (selector: string, text: string) => { const el = one(selector); if (el) el.textContent = text; };
const count = (n: number) => n.toLocaleString('en-US');
/** A share with one decimal, and none when it is a whole number: 54.5%, 52%. */
const share = (v: number) => `${(v * 100).toFixed(1).replace(/\.0$/, '')}%`;
/** A paper profit with its sign: +$7.99, −$10.04. */
const money = (v: number) => `${v < 0 ? '−' : '+'}$${Math.abs(v).toFixed(2)}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
/** A trade whose market has settled. */
const settledOf = (t: ArenaState['feed'][number]) => t.won !== undefined && t.profit !== undefined;

function fill(record: ArenaRecord, leader?: string) {
  const { brief, finalists, coin, past, usage } = record;
  const values: Record<string, string> = {
    name: record.name,
    'hours.seen': String(brief.past.hours - brief.past.held_hours),
    'hours.held': String(brief.past.held_hours),
    'past.seen': count(past.seen),
    'past.held': count(past.held),
    'coin.seen': share(coin.seen.rate),
    'coin.held': share(coin.held.rate),
    'rule.min': count(brief.rule.min_per_arm),
    'rule.win': share(brief.rule.win_above),
    'rule.harm': share(brief.rule.harm_below),
    'usage.calls': count(usage.calls),
    'usage.seconds': count(usage.seconds),
    'usage.tokens': count(usage.tokens.in + usage.tokens.out),
    stake: `$${count(brief.venue.stake)}`,
  };
  if (record.agreement !== null) values.agreement = share(record.agreement);
  for (const [short, key] of [['a', 'agent_a'], ['b', 'agent_b']] as [string, AgentKey][]) {
    const f = finalists[key];
    if (!f) continue;
    values[`${short}.playbook`] = f.playbook.name;
    values[`${short}.seen`] = share(f.seen.rate);
    values[`${short}.held`] = share(f.held.rate);
    for (const [arm, rate] of Object.entries(f.predicts ?? {})) values[`${short}.p.${arm}`] = share(rate);
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-fill]')) {
    const value = values[el.dataset.fill ?? ''];
    if (value !== undefined) el.textContent = value;
  }
  // The playbooks, in the same words the dashboard uses.
  for (const list of document.querySelectorAll<HTMLElement>('[data-rules]')) {
    const playbook = finalists[list.dataset.rules as AgentKey]?.playbook;
    if (!playbook) continue;
    const row = (text: string, side: Side, cls = '') => {
      const li = document.createElement('li');
      if (cls) li.className = cls;
      const when = document.createElement('span');
      when.textContent = text;
      const call = document.createElement('b');
      call.textContent = side === 'up' ? 'Up' : 'Down';
      li.append(when, call);
      return li;
    };
    list.replaceChildren(...playbook.rules.map(rule => row(inWords(rule, leader), rule.side)), row('Otherwise', playbook.otherwise, 'else'));
  }
}

/** The tape under the hills: the latest settled paper trades, newest first, in place of the terms. A position is long or short. */
function showTape(feed: ArenaState['feed'], name: (k: string) => string, held: boolean) {
  const tape = one('[data-arena-tape]');
  const settled = feed.filter(settledOf).slice(0, 12);
  if (!tape || settled.length < 6) return;
  const row = (t: ArenaState['feed'][number]) => {
    const li = document.createElement('li');
    li.dataset.arm = t.arm;
    const asset = document.createElement('b');
    asset.textContent = t.asset.toUpperCase();
    const profit = document.createElement('span');
    profit.className = (t.profit ?? 0) < 0 ? 'loss' : 'gain';
    profit.textContent = money(t.profit ?? 0);
    const call = held ? `went ${t.side === 'up' ? 'long' : 'short'}` : `called ${t.side}`;
    li.append(asset, ` ${name(t.arm)} ${call} and ${t.won ? 'won' : 'lost'} `, profit);
    return li;
  };
  const lists = [...tape.querySelectorAll('ul')];
  for (const list of lists) list.replaceChildren(...settled.map(row));
  lists[0]?.setAttribute('aria-label', 'The latest paper trades');
}

/** The verdict's bars: each playbook's chance to beat the coin by Flagsmith's reading, against the line the rule drew. */
function showChances(verdict: Verdict | null, goal: string) {
  const block = one('[data-arena-chances]');
  if (!block) return;
  const table = verdict?.table?.[goal] ?? Object.values(verdict?.table ?? {})[0];
  block.hidden = !table;
  if (!table) return;
  if (verdict?.rule) block.style.setProperty('--need', String(verdict.rule.win_above * 100));
  for (const el of block.querySelectorAll<HTMLElement>('[data-chance]')) {
    const chance = table[el.dataset.chance ?? '']?.chance_to_win;
    el.hidden = chance === undefined;
    if (chance === undefined) continue;
    el.style.setProperty('--p', (chance * 100).toFixed(1));
    const label = el.querySelector('b');
    if (label) label.textContent = share(chance);
  }
}

// What the scoreboard and the tape show before an arena has anything to replay. The switch between
// the arenas puts it back, so an arena that has not started never wears another one's trades.
const keep = (el: HTMLElement | null) => {
  const first = el ? [...el.childNodes].map(n => n.cloneNode(true)) : [];
  return () => el?.replaceChildren(...first.map(n => n.cloneNode(true)));
};
const resetStage = keep(one('[data-arena-viz]'));
const resetTape = keep(one('[data-arena-tape]'));
const appLinks = [...document.querySelectorAll<HTMLAnchorElement>('a[href="/app/"]')];
let viz: { destroy(): void } | null = null;
let deal: { destroy(): void } | null = null;

function showArena(view: ArenaView | null, primary = true) {
  viz?.destroy();
  deal?.destroy();
  viz = deal = null;
  resetStage();
  resetTape();
  const dealt = one('[data-arena-deal]');
  if (dealt) dealt.hidden = true;
  // What the versions are called is the arena's to say: the page ships with the names it had when it was built.
  const names = { ...NAMES, ...view?.names };
  for (const el of document.querySelectorAll<HTMLElement>('[data-name]')) el.textContent = nameOf(names, el.dataset.name ?? '');
  const record = (view?.record ?? null) as ArenaRecord | null;
  if (!record || !view) return;
  // The words on the page follow the venue: stocks are a replay of recorded sessions, the crypto markets are live.
  const held = view.venue?.kind === 'position';
  const replayed = !!view.venue?.replay;
  document.documentElement.dataset.market = view.venue?.source === 'yahoo' ? 'stocks' : 'crypto';
  for (const a of appLinks) a.href = primary ? '/app/' : `/app/#/arena/${view.id}`;
  say('[data-arena-meta]', `${replayed ? 'Replay of recorded sessions' : 'Live five minute markets'} · Paper money`);
  say('[data-arena-status]', 'Backtest');
  fill(record, view?.venue?.leader);
  // Until a person has started the experiment, anything else in the directory is a rehearsal.
  const seal = view?.seal as Seal | null;
  const status = one('[data-arena-status]');
  const verdict = (view?.verdict ?? null) as Verdict | null;
  // The page ships with the verdict it was built with. An arena without one says so.
  if (!verdict) {
    say('[data-arena-verdict]', 'Not read yet');
    say('[data-arena-verdict-meta]', 'Read once, when every version has its markets');
    say('[data-arena-why]', "Until it is read, the dashboard shows the runner's own counts, one dot per settled market. The numbers that decide are Flagsmith's.");
  }
  showChances(verdict, record.brief.event.key);
  if (!seal?.started_at) {
    if (status) status.textContent = 'Waiting for a person to start it';
    return;
  }
  const state = (view?.state ?? null) as ArenaState | null;
  const name = (k: string) => nameOf(names, k);
  if (state) showTape(state.feed, name, held);
  // The flag at work: the same trades, oldest first, one at a time.
  const rows = state ? state.feed.filter(settledOf).reverse() : [];
  if (dealt && state && rows.length >= 6) {
    dealt.hidden = false;
    deal = mountDeal(dealt, {
      rows: rows.map(t => ({
        asset: t.asset, start: t.start, arm: t.arm, side: t.side, won: !!t.won, profit: t.profit ?? 0,
        why: whyOf(record.finalists[t.arm as AgentKey]?.playbook, t.rule, view.venue?.leader),
      })),
      arms: state.order.map(k => ({ key: k, label: name(k) })),
      sides: held ? { up: 'Long', down: 'Short' } : { up: 'Up', down: 'Down' },
      caption: `The last ${rows.length} settled paper trades${replayed ? ' of the replay' : ''}, in the order they happened.`,
    });
  }
  const decided = verdict?.state === 'decided';
  const winner = decided && verdict.winner && verdict.winner !== 'control' ? verdict.winner : null;
  const settled = state ? state.order.reduce((n, k) => n + (state.arms[k]?.settled ?? 0), 0) : 0;
  const result = decided ? (winner ? `${name(winner)} wins` : 'The coin stays') : verdict ? 'Void' : `${count(settled)} markets settled`;

  say('[data-arena-meta]', `Experiment ${seal.experiment} in Flagsmith · ${replayed ? 'Replay of recorded sessions · ' : ''}Paper money`);
  const stage = one('[data-arena-viz]');
  if (state && settled && stage) {
    stage.replaceChildren();
    viz = mountDuelViz(stage, {
      lanes: state.order.map(k => ({
        key: k,
        label: name(k),
        note: k === 'control' ? 'The control' : record.agents[k as AgentKey]?.stance,
        visitors: state.arms[k]?.settled ?? 0,
        converted: state.arms[k]?.won ?? 0,
      })),
      visits: state.replay,
      baseline: 'control',
      did: 'right call',
      missed: 'Wrong call',
      unit: 'markets',
      winner,
      result,
      status,
      caption: replayed ? 'One dot is one recorded market, in the order they happened.' : 'One dot is one market, in the order they settled.',
      autoplay: true,
      delay: 1200,
    });
  } else if (status) status.textContent = 'Running: no market has settled yet';

  if (verdict) {
    say('[data-arena-verdict]', result);
    say('[data-arena-verdict-meta]', `Experiment ${seal.experiment} · Read once on ${day(verdict.read_at)}`);
    say('[data-arena-why]', named(verdict.why, names));
  } else {
    say('[data-arena-verdict-meta]', `Experiment ${seal.experiment} is running · Read once, when every version has its markets`);
  }
}
// Without the server the page keeps what it was built with. It opens on the arena the server lists
// first; the switch above the scoreboard shows another one.
let asked = 0;
function openArena(id?: string) {
  const mine = ++asked;
  fetch(id ? `/api/arena?id=${encodeURIComponent(id)}` : '/api/arena', { headers: { accept: 'application/json' } })
    .then(response => (response.ok ? response.json() as Promise<ArenaView | null> : null))
    .then(view => {
      // A slow answer never draws over the arena picked after it.
      if (mine !== asked) return;
      showArena(view, !id);
      if (view) markPick(view.id);
    })
    .catch(() => {});
}
const picks = [...document.querySelectorAll<HTMLButtonElement>('[data-market-pick]')];
function markPick(id: string) {
  const at = picks.findIndex(b => b.dataset.marketPick === id);
  if (at < 0) return;
  picks.forEach((b, i) => { b.setAttribute('aria-pressed', String(i === at)); });
  one('[data-market-picks]')?.setAttribute('data-on', String(at));
}
/** The switch shows once the server lists both arenas it names. The first one listed is the one the page opened on. */
function showPicks(arenas: ArenaSummary[]) {
  const box = one('[data-market-picks]');
  if (!box || !picks.every(b => arenas.some(a => a.id === b.dataset.marketPick && a.status !== 'draft'))) return;
  box.hidden = false;
  const first = arenas[0]?.id;
  const pick = (id: string | undefined) => openArena(id === first ? undefined : id);
  for (const b of picks) b.addEventListener('click', () => { if (b.getAttribute('aria-pressed') !== 'true') pick(b.dataset.marketPick); });
  // The pixel switch between the two names flips to the other one.
  box.querySelector('.pick-toggle')?.addEventListener('click', () => pick(picks.find(b => b.getAttribute('aria-pressed') !== 'true')?.dataset.marketPick));
}
openArena();

// The scenarios: each says how far the arena of that name has come, and nothing when there is none.
// Without the server the first one keeps its plain link to the arena.
function showScenes(arenas: ArenaSummary[]) {
  for (const el of document.querySelectorAll<HTMLElement>('[data-scene]')) {
    const arena = arenas.find(a => a.id === el.dataset.scene);
    const words = !arena ? null : {
      draft: null,
      ready: 'Ready to start',
      running: arena.replay ? 'Replay running' : 'Running now',
      decided: 'Decided',
    }[arena.status];
    el.hidden = !words;
    if (!words) continue;
    el.textContent = words;
    el.classList.toggle('none', arena?.status !== 'running');
  }
}
fetch('/api/arenas', { headers: { accept: 'application/json' } })
  .then(response => (response.ok ? response.json() as Promise<{ arenas: ArenaSummary[] }> : null))
  .then(body => { if (body) { showScenes(body.arenas); showPicks(body.arenas); } })
  .catch(() => {});

// Fade up as sections enter the viewport, staggered among siblings.
const revealed = new IntersectionObserver(entries => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    e.target.classList.add('in');
    revealed.unobserve(e.target);
  }
}, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
for (const el of document.querySelectorAll<HTMLElement>('[data-reveal]')) {
  const siblings = el.parentElement ? [...el.parentElement.children].filter(c => c.hasAttribute('data-reveal')) : [];
  el.style.transitionDelay = `${Math.max(0, siblings.indexOf(el)) * 100}ms`;
  if (reduceMotion) el.classList.add('in'); else revealed.observe(el);
}

// Mark the nav link for the section in the middle of the screen.
const navLinks = [...document.querySelectorAll<HTMLAnchorElement>('.nav-links a')];
const spy = new IntersectionObserver(entries => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    for (const a of navLinks) {
      if (a.hash === `#${e.target.id}`) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  }
}, { rootMargin: '-45% 0px -50% 0px' });
for (const id of ['top', ...navLinks.map(a => a.hash.slice(1))]) {
  const section = document.getElementById(id);
  if (section) spy.observe(section);
}

// Tagline: words go from muted to full colour one at a time, in reading order, once it is on screen.
// The lines stay lines; a screen reader gets the sentence whole instead of word by word.
const tagline = document.querySelector<HTMLElement>('[data-words]');
if (tagline) {
  const sentences: string[] = [];
  let n = 0;
  for (const line of tagline.querySelectorAll<HTMLElement>('.line')) {
    const words = (line.textContent ?? '').trim().split(/\s+/);
    sentences.push(words.join(' '));
    line.setAttribute('aria-hidden', 'true');
    line.replaceChildren(...words.flatMap((w, i) => {
      const span = document.createElement('span');
      span.className = 'w';
      span.textContent = w;
      span.style.transitionDelay = `${n++ * 110}ms`;
      return i < words.length - 1 ? [span, document.createTextNode(' ')] : [span];
    }));
  }
  const whole = document.createElement('span');
  whole.className = 'sr-only';
  whole.textContent = sentences.join(' ');
  tagline.prepend(whole);
  if (reduceMotion) tagline.classList.add('lit');
  else {
    const seen = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      tagline.classList.add('lit');
      seen.disconnect();
    }, { threshold: 0.4 });
    seen.observe(tagline);
  }
}

// Numbers marked data-count run up to their value once, when they come into view.
if (!reduceMotion) {
  const counted = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      counted.unobserve(e.target);
      const el = e.target as HTMLElement;
      const to = Number((el.textContent ?? '').replace(/\D/g, ''));
      const started = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - started) / 1600);
        el.textContent = count(Math.round(to * (1 - (1 - t) ** 4)));
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }, { threshold: 0.6 });
  for (const el of document.querySelectorAll<HTMLElement>('[data-count]')) counted.observe(el);
}

// Copy buttons: data-copy names the element whose text goes to the clipboard.
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  const label = button.querySelector<HTMLElement>('.copy-label');
  let timer = 0;
  button.addEventListener('click', async () => {
    const source = document.getElementById(button.dataset.copy ?? '');
    const text = source?.textContent?.trim();
    if (!source || !text) return;
    // Where the clipboard is refused, select the line so it can be copied by hand.
    try { await navigator.clipboard.writeText(text); } catch { getSelection()?.selectAllChildren(source); return; }
    button.classList.add('copied');
    if (label) label.textContent = 'Copied';
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      button.classList.remove('copied');
      if (label) label.textContent = 'Copy';
    }, 2000);
  });
}

// A link to a question in the FAQ opens it.
const openTarget = () => {
  const target = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
  if (target instanceof HTMLDetailsElement) target.open = true;
};
addEventListener('hashchange', openTarget);
openTarget();
