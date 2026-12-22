# Campus Registry

A student records app based on the SSE3308 Week 11 lab. It uses React and Vite
for the frontend, and a Cloudflare Worker with Drizzle ORM and D1 for the API.

The frontend sends HTTP requests to the Worker. The Worker uses Drizzle to
read and write the `students` table in D1.

## Requirements

- Node.js LTS and npm
- A Cloudflare account is only needed for remote D1 and deployment.

## Local setup

Install the backend dependencies and create the local table:

```bash
cd backend
npm install
npx wrangler d1 execute campus-registry-db --local --command "CREATE TABLE students (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL);"
```

Run the `CREATE TABLE` command only once for a local database. The `--local`
flag keeps the table in Wrangler's local D1 emulator.

In another terminal, install the frontend dependencies from the project root:

```bash
cd frontend
npm install
```

The D1 binding in `backend/wrangler.jsonc` must remain `DB`. For deployment
to your own Cloudflare account, create your own D1 database and replace the
configured `database_id` with its ID.

## Run locally

From the project root, run these commands in separate terminals:

```bash
cd backend
npx wrangler dev --local
```

```bash
cd frontend
npm run dev
```

Open http://localhost:5173. Vite forwards `/api` requests to the Worker at
http://localhost:8787.

## API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/students` | List students |
| POST | `/api/students` | Add a student |
| DELETE | `/api/students?id=1` | Delete student with ID 1 |

Example POST body:

```json
{ "name": "Aina", "email": "aina@example.com" }
```

## Screenshots

Before deleting an example student:

![Student registry before deletion](screenshots/registry-before-delete.png)

After deleting the example student:

![Student registry after deletion](screenshots/registry-after-delete.png)

## Troubleshooting

- **Missing DB binding:** check that the binding is named `DB` in `backend/wrangler.jsonc`.
- **Table not found:** run the local `CREATE TABLE` command above.
- **Frontend cannot reach the API:** check that the Worker is running on port 8787.
- **Module not found:** run `npm install` in both `backend` and `frontend`.

## Known limitations

This is a local-development prototype. Deleting a nonexistent ID returns a
success message. Stronger validation, error handling, authentication, and
production CORS controls are needed before public deployment.
