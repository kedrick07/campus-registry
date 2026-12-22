import { and, asc, eq, sql } from "drizzle-orm";
import { errorResponse, isUniqueViolation, methodNotAllowed, parseId, readJson } from "../lib/http.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { users } from "../schema.js";

const publicFields = {
  id: users.id,
  username: users.username,
  role: users.role,
  created_at: users.createdAt
};

function validPassword(password) {
  return typeof password === "string" && password.length >= 10 && password.length <= 72;
}

export async function handleUsers(request, db, url, current) {
  if (request.method === "GET") {
    return Response.json(await db.select(publicFields).from(users).orderBy(asc(users.id)));
  }
  if (request.method !== "POST" && request.method !== "DELETE") return methodNotAllowed();
  if (current.role !== "admin") return errorResponse("Admin access required", 403);

  if (request.method === "POST") {
    const { body, error } = await readJson(request);
    if (error) return errorResponse(error, 400);
    const rawUsername = typeof body?.username === "string" ? body.username.trim() : "";
    if (!/^[A-Za-z0-9_]{3,32}$/.test(rawUsername)) {
      return errorResponse("Username must be 3-32 letters, numbers or underscores", 400);
    }
    const username = rawUsername.toLowerCase();
    if (!validPassword(body.password)) return errorResponse("Password must be 10-72 characters", 400);
    const role = body.role === undefined ? "user" : body.role;
    if (!["admin", "user"].includes(role)) return errorResponse("Role must be admin or user", 400);

    try {
      const user = await db.insert(users).values({ username, role, passwordHash: await hashPassword(body.password) })
        .returning(publicFields).get();
      return Response.json(user, { status: 201 });
    } catch (error) {
      if (isUniqueViolation(error, "users.username")) return errorResponse("Username already exists", 409);
      throw error;
    }
  }

  const id = parseId(url.searchParams.get("id"));
  if (id === null) return errorResponse("A positive integer id is required", 400);
  if (id === current.id) return errorResponse("You cannot delete your own account", 400);

  // The count and deletion are one statement, even if two admins delete concurrently.
  const deleted = await db.delete(users).where(and(
    eq(users.id, id),
    sql`(${users.role} != 'admin' OR (SELECT count(*) FROM users WHERE role = 'admin') > 1)`,
    sql`EXISTS (SELECT 1 FROM users AS actor WHERE actor.id = ${current.id} AND actor.role = 'admin')`
  )).returning({ id: users.id }).get();
  if (deleted) return Response.json({ message: "User deleted" });
  const target = await db.select({ id: users.id }).from(users).where(eq(users.id, id)).get();
  return target ? errorResponse("Cannot delete the last admin", 409) : errorResponse("User not found", 404);
}

export async function handleUserPassword(request, db, current, rawId) {
  if (request.method !== "PUT") return methodNotAllowed();
  const id = parseId(rawId);
  if (id === null) return errorResponse("A positive integer id is required", 400);
  if (id !== current.id && current.role !== "admin") return errorResponse("Admin access required", 403);

  const { body, error } = await readJson(request);
  if (error) return errorResponse(error, 400);
  if (!validPassword(body?.password)) return errorResponse("Password must be 10-72 characters", 400);
  const target = await db.select().from(users).where(eq(users.id, id)).get();
  if (!target) return errorResponse("User not found", 404);
  if (id === current.id) {
    if (typeof body.currentPassword !== "string" || body.currentPassword.length > 200 ||
        !(await verifyPassword(body.currentPassword, target.passwordHash))) {
      return errorResponse("Current password is incorrect", 400);
    }
  }
  const updated = await db.update(users).set({ passwordHash: await hashPassword(body.password) })
    .where(and(eq(users.id, id), eq(users.passwordHash, target.passwordHash)))
    .returning({ id: users.id }).get();
  if (!updated) return errorResponse("User or password changed; try again", 409);
  return Response.json({ message: "Password updated" });
}
