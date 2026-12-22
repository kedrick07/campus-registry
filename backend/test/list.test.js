import { beforeEach, describe, expect, it } from "vitest";
import { addStudent, api, useEmptyDatabase } from "./helpers.js";

useEmptyDatabase();

beforeEach(async () => {
  await addStudent("charlie", "c@uni.edu");
  await addStudent("Aina", "a@example.com");
  await addStudent("Ben", "b@example.com");
});

async function names(query) {
  const { data } = await api(`/api/students?${query}`);
  return data.data.map((student) => student.name);
}

describe("search", () => {
  it("matches name or email, ignoring case", async () => {
    expect(await names("search=AIN")).toEqual(["Aina"]);
    expect(await names("search=UNI.EDU")).toEqual(["charlie"]);
  });

  it("treats % and _ as ordinary characters", async () => {
    expect(await names("search=%25")).toEqual([]);
    expect(await names("search=_")).toEqual([]);
  });

  it("accepts a long term", async () => {
    expect((await api(`/api/students?search=${"a".repeat(100)}`)).status).toBe(200);
  });
});

describe("sorting and pagination", () => {
  it("sorts by name without regard to case", async () => {
    expect(await names("sort=name")).toEqual(["Aina", "Ben", "charlie"]);
    expect(await names("sort=name&order=desc")).toEqual(["charlie", "Ben", "Aina"]);
  });

  it("sorts by email and id", async () => {
    expect(await names("sort=email")).toEqual(["Aina", "Ben", "charlie"]);
    expect(await names("sort=id&order=desc")).toEqual(["Ben", "Aina", "charlie"]);
  });

  it("returns the requested page and totals", async () => {
    const { data } = await api("/api/students?page=2&pageSize=2&sort=name");
    expect(data).toMatchObject({ page: 2, pageSize: 2, total: 3, totalPages: 2 });
    expect(data.data.map((student) => student.name)).toEqual(["charlie"]);
  });

  it("counts only matching rows", async () => {
    const { data } = await api("/api/students?search=example&pageSize=1");
    expect(data).toMatchObject({ total: 2, totalPages: 2 });
  });

  it("returns an empty page past the end", async () => {
    expect(await names("page=9")).toEqual([]);
  });

  it.each([
    "sort=course",
    "order=up",
    "page=0",
    "page=abc",
    "page=9007199254740991",
    "pageSize=0",
    "pageSize=51",
    `search=${"a".repeat(101)}`
  ])("rejects %s with 400", async (query) => {
    expect((await api(`/api/students?${query}`)).status).toBe(400);
  });
});
