import { and, eq } from "drizzle-orm";
import { errorResponse, isUniqueViolation, methodNotAllowed, parseId } from "../lib/http.js";
import { readEnrolment } from "../lib/validate.js";
import { courses, enrolments, students } from "../schema.js";
import { studentColumns, withCourses } from "./students.js";

const findStudent = (db, id) => db.select(studentColumns).from(students).where(eq(students.id, id)).get();

async function respondWithStudent(db, student, status = 200) {
  const [result] = await withCourses(db, [student]);
  return Response.json(result, { status });
}

// /api/students/:id/courses
export async function handleEnrolments(request, db, url, idText) {
  if (request.method !== "GET" && request.method !== "POST" && request.method !== "DELETE") return methodNotAllowed();

  const studentId = parseId(idText);
  if (studentId === null) return errorResponse("A positive integer id is required", 400);

  if (request.method === "GET") {
    const student = await findStudent(db, studentId);
    if (!student) return errorResponse("Student not found", 404);
    const [result] = await withCourses(db, [student]);
    return Response.json(result.courses);
  }

  if (request.method === "DELETE") {
    const courseId = parseId(url.searchParams.get("courseId"));
    if (courseId === null) return errorResponse("A positive integer courseId is required", 400);

    const removed = await db
      .delete(enrolments)
      .where(and(eq(enrolments.studentId, studentId), eq(enrolments.courseId, courseId)))
      .returning()
      .get();
    if (!removed) return errorResponse("Enrolment not found", 404);
    return respondWithStudent(db, await findStudent(db, studentId));
  }

  const { courseId, error } = await readEnrolment(request);
  if (error) return errorResponse(error, 400);

  const student = await findStudent(db, studentId);
  if (!student) return errorResponse("Student not found", 404);
  const course = await db.select().from(courses).where(eq(courses.id, courseId)).get();
  if (!course) return errorResponse("Course not found", 404);

  try {
    await db.insert(enrolments).values({ studentId, courseId });
  } catch (error) {
    if (isUniqueViolation(error, "enrolments.student_id, enrolments.course_id")) {
      return errorResponse("Student is already enrolled", 409);
    }
    throw error;
  }
  return respondWithStudent(db, student, 201);
}
