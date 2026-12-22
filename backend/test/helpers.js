import { env, exports } from "cloudflare:workers";
import { beforeEach } from "vitest";
import { createToken } from "../src/lib/token.js";

export const ORIGIN = env.ALLOWED_ORIGIN;

const validToken = await createToken({ id: 999999, username: "tester", role: "admin" }, env.JWT_SECRET);

// Empties the tables before each test so tests don't depend on each other
export function useEmptyDatabase() {
  beforeEach(async () => {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM enrolments"),
      env.DB.prepare("DELETE FROM students"),
      env.DB.prepare("DELETE FROM courses"),
      env.DB.prepare("DELETE FROM users"),
      env.DB.prepare("DELETE FROM registration_limits")
    ]);
    await env.DB.prepare("INSERT INTO users (id, username, password_hash, role) VALUES (999999, 'tester', 'unused', 'admin')").run();
  });
}

// Calls the Worker the same way a browser or curl would.
// Sends a valid token unless token is null or another string.
export async function api(path, { method = "GET", body, headers = {}, token = validToken } = {}) {
  const response = await exports.default.fetch(`http://api.test${path}`, {
    method,
    headers: {
      ...(body !== undefined && { "Content-Type": "application/json" }),
      ...(token !== null && { Authorization: `Bearer ${token}` }),
      ...headers
    },
    body: typeof body === "string" || body === undefined ? body : JSON.stringify(body)
  });
  const data = response.status === 204 ? null : await response.json();
  return { status: response.status, headers: response.headers, data };
}

export async function addStudent(name, email) {
  const { data } = await api("/api/students", { method: "POST", body: { name, email } });
  return data;
}
