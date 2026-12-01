import { useEffect, useState } from 'react';
import { Shell, StudentTabs } from '../components/Shell.jsx';
import { historyFor } from '../lib/db.js';
import { formatWhen } from '../lib/format.js';
import { useAuth, useDbTick } from '../state.jsx';

export function History({ course }) {
  const { auth } = useAuth();
  const tick = useDbTick();
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let live = true;
    historyFor(auth.matric).then((result) => {
      if (live) setRows(result);
    });
    return () => {
      live = false;
    };
  }, [auth.matric, tick]);

  const visible = (rows || []).filter((row) => !course || row.session?.courseCode === course);

  return (
    <Shell title="Attendance history" eyebrow="Student" tabs={<StudentTabs current="/student/history" />}>
      <p className="lede tight">
        {course ? `${course} · synced and still waiting.` : 'Synced records and check-ins still waiting on this phone.'}
      </p>
      {course ? <a className="text-link" href="#/student/history">Show every course</a> : null}
      {rows && visible.length === 0 ? <p className="empty">No attendance recorded yet.</p> : null}
      <ul className="list">
        {visible.map((row) => (
          <li key={row.id} className={row.proxyFlag ? 'proxy' : ''}>
            <div>
              <strong>{row.session?.courseCode || 'Class'} · {row.mark}</strong>
              <p>{formatWhen(row.at)} · {row.session?.venue || 'Venue not stored'}</p>
            </div>
            <span className={row.syncStatus === 'synced' ? 'tag ok' : 'tag wait'}>
              {row.syncStatus === 'synced' ? 'Synced' : 'Saved offline'}
            </span>
          </li>
        ))}
      </ul>
    </Shell>
  );
}
