import { clean } from './format.js';
import {
  emitChange,
  getMeta,
  markSynced,
  mergeRemote,
  pendingRecords,
  publicStudent,
  putMeta,
} from './db.js';

let running = null;

export function firebaseConfig() {
  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  };
  if (!config.apiKey || !config.projectId || !config.appId) return null;
  return config;
}

export function syncNow(options = {}) {
  if (running) return running;
  running = doSync(options).finally(() => {
    running = null;
  });
  return running;
}

async function doSync({ silent = false } = {}) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const message = 'You are offline. Check-ins stay saved on this phone.';
    if (!silent) await note(message, 'wait');
    return { ok: false, reason: 'offline', message };
  }

  const pending = await pendingRecords();
  const config = firebaseConfig();
  let hubPulled = 0;

  try {
    const hub = await pushAndPullHub(pending);
    hubPulled = hub.pulled;
  } catch (error) {
    if (!config) {
      const message = error?.message || 'The class server did not answer. Check-ins stay on this phone.';
      if (!silent) await note(message, 'wait');
      return { ok: false, reason: 'hub', message };
    }
  }

  if (!config) {
    if (hubPulled) emitChange();
    const message = 'Saved on this phone. Cloud sync is not configured yet.';
    if (!silent) await note(message, 'wait');
    return { ok: false, reason: 'no-firebase', pulled: hubPulled, message };
  }

  try {
    await pushFirebase(pending);
    await pullFirebase();
  } catch (error) {
    if (hubPulled) emitChange();
    const message = error?.message || 'Cloud sync failed. Check-ins stay on this phone.';
    if (!silent) await note(message, 'danger');
    return { ok: false, reason: 'error', message };
  }

  const now = Date.now();
  await markSynced('sessions', pending.sessions.map((row) => row.id), now);
  await markSynced('checkins', pending.checkins.map((row) => row.id), now);
  await markSynced('audit', pending.audits.map((row) => row.id), now);
  await markSynced('students', pending.students.map((row) => row.matric), now);

  const pushed = pending.sessions.length + pending.checkins.length + pending.audits.length + pending.students.length;
  if (pushed || hubPulled) emitChange();
  const message = pushed === 0 && hubPulled === 0
    ? 'Nothing waiting to sync.'
    : `Synced ${pushed} saved record${pushed === 1 ? '' : 's'}${hubPulled ? ` and pulled ${hubPulled}` : ''}.`;
  if (!silent || pushed || hubPulled) await note(message, 'ok');
  return { ok: true, pushed, pulled: hubPulled };
}

async function pushAndPullHub(pending) {
  const hasPending = pending.sessions.length + pending.checkins.length + pending.audits.length + pending.students.length > 0;
  const response = hasPending
    ? await fetch('/api/hub', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessions: pending.sessions,
        checkins: pending.checkins,
        audits: pending.audits,
        students: pending.students.map(publicStudent),
      }),
    })
    : await fetch('/api/hub');
  if (response.status === 404) {
    throw new Error('Restart the app server so other browsers can share this class.');
  }
  if (!response.ok) throw new Error('The class server rejected the sync.');
  const data = await response.json();
  const pulled = (await mergeRemote('sessions', Object.values(data.sessions || {})))
    + (await mergeRemote('checkins', Object.values(data.checkins || {})))
    + (await mergeRemote('audit', Object.values(data.audits || {})))
    + (await mergeRemote('students', Object.values(data.students || {})));
  return { pulled };
}

async function firebaseApp() {
  const config = firebaseConfig();
  const [{ initializeApp, getApps }, { getAuth, signInAnonymously }] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
  ]);
  const app = getApps()[0] || initializeApp(config);
  const auth = getAuth(app);
  if (!auth.currentUser) await signInAnonymously(auth);
  return app;
}

async function pushFirebase(pending) {
  const firestore = await import('firebase/firestore');
  const fs = firestore.getFirestore(await firebaseApp());
  await writeCollection(fs, firestore, 'sessions', pending.sessions);
  await writeCollection(fs, firestore, 'checkins', pending.checkins);
  await writeCollection(fs, firestore, 'audits', pending.audits);
  for (const student of pending.students) {
    await firestore.setDoc(firestore.doc(fs, 'students', student.matric), clean(publicStudent(student)));
  }
}

async function pullFirebase() {
  const firestore = await import('firebase/firestore');
  const fs = firestore.getFirestore(await firebaseApp());
  const [sessions, checkins, audits, students] = await Promise.all([
    firestore.getDocs(firestore.collection(fs, 'sessions')),
    firestore.getDocs(firestore.collection(fs, 'checkins')),
    firestore.getDocs(firestore.collection(fs, 'audits')),
    firestore.getDocs(firestore.collection(fs, 'students')),
  ]);
  await mergeRemote('sessions', sessions.docs.map((item) => item.data()));
  await mergeRemote('checkins', checkins.docs.map((item) => item.data()));
  await mergeRemote('audit', audits.docs.map((item) => item.data()));
  await mergeRemote('students', students.docs.map((item) => item.data()));
}

async function writeCollection(fs, firestore, name, rows) {
  for (const row of rows) {
    await firestore.setDoc(firestore.doc(fs, name, row.id), clean(row));
  }
}

async function note(message, tone) {
  await putMeta({ key: 'syncNote', message, tone, at: Date.now() });
}

export async function lastSyncNote() {
  return getMeta('syncNote');
}
