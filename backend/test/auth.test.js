import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../src/lib/password.js";
import { createToken, TOKEN_SECONDS } from "../src/lib/token.js";
import { ORIGIN, addStudent, api, useEmptyDatabase } from "./helpers.js";

useEmptyDatabase();

const PASSWORD = "correct horse battery";
const login = (body) => api("/api/auth/login", { method: "POST", body, token: null });
const register = (body, headers = {}) => api("/api/auth/register", { method: "POST", body, headers, token: null });

async function addUser(username) {
  await env.DB.prepare("INSERT INTO users (username, password_hash) VALUES (?, ?)")
    .bind(username, await hashPassword(PASSWORD))
    .run();
}

describe("password hashing", () => {
  it("salts each hash and verifies only the right password", async () => {
    const hash = await hashPassword(PASSWORD);
    expect(hash).toMatch(/^pbkdf2:100000:/);
    expect(await hashPassword(PASSWORD)).not.toBe(hash);
    expect(await verifyPassword(PASSWORD, hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });
});

describe("POST /api/auth/login", () => {
  it("returns a token that opens protected routes", async () => {
    await addUser("admin");
    const { status, data } = await login({ username: " Admin ", password: PASSWORD });
    expect(status).toBe(200);
    expect((await api("/api/students", { token: data.token })).status).toBe(200);
    expect((await api("/api/courses", { token: data.token })).status).toBe(200);
  });

  it("still accepts existing usernames and passwords outside new-user rules", async () => {
    const legacyPassword = "a".repeat(150);
    await env.DB.prepare("INSERT INTO users (username, password_hash, role) VALUES (?, ?, 'admin')")
      .bind("legacy.name", await hashPassword(legacyPassword)).run();
    const { status, data } = await login({ username: "legacy.name", password: legacyPassword });
    expect(status).toBe(200);
    expect((await api("/api/auth/me", { token: data.token })).data.role).toBe("admin");
  });

  it("gives the same answer for a wrong password and an unknown user", async () => {
    await addUser("admin");
    const wrong = await login({ username: "admin", password: "nope" });
    const unknown = await login({ username: "ghost", password: PASSWORD });
    for (const response of [wrong, unknown]) {
      expect(response.status).toBe(401);
      expect(response.data).toEqual({ error: "Invalid username or password" });
    }
  });

  it.each([
    ["broken JSON", "{"],
    ["no password", { username: "admin" }],
    ["long password", { username: "admin", password: "a".repeat(201) }]
  ])("rejects %s with 400", async (_label, body) => {
    expect((await login(body)).status).toBe(400);
  });

  it("answers preflight without a token and rejects GET", async () => {
    const preflight = await api("/api/auth/login", { method: "OPTIONS", token: null, headers: { Origin: ORIGIN } });
    expect(preflight.status).toBe(204);
    expect((await api("/api/auth/login", { token: null })).status).toBe(405);
  });
});

describe("POST /api/auth/register", () => {
  it("normalizes the email, ignores role, returns only a token and permits email login", async () => {
    const response = await register({ email: "  Alice+One@STUDENT.UPM.EDU.MY  ", password: PASSWORD, role: "admin" });
    expect(response.status).toBe(201);
    expect(Object.keys(response.data)).toEqual(["token"]);
    expect(JSON.stringify(response.data)).not.toMatch(/password|pbkdf2/);
    const user = await env.DB.prepare("SELECT email, username, role FROM users WHERE email = ?")
      .bind("alice+one@student.upm.edu.my").first();
    expect(user).toEqual({ email: "alice+one@student.upm.edu.my", username: "alice_one", role: "user" });
    expect((await api("/api/auth/me", { token: response.data.token })).data).toMatchObject({ username: "alice_one", role: "user" });
    const byEmail = await login({ username: "  ALICE+ONE@STUDENT.UPM.EDU.MY ", password: PASSWORD });
    expect(byEmail.status).toBe(200);
    expect((await api("/api/auth/me", { token: byEmail.data.token })).data.role).toBe("user");
    expect((await login({ username: "alice_one", password: PASSWORD })).status).toBe(200);
  });

  it.each([
    "a@evil.com",
    "a@student.upm.edu.my.evil.com",
    "a@x@student.upm.edu.my",
    "@student.upm.edu.my",
    "a b@student.upm.edu.my",
    "teKst@student.upm.edu.my",
    `${"a".repeat(65)}@student.upm.edu.my`
  ])("rejects invalid email %s", async (email) => {
    const response = await register({ email, password: PASSWORD });
    expect(response.status).toBe(400);
    expect(response.data.error).toContain("@student.upm.edu.my");
  });

  it("rejects weak and excessively long passwords", async () => {
    for (const password of ["short", "x".repeat(73)]) {
      const response = await register({ email: "student@student.upm.edu.my", password });
      expect(response.status).toBe(400);
      expect(response.data.error).toBe("Password must be 10-72 characters");
    }
  });

  it("returns the same conflict for duplicate emails and sanitized usernames", async () => {
    expect((await register({ email: "a.b@student.upm.edu.my", password: PASSWORD })).status).toBe(201);
    for (const email of ["A.B@STUDENT.UPM.EDU.MY", "a+b@student.upm.edu.my"]) {
      const response = await register({ email, password: PASSWORD });
      expect(response.status).toBe(409);
      expect(response.data.error).toBe("Account already exists");
    }
  });

  it("permits only the configured browser origin", async () => {
    const allowed = await api("/api/auth/register", { method: "OPTIONS", token: null, headers: { Origin: ORIGIN } });
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    const denied = await register({ email: "a@student.upm.edu.my", password: PASSWORD }, { Origin: "https://evil.example" });
    expect(denied.status).toBe(403);
    expect(denied.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect((await api("/api/auth/register", { token: null })).status).toBe(405);
  });

  it("limits attempts globally and resets after the window", async () => {
    await env.DB.prepare("INSERT INTO registration_limits (id, window_start, attempts) VALUES (1, unixepoch(), 29)").run();
    const responses = await Promise.all([
      register({ email: "bad@evil.com", password: PASSWORD }),
      register({ email: "bad@evil.com", password: PASSWORD })
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([400, 429]);
    await env.DB.prepare("UPDATE registration_limits SET window_start = unixepoch() - 3601 WHERE id = 1").run();
    expect((await register({ email: "new@student.upm.edu.my", password: PASSWORD })).status).toBe(201);
    expect(await env.DB.prepare("SELECT attempts FROM registration_limits WHERE id = 1").first()).toEqual({ attempts: 1 });
  });
});

describe("read-only registered accounts", () => {
  it("can read students, courses and enrolments but cannot change them", async () => {
    const student = await addStudent("Test Student", "student@example.com");
    const course = (await api("/api/courses", { method: "POST", body: { code: "TEST", name: "Test course" } })).data;
    expect((await api(`/api/students/${student.id}/courses`, { method: "POST", body: { courseId: course.id } })).status).toBe(201);
    const { data: { token } } = await register({ email: "reader@student.upm.edu.my", password: PASSWORD });

    expect((await api("/api/students", { token })).status).toBe(200);
    expect((await api("/api/courses", { token })).status).toBe(200);
    const enrolled = await api(`/api/students/${student.id}/courses`, { token });
    expect(enrolled.status).toBe(200);
    expect(enrolled.data).toEqual([course]);
    expect((await api("/api/students/999999/courses", { token })).status).toBe(404);

    for (const [method, path] of [
      ["POST", "/api/students"], ["PUT", `/api/students?id=${student.id}`], ["DELETE", `/api/students?id=${student.id}`],
      ["POST", "/api/courses"], ["PUT", `/api/courses?id=${course.id}`], ["DELETE", `/api/courses?id=${course.id}`],
      ["POST", `/api/students/${student.id}/courses`], ["DELETE", `/api/students/${student.id}/courses?courseId=${course.id}`]
    ]) {
      expect((await api(path, { method, token })).status).toBe(403);
    }
    expect((await api(`/api/students/${student.id}/courses?courseId=${course.id}`, { method: "DELETE" })).status).toBe(200);
    expect((await api(`/api/courses?id=${course.id}`, { method: "DELETE" })).status).toBe(200);
    expect((await api(`/api/students?id=${student.id}`, { method: "DELETE" })).status).toBe(200);
  });
});

describe("protected routes", () => {
  it.each([
    ["GET", "/api/students"],
    ["POST", "/api/students"],
    ["PUT", "/api/students?id=1"],
    ["DELETE", "/api/students?id=1"],
    ["POST", "/api/students/1/courses"],
    ["DELETE", "/api/students/1/courses?courseId=1"],
    ["GET", "/api/courses"],
    ["POST", "/api/courses"],
    ["PUT", "/api/courses?id=1"],
    ["DELETE", "/api/courses?id=1"]
  ])("%s %s returns 401 without a token", async (method, path) => {
    const { status, headers } = await api(path, { method, token: null, headers: { Origin: ORIGIN } });
    expect(status).toBe(401);
    // The browser needs CORS headers to be able to read the 401
    expect(headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
  });

  const user = { id: 1, username: "admin", role: "admin" };

  it.each([
    ["is not a JWT", async () => "nonsense"],
    ["has a changed payload", async () => {
      const [header, , signature] = (await createToken(user, env.JWT_SECRET)).split(".");
      return `${header}.${btoa('{"sub":2,"exp":9999999999}').replaceAll("=", "")}.${signature}`;
    }],
    ["was signed with another secret", () => createToken(user, "x".repeat(40))],
    ["has expired", () => createToken(user, env.JWT_SECRET, Math.floor(Date.now() / 1000) - TOKEN_SECONDS - 1)]
  ])("returns 401 when the token %s", async (_label, makeToken) => {
    expect((await api("/api/students", { token: await makeToken() })).status).toBe(401);
  });
});
