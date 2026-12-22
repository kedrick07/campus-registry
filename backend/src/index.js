// Entry point: routing, CORS and last-resort error handling
import { drizzle } from "drizzle-orm/d1";
import { addCorsHeaders, errorResponse, preflight } from "./lib/http.js";
import { handleLogin, isAuthenticated } from "./routes/auth.js";
import { handleCourses } from "./routes/courses.js";
import { handleEnrolments } from "./routes/enrolments.js";
import { handleStudents } from "./routes/students.js";

// Returns the handler for a path, or null for unknown paths
function findRoute(pathname) {
  if (pathname === "/api/students") return handleStudents;
  if (pathname === "/api/courses") return handleCourses;

  const match = pathname.match(/^\/api\/students\/([^/]+)\/courses$/);
  if (match) return (request, db, url) => handleEnrolments(request, db, url, match[1]);

  return null;
}

async function handleRequest(request, env) {
  const url = new URL(request.url);
  const isLogin = url.pathname === "/api/auth/login";
  const route = findRoute(url.pathname);

  if (!route && !isLogin) return errorResponse("Not found", 404);
  // Preflights carry no token, so they must be answered before the check
  if (request.method === "OPTIONS") return preflight();

  if (isLogin) return handleLogin(request, drizzle(env.DB), env);

  // Every other route needs a token
  if (!(await isAuthenticated(request, env))) {
    const response = errorResponse("Authentication required", 401);
    response.headers.set("WWW-Authenticate", "Bearer");
    return response;
  }

  return route(request, drizzle(env.DB), url);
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
