import { eq, or } from "drizzle-orm";
import { errorResponse, isUniqueViolation, methodNotAllowed } from "../lib/http.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { createToken, verifyToken } from "../lib/token.js";
import { readCredentials, readRegistration } from "../lib/validate.js";
import { users } from "../schema.js";

const FAILURE_DELAY_MS = 500;
let dummyHash; // used when the username doesn't exist

async function failedRegistration(message, status) {
  await new Promise((resolve) => setTimeout(resolve, FAILURE_DELAY_MS));
  return errorResponse(message, status);
}

// One atomic global limit across all Worker instances.
async function takeRegistrationAttempt(db) {
  return db.prepare(`
    INSERT INTO registration_limits (id, window_start, attempts)
    VALUES (1, unixepoch(), 1)
    ON CONFLICT(id) DO UPDATE SET
      attempts = CASE WHEN window_start <= unixepoch() - 3600 THEN 1 ELSE attempts + 1 END,
      window_start = CASE WHEN window_start <= unixepoch() - 3600 THEN unixepoch() ELSE window_start END
    WHERE window_start <= unixepoch() - 3600 OR attempts < 30
    RETURNING attempts
  `).first();
}

export async function handleRegister(request, db, env) {
  if (request.method !== "POST") return methodNotAllowed();
  const origin = request.headers.get("Origin");
  if (origin && origin !== env.ALLOWED_ORIGIN) return failedRegistration("Origin not allowed", 403);
  if (!await takeRegistrationAttempt(env.DB)) return failedRegistration("Too many registration attempts; try again later", 429);

  const { registration, error } = await readRegistration(request);
  if (error) return failedRegistration(error, 400);

  try {
    const user = await db.insert(users).values({
      email: registration.email,
      username: registration.username,
      passwordHash: await hashPassword(registration.password),
      role: "user"
    }).returning({ id: users.id, username: users.username, role: users.role }).get();
    return Response.json({ token: await createToken(user, env.JWT_SECRET) }, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error, "users.email") || isUniqueViolation(error, "users.username")) {
      return failedRegistration("Account already exists", 409);
    }
    throw error;
  }
}

// Return the current account, not just the claims in the token
export async function currentUser(request, db, env) {
  const [scheme, token] = (request.headers.get("Authorization") ?? "").split(" ");
  if (scheme !== "Bearer" || !token) return null;
  const claims = await verifyToken(token, env.JWT_SECRET);
  if (!claims) return null;
  const user = await db.select({ id: users.id, username: users.username, role: users.role })
    .from(users).where(eq(users.id, claims.sub)).get();
  return user && user.username === claims.username && user.role === claims.role ? user : null;
}

// POST /api/auth/login
export async function handleLogin(request, db, env) {
  if (request.method !== "POST") return methodNotAllowed();

  const { credentials, error } = await readCredentials(request);
  if (error) return errorResponse(error, 400);

  const user = await db.select().from(users)
    .where(or(eq(users.username, credentials.username), eq(users.email, credentials.username))).get();
  // Hash even for unknown users, so response time doesn't show which usernames exist
  dummyHash ??= await hashPassword("no such user");
  const matches = await verifyPassword(credentials.password, user?.passwordHash ?? dummyHash);

  if (!user || !matches) {
    // Slows down one-at-a-time guessing. It does not stop parallel requests
    await new Promise((resolve) => setTimeout(resolve, FAILURE_DELAY_MS));
    return errorResponse("Invalid username or password", 401);
  }

  return Response.json({ token: await createToken(user, env.JWT_SECRET) });
}
