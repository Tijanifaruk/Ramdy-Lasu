import { useEffect, useState } from 'react';
import { Shell } from '../components/Shell.jsx';
import { listSessions, listStudents, releaseDevice } from '../lib/db.js';
import { formatWhen, prettyCode } from '../lib/format.js';
import { useAuth, useDbTick } from '../state.jsx';

export function LecturerHome() {
  const { auth, setAuth } = useAuth();
  const tick = useDbTick();
  const [sessions, setSessions] = useState(null);
  const [students, setStudents] = useState([]);
  const [message, setMessage] = useState('');
  const [showSample, setShowSample] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([listSessions(), listStudents()]).then(([nextSessions, nextStudents]) => {
      if (!live) return;
      setSessions(nextSessions);
      setStudents(nextStudents);
    });
    return () => {
      live = false;
    };
  }, [tick]);

  const liveSessions = (sessions || []).filter((session) => session.origin !== 'seed');
  const visibleSessions = showSample ? (sessions || []) : liveSessions;

  async function onRelease(matric) {
    const result = await releaseDevice(matric, auth.id);
    setMessage(result.ok ? `${matric} can sign in on a new phone.` : result.error);
  }

  return (
    <Shell title={auth.name} eyebrow="Lecturer" wide>
      <div className="row-between">
        <p className="lede tight">Open a class to generate a 6-digit lecture code.</p>
        <button type="button" className="text-button" onClick={() => { setAuth(null); window.location.hash = '#/'; }}>
          Sign out
        </button>
      </div>
      <a className="primary as-link" href="#/lecturer/new">New class session</a>
      {sessions && visibleSessions.length === 0 ? <p className="empty">No classes yet. Start one to generate a lecture code.</p> : null}
      <ul className="list">
        {visibleSessions.map((session) => (
          <li key={session.id}>
            <a href={`#/lecturer/session/${session.id}`}>
              <strong>{session.courseCode} · {session.courseTitle}</strong>
              <p>{formatWhen(session.startAt)} · {session.venue}</p>
            </a>
            <span className={session.status === 'open' ? 'tag ok' : 'tag'}>
              {session.status === 'open' ? prettyCode(session.lectureCode) : 'Closed'}
            </span>
          </li>
        ))}
      </ul>
      <button type="button" className="text-button" onClick={() => setShowSample((value) => !value)}>
        {showSample ? 'Hide sample history' : 'Show sample history'}
      </button>
      <section className="card">
        <h2>Device locks</h2>
        <p className="fine">A student account stays on the first phone that signs in. Release it when they change phones.</p>
        {message ? <p className="banner ok" role="status">{message}</p> : null}
        <ul className="plain">
          {students.map((student) => (
            <li key={student.matric}>
              <span>
                <strong>{student.name}</strong>
                <small>{student.matric} · {student.deviceHash ? 'Locked' : 'Not locked'}</small>
              </span>
              {student.deviceHash ? (
                <button type="button" className="ghost" onClick={() => onRelease(student.matric)}>Release</button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </Shell>
  );
}
