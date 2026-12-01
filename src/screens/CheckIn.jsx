import { useEffect, useRef, useState } from 'react';
import { Shell, StudentTabs } from '../components/Shell.jsx';
import { proximityError, startProximity } from '../lib/ble.js';
import { checkIn, getCheckin, listSessions } from '../lib/db.js';
import { prettyCode } from '../lib/format.js';
import { syncNow } from '../lib/sync.js';
import { useAuth, useDbTick } from '../state.jsx';

export function CheckIn() {
  const { auth } = useAuth();
  const tick = useDbTick();
  const [code, setCode] = useState('');
  const [sessions, setSessions] = useState([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const sessionsRef = useRef([]);
  sessionsRef.current = sessions;

  useEffect(() => {
    syncNow({ silent: true });
  }, []);

  useEffect(() => {
    let live = true;
    listSessions().then((rows) => {
      if (live) setSessions(rows);
    });
    return () => {
      live = false;
    };
  }, [tick]);

  const digits = code.replace(/\D/g, '').slice(0, 6);
  const match = sessions.find((session) => session.lectureCode === digits);

  async function onSubmit(event) {
    event.preventDefault();
    setResult(null);
    const current = sessionsRef.current.find((session) => session.lectureCode === digits && session.status === 'open')
      || sessionsRef.current.find((session) => session.lectureCode === digits);
    let blePromise = null;
    if (current?.status === 'open' && current.bleRequired) {
      blePromise = startProximity(current.lectureCode);
    }
    setBusy(true);
    try {
      let ble = null;
      if (blePromise) ble = await blePromise;
      await syncNow({ silent: true });
      let saved = await checkIn({ matric: auth.matric, lectureCode: digits, ble });
      if (!saved.ok && !ble && saved.error.includes('does not match')) {
        await syncNow({ silent: true });
        saved = await checkIn({ matric: auth.matric, lectureCode: digits, ble });
      }
      if (!saved.ok) {
        setResult(saved);
        return;
      }
      await syncNow({ silent: true });
      const fresh = await getCheckin(saved.checkin.id);
      if (navigator.vibrate) navigator.vibrate(12);
      setResult({
        ok: true,
        synced: fresh?.syncStatus === 'synced',
        course: `${saved.session.courseCode} · ${saved.session.courseTitle}`,
      });
      setCode('');
    } catch (error) {
      setResult({ ok: false, error: proximityError(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="Check in" eyebrow="Student" tabs={<StudentTabs current="/student/checkin" />}>
      <form className="card form" onSubmit={onSubmit}>
        <label htmlFor="lecture-code">Lecture code</label>
        <input
          id="lecture-code"
          className="code-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          value={digits}
          onChange={(event) => setCode(event.target.value)}
          placeholder="000 000"
          aria-describedby="code-help"
        />
        <p id="code-help" className="fine">
          {match?.bleRequired
            ? `This ${match.courseCode} class also requires the beacon ${match.beaconName}.`
            : 'Enter the 6-digit code from the lecturer. Both browsers need this same site address. It still saves on this phone with no internet.'}
        </p>
        {result?.ok ? (
          <div className={result.synced ? 'banner ok' : 'banner wait'} role="status">
            <strong>{result.synced ? 'Synced' : 'Saved Offline'}</strong>
            <p>{result.course}</p>
            <p>{result.synced ? 'This check-in has reached the server.' : 'It will sync when the internet is back.'}</p>
          </div>
        ) : null}
        {result && !result.ok ? <p className="error" role="alert">{result.error}</p> : null}
        <button type="submit" className="primary" disabled={busy || digits.length !== 6}>
          {busy ? 'Saving' : 'Check in'}
        </button>
      </form>
      {match ? <p className="fine center">Code {prettyCode(match.lectureCode)} · {match.courseCode} · {match.status}</p> : null}
    </Shell>
  );
}
