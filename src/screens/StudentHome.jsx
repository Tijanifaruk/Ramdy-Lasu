import { useEffect, useState } from 'react';
import { Shell, StandingCard, StudentTabs } from '../components/Shell.jsx';
import { courseStats } from '../lib/db.js';
import { useAuth, useDbTick } from '../state.jsx';

export function StudentHome() {
  const { auth, setAuth } = useAuth();
  const tick = useDbTick();
  const [record, setRecord] = useState(null);

  useEffect(() => {
    let live = true;
    courseStats(auth.matric).then((result) => {
      if (live) setRecord(result);
    });
    return () => {
      live = false;
    };
  }, [auth.matric, tick]);

  return (
    <Shell
      title={auth.name.split(' ')[0]}
      eyebrow="Student"
      tabs={<StudentTabs current="/student" />}
    >
      <div className="row-between">
        <p className="lede tight">Your courses stay on this phone, online or not.</p>
        <button type="button" className="text-button" onClick={() => { setAuth(null); window.location.hash = '#/'; }}>
          Sign out
        </button>
      </div>
      <a className="primary as-link" href="#/student/checkin">Check in to class</a>
      <div className="stack">
        {record?.stats.map((stat) => (
          <StandingCard key={stat.code} stat={stat} href={`#/student/history?course=${stat.code}`} />
        ))}
      </div>
      <a className="lookup-link" href={`#/lookup?matric=${auth.matric}`}>Open the 70% record</a>
    </Shell>
  );
}
