import { useState } from 'react';
import { resetDemo } from '../lib/db.js';
import { DEMO } from '../lib/demo.js';
import { useAuth } from '../state.jsx';
import { StatusPill } from '../components/Shell.jsx';

export function Home() {
  const { setAuth } = useAuth();
  const [busy, setBusy] = useState(false);

  async function onReset() {
    setBusy(true);
    await resetDemo();
    setAuth(null);
    window.location.hash = '#/';
    window.location.reload();
  }

  return (
    <div className="app home-app">
      <div className="home-status">
        <StatusPill />
      </div>
      <main className="home">
        <div className="crest" aria-hidden="true">LA</div>
        <p className="eyebrow">Lagos State University</p>
        <h1>Offline attendance</h1>
        <p className="lede">
          Record class check-ins with no internet, then track who still meets the 70% exam rule.
        </p>
        <div className="choice-grid">
          <a className="choice" href="#/student/login">
            <span>Student</span>
            <strong>Check in</strong>
          </a>
          <a className="choice lecturer" href="#/lecturer/login">
            <span>Lecturer</span>
            <strong>Open a class</strong>
          </a>
        </div>
        <a className="lookup-link" href="#/lookup">Check 70% eligibility</a>
        <button type="button" className="text-button" onClick={onReset} disabled={busy}>
          {busy ? 'Resetting demo data' : 'Reset demo data'}
        </button>
        <p className="fine">Demo PIN {DEMO.pin}. Student {DEMO.studentMatric}. Staff {DEMO.lecturerId}.</p>
      </main>
    </div>
  );
}
