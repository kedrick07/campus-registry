import { sql } from "drizzle-orm";
import { sqliteTable, integer, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";

// After changing this file run "npm run db:generate", then "npm run db:migrate:local"

export const students = sqliteTable("students", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull(),
  // Replaced by enrolments. Kept so the original text is never lost
  course: text("course")
}, (table) => [
  uniqueIndex("students_email_unique").on(table.email)
]);

export const courses = sqliteTable("courses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull(),
  name: text("name").notNull()
}, (table) => [
  uniqueIndex("courses_code_unique").on(table.code)
]);

// Which student takes which course; rows are removed with their student or course
export const enrolments = sqliteTable("enrolments", {
  studentId: integer("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
  courseId: integer("course_id").notNull().references(() => courses.id, { onDelete: "cascade" })
}, (table) => [
  uniqueIndex("enrolments_student_course_unique").on(table.studentId, table.courseId),
  index("enrolments_course_idx").on(table.courseId)
]);

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull(),
  email: text("email"),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("user"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`)
}, (table) => [
  uniqueIndex("users_username_unique").on(table.username),
  uniqueIndex("users_email_unique").on(table.email)
]);

export const registrationLimits = sqliteTable("registration_limits", {
  id: integer("id").primaryKey(),
  windowStart: integer("window_start").notNull(),
  attempts: integer("attempts").notNull()
});
