# Campus Registry

A full-stack student records app built with React, Cloudflare Workers, Cloudflare D1 (SQLite) and Drizzle ORM. It is based on the SSE3308 Week 11 lab and extended into a portfolio project.

## 1. Overview

**Goal:** connect a React frontend to a Cloudflare Worker API that uses Drizzle ORM to read and write a D1 database, with Create, Read and Delete (CRD) operations. Later phases add Update and extra fields.

### Tech stack

| Layer | Technology |
|---|---|
| Frontend | React + Vite (JavaScript) |
| Backend | Cloudflare Workers (JavaScript) |
| Database | Cloudflare D1 (SQLite) |
| ORM | Drizzle ORM |

### Architecture

React frontend -> HTTP/JSON (GET, POST, PUT, DELETE) -> Cloudflare Worker -> Drizzle ORM -> D1

React never connects to D1 directly. It sends requests to the Worker, and the Worker uses Drizzle to query D1.

## 2. Naming

| Item | Name |
|---|---|
| Repo / root folder | `campus-registry` |
| Worker (`name` in wrangler.jsonc) | `campus-registry-api` |
| D1 database | `campus-registry-db` |
| D1 binding | `DB` (must stay exactly `DB`) |
| Tables | `students`, `courses`, `enrolments`, `users` |

## 3. Project structure

```
campus-registry/
├── backend/
│   ├── src/
│   │   ├── index.js      # entry point: routing, CORS, auth check
│   │   ├── routes/       # students, courses, enrolments, auth
│   │   ├── lib/          # http, validate, password, token
│   │   └── schema.js     # Drizzle schema
│   ├── migrations/       # SQL applied to D1
│   ├── scripts/          # create-admin.js
│   ├── test/             # API tests
│   ├── drizzle.config.js
│   ├── vitest.config.js
│   ├── wrangler.jsonc
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── api.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── vite.config.js
│   ├── wrangler.jsonc    # static-assets Worker
│   └── package.json
├── .gitignore
└── README.md
```

## 4. Prerequisites

- Node.js (LTS) and npm (`node --version`, `npm --version`)
- A Cloudflare account (needed for a remote D1 database and deployment)
- Local development uses Wrangler's local D1 emulator

## 5. Setup

### 5.1 Backend

```bash
cd backend
npm init -y
npm pkg set type=module
npm install drizzle-orm
npm install -D wrangler
npx wrangler login
npx wrangler d1 create campus-registry-db
```

Copy the returned `database_id` into `backend/wrangler.jsonc`:

```jsonc
{
  "name": "campus-registry-api",
  "main": "src/index.js",
  "compatibility_date": "2026-12-22",
  "vars": { "ALLOWED_ORIGIN": "http://localhost:5173" },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "campus-registry-db",
      "database_id": "YOUR_DATABASE_ID",
      "migrations_dir": "migrations"
    }
  ]
}
```

### 5.2 Schema (`backend/src/schema.js`)

| Table | Columns |
|---|---|
| `students` | `id`, `name`, `email` (unique), `course` (old, no longer used) |
| `courses` | `id`, `code` (unique), `name` |
| `enrolments` | `student_id`, `course_id` (unique together, both cascade on delete) |
| `users` | `id`, `username` (unique), `email` (nullable, unique), `password_hash`, `role`, `created_at` |
| `registration_limits` | Shared one-hour registration attempt counter |

### 5.3 Create the local tables

```bash
npm run db:migrate:local
npm run create-admin -- yourname
```

