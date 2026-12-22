import { parseId, readJson } from "./http.js";

// Each reader returns cleaned values, or { error } with a message for a 400

export function validPassword(password) {
  return typeof password === "string" && password.length >= 10 && password.length <= 72;
}

export async function readRegistration(request) {
  const { body, error } = await readJson(request);
  if (error) return { error };

  const rawEmail = typeof body?.email === "string" ? body.email.trim() : "";
  if (rawEmail.length > 254 || !/^[a-z0-9._+-]{1,64}@student\.upm\.edu\.my$/i.test(rawEmail)) {
    return { error: "Enter a valid @student.upm.edu.my email address" };
  }
  if (!validPassword(body?.password)) return { error: "Password must be 10-72 characters" };

  const email = rawEmail.toLowerCase();
  const localPart = email.slice(0, email.lastIndexOf("@"));
  const username = localPart.replace(/[^a-z0-9_]/g, "_").slice(0, 32).padEnd(3, "_");
  return { registration: { email, username, password: body.password } };
}

export async function readStudent(request) {
  const { body, error } = await readJson(request);
  if (error) return { error };

  if (!body || typeof body.name !== "string" || typeof body.email !== "string") {
    return { error: "Name and email are required" };
  }

  const name = body.name.trim();
  const email = body.email.trim().toLowerCase();

  if (!name || !email) return { error: "Name and email are required" };
  if (name.length > 100) return { error: "Name must be 100 characters or fewer" };
  if (email.length > 254) return { error: "Email must be 254 characters or fewer" };
  // Simple shape check: something@something.something, with no spaces
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Email format is invalid" };

  return { student: { name, email } };
}

export async function readCourse(request) {
  const { body, error } = await readJson(request);
  if (error) return { error };

  if (!body || typeof body.code !== "string" || typeof body.name !== "string") {
    return { error: "Code and name are required" };
  }

  // Uppercase, so "se101" and "SE101" count as the same code
  const code = body.code.trim().toUpperCase();
  const name = body.name.trim();

  if (!code || !name) return { error: "Code and name are required" };
  if (code.length > 20) return { error: "Code must be 20 characters or fewer" };
  if (!/^[A-Z0-9_-]+$/.test(code)) return { error: "Code may only use letters, digits, - and _" };
  if (name.length > 100) return { error: "Name must be 100 characters or fewer" };

  return { course: { code, name } };
}

export async function readEnrolment(request) {
  const { body, error } = await readJson(request);
  if (error) return { error };

  if (!Number.isSafeInteger(body?.courseId) || body.courseId < 1) {
    return { error: "courseId must be a positive integer" };
  }
  return { courseId: body.courseId };
}

export async function readCredentials(request) {
  const { body, error } = await readJson(request);
  if (error) return { error };

  if (typeof body?.username !== "string" || typeof body.password !== "string") {
    return { error: "Username and password are required" };
  }

  const username = body.username.trim().toLowerCase();
  const { password } = body;

  if (!username || !password) return { error: "Username and password are required" };
  // Caps the work an anonymous request can cause
  if (username.length > (username.includes("@") ? 254 : 32) || password.length > 200) {
    return { error: "Username or password is too long" };
  }

  return { credentials: { username, password } };
}

// Query string of GET /api/students
export function readListQuery(params) {
  const search = (params.get("search") ?? "").trim();
  const sort = params.get("sort") ?? "id";
  const order = params.get("order") ?? "asc";
  const page = params.has("page") ? parseId(params.get("page")) : 1;
  const pageSize = params.has("pageSize") ? parseId(params.get("pageSize")) : 10;

  if (search.length > 100) return { error: "search must be 100 characters or fewer" };
  if (!["name", "email", "id"].includes(sort)) return { error: "sort must be name, email or id" };
  if (!["asc", "desc"].includes(order)) return { error: "order must be asc or desc" };
  if (pageSize === null || pageSize > 50) return { error: "pageSize must be from 1 to 50" };
  if (page === null || !Number.isSafeInteger(page * pageSize)) {
    return { error: "page must be a positive integer" };
  }

  return { query: { search, sort, order, page, pageSize } };
}
