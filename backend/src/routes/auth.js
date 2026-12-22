import { eq } from "drizzle-orm";
import { errorResponse, methodNotAllowed } from "../lib/http.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { createToken, verifyToken } from "../lib/token.js";
import { readCredentials } from "../lib/validate.js";
import { users } from "../schema.js";

const FAILURE_DELAY_MS = 500;
let dummyHash; // used when the username doesn't exist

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

  const user = await db.select().from(users).where(eq(users.username, credentials.username)).get();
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
