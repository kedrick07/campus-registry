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

React frontend -> HTTP/JSON (GET, POST, DELETE) -> Cloudflare Worker -> Drizzle ORM -> D1

React never connects to D1 directly. It sends requests to the Worker, and the Worker uses Drizzle to query D1.

## 2. Naming

| Item | Name |
|---|---|
| Repo / root folder | `campus-registry` |
| Worker (`name` in wrangler.jsonc) | `campus-registry-api` |
| D1 database | `campus-registry-db` |
| D1 binding | `DB` (must stay exactly `DB`) |
| Table | `students` |

## 3. Project structure

```
campus-registry/
├── backend/
│   ├── src/
│   │   ├── index.js      # Worker API
│   │   └── schema.js     # Drizzle schema
│   ├── wrangler.jsonc
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── vite.config.js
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
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "campus-registry-db",
      "database_id": "YOUR_DATABASE_ID"
    }
  ]
}
```

### 5.2 Schema (`backend/src/schema.js`)

```js
import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";

export const students = sqliteTable("students", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull()
});
```

### 5.3 Create the local table

```bash
npx wrangler d1 execute campus-registry-db --local --command "CREATE TABLE students (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL);"
```

The SQL columns must match the Drizzle schema.

### 5.4 Worker API (`backend/src/index.js`)

Uses `drizzle(env.DB)` and handles:
- GET: list all students
- POST: validate `name` and `email`, insert, return 201
- DELETE: validate `?id=` (positive integer), delete by id
- Anything else: 405

### 5.5 Frontend

From the project root:

```bash
npm create vite@latest frontend -- --template react
cd frontend
npm install
```

`frontend/vite.config.js` proxies `/api` to `http://localhost:8787`.

`App.jsx` holds `students`, `name` and `email` state. It loads the list with `fetch("/api/students")` in `useEffect`, adds with POST, and deletes with `DELETE /api/students?id=`.

## 6. Running locally

| Terminal | Command | URL |
|---|---|---|
| 1 (backend) | `cd backend && npx wrangler dev` | http://localhost:8787 |
| 2 (frontend) | `cd frontend && npm run dev` | http://localhost:5173 |

## 7. API reference

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/students` | Retrieve all students |
| POST | `/api/students` | Add a student |
| DELETE | `/api/students?id=1` | Delete student with ID 1 |

POST body:

```json
{ "name": "Aina", "email": "aina@example.com" }
```

## 8. Troubleshooting

- **Missing DB binding:** the binding in `wrangler.jsonc` must be exactly `DB`.
- **Table not found:** run the CREATE TABLE command with `--local`.
- **React can't reach the API:** check Wrangler is on port 8787 and the Vite proxy is set.
- **Module not found:** check file names, import paths, and that `drizzle-orm` is installed in `backend`.

## 9. Known limitations

This is a local-development prototype. DELETE returns a success message even if the ID doesn't exist. Before public deployment, add stronger validation, error handling, authentication and production CORS controls.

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
- [ ] Add a `course` column (SQL table, Drizzle schema, React form)
- [ ] Add a PUT endpoint and an Edit button
- [ ] Write a short explanation of the data flow from button click to D1

### Phase 4: Hardening
- [ ] Return 404 when deleting a non-existent ID
- [ ] Stricter validation (email format, duplicate emails, length limits)
- [ ] Proper error handling and loading/error states in React
- [ ] Separate routes by path instead of method only
- [ ] Restrict CORS for production

### Phase 5: Deployment
- [ ] Create the remote D1 table (run SQL without `--local`)
- [ ] Deploy the Worker with `npx wrangler deploy`
- [ ] Deploy the frontend (e.g. Cloudflare Pages) and point it at the Worker URL
- [ ] Add the live link to the README

### Phase 6: Portfolio extras (optional)
- [ ] Authentication
- [ ] Search, sorting and pagination
- [ ] Migrations with Drizzle Kit
- [ ] Tests for the API
- [ ] Courses table and enrolment relation

## 11. Submission checklist

- [ ] React app runs
- [ ] Worker API runs
- [ ] D1 `students` table created
- [ ] Drizzle ORM used for all database operations
- [ ] Add, list and delete work
- [ ] Screenshots and source code submitted