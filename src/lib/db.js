import { openDB, deleteDB } from 'idb';
import { COURSES, DEMO, LECTURER, STUDENTS } from './demo.js';
import { attendanceStanding } from './eligibility.js';
import { daysAgo, deviceId, hashDevice, hashPin } from './format.js';

const DB_NAME = 'lasu-attendance';
const DB_VERSION = 1;

const bus = new EventTarget();
let channel;
let opening;

function listen() {
  if (channel || typeof BroadcastChannel === 'undefined') return;
  channel = new BroadcastChannel('lasu-attendance');
  channel.onmessage = () => bus.dispatchEvent(new Event('change'));
}

export function emitChange() {
  bus.dispatchEvent(new Event('change'));
  try {
    channel?.postMessage({ at: Date.now() });
  } catch {
    // A closed channel should not block a local write.
  }
}

export function onChange(listener) {
  bus.addEventListener('change', listener);
  return () => bus.removeEventListener('change', listener);
}

export function initDb() {
  if (!opening) opening = openAndSeed();
  return opening;
}

async function openAndSeed() {
  const db = await openDB(DB_NAME, DB_VERSION, {
    upgrade(database) {
      const students = database.createObjectStore('students', { keyPath: 'matric' });
      students.createIndex('byDevice', 'deviceHash');
      students.createIndex('bySync', 'syncStatus');

      database.createObjectStore('lecturers', { keyPath: 'id' });
      database.createObjectStore('courses', { keyPath: 'code' });

      const sessions = database.createObjectStore('sessions', { keyPath: 'id' });
      sessions.createIndex('byCode', 'lectureCode');
      sessions.createIndex('byCourse', 'courseCode');
      sessions.createIndex('byStatus', 'status');
      sessions.createIndex('bySync', 'syncStatus');

      const checkins = database.createObjectStore('checkins', { keyPath: 'id' });
      checkins.createIndex('bySession', 'sessionId');
      checkins.createIndex('byMatric', 'matric');
      checkins.createIndex('bySync', 'syncStatus');
      checkins.createIndex('bySessionMatric', ['sessionId', 'matric'], { unique: true });

      const audit = database.createObjectStore('audit', { keyPath: 'id' });
      audit.createIndex('bySession', 'sessionId');
      audit.createIndex('bySync', 'syncStatus');

      database.createObjectStore('meta', { keyPath: 'key' });
    },
  });
  listen();
  const seeded = await db.get('meta', 'seed');
  if (!seeded) {
    await seed(db);
    await db.put('meta', { key: 'seed', version: 1, at: Date.now() });
  }
  return db;
}

async function seed(db) {
  const pinHash = await hashPin(DEMO.pin);
  const now = Date.now();
  const tx = db.transaction(
    ['students', 'lecturers', 'courses', 'sessions', 'checkins', 'audit'],
    'readwrite',
  );

  for (const student of STUDENTS) {
    tx.objectStore('students').put({
      ...student,
      pinHash,
      deviceHash: null,
      deviceBoundAt: null,
      deviceReleasedAt: null,
      syncStatus: 'synced',
      updatedAt: now,
    });
  }

  tx.objectStore('lecturers').put({
    id: LECTURER.id,
    name: LECTURER.name,
    pinHash,
    updatedAt: now,
  });

  COURSES.forEach((course, courseIndex) => {
    tx.objectStore('courses').put({
      code: course.code,
      title: course.title,
      lecturerId: LECTURER.id,
    });
    for (let i = 1; i <= course.held; i += 1) {
      const startAt = daysAgo(course.held - i + 1 + courseIndex, 10);
      const sessionId = `seed-${course.code}-${i}`;
      tx.objectStore('sessions').put({
        id: sessionId,
        courseCode: course.code,
        courseTitle: course.title,
        venue: 'LT 2, Science Complex',
        startAt,
        windowMinutes: 10,
        windowEndsAt: startAt + 10 * 60 * 1000,
        lectureCode: String(110000 + courseIndex * 100 + i),
        status: 'closed',
        bleRequired: false,
        beaconName: '',
        lecturerId: LECTURER.id,
        lecturerName: LECTURER.name,
        createdAt: startAt,
        closedAt: startAt + 60 * 60 * 1000,
        origin: 'seed',
        syncStatus: 'synced',
        updatedAt: now,
      });
      for (const [matric, count] of Object.entries(course.attend)) {
        if (i > count) continue;
        tx.objectStore('checkins').put({
          id: `seed-chk-${course.code}-${i}-${matric}`,
          sessionId,
          matric,
          mark: 'present',
          at: startAt + 2 * 60 * 1000,
          deviceHash: null,
          bleVerified: false,
          bleDeviceId: '',
          proxyFlag: false,
          source: 'seed',
          reason: '',
          syncStatus: 'synced',
          updatedAt: now,
        });
      }
    }
  });

  await tx.done;
}

