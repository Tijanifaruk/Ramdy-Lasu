import { useState } from 'react';
import { Shell } from '../components/Shell.jsx';
import { loginLecturer } from '../lib/db.js';
import { DEMO } from '../lib/demo.js';
import { useAuth } from '../state.jsx';

export function LecturerLogin() {
  const { setAuth } = useAuth();
  const [id, setId] = useState(DEMO.lecturerId);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const result = await loginLecturer(id, pin);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setAuth({ role: 'lecturer', id: result.lecturer.id, name: result.lecturer.name });
    window.location.hash = '#/lecturer';
  }

  return (
    <Shell title="Lecturer sign in" back="#/">
      <form className="card form" onSubmit={onSubmit}>
        <label htmlFor="staff-id">Staff ID</label>
        <input
          id="staff-id"
          autoComplete="username"
          value={id}
          onChange={(event) => setId(event.target.value)}
          required
        />
        <label htmlFor="staff-pin">PIN</label>
        <input
          id="staff-pin"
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
        <p className="fine">Demo staff ID {DEMO.lecturerId}. PIN {DEMO.pin}.</p>
      </form>
    </Shell>
  );
}
