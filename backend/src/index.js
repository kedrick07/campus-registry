// Entry point: routing, CORS and last-resort error handling
import { drizzle } from "drizzle-orm/d1";
import { addCorsHeaders, errorResponse, methodNotAllowed, preflight } from "./lib/http.js";
import { currentUser, handleLogin, handleRegister } from "./routes/auth.js";
import { handleCourses } from "./routes/courses.js";
import { handleEnrolments } from "./routes/enrolments.js";
import { handleStudents } from "./routes/students.js";
import { handleUsers, handleUserPassword } from "./routes/users.js";

// Returns the handler for a path, or null for unknown paths
function findRoute(pathname) {
  if (pathname === "/api/students") return handleStudents;
  if (pathname === "/api/courses") return handleCourses;
  if (pathname === "/api/users") return handleUsers;
  if (pathname === "/api/auth/me") return (request, _db, _url, user) =>
    request.method === "GET" ? Response.json(user) : methodNotAllowed();

  const passwordMatch = pathname.match(/^\/api\/users\/([^/]+)\/password$/);
  if (passwordMatch) return (request, db, url, user) => handleUserPassword(request, db, user, passwordMatch[1]);

  const match = pathname.match(/^\/api\/students\/([^/]+)\/courses$/);
  if (match) return (request, db, url) => handleEnrolments(request, db, url, match[1]);

  return null;
}

async function handleRequest(request, env) {
  const url = new URL(request.url);
  const isLogin = url.pathname === "/api/auth/login";
  const isRegister = url.pathname === "/api/auth/register";
  const route = findRoute(url.pathname);

  if (!route && !isLogin && !isRegister) return errorResponse("Not found", 404);
  // Preflights carry no token, so they must be answered before the check
  if (request.method === "OPTIONS") return preflight();

  const db = drizzle(env.DB);
  if (isLogin) return handleLogin(request, db, env);
  if (isRegister) return handleRegister(request, db, env);

  // Every other route needs a token
  const user = await currentUser(request, db, env);
  if (!user) {
    const response = errorResponse("Authentication required", 401);
    response.headers.set("WWW-Authenticate", "Bearer");
    return response;
  }

  const isRegistry = url.pathname === "/api/students" || url.pathname === "/api/courses" ||
    /^\/api\/students\/[^/]+\/courses$/.test(url.pathname);
  if (isRegistry && user.role !== "admin" && ["POST", "PUT", "DELETE"].includes(request.method)) {
    return errorResponse("Admin access required", 403);
  }
  return route(request, db, url, user);
}

export default {
  async fetch(request, env) {
    let response;
    try {
      response = await handleRequest(request, env);
    } catch (error) {
      // Log the details for the developer, but don't send them to the client
      console.error(error);
      response = errorResponse("Internal server error", 500);
    }
    // Error responses need CORS headers too, or the browser can't read them
    return addCorsHeaders(response, request, env);
  }
};