export async function resetDemo() {
  const db = await initDb();
  db.close();
  opening = null;
  if (channel) {
    channel.close();
    channel = null;
  }
  await deleteDB(DB_NAME);
  await initDb();
  emitChange();
}

async function database() {
  return initDb();
}

export async function getMeta(key) {
  const db = await database();
  return db.get('meta', key);
}

export async function putMeta(record) {
  const db = await database();
  await db.put('meta', record);
  emitChange();
}

export async function getStudent(matric) {
  const db = await database();
  return db.get('students', normalizeMatric(matric));
}

export async function getLecturer(id) {
  const db = await database();
  return db.get('lecturers', String(id || '').trim());
}

export async function listCourses() {
  const db = await database();
  const courses = await db.getAll('courses');
  return courses.sort((a, b) => a.code.localeCompare(b.code));
}

export async function listStudents() {
  const db = await database();
  const students = await db.getAll('students');
  return students.sort((a, b) => a.name.localeCompare(b.name));
}

export async function loginStudent(matric, pin) {
  const student = await getStudent(matric);
  if (!student) return { ok: false, error: 'Matric number was not found on this device.' };
  if ((await hashPin(pin)) !== student.pinHash) return { ok: false, error: 'Wrong PIN.' };
  const mine = await hashDevice(deviceId());
  if (student.deviceHash && student.deviceHash !== mine) {
    return { ok: false, error: 'This matric number is locked to another device.' };
  }
  const db = await database();
  const owners = student.deviceHash ? [] : await db.getAllFromIndex('students', 'byDevice', mine);
  const other = owners.find((row) => row.matric !== student.matric);
  if (other) return { ok: false, error: 'This phone is already locked to another matric number.' };
  if (!student.deviceHash) {
    const now = Date.now();
    student.deviceHash = mine;
    student.deviceBoundAt = now;
    student.updatedAt = now;
    student.syncStatus = 'pending';
    await db.put('students', student);
    await writeAudit(db, {
      sessionId: 'account',
      action: 'bind-device',
      actor: student.matric,
      matric: student.matric,
      reason: 'First sign-in locked this matric to this phone.',
    });
    emitChange();
  }
  return { ok: true, student };
}

export async function loginLecturer(id, pin) {
  const lecturer = await getLecturer(id);
  if (!lecturer) return { ok: false, error: 'Staff ID was not found on this device.' };
  if ((await hashPin(pin)) !== lecturer.pinHash) return { ok: false, error: 'Wrong PIN.' };
  return { ok: true, lecturer };
}

export async function releaseDevice(matric, actor) {
  const db = await database();
  const student = await db.get('students', normalizeMatric(matric));
  if (!student) return { ok: false, error: 'Student was not found.' };
  if (!student.deviceHash) return { ok: false, error: 'That matric is not locked to a phone.' };
  const now = Date.now();
  student.deviceHash = null;
  student.deviceBoundAt = null;
  student.deviceReleasedAt = now;
  student.updatedAt = now;
  student.syncStatus = 'pending';
  await db.put('students', student);
  await writeAudit(db, {
    sessionId: 'account',
    action: 'release-device',
    actor,
    matric: student.matric,
    reason: 'Lecturer released the device lock.',
  });
  emitChange();
  return { ok: true };
}

