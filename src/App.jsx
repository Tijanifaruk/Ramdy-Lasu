import { useEffect, useState } from 'react';
import { initDb } from './lib/db.js';
import { AuthProvider, useAuth, useHashRoute } from './state.jsx';
import { CheckIn } from './screens/CheckIn.jsx';
import { History } from './screens/History.jsx';
import { Home } from './screens/Home.jsx';
import { LecturerHome } from './screens/LecturerHome.jsx';
import { LecturerLogin } from './screens/LecturerLogin.jsx';
import { Lookup } from './screens/Lookup.jsx';
import { NewSession } from './screens/NewSession.jsx';
import { SessionRoom } from './screens/SessionRoom.jsx';
import { StudentHome } from './screens/StudentHome.jsx';
import { StudentLogin } from './screens/StudentLogin.jsx';

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}

function Gate() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    initDb()
      .then(() => setReady(true))
      .catch((err) => setError(err?.message || 'This browser blocked local storage.'));
  }, []);

  if (error) {
    return <div className="app"><main className="home"><h1>Attendance cannot be saved</h1><p>{error}</p></main></div>;
  }
  if (!ready) {
    return <div className="app"><main className="home"><p className="eyebrow">LASU</p><h1>Opening the local register…</h1></main></div>;
  }
  return <Routes />;
}

function Routes() {
  const { auth } = useAuth();
  const { path, parts, query } = useHashRoute();

  if (path === '/') return <Home />;
  if (path === '/lookup') return <Lookup matric={query.get('matric') || ''} />;
  if (path === '/student/login') return <StudentLogin />;
  if (path === '/lecturer/login') return <LecturerLogin />;

  if (path.startsWith('/student')) {
    if (auth?.role !== 'student') return <Redirect to="/student/login" />;
    if (path === '/student') return <StudentHome />;
    if (path === '/student/checkin') return <CheckIn />;
    if (path === '/student/history') return <History course={query.get('course') || ''} />;
  }

  if (path.startsWith('/lecturer')) {
    if (auth?.role !== 'lecturer') return <Redirect to="/lecturer/login" />;
    if (path === '/lecturer') return <LecturerHome />;
    if (path === '/lecturer/new') return <NewSession />;
    if (parts[0] === 'lecturer' && parts[1] === 'session' && parts[2]) {
      return <SessionRoom id={decodeURIComponent(parts[2])} />;
    }
  }

  return <Home />;
}

function Redirect({ to }) {
  useEffect(() => {
    window.location.hash = `#${to}`;
  }, [to]);
  return null;
}
