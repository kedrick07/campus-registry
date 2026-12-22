import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { addStudent, api, useEmptyDatabase } from "./helpers.js";

useEmptyDatabase();

const addCourse = async (code, name) =>
  (await api("/api/courses", { method: "POST", body: { code, name } })).data;
const enrol = (studentId, courseId) =>
  api(`/api/students/${studentId}/courses`, { method: "POST", body: { courseId } });
const countEnrolments = async () =>
  (await env.DB.prepare("SELECT COUNT(*) AS n FROM enrolments").first()).n;

async function enrolledPair() {
  const student = await addStudent("Aina", "aina@example.com");
  const course = await addCourse("SE101", "Software Engineering");
  await enrol(student.id, course.id);
  return { student, course };
}

describe("/api/courses", () => {
  it("creates, lists, updates and deletes", async () => {
    const created = await api("/api/courses", { method: "POST", body: { code: " se101 ", name: " Web " } });
    expect(created.status).toBe(201);
    expect(created.data).toMatchObject({ code: "SE101", name: "Web" });

    expect((await api("/api/courses")).data).toEqual([created.data]);

    const url = `/api/courses?id=${created.data.id}`;
    const updated = await api(url, { method: "PUT", body: { code: "SE102", name: "Web 2" } });
    expect(updated.data).toMatchObject({ code: "SE102", name: "Web 2" });

    expect((await api(url, { method: "DELETE" })).status).toBe(200);
    expect((await api(url, { method: "DELETE" })).status).toBe(404);
    expect((await api(url, { method: "PUT", body: { code: "A", name: "B" } })).status).toBe(404);
  });

  it.each([
    ["broken JSON", "{"],
    ["no name", { code: "A" }],
    ["blank code", { code: " ", name: "A" }],
    ["code with a space", { code: "SE 1", name: "A" }],
    ["long code", { code: "A".repeat(21), name: "A" }],
    ["long name", { code: "A", name: "a".repeat(101) }]
  ])("rejects %s with 400", async (_label, body) => {
    expect((await api("/api/courses", { method: "POST", body })).status).toBe(400);
  });

  it("returns 409 for a duplicate code on create and update", async () => {
    await addCourse("SE101", "One");
    const other = await addCourse("SE102", "Two");
    const body = { code: "se101", name: "Copy" };
    expect((await api("/api/courses", { method: "POST", body })).status).toBe(409);
    expect((await api(`/api/courses?id=${other.id}`, { method: "PUT", body })).status).toBe(409);
  });

  it("rejects bad ids and methods", async () => {
    expect((await api("/api/courses?id=x", { method: "DELETE" })).status).toBe(400);
    expect((await api("/api/courses", { method: "PATCH" })).status).toBe(405);
  });
});

describe("enrolments", () => {
  it("enrols and unenrols, returning the student's courses", async () => {
    const student = await addStudent("Aina", "aina@example.com");
    const course = await addCourse("SE101", "Software Engineering");

    const added = await enrol(student.id, course.id);
    expect(added.status).toBe(201);
    expect(added.data.courses).toEqual([course]);

    const listed = (await api("/api/students")).data.data[0];
    expect(listed.courses).toEqual([course]);
    expect(listed).not.toHaveProperty("course");

    const url = `/api/students/${student.id}/courses?courseId=${course.id}`;
    const removed = await api(url, { method: "DELETE" });
    expect(removed.status).toBe(200);
    expect(removed.data.courses).toEqual([]);
    expect((await api(url, { method: "DELETE" })).status).toBe(404);
  });

  it("returns 409, 404 and 400 for bad requests", async () => {
    const { student, course } = await enrolledPair();
    expect((await enrol(student.id, course.id)).status).toBe(409);
    expect((await enrol(999, course.id)).status).toBe(404);
    expect((await enrol(student.id, 999)).status).toBe(404);
    expect((await enrol(student.id, "1")).status).toBe(400);
    expect((await enrol("abc", course.id)).status).toBe(400);
    expect((await api(`/api/students/${student.id}/courses`, { method: "DELETE" })).status).toBe(400);
    expect((await api(`/api/students/${student.id}/courses`, { method: "PATCH" })).status).toBe(405);
  });

  it("finds students by course code or name", async () => {
    await enrolledPair();
    await addStudent("Ben", "ben@example.com");
    for (const term of ["se10", "SOFTWARE"]) {
      const { data } = await api(`/api/students?search=${term}`);
      expect(data.data.map((student) => student.name)).toEqual(["Aina"]);
      expect(data.total).toBe(1);
    }
  });
});

describe("foreign keys", () => {
  it("are enforced by D1", async () => {
    await expect(
      env.DB.prepare("INSERT INTO enrolments (student_id, course_id) VALUES (999, 999)").run()
    ).rejects.toThrow(/FOREIGN KEY/);
  });

  it.each(["students", "courses"])("deleting from %s removes its enrolments", async (table) => {
    const { student, course } = await enrolledPair();
    const id = table === "students" ? student.id : course.id;
    expect((await api(`/api/${table}?id=${id}`, { method: "DELETE" })).status).toBe(200);
    expect(await countEnrolments()).toBe(0);
  });
});

describe("upgrading old data", () => {
  it("copies course text into courses and enrolments without losing students", async () => {
    const db = env.MIGRATION_DB;
    // Start with a database as schema.sql left it, holding some old records
    await applyD1Migrations(db, env.TEST_MIGRATIONS.slice(0, 1));
    const insert = db.prepare("INSERT INTO students (name, email, course) VALUES (?, ?, ?)");
    await db.batch([
      insert.bind("A", "a@x.com", "Software Engineering"),
      insert.bind("B", "b@x.com", "  Software Engineering "),
      insert.bind("C", "c@x.com", "Networks"),
      insert.bind("D", "d@x.com", ""),
      insert.bind("E", "e@x.com", null)
    ]);

    await applyD1Migrations(db, env.TEST_MIGRATIONS);

    const { results: courses } = await db.prepare("SELECT code, name FROM courses ORDER BY code").all();
    expect(courses).toEqual([
      { code: "MIG-001", name: "Networks" },
      { code: "MIG-002", name: "Software Engineering" }
    ]);
    const { results: taken } = await db.prepare(
      `SELECT s.name AS student, c.name AS course FROM enrolments e
       JOIN students s ON s.id = e.student_id JOIN courses c ON c.id = e.course_id ORDER BY s.name`
    ).all();
    expect(taken).toEqual([
      { student: "A", course: "Software Engineering" },
      { student: "B", course: "Software Engineering" },
      { student: "C", course: "Networks" }
    ]);
    const old = await db.prepare("SELECT COUNT(*) AS n, COUNT(course) AS texts FROM students").first();
    expect(old).toEqual({ n: 5, texts: 4 });
  });
});