export async function listSessions() {
  const db = await database();
  const sessions = await db.getAll('sessions');
  return sessions.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
    return b.startAt - a.startAt;
  });
}

export async function getSession(id) {
  const db = await database();
  return db.get('sessions', id);
}

export async function createSession(input) {
  const courseCode = input.courseCode;
  const venue = input.venue.trim();
  const windowMinutes = Number(input.windowMinutes);
  if (!courseCode) return { ok: false, error: 'Choose a course.' };
  if (!venue) return { ok: false, error: 'Enter the venue.' };
  if (!Number.isFinite(windowMinutes) || windowMinutes < 1 || windowMinutes > 180) {
    return { ok: false, error: 'The check-in window must be between 1 and 180 minutes.' };
  }
  if (!input.startAt || Number.isNaN(input.startAt)) return { ok: false, error: 'Enter a valid date and time.' };

  const db = await database();
  const courses = await db.getAll('courses');
  const course = courses.find((item) => item.code === courseCode);
  if (!course) return { ok: false, error: 'That course is not on this device.' };
  const sessions = await db.getAll('sessions');
  const open = sessions.find((item) => item.courseCode === courseCode && item.status === 'open');
  if (open) return { ok: false, error: `Close the open ${courseCode} session before starting another.` };

  const now = Date.now();
  const session = {
    id: `sess_${crypto.randomUUID()}`,
    courseCode,
    courseTitle: course.title,
    venue,
    startAt: input.startAt,
    windowMinutes,
    windowEndsAt: input.startAt + windowMinutes * 60 * 1000,
    lectureCode: freshCode(sessions),
    status: 'open',
    bleRequired: Boolean(input.bleRequired),
    beaconName: '',
    lecturerId: input.lecturerId,
    lecturerName: input.lecturerName,
    createdAt: now,
    closedAt: null,
    origin: 'live',
    syncStatus: 'pending',
    updatedAt: now,
  };
  session.beaconName = `LASU-${session.lectureCode}`;
  await db.put('sessions', session);
  await writeAudit(db, {
    sessionId: session.id,
    action: 'create',
    actor: input.lecturerId,
    matric: '',
    reason: `Opened ${courseCode} at ${venue}.`,
  });
  emitChange();
  return { ok: true, session };
}

export async function setBleRequired(sessionId, bleRequired, actor) {
  const db = await database();
  const session = await db.get('sessions', sessionId);
  if (!session) return { ok: false, error: 'Session was not found.' };
  if (session.status !== 'open') return { ok: false, error: 'This session is closed.' };
  session.bleRequired = bleRequired;
  session.beaconName = `LASU-${session.lectureCode}`;
  session.updatedAt = Date.now();
  session.syncStatus = 'pending';
  await db.put('sessions', session);
  await writeAudit(db, {
    sessionId,
    action: bleRequired ? 'ble-on' : 'ble-off',
    actor,
    matric: '',
    reason: bleRequired
      ? `Proximity required. Beacon name ${session.beaconName}.`
      : 'Proximity requirement turned off.',
  });
  emitChange();
  return { ok: true, session };
}

export async function closeSession(sessionId, actor) {
  const db = await database();
  const session = await db.get('sessions', sessionId);
  if (!session) return { ok: false, error: 'Session was not found.' };
  if (session.status === 'closed') return { ok: false, error: 'This session is already closed.' };
  const now = Date.now();
  session.status = 'closed';
  session.closedAt = now;
  session.updatedAt = now;
  session.syncStatus = 'pending';
  await db.put('sessions', session);
  await writeAudit(db, {
    sessionId,
    action: 'close',
    actor,
    matric: '',
    reason: 'Session finalized. The lecture code no longer works.',
  });
  emitChange();
  return { ok: true, session };
}

