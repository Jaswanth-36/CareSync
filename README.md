# CareSync

**Medication management and care coordination** built with the MERN stack (MongoDB, Express, React, Node).

CareSync helps a person take their medicines on time, gives their family and doctors a *consent-based* view of how
it is going, and produces a one-page adherence report for appointments.

**Live app:** https://care-sync-woad.vercel.app

CareSync is a web app (installable as a PWA). The separate Android app has been removed.

## Features

| Area | What you get |
| --- | --- |
| **Dashboard** | Today's schedule (overdue / upcoming / done) with one-tap Take / Skip, "needs attention" panel (overdue doses, low stock, pending requests, patients with low adherence), care circle summary. |
| **Medicines** | Add medicines (with on-device "smart fill"), daily / weekly repeat, instructions ("after food"), stock tracking, refill, low-stock alert. |
| **Alarms** | Full-screen ringing alarm (Web Audio + vibration + system notification) until you respond. Snooze 5 min. Works offline. |
| **Care Circle** | Invite family, caregivers or clinicians - or ask to support someone. Both sides must accept. The patient controls four permissions (adherence, medicine list, health profile, alerts) and can change or revoke them at any time. |
| **Patient view** | Caregivers / clinicians see an adherence dashboard, medicines, recent activity and health profile for people they care for - limited strictly to granted permissions. |
| **Alerts** | When a patient skips a dose or stock runs low, circle members who opted in are notified in real time (Socket.io). |
| **Reports** | Printable / save-as-PDF report: patient details, current medicines, adherence per medicine over 30 / 90 / 180 days. |
| **Health Library** | 12 curated, plain-language guides (missed doses, antibiotics, interactions, storage, caregiving, travel, disposal, when to get urgent help). Searchable, no user-generated content. |
| **Dose log** | Searchable history with filters, delete, **PDF** and CSV export. |
| **Account & privacy** | Roles (patient / caregiver / clinician), health profile (allergies, conditions, emergency contact), data export (JSON), deactivate, delete (removes all connections), forgot / reset password. |
| **Offline / PWA** | App shell cached; reminders and alarms run locally; dose actions taken offline sync on reconnect. |

## Putting it online (one link for everyone)

1. **Database:** MongoDB Atlas (free). Copy the connection string into `MONGO_URI`.
2. **Backend (Render / Railway):** root `server`, build `npm install`, start `npm start`. Env: `MONGO_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CLIENT_URL` (the frontend link), `BREVO_API_KEY`, `MAIL_FROM`.
3. **Frontend (Vercel / Netlify):** root `client`, env `VITE_API_URL=<backend link>` (no trailing slash). `client/vercel.json` (Vercel) and `public/_redirects` (Netlify) make page links like `/care` work on refresh.
4. **Email:** use `BREVO_API_KEY` (HTTP API). Render's free plan blocks SMTP ports (25/465/587), so plain SMTP times out there. Verify your sender address in Brevo and use it in `MAIL_FROM`.
5. **Members:** open the link once online, then install (Android Chrome: *Install app*; iPhone Safari: *Share -> Add to Home Screen*). After that it opens offline. Sign-in, Care Circle and email always need internet.

## Admin portal

1. In `server/.env` set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (min 8 characters; optionally `ADMIN_USERNAME`, default `admin`).
2. Start the server. The admin account is created on first start (or an existing account with that email is promoted; its password is never overwritten).
3. Log in normally - administrators are taken to `/admin`. Others are redirected away, and the API answers `403`.
4. With the demo seed: `admin@demo.caresync.app` / `admin12345` (demo only - never seed a real deployment).

Privacy: the portal shows **accounts and counts only**. Administrators never see medicines, dose history, allergies or any health profile, and never see or set anyone's password. Safeguards: you cannot suspend or delete yourself, you cannot remove the last administrator, and an administrator must be demoted before being suspended or deleted. *Suspended* (set by an admin) is separate from *deactivated* (set by the person), so a suspended user cannot simply reactivate themselves.

## Project structure

```
caresync/
├── package.json            # root scripts (run client + server together)
├── client/                 # React (Vite)
│   ├── public/             # sw.js, manifest, icons
│   └── src/
│       ├── api/            # axios instance + helpers
│       ├── context/        # Auth, UI (theme/toasts), Realtime (socket), Medicine (alarm engine)
│       ├── components/     # Layout, AdherenceCard, AlarmModal, PermissionToggles, Modal, Avatar, Icon
│       ├── pages/          # Dashboard, Medicines, Care, PatientView, Reports, Library, History,
│       │                   # Notifications, Settings, Auth pages
│       ├── utils/          # dates, labels, smart-fill parser
│       └── styles/global.css
└── server/                 # Node + Express + MongoDB
    ├── server.js, seed.js
    └── src/
        ├── models/         # User, Medicine, DoseLog, CareLink, Notification
        ├── controllers/    # auth, user, medicine, care, library, notification
        ├── routes/         # one file per resource
        ├── data/library.js # Health Library content
        ├── middleware/     # auth (JWT), upload (avatars), error, rate limits
        └── utils/          # socket, notify, mailer, serializers, adherence calculator
```

