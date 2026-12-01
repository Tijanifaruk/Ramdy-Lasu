import { useEffect, useState } from 'react';
import { Shell } from '../components/Shell.jsx';
import { beaconName, bluetoothAvailability } from '../lib/ble.js';
import {
  auditFor,
  closeSession,
  overrideMark,
  roster,
  setBleRequired,
  setProxyFlag,
} from '../lib/db.js';
import { attendanceReport, downloadCsv, downloadPdf, reportFilename } from '../lib/export.js';
import { formatClock, formatRemain, formatWhen, prettyCode } from '../lib/format.js';
import { syncNow } from '../lib/sync.js';
import { useAuth, useDbTick } from '../state.jsx';

export function SessionRoom({ id }) {
  const { auth } = useAuth();
  const tick = useDbTick();
  const [data, setData] = useState(null);
  const [audit, setAudit] = useState([]);
  const [now, setNow] = useState(() => Date.now());
  const [reason, setReason] = useState('');
  const [matric, setMatric] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const [bleNote, setBleNote] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    syncNow({ silent: true });
    const timer = setInterval(() => syncNow({ silent: true }), 3000);
    return () => clearInterval(timer);
  }, [id]);

  useEffect(() => {
    let live = true;
    Promise.all([roster(id), auditFor(id)]).then(([next, nextAudit]) => {
      if (!live) return;
      setData(next || { session: null, rows: [], enrolled: [], missing: [] });
      setAudit(nextAudit);
      setMatric((current) => current || next?.enrolled[0]?.matric || '');
    });
    return () => {
      live = false;
    };
  }, [id, tick]);

  if (!data) {
    return <Shell title="Class session" eyebrow="Lecturer" back="#/lecturer" wide><p className="empty">Opening the roster…</p></Shell>;
  }
  if (!data.session) {
    return <Shell title="Class session" eyebrow="Lecturer" back="#/lecturer" wide><p className="empty">This class is not on this device.</p></Shell>;
  }

  const { session, rows, enrolled, missing } = data;
  const presentCount = rows.filter((row) => row.mark === 'present').length;
  const open = session.status === 'open';

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(session.lectureCode);
      setCopied(true);
    } catch {
      setCopied(false);
      setError('Copy the code from the screen. Clipboard access was blocked.');
    }
  }

  async function onBleToggle() {
    setError('');
    const result = await setBleRequired(session.id, !session.bleRequired, auth.id);
    if (!result.ok) setError(result.error);
  }

  async function onBleStatus() {
    const status = await bluetoothAvailability();
    setBleNote(`${status.message} Beacon name ${beaconName(session.lectureCode)}.`);
  }

  async function onOverride(mark) {
    setError('');
    setMessage('');
    const result = await overrideMark({
      sessionId: session.id,
      matric,
      mark,
      reason,
      actor: auth.id,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setReason('');
    setMessage(`${matric} marked ${mark}.`);
  }

  async function onClose() {
    const result = await closeSession(session.id, auth.id);
    if (!result.ok) setError(result.error);
    setConfirmClose(false);
  }

  function onExport(kind) {
    const report = attendanceReport({ session, rows, enrolled });
    if (kind === 'csv') downloadCsv(reportFilename(session, 'csv'), report.csv);
    else downloadPdf(reportFilename(session, 'pdf'), report.lines);
  }

  return (
    <Shell title={`${session.courseCode} roster`} eyebrow="Lecturer" back="#/lecturer" wide>
      <section className={`code-card ${open ? '' : 'closed'}`}>
        <p className="code-label">{session.courseTitle}</p>
        <p className="lecture-code">{prettyCode(session.lectureCode)}</p>
        <p>{session.venue} · {formatWhen(session.startAt)}</p>
        <p className="window">{open ? formatRemain(session.windowEndsAt - now) : 'Session closed. The code has expired.'}</p>
        <div className="button-row">
          <button type="button" className="ghost" onClick={onCopy}>{copied ? 'Copied' : 'Copy code'}</button>
          <button type="button" className="ghost" onClick={() => syncNow({ silent: false })}>Sync now</button>
          <button type="button" className="ghost" onClick={() => onExport('csv')}>Export CSV</button>
          <button type="button" className="ghost" onClick={() => onExport('pdf')}>Export PDF</button>
        </div>
      </section>

      <section className="card">
        <div className="row-between">
          <h2>Bluetooth proximity</h2>
          <button type="button" className="ghost" onClick={onBleToggle} disabled={!open}>
            {session.bleRequired ? 'Required' : 'Not required'}
          </button>
        </div>
        <p className="fine">
          Beacon name {session.beaconName}. Browsers can scan for that name, but they cannot broadcast it.
          Leave this off to take attendance with the lecture code, device lock, and time window.
        </p>
        <button type="button" className="text-button" onClick={onBleStatus}>Check Bluetooth on this device</button>
        {bleNote ? <p className="banner wait" role="status">{bleNote}</p> : null}
      </section>

      <section>
        <h2 className="section-title">{presentCount} present · {enrolled.length} enrolled</h2>
        {rows.length === 0 ? <p className="empty">No check-ins yet. The list updates on this device immediately.</p> : null}
        <ul className="list">
          {rows.map((row) => (
            <li key={row.id} className={row.proxyFlag ? 'proxy' : ''}>
              <div>
                <strong>{row.name}</strong>
                <p>
                  {row.matric} · {formatClock(row.at)} · {row.mark}
                  {row.bleVerified ? ' · Beacon' : ' · Code only'}
                  {row.source === 'override' ? ' · Override' : ''}
                </p>
                {row.reason ? <p>{row.reason}</p> : null}
              </div>
              <div className="row-actions">
                <span className={row.syncStatus === 'synced' ? 'tag ok' : 'tag wait'}>
                  {row.syncStatus === 'synced' ? 'Synced' : 'Saved offline'}
                </span>
                {row.proxyFlag ? <span className="tag warn">Proxy</span> : null}
                <button type="button" className="ghost" onClick={() => setProxyFlag(row.id, !row.proxyFlag, auth.id)}>
                  {row.proxyFlag ? 'Clear flag' : 'Flag proxy'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {missing.length ? (
        <section className="card">
          <h2>Not checked in</h2>
          <ul className="plain">
            {missing.map((student) => (
              <li key={student.matric}><span>{student.name}<small>{student.matric}</small></span></li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="card form">
        <h2>Manual override</h2>
        <label htmlFor="override-student">Student</label>
        <select id="override-student" value={matric} onChange={(event) => setMatric(event.target.value)}>
          {enrolled.map((student) => (
            <option key={student.matric} value={student.matric}>{student.matric} · {student.name}</option>
          ))}
        </select>
        <label htmlFor="override-reason">Reason</label>
        <input
          id="override-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Arrived with the class rep, code not received"
        />
        {error ? <p className="error" role="alert">{error}</p> : null}
        {message ? <p className="banner ok" role="status">{message}</p> : null}
        <div className="button-row">
          <button type="button" className="primary" disabled={!open} onClick={() => onOverride('present')}>Mark present</button>
          <button type="button" className="danger-button" disabled={!open} onClick={() => onOverride('absent')}>Mark absent</button>
        </div>
      </section>

      <section className="card">
        <h2>Close session</h2>
        <p className="fine">Closing the class expires the lecture code. Export stays available.</p>
        {open && !confirmClose ? (
          <button type="button" className="danger-button" onClick={() => setConfirmClose(true)}>Close and finalize</button>
        ) : null}
        {confirmClose ? (
          <div className="button-row">
            <button type="button" className="danger-button" onClick={onClose}>Confirm close</button>
            <button type="button" className="ghost" onClick={() => setConfirmClose(false)}>Keep open</button>
          </div>
        ) : null}
        {!open ? <p className="banner wait">Finalized {formatWhen(session.closedAt)}.</p> : null}
      </section>

      <details className="card">
        <summary>Audit log ({audit.length})</summary>
        <ul className="plain">
          {audit.map((entry) => (
            <li key={entry.id}>
              <span>
                <strong>{entry.action}</strong>
                <small>{formatWhen(entry.at)} · {entry.actor} · {entry.reason}</small>
              </span>
            </li>
          ))}
        </ul>
      </details>
    </Shell>
  );
}