export async function checkIn({ matric, lectureCode, ble }) {
  const code = String(lectureCode || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(code)) return { ok: false, error: 'Enter the 6-digit lecture code.' };

  const db = await database();
  const student = await db.get('students', normalizeMatric(matric));
  if (!student) return { ok: false, error: 'Student profile was not found on this device.' };
  const mine = await hashDevice(deviceId());
  if (student.deviceHash && student.deviceHash !== mine) {
    return { ok: false, error: 'This matric number is locked to another device.' };
  }

  const matches = await db.getAllFromIndex('sessions', 'byCode', code);
  const session = matches.find((item) => item.status === 'open') || matches[0];
  if (!session) {
    return {
      ok: false,
      error: 'That code does not match an open class. Use the same site address as the lecturer, then try again.',
    };
  }
  if (session.status !== 'open') return { ok: false, error: 'That lecture code expired when the session closed.' };
  if (!student.courses.includes(session.courseCode)) {
    return { ok: false, error: `You are not enrolled in ${session.courseCode}.` };
  }
  const now = Date.now();
  if (now < session.startAt) return { ok: false, error: 'Check-in has not opened yet.' };
  if (now > session.windowEndsAt) return { ok: false, error: 'The check-in window has closed.' };
  if (session.bleRequired && !ble?.verified) {
    return { ok: false, error: 'This class requires a Bluetooth proximity check.' };
  }

  const existing = await db.getFromIndex('checkins', 'bySessionMatric', [session.id, student.matric]);
  if (existing?.mark === 'present') return { ok: false, error: 'You are already checked in for this class.' };
  if (existing?.mark === 'absent') return { ok: false, error: 'The lecturer has marked you absent for this class.' };

  const sessionCheckins = await db.getAllFromIndex('checkins', 'bySession', session.id);
  if (sessionCheckins.some((row) => row.deviceHash && row.deviceHash === mine && row.matric !== student.matric)) {
    return { ok: false, error: 'This phone was already used to check in another student for this class.' };
  }
  if (ble?.deviceId && sessionCheckins.some((row) => row.bleDeviceId === ble.deviceId && row.matric !== student.matric)) {
    return { ok: false, error: 'This Bluetooth device was already used for another student.' };
  }

  if (!student.deviceHash) {
    student.deviceHash = mine;
    student.deviceBoundAt = now;
    student.updatedAt = now;
    student.syncStatus = 'pending';
    await db.put('students', student);
  }

  const checkin = {
    id: `chk_${crypto.randomUUID()}`,
    sessionId: session.id,
    matric: student.matric,
    mark: 'present',
    at: now,
    deviceHash: mine,
    bleVerified: Boolean(ble?.verified),
    bleDeviceId: ble?.deviceId || '',
    bleDeviceName: ble?.deviceName || '',
    proxyFlag: false,
    source: 'student',
    reason: '',
    syncStatus: 'pending',
    updatedAt: now,
  };
  try {
    await db.add('checkins', checkin);
  } catch (error) {
    if (error?.name === 'ConstraintError') {
      return { ok: false, error: 'You are already checked in for this class.' };
    }
    throw error;
  }
  await writeAudit(db, {
    sessionId: session.id,
    action: 'checkin',
    actor: student.matric,
    matric: student.matric,
    reason: ble?.verified ? 'Checked in with lecture code and Bluetooth.' : 'Checked in with lecture code.',
  });
  emitChange();
  return { ok: true, checkin, session };
}