## Main files

| File | Purpose |
| --- | --- |
| `server/server.js` | Starts the API |
| `client/src/main.jsx` | Starts the React app |
| `client/src/App.jsx` | Pages and routes |

## Run it locally

**Requirements:** Node 20+ and a MongoDB database (local or MongoDB Atlas).

```bash
npm run install:all                 # install root + server + client

cd server
cp .env.example .env                # Windows: copy .env.example .env
#   -> set MONGO_URI and JWT_SECRET in server/.env (ADMIN_EMAIL and ADMIN_PASSWORD for an admin)

cd ../client
cp .env.example .env                # optional (default API is http://localhost:5000)

cd ..
npm run seed                        # optional demo data (local test database only)
npm run dev                         # web: http://localhost:5173   api: http://localhost:5000
```

**Demo login:** `demo@demo.caresync.app` / `caresync123`. The seed also creates `priya` (caregiver), `dr.meera`
(clinician), `aarav` (someone the demo user cares for, with a few missed doses) and `sneha` (a pending request) - same password.

## Environment variables

**server/.env** - `MONGO_URI`, `JWT_SECRET` (long random string), `CLIENT_URL` (allowed origins, comma-separated),
`ADMIN_EMAIL` / `ADMIN_PASSWORD` (creates the administrator), optional `SMTP_*` / `MAIL_FROM` (without SMTP the password-reset link is printed in the server console and, outside production, shown on the Forgot-password page).
**client/.env** - `VITE_API_URL` (backend URL, no `/api`, no trailing slash).

## API overview

```
POST /api/auth/register | login | forgot-password | reset-password/:token
PATCH /api/auth/change-password
GET  /api/auth/me          GET /api/auth/export
PATCH /api/auth/deactivate DELETE /api/auth/account

PATCH /api/users/me         (multipart: name, username, role, phone, organization, avatar, removeAvatar)
PATCH /api/users/me/health  (JSON: bloodGroup, allergies, conditions, notes, emergencyName/Relation/Phone)

GET/POST /api/medicines    DELETE /api/medicines/:id      PATCH /api/medicines/:id/refill
POST /api/medicines/:id/dose            # { action, timestamp, auto? }  auto = alarm went unanswered
GET  /api/medicines/stats | report?days=30|90|180 | history     DELETE /api/medicines/history

GET  /api/care                          # circle, people I care for, incoming + sent invitations
GET  /api/care/lookup?identifier=       # exact username/email only (rate limited)
POST /api/care/invite                   # { identifier, relation, mode: share|request, permissions }
POST /api/care/:id/respond              # { accept, permissions? }
PATCH /api/care/:id/permissions         # patient only
DELETE /api/care/:id                    # either side can end a connection
GET  /api/care/patients/:patientId      # caregiver/clinician view, filtered by permissions
POST /api/care/patients/:patientId/nudge  # send a reminder to the patient (1 per 15 min)

GET  /api/admin/stats | users | users/:id | logs        (administrators only)
PATCH /api/admin/users/:id               # { suspended?, isAdmin? }
POST /api/admin/users/:id/reset-link     DELETE /api/admin/users/:id   # { confirm: username }

GET  /api/library?q=&category=          GET /api/library/:slug
GET  /api/notifications | unread-count  PATCH /api/notifications/read-all
```

Socket.io event (server -> client): `notification`.

## Privacy and security model

* Nothing is public. There are no profiles, feeds or directories.
* A connection needs acceptance from **both** people. Only the **patient** sets or changes permissions.
* Server-side enforcement: `GET /care/patients/:id` returns only the sections the patient allowed.
* Alerts go only to members with `receiveAlerts`, and only about data they are allowed to see.
* Account lookup is exact-match and rate limited; unknown and "that's you" give the same error.
* Passwords hashed with bcrypt, JWT auth, Helmet, CORS allow-list, rate-limited auth endpoints.
* Deleting an account removes all connections and notifications.

## Deploying

* **Frontend** (Vercel / Netlify): build `npm run build`, root `client`, env `VITE_API_URL=https://your-api`. SPA rewrites are in `public/_redirects`. Service worker and notifications need **HTTPS**.
* **Backend** (Render / Railway): root `server`, start `npm start`, set the env vars and `CLIENT_URL`.
* **Uploads:** avatars are stored in `server/uploads`. Most free hosts wipe local disk on redeploy; for production use object storage (Cloudinary / S3).

## Important notes

* **Alarms need the app open.** The ringing alarm and its escalation (3 rings, then "No response") run only while the app is open. If the device was asleep and the timer fires late, the alarm is dropped without marking the dose missed. The service worker can show notifications, but browsers may put it to sleep, so closed-app reminders are not guaranteed.
* **Adherence** is `Taken / (Taken + Skipped)` from what the user recorded. It does not detect doses that were never logged.
* **Suggested next steps for production:** Web Push and server-side escalation for when the app is fully closed, audit log of who viewed a patient, 2FA, and clinical review of the Health Library content.
* This is a reminder and coordination tool, **not medical advice**.
