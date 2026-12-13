# Event Ticket Booking System

A full-stack event ticket booking app built as a TDD kata. Users register, browse and search upcoming events, book tickets and cancel bookings. Admins create, edit and delete events and add seats.

- **Backend:** Node.js, TypeScript, Express 5, MongoDB (Mongoose), JWT auth, Zod validation
- **Tests:** Vitest, Supertest, mongodb-memory-server (a real MongoDB replica set in memory)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, axios

---

## Features

**Auth**
- Register with name, email, password and confirm password. The email is trimmed and lowercased. The password is stored as a bcrypt hash (cost 12).
- Login returns a 15-minute **access token** in the JSON body and a 7-day **refresh token** in an `httpOnly`, `SameSite=Strict` cookie scoped to `/api/auth`.
- **Refresh token rotation.** Every refresh issues a new pair, and the old refresh token stops working. Only a SHA-256 hash of the current refresh token is stored, so logout revokes it immediately.
- **No user enumeration.** A wrong password and an unknown email return the same 401 and take the same time, because a dummy bcrypt compare runs when the email isn't found.
- Login and register are rate-limited.

**Events** (every route needs a logged-in user)
- List upcoming events, soonest first, with pagination.
- Search by name or venue (partial match, case-insensitive), category, date range and price range, alone or combined. Search text is escaped, so it can never act as a regular expression.
- Admins can create, update and delete events. Event codes are unique, normalized to uppercase and checked case-insensitively. Event dates must be in the future. Prices may have at most 2 decimals, and seat counts must be whole numbers.
- **Deleting an event cancels all its bookings** (`cancelReason: EVENT_DELETED`) in the same transaction.

**Bookings**
- **No overselling.** The seat check and the seat decrement are one atomic conditional update, run in a transaction together with the booking insert. A test fires 10 parallel bookings at the last 5 seats, and exactly 5 succeed.
- Ticket counts are validated strictly (`0`, `-1`, `2.5` and `"2"` are all rejected), and a failed request never changes the seat count.
- Past events can't be booked.
- Each booking stores a snapshot of the price and event details, so later edits or deletion don't change what the user paid or what they see.
- Admins can add seats. The amount is added to the current count and must be a whole number of at least 1.
- Users can cancel only their own bookings, only before the event starts, and only once. Two simultaneous cancels return the seats exactly once. Cancelling keeps the record and changes its status; nothing is deleted.

---

## Getting started

### Requirements
- Node.js 20 or newer (developed on 24)
- A MongoDB **replica set**, because bookings use transactions. A free MongoDB Atlas cluster works.

### Backend
```bash
cd backend
npm install
cp .env.example .env      # then fill in MONGODB_URI and the two JWT secrets
npm run dev               # http://localhost:4000, restarts on save
```

Generate each JWT secret with:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### Frontend
```bash
cd frontend
npm install
npm run dev               # http://localhost:5173
```
In development Vite forwards `/api` to `http://localhost:4000`, so the browser sees a single origin and the httpOnly refresh cookie just works. For a production build, set `VITE_API_URL` to the API origin (see `frontend/.env.example`), and set `CLIENT_ORIGIN` on the API to the frontend's URL.

### Demo data
```bash
cd backend
npm run seed              # 9 sample events plus two accounts
```
| Role | Email | Password |
|---|---|---|
| Admin | `admin@ticketly.dev` | `Admin1234` |
| User | `user@ticketly.dev` | `User1234` |

These are demo-only accounts. Don't run the seed against a production database.

### Make someone an admin
There's deliberately no API route for this.
```bash
npm run make-admin -- someone@example.com
```

### Scripts (in `backend/`)
| Script | What it does |
|---|---|
| `npm run dev` | Start the API with auto-restart (tsx) |
| `npm run compile` / `npm start` | Compile to `dist/` / run the compiled build (named `compile`, not `build`, so Vercel compiles `src/app.ts` itself) |
| `npm test` | Run all tests (no `.env` or Atlas needed) |
| `npm run test:coverage` | Tests with a coverage report |
| `npm run typecheck` | TypeScript check of `src`, `scripts` and `tests` |
| `npm run make-admin -- <email>` | Promote a user to admin |
| `npm run seed` | Insert the demo accounts and sample events (safe to rerun) |

### Environment variables
See [`backend/.env.example`](backend/.env.example).