export async function overrideMark({ sessionId, matric, mark, reason, actor }) {
  const note = reason.trim();
  if (!note) return { ok: false, error: 'A reason is required for a manual override.' };
  if (mark !== 'present' && mark !== 'absent') return { ok: false, error: 'Choose present or absent.' };
  const db = await database();
  const session = await db.get('sessions', sessionId);
  if (!session) return { ok: false, error: 'Session was not found.' };
  if (session.status !== 'open') return { ok: false, error: 'This session is closed.' };
  const student = await db.get('students', normalizeMatric(matric));
  if (!student || !student.courses.includes(session.courseCode)) {
    return { ok: false, error: 'That student is not enrolled in this course.' };
  }
  const now = Date.now();
  const existing = await db.getFromIndex('checkins', 'bySessionMatric', [session.id, student.matric]);
  const checkin = existing || {
    id: `chk_${crypto.randomUUID()}`,
    sessionId: session.id,
    matric: student.matric,
    at: now,
    deviceHash: student.deviceHash || '',
    bleVerified: false,
    bleDeviceId: '',
    bleDeviceName: '',
    proxyFlag: false,
    source: 'override',
  };
  checkin.mark = mark;
  checkin.reason = note;
  checkin.source = existing?.source === 'student' ? 'student' : 'override';
  checkin.overriddenAt = now;
  checkin.updatedAt = now;
  checkin.syncStatus = 'pending';
  await db.put('checkins', checkin);
  await writeAudit(db, {
    sessionId,
    action: 'override',
    actor,
    matric: student.matric,
    reason: `${mark}: ${note}`,
  });
  emitChange();
  return { ok: true, checkin };
}

export async function setProxyFlag(checkinId, flagged, actor) {
  const db = await database();
  const checkin = await db.get('checkins', checkinId);
  if (!checkin) return { ok: false, error: 'Check-in was not found.' };
  const now = Date.now();
  checkin.proxyFlag = flagged;
  checkin.updatedAt = now;
  checkin.syncStatus = 'pending';
  await db.put('checkins', checkin);
  await writeAudit(db, {
    sessionId: checkin.sessionId,
    action: flagged ? 'proxy-flag' : 'proxy-clear',
    actor,
    matric: checkin.matric,
    reason: flagged ? 'Lecturer flagged this check-in as suspicious.' : 'Lecturer cleared the proxy flag.',
  });
  emitChange();
  return { ok: true };
}

export async function getCheckin(id) {
  const db = await database();
  return db.get('checkins', id);
}

export async function roster(sessionId) {
  const db = await database();
  const session = await db.get('sessions', sessionId);
  if (!session) return null;
  const [checkins, students] = await Promise.all([
    db.getAllFromIndex('checkins', 'bySession', sessionId),
    db.getAll('students'),
  ]);
  const names = new Map(students.map((student) => [student.matric, student.name]));
  const rows = checkins
    .map((row) => ({ ...row, name: names.get(row.matric) || 'Unknown student' }))
    .sort((a, b) => a.at - b.at);
  const present = new Set(rows.filter((row) => row.mark === 'present').map((row) => row.matric));
  const enrolled = students
    .filter((student) => student.courses.includes(session.courseCode))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    session,
    rows,
    enrolled,
    missing: enrolled.filter((student) => !present.has(student.matric)),
  };
}

export async function auditFor(sessionId) {
  const db = await database();
  const rows = await db.getAllFromIndex('audit', 'bySession', sessionId);
  return rows.sort((a, b) => b.at - a.at);
}

export async function courseStats(matric) {
  const student = await getStudent(matric);
  if (!student) return null;
  const db = await database();
  const [sessions, checkins, courses] = await Promise.all([
    db.getAll('sessions'),
    db.getAllFromIndex('checkins', 'byMatric', student.matric),
    db.getAll('courses'),
  ]);
  const titles = new Map(courses.map((course) => [course.code, course.title]));
  const presentIds = new Set(checkins.filter((row) => row.mark === 'present').map((row) => row.sessionId));
  const stats = student.courses.map((code) => {
    const held = sessions.filter((session) => session.courseCode === code && session.startAt <= Date.now());
    const attended = held.filter((session) => presentIds.has(session.id)).length;
    return {
      code,
      title: titles.get(code) || code,
      ...attendanceStanding(attended, held.length),
    };
  });
  return { student, stats };
}

export async function historyFor(matric) {
  const db = await database();
  const [checkins, sessions] = await Promise.all([
    db.getAllFromIndex('checkins', 'byMatric', normalizeMatric(matric)),
    db.getAll('sessions'),
  ]);
  const byId = new Map(sessions.map((session) => [session.id, session]));
  return checkins
    .map((row) => ({ ...row, session: byId.get(row.sessionId) || null }))
    .sort((a, b) => b.at - a.at);
}

