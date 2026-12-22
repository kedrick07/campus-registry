import { and, asc, count, desc, eq, exists, gt, inArray, or, sql } from "drizzle-orm";
import { errorResponse, isUniqueViolation, methodNotAllowed, parseId } from "../lib/http.js";
import { readListQuery, readStudent } from "../lib/validate.js";
import { courses, enrolments, students } from "../schema.js";

// The old "course" column is deliberately left out
export const studentColumns = { id: students.id, name: students.name, email: students.email };

// Case-insensitive "contains". The term is a bound parameter, and unlike LIKE,
// instr() has no wildcards to escape. SQLite's lower() only folds A-Z.
const contains = (column, term) => gt(sql`instr(lower(${column}), lower(${term}))`, 0);

// True for students with an enrolled course whose code or name contains the term
const hasCourse = (db, term) => exists(
  db
    .select({ id: courses.id })
    .from(enrolments)
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .where(and(
      eq(enrolments.studentId, students.id),
      or(contains(courses.code, term), contains(courses.name, term))
    ))
);

// Adds a "courses" array to each student, using one query for the whole page
export async function withCourses(db, rows) {
  if (rows.length === 0) return [];

  const taken = await db
    .select({ studentId: enrolments.studentId, id: courses.id, code: courses.code, name: courses.name })
    .from(enrolments)
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .where(inArray(enrolments.studentId, rows.map((student) => student.id)))
    .orderBy(asc(courses.code));

  return rows.map((student) => ({
    ...student,
    courses: taken
      .filter((row) => row.studentId === student.id)
      .map(({ id, code, name }) => ({ id, code, name }))
  }));
}

async function listStudents(db, params) {
  const { query, error } = readListQuery(params);
  if (error) return errorResponse(error, 400);
  const { search, sort, order, page, pageSize } = query;

  const where = search
    ? or(contains(students.name, search), contains(students.email, search), hasCourse(db, search))
    : undefined;
  const direction = order === "desc" ? desc : asc;
  const sortBy = sort === "name" ? sql`lower(${students.name})` : students[sort];

  const rows = await db
    .select(studentColumns)
    .from(students)
    .where(where)
    // id breaks ties, so rows never jump between pages
    .orderBy(direction(sortBy), direction(students.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const { total } = await db.select({ total: count() }).from(students).where(where).get();

  const data = await withCourses(db, rows);
  return Response.json({ data, page, pageSize, total, totalPages: Math.ceil(total / pageSize) });
}

async function saveStudent(request, db, id) {
  const { student, error } = await readStudent(request);
  if (error) return errorResponse(error, 400);

  try {
    if (id === undefined) {
      const created = await db.insert(students).values(student).returning(studentColumns).get();
      return Response.json({ ...created, courses: [] }, { status: 201 });
    }

    const updated = await db
      .update(students)
      .set(student)
      .where(eq(students.id, id))
      .returning(studentColumns)
      .get();
    // No row came back, so the id doesn't exist
    if (!updated) return errorResponse("Student not found", 404);
    const [result] = await withCourses(db, [updated]);
    return Response.json(result);
  } catch (error) {
    if (isUniqueViolation(error, "students.email")) return errorResponse("Email already exists", 409);
    throw error;
  }
}

// /api/students
export async function handleStudents(request, db, url) {
  if (request.method === "GET") return listStudents(db, url.searchParams);
  if (request.method === "POST") return saveStudent(request, db);

  if (request.method === "PUT" || request.method === "DELETE") {
    const id = parseId(url.searchParams.get("id"));
    if (id === null) return errorResponse("A positive integer id is required", 400);
    if (request.method === "PUT") return saveStudent(request, db, id);

    const deleted = await db.delete(students).where(eq(students.id, id)).returning(studentColumns).get();
    if (!deleted) return errorResponse("Student not found", 404);
    return Response.json({ message: "Student deleted" });
  }

  return methodNotAllowed();
}
