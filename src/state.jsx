import { createContext, useContext, useEffect, useState } from 'react';
import { onChange } from './lib/db.js';

const AuthContext = createContext(null);

function readAuth() {
  try {
    return JSON.parse(sessionStorage.getItem('lasu-auth') || 'null');
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [auth, setAuthState] = useState(readAuth);
  const setAuth = (next) => {
    setAuthState(next);
    if (next) sessionStorage.setItem('lasu-auth', JSON.stringify(next));
    else sessionStorage.removeItem('lasu-auth');
  };
  return <AuthContext.Provider value={{ auth, setAuth }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export function useHashRoute() {
  const [hash, setHash] = useState(() => window.location.hash || '#/');
  useEffect(() => {
    if (!window.location.hash) window.location.replace('#/');
    const onChangeHash = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', onChangeHash);
    return () => window.removeEventListener('hashchange', onChangeHash);
  }, []);
  const raw = (hash.replace(/^#/, '') || '/');
  const [pathPart, search = ''] = raw.split('?');
  const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
  return {
    path,
    parts: path.split('/').filter(Boolean),
    query: new URLSearchParams(search),
  };
}

export function useDbTick() {
  const [tick, setTick] = useState(0);
  useEffect(() => onChange(() => setTick((value) => value + 1)), []);
  return tick;
}
