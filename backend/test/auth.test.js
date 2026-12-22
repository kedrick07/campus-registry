import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../src/lib/password.js";
import { createToken, TOKEN_SECONDS } from "../src/lib/token.js";
import { ORIGIN, api, useEmptyDatabase } from "./helpers.js";

useEmptyDatabase();

const PASSWORD = "correct horse battery";
const login = (body) => api("/api/auth/login", { method: "POST", body, token: null });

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