| Variable | Default | Notes |
|---|---|---|
| `MONGODB_URI` | — | Required to run the server. Must be a replica set. |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | — | Required. Use two different long random values. |
| `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` | `15m` / `7d` | |
| `PORT` | `4000` | |
| `CLIENT_ORIGIN` | `http://localhost:5173` | The frontend URL allowed by CORS (credentials on) |
| `NODE_ENV` | `development` | In `production` the refresh cookie is `Secure` |
| `TRUST_PROXY` | `0` | Number of proxies in front of the API (`1` behind nginx), so rate limiting sees real client IPs |
| `COOKIE_SECURE` | on in production | Set to `false` only for a temporary demo on plain `http://` |

### Deployment
Two options, both covered step by step in [`docs/DEPLOY.md`](docs/DEPLOY.md):
- **Vercel:** the root `vercel.json` runs the React app and the Express API (as a Vercel Function) as two Services in one project, on one HTTPS domain.
- **One EC2 server:** nginx serves the React build and proxies `/api` to the Node API (pm2), with HTTPS from Let's Encrypt on a free DuckDNS subdomain. Run `./deploy.sh` on the server to update.

In both setups the frontend and API share one domain, so the httpOnly refresh cookie works without any CORS setup.

---

## API

Base URL: `/api`. Protected routes need `Authorization: Bearer <accessToken>`.

| Method | Route | Access | Success |
|---|---|---|---|
| POST | `/auth/register` | public | 201 `{ user }` |
| POST | `/auth/login` | public | 200 `{ accessToken, user }` and refresh cookie |
| POST | `/auth/refresh` | refresh cookie | 200 `{ accessToken, user }` and new cookie |
| POST | `/auth/logout` | refresh cookie | 204, always |
| GET | `/events?page&limit` | user | 200 `{ items, page, limit, total, totalPages }` |
| GET | `/events/search?name&venue&category&from&to&minPrice&maxPrice&page&limit` | user | 200 (same shape) |
| POST | `/events` | admin | 201 `{ event }` |
| PUT | `/events/:id` | admin | 200 `{ event }` |
| DELETE | `/events/:id` | admin | 204 (its bookings are cancelled) |
| POST | `/events/:id/book` `{ tickets }` | user | 201 `{ booking }` |
| POST | `/events/:id/add-seats` `{ seats }` | admin | 200 `{ event }` |
| GET | `/bookings/me` | user | 200 `{ items }`, newest first |
| POST | `/bookings/:id/cancel` | owner | 200 `{ booking }` |
| GET | `/beat` | public | 200 health check |

Categories: `concert`, `conference`, `sports`, `theatre`.

**Errors** always have the shape `{ "message": "...", "code": "...", "errors"?: { field: [messages] } }`:

| Status | When | Example `code` |
|---|---|---|
| 400 | Validation failed, invalid id, malformed JSON | `VALIDATION_ERROR`, `INVALID_ID`, `BAD_JSON` |
| 401 | Missing, invalid or expired token; wrong credentials | `NO_TOKEN`, `INVALID_TOKEN`, `INVALID_CREDENTIALS` |
| 403 | Not an admin, or not the booking's owner | `FORBIDDEN` |
| 404 | Event, booking or route not found | `EVENT_NOT_FOUND`, `BOOKING_NOT_FOUND` |
| 409 | Business-rule conflict | `EMAIL_TAKEN`, `DUPLICATE`, `INSUFFICIENT_SEATS`, `EVENT_STARTED`, `ALREADY_CANCELLED` |

---

## Project structure

```
backend/
  src/
    index.ts                 connect to MongoDB, then listen
    app.ts                   Express app (middleware + routes), imported by tests
    config/env.ts            Zod-validated environment variables
    db/connect.ts
    models/                  Mongoose models: User, Event, Booking
    schemas/                 Zod request validation
    controllers/             route handlers (business rules live here)
    routes/                  URL -> middleware -> controller
    middleware/              authenticate, requireAdmin, errorHandler
    utils/                   HttpError, validate, escapeRegex, currentUser
  scripts/make-admin.ts
  tests/                     integration tests, in-memory MongoDB setup, helpers
frontend/
  src/api/                   axios client (silent refresh), typed endpoints
  src/auth/                  AuthContext (session restore, login, logout)
  src/components/            UI kit, event card, filters, booking/event/add-seats modals
  src/pages/                 Login, Register, Events, My bookings
docs/Event-Booking-Spec.docx design spec written before coding
docs/screenshots/
prompts/                     raw AI chat history
```

---

## Test report

`npm run test:coverage`: **110 tests in 5 files, all passing.** The suite runs against a real in-memory MongoDB replica set, so transactions and unique indexes behave as they do in production.