export async function pendingRecords() {
  const db = await database();
  const [sessions, checkins, audits, students] = await Promise.all([
    db.getAllFromIndex('sessions', 'bySync', 'pending'),
    db.getAllFromIndex('checkins', 'bySync', 'pending'),
    db.getAllFromIndex('audit', 'bySync', 'pending'),
    db.getAllFromIndex('students', 'bySync', 'pending'),
  ]);
  return { sessions, checkins, audits, students };
}

export async function pendingCount() {
  const pending = await pendingRecords();
  return pending.sessions.length + pending.checkins.length + pending.students.length;
}

export async function markSynced(store, ids, syncedAt) {
  if (!ids.length) return;
  const db = await database();
  const tx = db.transaction(store, 'readwrite');
  for (const id of ids) {
    const row = await tx.store.get(id);
    if (!row || row.syncStatus !== 'pending') continue;
    row.syncStatus = 'synced';
    row.syncedAt = syncedAt;
    await tx.store.put(row);
  }
  await tx.done;
}

export async function mergeRemote(store, rows) {
  if (!rows.length) return 0;
  const db = await database();
  const tx = db.transaction(store, 'readwrite');
  let written = 0;
  for (const remote of rows) {
    if (!remote?.id && !remote?.matric) continue;
    const key = store === 'students' ? remote.matric : remote.id;
    const local = await tx.store.get(key);
    if (store === 'students') {
      const merged = mergeStudent(local, remote);
      if (merged) {
        await tx.store.put(merged);
        written += 1;
      }
      continue;
    }
    if (local?.syncStatus === 'pending') continue;
    if (local && (remote.updatedAt || 0) <= (local.updatedAt || 0)) continue;
    await tx.store.put({ ...remote, syncStatus: 'synced' });
    written += 1;
  }
  await tx.done;
  return written;
}

function mergeStudent(local, remote) {
  if (!local) return null;
  const localEvent = Math.max(local.deviceBoundAt || 0, local.deviceReleasedAt || 0);
  const remoteEvent = Math.max(remote.deviceBoundAt || 0, remote.deviceReleasedAt || 0);
  if (remoteEvent < localEvent) return null;
  if (remoteEvent === localEvent && local.deviceHash === (remote.deviceHash || null)) return null;
  return {
    ...local,
    name: remote.name || local.name,
    courses: remote.courses || local.courses,
    deviceHash: remote.deviceHash || null,
    deviceBoundAt: remote.deviceBoundAt || null,
    deviceReleasedAt: remote.deviceReleasedAt || null,
    syncStatus: 'synced',
    updatedAt: remote.updatedAt || Date.now(),
  };
}

export function publicStudent(student) {
  return {
    matric: student.matric,
    name: student.name,
    courses: student.courses,
    deviceHash: student.deviceHash || null,
    deviceBoundAt: student.deviceBoundAt || null,
    deviceReleasedAt: student.deviceReleasedAt || null,
    updatedAt: student.updatedAt || Date.now(),
  };
}

async function writeAudit(db, entry) {
  const now = Date.now();
  await db.add('audit', {
    id: `aud_${crypto.randomUUID()}`,
    sessionId: entry.sessionId,
    action: entry.action,
    actor: entry.actor,
    matric: entry.matric || '',
    reason: entry.reason || '',
    at: now,
    syncStatus: 'pending',
    updatedAt: now,
  });
}

function freshCode(sessions) {
  const used = new Set(sessions.map((session) => session.lectureCode));
  for (let i = 0; i < 30; i += 1) {
    const code = String((crypto.getRandomValues(new Uint32Array(1))[0] % 900000) + 100000);
    if (!used.has(code)) return code;
  }
  throw new Error('Could not generate a lecture code.');
}

function normalizeMatric(matric) {
  return String(matric || '').replace(/\s+/g, '').trim();
}