Drizzle Kit writes the SQL files and Wrangler applies them. `backend/.dev.vars` must contain `JWT_SECRET`. For the full setup, the migration workflow and upgrading an older database, see [README.md](./README.md#local-setup).

### 5.4 Worker API (`backend/src/index.js`)

`index.js` handles CORS, checks the token and passes the request to a module in `src/routes`, which uses `drizzle(env.DB)`:
- `auth.js`: login and student self-registration
- `students.js`: list (search, sort, pages), add, update, delete
- `courses.js`: list, add, update, delete
- `enrolments.js`: enrol and unenrol a student
- `users.js`: list users, admin creation/deletion, password changes and resets

### 5.5 Frontend

From the project root:

```bash
npm create vite@latest frontend -- --template react
cd frontend
npm install
```

`frontend/vite.config.js` proxies `/api` to `http://localhost:8787`.

`App.jsx` shows the login form or the registry. `api.js` adds the token to every request and returns to login on 401. The components handle the student form, the searchable list with sorting and pages, and courses. Every URL starts with `${VITE_API_BASE_URL}`, which is empty in development so the proxy is used. Errors are shown in the page, and buttons are disabled while a request is in progress.

## 6. Running locally

| Terminal | Command | URL |
|---|---|---|
| 1 (backend) | `cd backend && npx wrangler dev` | http://localhost:8787 |
| 2 (frontend) | `cd frontend && npm run dev` | http://localhost:5173 |

## 7. API reference

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create a read-only user and get a token |
| POST | `/api/auth/login` | Get a token |
| GET | `/api/auth/me` | Current signed-in user |
| GET, POST, DELETE `?id=` | `/api/users` | List users; admins create and delete |
| PUT | `/api/users/:id/password` | Change own password or admin reset |
| GET | `/api/students?search=&sort=&order=&page=&pageSize=` | List students |
| POST, PUT `?id=`, DELETE `?id=` | `/api/students` | Add, update, delete a student |
| GET, POST, DELETE `?courseId=` | `/api/students/:id/courses` | List enrolments, enrol, unenrol |
| GET, POST, PUT `?id=`, DELETE `?id=` | `/api/courses` | Manage courses |
| OPTIONS | any | CORS preflight |

Everything except registration, login and OPTIONS needs `Authorization: Bearer <token>`. Only admins can change student, course and enrolment records. Parameters, bodies, rules and status codes are in [README.md](./README.md#api).
Registration accepts only `@student.upm.edu.my` addresses, normalized to lowercase, but does not verify ownership. A shared D1 counter limits registration to 30 attempts per hour, not per IP.
Create the first admin with `npm run create-admin -- yourname`. Existing
accounts become admins in migration 0004; old tokens require a new login.

## 8. Troubleshooting

- **Missing DB binding:** the binding in `wrangler.jsonc` must be exactly `DB`.
- **Table not found:** run `npm run db:migrate:local` in `backend`.
- **Login returns 500:** `JWT_SECRET` is missing or too short.
- **React can't reach the API:** check Wrangler is on port 8787 and the Vite proxy is set.
- **Module not found:** check file names, import paths, and that `drizzle-orm` is installed in `backend`.

## 9. Known limitations

This is a learning project.
- Login has no rate limit or lockout; the short delay does not stop parallel guessing.
- Registration does not verify email ownership; anyone can claim a qualifying address and read records.
- The global registration cap can be exhausted by one caller and does not stop distributed traffic.
- Password changes do not revoke issued tokens; deleting a user invalidates their tokens on the next request.
- Password hashing uses 100,000 iterations (the Workers maximum); login on the Free plan's CPU limit is untested.
- Only one website origin is allowed, so preview or custom-domain URLs are blocked unless `ALLOWED_ORIGIN` is changed to them.
- The email check is a basic format check and does not prove the address exists.

The full list is in [README.md](./README.md#known-limitations).

## 10. Development plan

### Phase 1: Baseline (the lab)
- [x] Create `campus-registry` folder, `backend` and `frontend`
- [x] Install packages, create D1 database, configure `wrangler.jsonc`
- [x] Define Drizzle schema and create the local table
- [x] Implement GET, POST and DELETE in the Worker
- [x] Build the React form and list, configure the Vite proxy
- [x] Test: add 3+ records, refresh, confirm they persist, delete one
- [x] Take screenshots for the lab submission

### Phase 2: Repo and docs
- [x] Add root `.gitignore` (`node_modules/`, `.wrangler/`, `.dev.vars`, `dist/`, `.env`)
- [x] `git init -b main`, first commit, push to GitHub as `campus-registry`
- [x] Write README (this document, trimmed) with screenshots

### Phase 3: Lab exercises
- [x] Add a `course` column (SQL table, Drizzle schema, React form)
- [x] Add a PUT endpoint and an Edit button
- [ ] Write a short explanation of the data flow from button click to D1

### Phase 4: Hardening
- [x] Return 404 when deleting a non-existent ID
- [x] Stricter validation (email format, duplicate emails, length limits)
- [x] Proper error handling and loading/error states in React
- [x] Separate routes by path instead of method only
- [x] Restrict CORS for production

### Phase 5: Deployment

Two Workers: `campus-registry-api` (API + D1) and `campus-registry-web` (static assets from `frontend/dist`). Cloudflare Pages is not used.

Preparation:
- [x] Add `backend/schema.sql` (table and unique index; since replaced by `backend/migrations` in Phase 6)
- [x] Add `VITE_API_BASE_URL` support and `frontend/.env.example`
- [x] Add a production `ALLOWED_ORIGIN` (wrangler `env.production`)
- [x] Add `frontend/wrangler.jsonc` and `deploy` scripts
- [x] Check locally: build, syntax check, `wrangler deploy --dry-run`
- [x] Write the deployment steps

Remote (run by hand):
- [x] Apply the migrations to the remote D1 (`npm run db:migrate:remote`)
- [x] Set the `JWT_SECRET` secret
- [ ] Create the remote admin user
- [x] Deploy the API Worker (`cd backend && npm run deploy`)
- [x] Deploy the frontend static-assets Worker (`cd frontend && npm run deploy`) pointed at the API URL
- [x] Set the production `ALLOWED_ORIGIN` to the frontend URL and redeploy the API
- [ ] Test the live site
- [x] Add the live link to the README

#### Deployment steps

Use made-up data only. Run `npm install` in `backend` and `frontend` first. More detail, including checks for an existing remote table, is in [README.md](./README.md#deployment).

1. `cd backend && npx wrangler login` (skip if `npx wrangler whoami` shows your account).
2. `npm run db:migrate:remote`.
3. `npx wrangler secret put JWT_SECRET --env production` (a new random value, at least 32 characters).
4. Set `VITE_API_BASE_URL` in `frontend/.env.production.local` to the API URL, and `env.production.vars.ALLOWED_ORIGIN` in `backend/wrangler.jsonc` to the frontend URL (no trailing slashes).
5. `npm run deploy` in `backend`.
6. `cd ../frontend && npm run deploy`. If either URL differs from step 4, correct it and deploy again.
7. `cd ../backend && npm run create-admin -- yourname --print`, then run the printed command.
8. Test the live site and add the link to the README.

`wrangler dev` uses the top-level `ALLOWED_ORIGIN` (localhost); `npm run deploy` uses `env.production`. `database_id` in `wrangler.jsonc` is an identifier, not a secret; see the README if you want it out of a public repo.

### Phase 6: Portfolio extras (optional)
- [x] Authentication
- [x] Search, sorting and pagination
- [x] Migrations with Drizzle Kit
- [x] Tests for the API
- [x] Courses table and enrolment relation
- [x] User management

## 11. Submission checklist

- [ ] React app runs
- [ ] Worker API runs
- [ ] D1 `students` table created
- [ ] Drizzle ORM used for all database operations
- [ ] Add, list and delete work
- [ ] Screenshots and source code submitted