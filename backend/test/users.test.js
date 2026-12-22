import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { createToken } from "../src/lib/token.js";
import { api, useEmptyDatabase } from "./helpers.js";

useEmptyDatabase();

const password = "a-good-password";
const create = (body, token) => api("/api/users", { method: "POST", body, ...(token && { token }) });
const reset = (id, body, token) => api(`/api/users/${id}/password`, { method: "PUT", body, ...(token && { token }) });
const login = (username, pass = password) =>
  api("/api/auth/login", { method: "POST", body: { username, password: pass }, token: null });

async function newUser(username = "person", role) {
  const response = await create({ username, password, ...(role && { role }) });
  expect(response.status).toBe(201);
  return response.data;
}

describe("user management", () => {
  it.each([
    ["GET", "/api/users"], ["POST", "/api/users"], ["DELETE", "/api/users?id=1"],
    ["PUT", "/api/users/1/password"]
  ])("requires a token for %s %s", async (method, path) => {
    expect((await api(path, { method, token: null })).status).toBe(401);
  });

  it("rejects a signed token without a role", async () => {
    const token = await createToken({ id: 999999, username: "tester" }, env.JWT_SECRET);
    expect((await api("/api/users", { token })).status).toBe(401);
  });

  it("returns the verified current account and rejects stale role claims", async () => {
    expect((await api("/api/auth/me")).data).toEqual({ id: 999999, username: "tester", role: "admin" });
    const token = await createToken({ id: 999999, username: "tester", role: "user" }, env.JWT_SECRET);
    expect((await api("/api/auth/me", { token })).status).toBe(401);
    expect((await api("/api/auth/me", { token: null })).status).toBe(401);
    expect((await api("/api/auth/me", { method: "POST" })).status).toBe(405);
  });

  it("promotes existing accounts during migration and defaults new accounts to user", async () => {
    const db = env.MIGRATION_DB;
    await applyD1Migrations(db, env.TEST_MIGRATIONS.slice(0, 4));
    await db.prepare("INSERT INTO users (username, password_hash) VALUES ('old', 'hash')").run();
    await applyD1Migrations(db, env.TEST_MIGRATIONS);
    await db.prepare("INSERT INTO users (username, password_hash) VALUES ('new', 'hash')").run();
    const { results } = await db.prepare("SELECT username, role FROM users ORDER BY id").all();
    expect(results).toEqual([{ username: "old", role: "admin" }, { username: "new", role: "user" }]);
  });

  it("creates a lowercase user, never returns passwords, and permits login", async () => {
    const user = await newUser("  Alice_1  ");
    expect(user).toEqual({ id: expect.any(Number), username: "alice_1", role: "user", created_at: expect.any(String) });
    const list = await api("/api/users");
    expect(list.status).toBe(200);
    expect(list.data).toContainEqual(user);
    expect(JSON.stringify(list.data)).not.toMatch(/password|pbkdf2/);
    expect((await login("ALICE_1")).status).toBe(200);
    expect((await create({ username: "alice_1", password })).status).toBe(409);
  });

  it.each([
    [{ username: "ab", password }], [{ username: "a-b", password }], [{ username: "teKst", password }],
    [{ username: "a".repeat(33), password }], [{ username: "valid", password: "short" }],
    [{ username: "valid", password: "x".repeat(73) }],
    [{ username: "valid", password, role: "owner" }], [{ username: "valid", password, role: null }]
  ])("rejects invalid creation input %#", async (body) => {
    expect((await create(body)).status).toBe(400);
  });

  it("allows user listing but rejects non-admin writes and other users' password changes", async () => {
    const user = await newUser();
    const { data: { token } } = await login("person");
    expect((await api("/api/users", { token })).status).toBe(200);
    expect((await create({ username: "other", password }, token)).status).toBe(403);
    expect((await api(`/api/users?id=${user.id}`, { method: "DELETE", token })).status).toBe(403);
    expect((await reset(999999, { password }, token)).status).toBe(403);
  });

  it("allows admins to reset others and users to change their own with their current password", async () => {
    const user = await newUser();
    const { data: { token } } = await login("person");
    expect((await reset(user.id, { password: "new-password", currentPassword: "wrong" }, token)).status).toBe(400);
    expect((await reset(user.id, { password: "new-password" }, token)).status).toBe(400);
    expect((await reset(user.id, { password: "short", currentPassword: password }, token)).status).toBe(400);
    expect((await reset(user.id, { password: "new-password", currentPassword: password }, token)).status).toBe(200);
    expect((await login("person", "new-password")).status).toBe(200);
    expect((await reset(user.id, { password: "admin-reset-password" })).status).toBe(200);
    expect((await login("person", "admin-reset-password")).status).toBe(200);
    expect((await reset(123456, { password })).status).toBe(404);
  });

  it("also requires the current password for an admin's own password change", async () => {
    const admin = await newUser("admin_two", "admin");
    const { data: { token } } = await login("admin_two");
    expect((await reset(admin.id, { password: "new-password" }, token)).status).toBe(400);
    expect((await reset(admin.id, { password: "new-password", currentPassword: password }, token)).status).toBe(200);
  });

  it("rejects self deletion, deletes others and invalidates their tokens", async () => {
    const user = await newUser();
    const { data: { token } } = await login("person");
    expect((await api("/api/users?id=999999", { method: "DELETE" })).status).toBe(400);
    expect((await api("/api/users?id=no", { method: "DELETE" })).status).toBe(400);
    expect((await api("/api/users?id=123456", { method: "DELETE" })).status).toBe(404);
    expect((await api(`/api/users?id=${user.id}`, { method: "DELETE" })).status).toBe(200);
    expect((await api("/api/students", { token })).status).toBe(401);
  });

  it("cannot delete the last admin even when two admins delete concurrently", async () => {
    const first = await newUser("firstadmin", "admin");
    const second = await newUser("secondadmin", "admin");
    const firstToken = (await login("firstadmin")).data.token;
    const secondToken = (await login("secondadmin")).data.token;
    // Remove the test fixture so only the two accounts under test remain.
    await env.DB.prepare("DELETE FROM users WHERE id = 999999").run();
    const results = await Promise.all([
      api(`/api/users?id=${second.id}`, { method: "DELETE", token: firstToken }),
      api(`/api/users?id=${first.id}`, { method: "DELETE", token: secondToken })
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, expect.any(Number)]);
    expect([401, 409]).toContain(results.find((result) => result.status !== 200).status);
    const count = await env.DB.prepare("SELECT count(*) AS n FROM users WHERE role = 'admin'").first();
    expect(count.n).toBe(1);
  });
});
