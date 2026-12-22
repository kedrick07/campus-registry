import { asc, eq } from "drizzle-orm";
import { errorResponse, isUniqueViolation, methodNotAllowed, parseId } from "../lib/http.js";
import { readCourse } from "../lib/validate.js";
import { courses } from "../schema.js";

async function saveCourse(request, db, id) {
  const { course, error } = await readCourse(request);
  if (error) return errorResponse(error, 400);

  try {
    if (id === undefined) {
      const created = await db.insert(courses).values(course).returning().get();
      return Response.json(created, { status: 201 });
    }

    const updated = await db.update(courses).set(course).where(eq(courses.id, id)).returning().get();
    if (!updated) return errorResponse("Course not found", 404);
    return Response.json(updated);
  } catch (error) {
    if (isUniqueViolation(error, "courses.code")) return errorResponse("Course code already exists", 409);
    throw error;
  }
}

// /api/courses
export async function handleCourses(request, db, url) {
  if (request.method === "GET") {
    return Response.json(await db.select().from(courses).orderBy(asc(courses.code)));
  }
  if (request.method === "POST") return saveCourse(request, db);

  if (request.method === "PUT" || request.method === "DELETE") {
    const id = parseId(url.searchParams.get("id"));
    if (id === null) return errorResponse("A positive integer id is required", 400);
    if (request.method === "PUT") return saveCourse(request, db, id);

    // The foreign key removes this course's enrolments too
    const deleted = await db.delete(courses).where(eq(courses.id, id)).returning().get();
    if (!deleted) return errorResponse("Course not found", 404);
    return Response.json({ message: "Course deleted" });
  }

  return methodNotAllowed();
}
