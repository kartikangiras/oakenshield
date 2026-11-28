import { useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from './Icons.tsx';
import type { IconName } from './Icons.tsx';

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

/* ---------- layout ---------- */

export function Card({ title, sub, children, pad = true }: { title?: ReactNode; sub?: ReactNode; children?: ReactNode; pad?: boolean }) {
  return (
    <section className="card">
      {title && (
        <div className="card-head">
          <div className="card-title">{title}</div>
          {sub && <div className="card-sub">{sub}</div>}
        </div>
      )}
      <div className={pad ? 'card-pad' : undefined}>{children}</div>
    </section>
  );
}

/** A titled page section: one idea per section, with room around it. */
export function Section({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-h">{title}</h2>
        {sub && <div className="section-sub">{sub}</div>}
      </div>
      <div className="section-body">{children}</div>
    </section>
  );
}

/** The top of a page: its name, a line about it and, beside them, where it stands. */
export function PageHead({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-hd">
      <div>
        <h1 className="page-title">{title}</h1>
        {sub && <div className="page-sub">{sub}</div>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </header>
  );
}

export function Empty({ icon, title, children }: { icon: IconName; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="icon-wrap"><Icon name={icon} size={20} /></div>
      <div className="empty-title">{title}</div>
      {children && <div className="empty-body">{children}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="card fade-in">
      <Empty icon="alert" title="Something went wrong">
        <div>{error.message}</div>
        <button type="button" className="btn sm" onClick={onRetry}><Icon name="refresh" size={12} />Try again</button>
      </Empty>
    </div>
  );
}

export function Skeleton({ h }: { h: number }) {
  return <div className="skeleton" style={{ height: h }} />;
}

/** What each line of a chart is, with its latest value. */
export function Legend({ items }: { items: ReadonlyArray<{ label: string; color: string; value: string }> }) {
  return (
    <div className="legend">
      {items.map(i => <span key={i.label}><i style={{ background: i.color }} />{i.label}<b>{i.value}</b></span>)}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async () => {
    // Without clipboard access the commands can still be selected in the block under the button.
    try { await navigator.clipboard.writeText(text); setState('copied'); } catch { setState('failed'); }
    setTimeout(() => setState('idle'), 1600);
  };
  return (
    <button type="button" className="btn sm" onClick={copy}>
      <Icon name={state === 'copied' ? 'check' : 'copy'} size={12} />
      {state === 'copied' ? 'Copied' : state === 'failed' ? 'Select the text to copy it' : 'Copy'}
    </button>
  );
}

/** Commands a person runs in their own terminal, with a button that copies them. */
export function CodeBlock({ code, title }: { code: string; title: ReactNode }) {
  return (
    <div className="card snippet">
      <div className="snippet-head">
        <span className="row"><Icon name="terminal" size={16} />{title}</span>
        <CopyButton text={code} />
      </div>
      <pre className="code">{code}</pre>
    </div>
  );
}
