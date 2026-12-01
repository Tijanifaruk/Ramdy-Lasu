import { useEffect, useState } from 'react';
import { pendingCount } from '../lib/db.js';
import { lastSyncNote, syncNow } from '../lib/sync.js';
import { useDbTick } from '../state.jsx';

let autoSyncStarted = false;

export function StatusPill() {
  const tick = useDbTick();
  const [online, setOnline] = useState(() => navigator.onLine);
  const [pending, setPending] = useState(0);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    pendingCount().then((count) => {
      if (live) setPending(count);
    });
    lastSyncNote().then((row) => {
      if (live && row?.message) setNote(row.message);
    });
    return () => {
      live = false;
    };
  }, [tick]);

  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      syncNow({ silent: true });
    };
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    if (!autoSyncStarted && navigator.onLine) {
      autoSyncStarted = true;
      syncNow({ silent: true });
    }
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  async function onSync() {
    setBusy(true);
    const result = await syncNow({ silent: false });
    if (result.reason === 'not-configured') {
      setNote('Records stay on this phone until Firebase is configured.');
    }
    setBusy(false);
  }

  const label = !online
    ? pending ? `Offline · ${pending} pending` : 'Offline'
    : pending ? `Pending sync · ${pending}` : 'Online';

  return (
    <div className="status-wrap">
      <button
        type="button"
        className={`pill ${online ? 'on' : 'off'} ${pending ? 'waiting' : ''}`}
        onClick={onSync}
        disabled={busy}
        aria-live="polite"
      >
        <i />
        {busy ? 'Syncing' : label}
      </button>
      {note ? <p className="sync-note" title={note}>{note}</p> : null}
    </div>
  );
}

export function Shell({ title, eyebrow = 'LASU', wide = false, back, tabs, children }) {
  return (
    <div className={`app ${wide ? 'wide' : ''} ${tabs ? 'has-tabs' : ''}`}>
      <header className="top">
        {back ? <a className="back" href={back}>Back</a> : <span className="back-spacer" />}
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
        </div>
        <StatusPill />
      </header>
      <main>{children}</main>
      {tabs}
    </div>
  );
}

export function StudentTabs({ current }) {
  const items = [
    ['/student', 'Courses'],
    ['/student/checkin', 'Check in'],
    ['/student/history', 'History'],
  ];
  return (
    <nav className="tabs" aria-label="Student">
      {items.map(([href, label]) => (
        <a key={href} href={`#${href}`} aria-current={current === href ? 'page' : undefined}>
          {label}
        </a>
      ))}
    </nav>
  );
}

export function StandingCard({ stat, href }) {
  const body = (
    <>
      <div className="standing-top">
        <div>
          <p className="code-label">{stat.code}</p>
          <h2>{stat.title}</h2>
        </div>
        <p className={`gate gate-${stat.gate}`}>{stat.gateLabel}</p>
      </div>
      <p className="pct">
        <strong>{stat.held ? `${stat.pct}%` : '—'}</strong>
        <span>{stat.bandLabel}</span>
      </p>
      <p className="count">{stat.attended} of {stat.held} classes</p>
      <div className="bar" aria-hidden="true">
        <span style={{ width: `${Math.min(stat.pct, 100)}%` }} />
        <i />
      </div>
    </>
  );
  if (href) return <a className={`standing ${stat.band}`} href={href}>{body}</a>;
  return <article className={`standing ${stat.band}`}>{body}</article>;
}
