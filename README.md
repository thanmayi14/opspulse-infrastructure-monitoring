# OpsPulse

OpsPulse is an intelligent infrastructure incident management platform. This
repository contains a React/Vite client and an Express/Mongoose API.

## Backend foundation

Use Node.js and MongoDB. In `server`, copy `.env.example` to `.env`, set
`MONGODB_URI`, and replace `JWT_SECRET` with a random value of at least 32
characters. To create the first Admin, set both `ADMIN_EMAIL` and
`ADMIN_PASSWORD` (at least 12 characters), start the API once, then remove
those bootstrap values. The bootstrap hashes the password and does nothing
once an Admin exists. Public registration always creates a Developer; only an
Admin can list users or change their roles.

Install the server dependencies with `npm install` from `server`, then run
`npm run dev`. The API listens on port 3000 by default. Routes in this phase:

- `POST /api/auth/register` with `{ "email", "password" }`
- `POST /api/auth/login` with `{ "email", "password" }`
- `GET /api/auth/me` with `Authorization: Bearer <JWT>`
- `GET /api/auth/users` (Admin)
- `PATCH /api/auth/users/:userId/role` with `{ "role": "devops" }` (Admin)

Passwords are stored as bcrypt hashes; the API issues short-lived signed JWTs.
Role changes increment a per-user token version. Authenticated requests check
that version against MongoDB, so a role change invalidates all existing tokens
for that account immediately; the user must log in again.
The `server` app is separately importable from its process entry point so
request handling can be tested without starting the listener.

For backend tests, set `MONGODB_TEST_URI` to a separate database whose name ends
in `_test` or `-test`. If it is unset, tests use the local
`mongodb://127.0.0.1:27017/opspulse_test` database. Mongo integration tests clear
only that database's collections. The initial Admin bootstrap uses an atomic
unique index on a bootstrap marker, so simultaneous server starts cannot create
multiple initial Admins. Startup waits for Mongoose indexes before bootstrapping,
ensuring the database constraint is active before the server accepts requests.

Run backend tests from the repository root with `npm --prefix server test`.

## Service health monitoring

Admins and DevOps Engineers can create, edit, delete, and rotate a service's
heartbeat token. Any signed-in workspace user can list and view services.
Service management is available at `/api/services`; new services accept a
`name`, optional `description`, `heartbeatIntervalSeconds` (10–3600, defaults
to 60), and `heartbeatTimeoutSeconds` (20–86400, defaults to 120 and must be
at least the interval).

The create and token-rotation responses show a cryptographically random
heartbeat token once. Store it in the monitored service; OpsPulse persists
only its SHA-256 hash. Send it in the `x-heartbeat-token` header to
`POST /api/heartbeat`. A valid heartbeat updates the last-seen time and restores
health. Do not put heartbeat tokens in URLs or logs.

The server process independently runs a health sweep every 15 seconds. It marks
services down once their configured timeout elapses, even if nobody is viewing
the dashboard; this phase does not create incidents. The process entry point
starts the job after the MongoDB connection and stops it during shutdown.
