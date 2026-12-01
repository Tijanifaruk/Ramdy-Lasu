# Firebase integration plan

Firestore is the server between the lecturer’s phone and the students’ phones. A class created on one device becomes visible on the others only after it is uploaded. Check-ins made with no internet stay on the student phone and upload when the network returns.

The client already has a Firestore push and pull in `src/lib/sync.js`. It runs only when `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`, and `VITE_FIREBASE_APP_ID` are set. Until those are set, records never leave the phone except through the local dev hub at `/api/hub`.

## Classroom sequence

1. The lecturer opens a class while online. The session document (course, 6-digit code, venue, window) is written locally with status `pending`, then uploaded to `sessions/{id}`.
2. A student phone that is online downloads open sessions. After that download, the network can drop.
3. The student enters the code. The phone checks the local copy: the code matches an open session, the check-in window is still open, the matric is enrolled, this phone matches the device lock, and this matric is not already present.
4. The check-in is stored in IndexedDB as `pending` and the screen shows **Saved Offline**.
5. `syncNow` runs on **Sync now**, when the phone comes back online, while a class screen is open, and right after a check-in. Pending sessions, check-ins, audits, and device locks upload. Remote rows newer than the local copy are merged in.
6. The lecturer’s roster, which polls while the class screen is open, then shows that student. The student’s history row changes from **Saved offline** to **Synced**.

A session created while the lecturer has no connection stays on that phone. Student phones cannot match the code until the session document has been uploaded and they have downloaded it.

## Collections

Document ids are the local record ids. Timestamps are milliseconds, not Firestore Timestamp objects.

`sessions/{id}`

- `id`, `courseCode`, `courseTitle`, `venue`
- `startAt`, `windowMinutes`, `windowEndsAt`, `lectureCode`
- `status` (`open` or `closed`), `closedAt`
- `bleRequired`, `beaconName`
- `lecturerId`, `lecturerName`, `origin`
- `createdAt`, `updatedAt`

`checkins/{id}`

- `id`, `sessionId`, `matric`, `mark` (`present` or `absent`)
- `at`, `deviceHash`
- `bleVerified`, `bleDeviceId`, `bleDeviceName`
- `proxyFlag`, `source` (`student`, `override`, or `seed`), `reason`
- `overriddenAt` when a lecturer changes the mark
- `updatedAt`

`audits/{id}`

- `id`, `sessionId`, `action`, `actor`, `matric`, `reason`, `at`, `updatedAt`
- Actions the app already writes: `create`, `close`, `checkin`, `override`, `ble-on`, `ble-off`, `proxy-flag`, `proxy-clear`, `bind-device`, `release-device`

`students/{matric}`

- `matric`, `name`, `courses`
- `deviceHash`, `deviceBoundAt`, `deviceReleasedAt`
- `updatedAt`

`publicStudent()` in `src/lib/db.js` is the only student shape that may be uploaded. It omits `pinHash`.

These stay on the device and are not collections:

- `lecturers`, including the PIN hash
- `courses` (seeded on each phone)
- `meta`
- any `pinHash`

Seeded history is marked `synced` on purpose so the demo classes are not uploaded.

## Merge rules

Already implemented in `mergeRemote` and `mergeStudent`:

- A local row with `syncStatus: "pending"` is kept. That phone’s upload wins over an older server copy.
- Otherwise the row with the greater `updatedAt` is kept.
- For a student, the later device event wins. The event time is the greater of `deviceBoundAt` and `deviceReleasedAt`. The local `pinHash` is never replaced.
- A student document is not created from the server if that matric is not already on the phone, because the PIN hash only exists locally.

**Synced** on screen must mean Firestore accepted the write. Today a successful local-hub sync marks those rows synced even when Firebase is not configured, so turning Firebase on later would skip them. Change `doSync` so that:

- With Firebase configured, `markSynced` runs only after the Firestore write succeeds.
- The `/api/hub` call is dev-only. A hub failure must not block Firestore, and a hub success must not mark rows synced when Firebase is the server.
- With Firebase not configured, new check-ins stay `pending` and the screen keeps showing **Saved Offline**.

## Setup

1. Create a Firebase project and a Cloud Firestore database.
2. Register a web app and copy the config.
3. Copy `.env.example` to `.env` and fill in:

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

4. Restart `npm run dev`. Vite only reads `VITE_*` values at startup.
5. Publish the rules below before using the project from phones other than your own.

The web API key is not a secret. Security is the rules file.

## Rules

Use signed-in users only. Anonymous auth is enough for this app: call `signInAnonymously` once before the first Firestore read or write, and turn Anonymous sign-in on in the Firebase console.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() {
      return request.auth != null;
    }

    function noPin() {
      return !request.resource.data.keys().hasAny(['pinHash']);
    }

    match /sessions/{id} {
      allow read: if signedIn();
      allow create, update: if signedIn() && noPin()
        && request.resource.data.id == id
        && request.resource.data.lectureCode is string
        && request.resource.data.courseCode is string;
      allow delete: if false;
    }

    match /checkins/{id} {
      allow read: if signedIn();
      allow create, update: if signedIn() && noPin()
        && request.resource.data.id == id
        && request.resource.data.sessionId is string
        && request.resource.data.matric is string
        && request.resource.data.mark in ['present', 'absent'];
      allow delete: if false;
    }

    match /audits/{id} {
      allow read: if signedIn();
      allow create: if signedIn() && noPin() && request.resource.data.id == id;
      allow update, delete: if false;
    }

    match /students/{matric} {
      allow read: if signedIn();
      allow create, update: if signedIn() && noPin()
        && request.resource.data.matric == matric
        && request.resource.data.name is string;
      allow delete: if false;
    }
  }
}
```

These rules stop PIN hashes and deletes. They do not yet prove that the caller is the lecturer for that course or the student for that matric. That needs real accounts, with the matric and PIN checked by a Cloud Function or Firebase Auth, before a public deployment. Anonymous auth only stops fully open internet writes.

## Code to finish

1. Split hub sync from Firebase sync in `doSync`, and only mark Firestore-acked rows as `synced` when Firebase is configured.
2. Add `signInAnonymously` before `pushFirebase` and `pullFirebase`.
3. Add `firestore.rules` and deploy them with the Firebase CLI.
4. Keep the lecturer session screen pulling every few seconds so other phones’ check-ins appear without a manual refresh.
5. Keep the student check-in pull-before-save step, so a code the lecturer just published is on the phone before it is rejected as unknown.
6. Leave sample seed rows `synced` so they are not copied into the live project.

## How to verify

Use two browsers, or a phone and a laptop, both opened to the same deployed site or the same dev server after `.env` is loaded.

1. The lecturer creates CSC211. Firestore shows `sessions/{id}` with the 6-digit code, and the lecturer screen shows the row as synced.
2. The student phone, online, enters that code and gets **Synced**. Firestore shows the check-in. The lecturer roster shows the student within a few seconds.
3. Turn the student phone offline. The lecturer opens a second class while online. The student checks in and sees **Saved Offline**. Restore the network. The check-in uploads and the roster updates.
4. Check in again for the same class. The phone rejects it. Firestore still has one present row for that matric and session.
5. The lecturer closes the class. After the student phone syncs, the same code is rejected as expired.
6. No document in Firestore contains `pinHash`.
