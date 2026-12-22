import { describe, expect, it } from "vitest";
import { ORIGIN, addStudent, api, useEmptyDatabase } from "./helpers.js";

useEmptyDatabase();

describe("GET /api/students", () => {
  it("lists students", async () => {
    await addStudent("Aina", "aina@example.com");
    const { status, data } = await api("/api/students");
    expect(status).toBe(200);
    expect(data).toMatchObject({ page: 1, pageSize: 10, total: 1, totalPages: 1 });
    expect(data.data.map((student) => student.email)).toEqual(["aina@example.com"]);
  });
});

describe("POST /api/students", () => {
  it("creates a student with trimmed, lowercased values", async () => {
    const { status, data } = await api("/api/students", {
      method: "POST",
      body: { name: "  Aina ", email: " Aina@Example.COM " }
    });
    expect(status).toBe(201);
    expect(data).toMatchObject({ name: "Aina", email: "aina@example.com" });
  });

  it.each([
    ["broken JSON", "{"],
    ["no email", { name: "Aina" }],
    ["blank name", { name: "  ", email: "a@example.com" }],
    ["long name", { name: "a".repeat(101), email: "a@example.com" }],
    ["bad email", { name: "Aina", email: "not-an-email" }]
  ])("rejects %s with 400", async (_label, body) => {
    expect((await api("/api/students", { method: "POST", body })).status).toBe(400);
  });

  it("rejects a duplicate email with 409", async () => {
    await addStudent("Aina", "aina@example.com");
    const { status, data } = await api("/api/students", {
      method: "POST",
      body: { name: "Other", email: "AINA@example.com" }
    });
    expect(status).toBe(409);
    expect(data.error).toBe("Email already exists");
  });
});

describe("PUT /api/students", () => {
  const body = { name: "New", email: "new@example.com" };

  it("updates a student", async () => {
    const { id } = await addStudent("Aina", "aina@example.com");
    const { status, data } = await api(`/api/students?id=${id}`, { method: "PUT", body });
    expect(status).toBe(200);
    expect(data).toMatchObject({ id, ...body });
  });

  it("allows keeping the student's own email", async () => {
    const { id } = await addStudent("Aina", "aina@example.com");
    const { status } = await api(`/api/students?id=${id}`, {
      method: "PUT",
      body: { name: "Aina B", email: "aina@example.com" }
    });
    expect(status).toBe(200);
  });

  it("returns 404 for a missing student", async () => {
    expect((await api("/api/students?id=999", { method: "PUT", body })).status).toBe(404);
  });

  it("returns 409 for another student's email", async () => {
    await addStudent("Aina", "aina@example.com");
    const { id } = await addStudent("Ben", "ben@example.com");
    const { status } = await api(`/api/students?id=${id}`, {
      method: "PUT",
      body: { name: "Ben", email: "aina@example.com" }
    });
    expect(status).toBe(409);
  });
});

describe("DELETE /api/students", () => {
  it("deletes a student, then returns 404", async () => {
    const { id } = await addStudent("Aina", "aina@example.com");
    expect((await api(`/api/students?id=${id}`, { method: "DELETE" })).status).toBe(200);
    expect((await api(`/api/students?id=${id}`, { method: "DELETE" })).status).toBe(404);
  });

  it.each(["", "?id=abc", "?id=0", "?id=-1", "?id=1.5"])("rejects id '%s' with 400", async (query) => {
    expect((await api(`/api/students${query}`, { method: "DELETE" })).status).toBe(400);
  });
});

describe("routing and CORS", () => {
  it("returns 404 for an unknown path", async () => {
    expect((await api("/api/nope")).status).toBe(404);
  });

  it("returns 405 for an unsupported method", async () => {
    expect((await api("/api/students", { method: "PATCH" })).status).toBe(405);
  });

  it("allows the configured origin", async () => {
    const { status, headers } = await api("/api/students", { method: "OPTIONS", headers: { Origin: ORIGIN } });
    expect(status).toBe(204);
    expect(headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    expect(headers.get("Access-Control-Allow-Headers")).toContain("Authorization");
  });

  it("does not allow another origin", async () => {
    const { headers } = await api("/api/students", {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example" }
    });
    expect(headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});
