import { useEffect, useState } from 'react';
import { Shell } from '../components/Shell.jsx';
import { createSession, listCourses } from '../lib/db.js';
import { nowTimeInput, todayInput, toTimestamp } from '../lib/format.js';
import { syncNow } from '../lib/sync.js';
import { useAuth } from '../state.jsx';

export function NewSession() {
  const { auth } = useAuth();
  const [courses, setCourses] = useState([]);
  const [courseCode, setCourseCode] = useState('');
  const [venue, setVenue] = useState('LT 2, Science Complex');
  const [date, setDate] = useState(todayInput);
  const [time, setTime] = useState(nowTimeInput);
  const [windowMinutes, setWindowMinutes] = useState(10);
  const [bleRequired, setBleRequired] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listCourses().then((rows) => {
      setCourses(rows);
      setCourseCode((current) => current || rows[0]?.code || '');
    });
  }, []);

  async function onSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const result = await createSession({
      courseCode,
      venue,
      startAt: toTimestamp(date, time),
      windowMinutes,
      bleRequired,
      lecturerId: auth.id,
      lecturerName: auth.name,
    });
    if (!result.ok) {
      setBusy(false);
      setError(result.error);
      return;
    }
    await syncNow({ silent: false });
    setBusy(false);
    window.location.hash = `#/lecturer/session/${result.session.id}`;
  }

  return (
    <Shell title="New class" eyebrow="Lecturer" back="#/lecturer" wide>
      <form className="card form" onSubmit={onSubmit}>
        <label htmlFor="course">Course</label>
        <select id="course" value={courseCode} onChange={(event) => setCourseCode(event.target.value)}>
          {courses.map((course) => (
            <option key={course.code} value={course.code}>{course.code} · {course.title}</option>
          ))}
        </select>
        <label htmlFor="venue">Venue</label>
        <input id="venue" value={venue} onChange={(event) => setVenue(event.target.value)} required />
        <div className="split">
          <div>
            <label htmlFor="class-date">Date</label>
            <input id="class-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
          </div>
          <div>
            <label htmlFor="class-time">Time</label>
            <input id="class-time" type="time" value={time} onChange={(event) => setTime(event.target.value)} required />
          </div>
        </div>
        <label htmlFor="window">Check-in window (minutes)</label>
        <input
          id="window"
          type="number"
          min="1"
          max="180"
          value={windowMinutes}
          onChange={(event) => setWindowMinutes(event.target.value)}
        />
        <label className="check">
          <input type="checkbox" checked={bleRequired} onChange={(event) => setBleRequired(event.target.checked)} />
          <span>Require Bluetooth proximity. A browser cannot broadcast the beacon; name a BLE beacon LASU- and the 6-digit code.</span>
        </label>
        {error ? <p className="error" role="alert">{error}</p> : null}
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Opening' : 'Generate lecture code'}</button>
      </form>
    </Shell>
  );
}
