import { useState } from 'react';
import { Shell } from '../components/Shell.jsx';
import { loginStudent } from '../lib/db.js';
import { DEMO } from '../lib/demo.js';
import { useAuth } from '../state.jsx';

export function StudentLogin() {
  const { setAuth } = useAuth();
  const [matric, setMatric] = useState(DEMO.studentMatric);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const result = await loginStudent(matric, pin);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setAuth({ role: 'student', matric: result.student.matric, name: result.student.name });
    window.location.hash = '#/student';
  }

  return (
    <Shell title="Student sign in" back="#/">
      <form className="card form" onSubmit={onSubmit}>
        <label htmlFor="student-matric">Matric number</label>
        <input
          id="student-matric"
          inputMode="numeric"
          autoComplete="username"
          value={matric}
          onChange={(event) => setMatric(event.target.value)}
          required
        />
        <label htmlFor="student-pin">PIN</label>
        <input
          id="student-pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          value={pin}
          onChange={(event) => setPin(event.target.value)}
          minLength={4}
          required
        />
        {error ? <p className="error" role="alert">{error}</p> : null}
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Checking' : 'Continue'}</button>
        <p className="fine">First sign-in locks this matric to this phone. Demo PIN {DEMO.pin}.</p>
      </form>
    </Shell>
  );
}
