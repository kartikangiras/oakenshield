import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { Icon, Logo } from './components/Icons.tsx';
import { cx } from './components/ui.tsx';
import { api } from './lib/api.ts';
import type { ArenaSummary } from './lib/api.ts';
import { useLocalStorage, useRoute } from './lib/hooks.ts';
import { ArenaPage } from './pages/Arena.tsx';
import { DeskPage } from './pages/Desk.tsx';

/*
 * The shell: a top bar and one page. The arenas the server has are the navigation, so there is
 * nothing in the bar that is not an arena, the way back to the landing page, or the theme.
 */

type Theme = 'dark' | 'light';

/** How often the list is asked for again, so a start or a verdict reaches the top bar. */
const LIST_POLL = 30_000;

/**
 * The arenas the server lists, asked for again while the tab is in view. A server from before there
 * were several arenas has no list: the top bar then has no navigation and the page shows its one arena.
 */
function useArenas() {
  const [arenas, setArenas] = useState<ArenaSummary[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () => { api.arenas().then(a => { if (alive) setArenas(a); }, () => {}); };
    const again = () => { if (document.visibilityState === 'visible') load(); };
    load();
    const t = setInterval(again, LIST_POLL);
    document.addEventListener('visibilitychange', again);
    return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', again); };
  }, []);
  return arenas;
}

const STATUS: Record<ArenaSummary['status'], string> = { draft: 'Draft', ready: 'Ready to start', running: 'Running', decided: 'Decided' };
/** A replay is never called live, so a running one says what it is. */
const statusOf = (a: ArenaSummary) => (a.status === 'running' && a.replay ? 'Replay running' : STATUS[a.status]);
/** Where an arena's markets come from, and whether they are happening now. An exchange is only live in its session. */
const venueOf = (a: ArenaSummary) => {
  if (a.kind !== 'position') return 'Polymarket, live';
  if (a.replay) return `${a.source === 'yahoo' ? 'US stocks' : 'Crypto spot'}, replay of recorded sessions`;
  return a.source === 'yahoo' ? 'US stocks, the regular session' : 'Crypto spot, live';
};
/** The market in a word, so the bar reads as a choice between markets. */
const marketOf = (a: ArenaSummary) => (a.source === 'yahoo' ? 'Stocks' : 'Crypto');

/** The arenas as links, then the trading desk. */
function ArenaNav({ arenas, open, desk }: { arenas: ArenaSummary[]; open: string | undefined; desk: boolean }) {
  const nav = useRef<HTMLElement>(null);
  // More arenas than fit scroll sideways inside the bar, so the open one is brought to the middle of what shows.
  useEffect(() => {
    const el = nav.current;
    const on = el?.querySelector<HTMLElement>('[aria-current]');
    if (el && on) el.scrollLeft += on.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - on.offsetWidth) / 2;
  }, [open, arenas.length, desk]);
  return (
    <nav ref={nav} className="nav" aria-label="Arenas and the trading desk">
      {arenas.length > 1 && arenas.map(a => (
        <a key={a.id} className={cx('nav-link', !desk && a.id === open && 'on')} href={`#/arena/${a.id}`} aria-current={!desk && a.id === open ? 'page' : undefined} title={`${a.name}. ${venueOf(a)}.`}>
          <span className={cx('nav-dot', a.status)} aria-hidden="true" />
          <span className="nav-kind">{marketOf(a)}</span>
          {a.name.split(':')[0]}
          <span className="nav-status">{statusOf(a)}</span>
        </a>
      ))}
      <a className={cx('nav-link', desk && 'on')} href="#/desk" aria-current={desk ? 'page' : undefined} title="Pick a market and watch the agents trade it on paper">
        <span className="nav-kind">Paper</span>
        Trading desk
      </a>
    </nav>
  );
}

function NotFound() {
  return (
    <div className="card fade-in">
      <div className="empty">
        <div className="icon-wrap"><Icon name="search" size={20} /></div>
        <h1 className="empty-title">Page not found</h1>
        <div className="empty-body">There is no page at this address.</div>
        <a className="btn primary" href="#/">Back to the arena</a>
      </div>
    </div>
  );
}

export function App() {
  const route = useRoute();
  const arenas = useArenas();
  const [theme, setTheme] = useLocalStorage<Theme>('oak-theme', (document.documentElement.dataset.theme as Theme) ?? 'dark');
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);

  // `#/` and `#/arena` are the server's default arena and `#/arena/<folder>` is that one. Nothing else is a page.
  const desk = route[0] === 'desk' && route.length <= 2;
  const known = route.length === 0 || (route[0] === 'arena' && route.length <= 2);
  const id = known ? route[1] : undefined;
  // The server lists its default arena first.
  const open = known ? id ?? arenas[0]?.id : undefined;
  const other = theme === 'dark' ? 'light' : 'dark';

  const skip = (e: MouseEvent<HTMLAnchorElement>) => { e.preventDefault(); document.getElementById('main')?.focus(); };

  return (
    <div className="app">
      {/* Routes live in the hash, so the skip link moves focus itself. */}
      <a className="skip" href="#main" onClick={skip}>Skip to content</a>
      <header className="topbar">
        <div className="topbar-in">
          <a className="brand" href="/" aria-label="Oakenshield, the landing page">
            <Logo size={24} />
            <span>Oakenshield</span>
          </a>
          <ArenaNav arenas={arenas} open={open} desk={desk} />
          <button type="button" className="round" title={`Switch to the ${other} theme`} aria-label={`Switch to the ${other} theme`} onClick={() => setTheme(other)}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={20} />
          </button>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="content">
        {desk ? <DeskPage start={route[1]} /> : known ? <ArenaPage key={id ?? ''} id={id} arenas={arenas} /> : <NotFound />}
      </main>
    </div>
  );
}