| File | Suite | Tests |
|---|---|---|
| `auth.test.ts` | register / login / refresh / logout | 9 / 5 / 6 / 7 |
| `authenticate.test.ts` | authenticate / requireAdmin middleware | 7 / 3 |
| `events.test.ts` | create / list / search / update / delete | 12 / 4 / 11 / 7 / 4 |
| `bookings.test.ts` | book / add-seats / my bookings / cancel | 14 / 8 / 2 / 8 |
| `health.test.ts` | health check, 404 route, malformed JSON | 3 |

Coverage (`src/`, excluding the `index.ts` entry point):

| Statements | Branches | Functions | Lines |
|---|---|---|---|
| 97.4% | 92.5% | 97.7% | 97.5% |

Concurrency tests included:
- 10 users book the last 5 seats at the same time: exactly 5 succeed, 5 get `409 INSUFFICIENT_SEATS`, and `seatsAvailable` ends at 0.
- Two registrations with the same email at the same time produce exactly one account.
- Two cancels of the same booking at the same time return the seats exactly once.

---

## Screenshots

| | |
|---|---|
| **Login** (protected pages redirect here) | **Register** with field errors from the API |
| ![Login](docs/screenshots/01-login.png) | ![Register validation](docs/screenshots/02-register-validation.png) |
| **Upcoming events** (sold-out events can't be booked) | **Search** by venue, name, category, date and price |
| ![Events](docs/screenshots/03-events.png) | ![Search](docs/screenshots/04-search.png) |
| **Booking** with a live total | **My bookings** |
| ![Book modal](docs/screenshots/05-book-modal.png) | ![My bookings](docs/screenshots/06-my-bookings.png) |
| **Cancelled** (the seats are released) | **Admin view**: new event, edit, add seats, delete |
| ![Cancelled](docs/screenshots/07-cancelled.png) | ![Admin events](docs/screenshots/08-admin-events.png) |
| **Create event** form | **Delete** confirmation (its bookings are cancelled) |
| ![New event](docs/screenshots/09-new-event.png) | ![Delete confirm](docs/screenshots/10-delete-confirm.png) |

**How the frontend handles auth:** the access token is kept only in memory. On page load, and whenever an API call returns 401, the app calls `/auth/refresh` using the httpOnly cookie and retries the request. Parallel 401s share a single refresh request, because rotation would make a second one fail. When the refresh fails, the user is sent to the login page.

---

## My AI Usage

I used **Claude (Opus 5.5, in Claude Code)** throughout this project. The raw, unedited chat history is in [`prompts/`](prompts/). The only redactions are credentials and personal details.

**How I used it**
- **Design review before coding.** I described my plan for each route (register flow, login flow, add-seats, cancel, event codes, Elasticsearch for search). Claude found the gaps, and we turned them into the spec in `docs/`. Examples:
  - The race condition in "check seats, then decrement".
  - User enumeration on login.
  - Cancel deleting records instead of changing their status.
  - Add-seats overwriting the count instead of adding to it.
  - Versioned routes not matching the paths the kata names.
  - Elasticsearch being unnecessary at this scale.
- **Learning while building.** I had Claude go one file at a time and explain the concepts I asked about: `async`/`await` and why the server starts only after the DB connects, `process.exit(1)`, `select: false`, how `bcrypt.compare` works, the unique index versus a `findOne` check, httpOnly cookies, refresh token rotation, and stolen bearer tokens.
- **Writing the code.** Claude wrote the backend code with me directing each step and reviewing the result. It also wrote the test suite, and from logout onward the tests came first (red), followed by the implementation (green).
- **Frontend.** Claude built the React frontend, ran it end to end in a headless browser against the real API to take the screenshots, and fixed the bugs that run uncovered: stale form errors, empty numbers being saved as 0, and two parallel refresh calls logging the user out.
- **TypeScript.** We built in plain JavaScript to keep the learning simple, then Claude converted the codebase to strict TypeScript in one pass.
- **This README** was drafted by Claude and reviewed by me.

**What I decided myself**
- The stack: Express, MongoDB Atlas, JWT with access and refresh tokens.
- Skipping OTP. Cascade-cancelling bookings when an event is deleted. Admin-entered event codes. Admins created by a script rather than an API.
- Keeping the refresh flow simple: rotation, but no "log out everywhere on reuse".
- When to slow down and understand something, and when to move fast.

**Reflection.** AI made the design review much stronger. It caught the overselling race and the enumeration leak before any code existed, which is where they're cheapest to fix. Building one step at a time with explanations was slower than generating everything at once, but it meant I understand why each piece is there. The main lesson: AI is most valuable when I'm asking it to question my design, not only to write code.

**Commits.** The test and documentation commits carry a `Co-Authored-By: Claude` trailer. The backend code commits don't carry it, but as described above, Claude wrote that code too, under my direction.
