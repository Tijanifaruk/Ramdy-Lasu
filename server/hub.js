import fs from 'node:fs';
import path from 'node:path';

const filePath = path.resolve('.data/hub.json');
const empty = () => ({ sessions: {}, checkins: {}, audits: {}, students: {} });

let chain = Promise.resolve();

function readStore() {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return { ...empty(), ...parsed };
  } catch {
    return empty();
  }
}

function writeStore(store) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(store));
}

function enqueue(task) {
  const run = chain.then(task, task);
  chain = run.then(() => {}, () => {});
  return run;
}

function upsert(bucket, row, key) {
  if (!row || row[key] == null) return;
  const current = bucket[row[key]];
  if (!current || (row.updatedAt || 0) >= (current.updatedAt || 0)) {
    const next = { ...row };
    delete next.pinHash;
    bucket[row[key]] = next;
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 2_000_000) {
        reject(new Error('Payload is too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

export function hubMiddleware(req, res, next) {
  const url = (req.url || '').split('?')[0];
  if (url !== '/api/hub') return next();

  if (req.method === 'GET') {
    enqueue(() => readStore())
      .then((store) => send(res, 200, store))
      .catch(() => send(res, 500, { error: 'Could not read the class server.' }));
    return;
  }

  if (req.method === 'POST') {
    readBody(req)
      .then((raw) => {
        const incoming = raw ? JSON.parse(raw) : {};
        return enqueue(() => {
          const store = readStore();
          for (const row of incoming.sessions || []) upsert(store.sessions, row, 'id');
          for (const row of incoming.checkins || []) upsert(store.checkins, row, 'id');
          for (const row of incoming.audits || []) upsert(store.audits, row, 'id');
          for (const row of incoming.students || []) upsert(store.students, row, 'matric');
          writeStore(store);
          return store;
        });
      })
      .then((store) => send(res, 200, store))
      .catch(() => send(res, 400, { error: 'Could not save to the class server.' }));
    return;
  }

  next();
}
