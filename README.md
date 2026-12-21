# CareSync

**Medication management and care coordination** built with the MERN stack (MongoDB, Express, React, Node).

CareSync helps a person take their medicines on time, gives their family and doctors a *consent-based* view of how
it is going, and produces a one-page adherence report for appointments.

**Live app:** https://care-sync-woad.vercel.app

CareSync is a web app (installable as a PWA). The separate Android app has been removed.

> **v4** adds an Admin portal, alarms that stop on their own, PDF downloads, a clearer health profile and an improved Care Circle (see *What's new in v4*).
>
> v3 replaces the old Instagram-style social layer (posts, likes, followers, public Explore) with professional,
> privacy-first features. See **Why the change?** below.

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

## What's new in v5 (email: OTP verification + notifications)

| Email | When it is sent |
| --- | --- |
| **Verification code (OTP)** | Sign-up, and when an unverified person tries to log in. 6 digits, valid 10 minutes, 5 wrong tries then locked, resend every 60 seconds. **Sign-up no longer logs you in until the code is entered**, and unverified accounts are rejected by the API. Accounts created before v5 stay verified. |
| Welcome | Right after the email is verified. |
| Password reset link | Forgot password / admin "send reset link". |
| Password changed | After a reset or a change in Settings. |
| Account deactivated / deleted | When you deactivate or delete (also when an admin deletes the account). |
| Low stock | When a medicine drops to its low-stock threshold - once per low-stock episode, re-armed by a refill. |

**Profile:** the full name must have **at least 3 letters** (any language; letters, spaces, dot, apostrophe, hyphen), checked on sign-up and in Settings (and on the server). Older accounts with a shorter name can still save other edits until they change the name. A new photo opens an **Adjust your photo** window: drag to move, slider to zoom, then *Use photo* saves a square 512px picture (animated GIFs become a still image).

**Emails only really leave the server when `BREVO_API_KEY` (recommended) or SMTP is configured.** Fill `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` in `server/.env` (see `.env.example` for Gmail / Brevo values - Gmail needs an *App password*). On start the server prints `[mail] SMTP ready` or the exact login error, and every send logs `[mail] sent` or `[mail] FAILED <reason>`. On a hosted server (Render etc.) add the same variables in its Environment settings and set `CLIENT_URL` to your real frontend URL. Without SMTP (local dev) mails are printed in the server console and the OTP is also shown on the verify screen (never in production).

## What's new in v4

| Area | Change |
| --- | --- |
| **Alarms** | An unanswered alarm no longer rings forever. It rings for **1 minute**, pauses **5 minutes**, rings again (**3 rings** in total, about 13 minutes), then the dose is recorded as **"No response"** and the Care Circle is told. If you take it later, tap **"I took it"** and the automatic miss is replaced (never counted twice). Several medicines due at once now ring one after another instead of the first one blocking the rest. Snoozes survive a page reload. Reminder notifications in the system tray disappear after 10 minutes. Settings are in `client/src/utils/alarmEngine.js` (`ALARM`). |
| **Dose history PDF** | *Dose log -> Download PDF* creates a real PDF (all matching records, or only the ones you ticked) with summary counts and a status column. The adherence report can be downloaded as PDF too. CSV is still available. |
| **Passwords** | Every password field has a **show / hide** button. **Forgot password** accepts email *or* username; on a laptop without SMTP the reset link is shown on screen (never in production). New **Change password** in Settings. |
| **Username** | Must be **more than 3 characters** (4-20; letters, numbers, dot, underscore), checked live in the form and on the server. Older accounts with a shorter name keep working. To change the rule edit `USERNAME_MIN` in `server/src/utils/validators.js` **and** `client/src/utils/validators.js`. |
| **Profile** | Photo add / remove / preview (5 MB check, old photo file is deleted), read-only email, "up to date" state, profile completeness meter. |
| **Health profile** | Own card with its own Save button: blood group, allergies, conditions, other important information, emergency contact with relationship. Shows **who can currently see it**, "last updated", and warns about unsaved changes. Shown on reports and to Care Circle members who were allowed to see it. |
| **Care Circle** | Summary counts; **Send a reminder** to a patient (one per 15 minutes, optionally for one medicine); **Needs attention** banner (low adherence, skipped / unanswered doses, low stock); call buttons; "No response" status; clearer messages when an invitation already exists; deactivated or suspended accounts disappear from the circle. |
| **Admin portal** | `/admin` for administrators: overview statistics and charts, user list with search / filters / paging, suspend and restore, make or remove admin, send a password-reset link, delete an account (type the username to confirm), and an audit log of admin actions. See below. |

## What's new in v4.1 (offline + Care Circle fixes)

| Area | Change |
| --- | --- |
| **Offline** | Every page you have opened while online is saved on the device (per account) and opens offline: dose log, reports, care circle, notifications, library, patient view. Adding, removing and refilling medicines, and taking / skipping doses, work offline too - they are saved in an outbox, shown on screen immediately, and replayed in order when the connection (or a sleeping server) comes back. Retries are safe: the server ignores a dose or medicine it already received. Care Circle changes, deleting history records and profile edits still need a connection (the app says so). A report can be built from device data if it was never opened online. The service worker (`caresync-shell-v5`) now also caches the JS/CSS bundles, so the app opens offline even after only one online visit. |
| **Invite lookup** | "No account found" for a correct username/email: accounts created by older versions have no `isActive` field and were filtered out by `isActive: true`. The lookup now treats only an explicit `false` as unavailable, ignores case, a leading `@` and spaces. Searching for your own account now says so. |
| **Acceptance not arriving** | The person who sent an invitation was only told by a short pop-up and their Care Circle never refreshed. Now the server pings both people on every invite / accept / decline / remove / permission change, the Care Circle updates by itself (also by a 20-second check and when the tab or connection returns, in case live connections are blocked), a decline is notified too, and a failed notification can no longer make an accept look like it failed. |
| **Two accounts in one browser** | Login is now kept per tab. Before, a second tab (another test account) overwrote the first tab's token, causing "Not authorized, no token" and screens showing one person with another person's data. |

After deploying: restart the server, then hard-refresh the app once (the new service worker takes over).

### Admin portal

1. In `server/.env` set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (min 8 characters; optionally `ADMIN_USERNAME`, default `admin`).
2. Start the server. The admin account is created on first start (or an existing account with that email is promoted; its password is never overwritten).
3. Log in normally - administrators are taken to `/admin`. Others are redirected away, and the API answers `403`.
4. With the demo seed: `admin@demo.caresync.app` / `admin12345` (demo only - never seed a real deployment).

Privacy: the portal shows **accounts and counts only**. Administrators never see medicines, dose history, allergies or any health profile, and never see or set anyone's password. Safeguards: you cannot suspend or delete yourself, you cannot remove the last administrator, and an administrator must be demoted before being suspended or deleted. *Suspended* (set by an admin) is separate from *deactivated* (set by the person), so a suspended user cannot simply reactivate themselves.

### Upgrading from v3
No migration needed: new fields default sensibly (`isAdmin: false`, `suspended: false`, empty health fields). Add the `ADMIN_*` variables, restart the server, and hard-refresh the app once so the new service worker (`caresync-shell-v4`) takes over.

### PDF note
PDFs use the built-in PDF fonts, which only cover Western (Latin-1) characters. Characters outside that set (for example Telugu or Hindi letters in a medicine name) are printed as `?` in the PDF; the app itself is unaffected.

## Why the change? (what posting, searching, following and Explore were for)

The first version copied a social network. For a health app that does not hold up:

| Old feature | Problem | Replaced by |
| --- | --- | --- |
| **Posting / likes / comments** | Public chatter has no clinical value and nudges people to share health details. | Private **alerts** and a **Care Circle** - information goes to the few people who need it. |
| **Searching other profiles** | Browsing strangers' profiles is a privacy risk. | **Exact-match lookup** (full username or email), rate-limited, to invite someone you already know. No directory. |
| **Follow / followers** | One-way and unconsented: anyone could follow anyone. | **Two-way, accepted connections** with a role (family / caregiver / clinician) and **per-person permissions**. |
| **Explore (public feed)** | A firehose of other users' posts. | **Health Library** - curated guidance, searchable, safe to read. |
| **Stories bar** | Cosmetic. | A proper **daily schedule** on the dashboard. |
| **Share my streak** | Oversharing. | The **adherence report** you hand to your doctor. |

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

### Upgrading from v2
Old `posts` data and the `followers` / `following` fields are no longer used. They are harmless, but you can clean up:
```js
db.posts.drop()
db.users.updateMany({}, { $unset: { followers: "", following: "", bio: "" } })
db.notifications.deleteMany({ type: { $in: ["like", "comment", "follow"] } })
```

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
