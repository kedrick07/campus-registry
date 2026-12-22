// Shorthand for a JSON error response
export function errorResponse(message, status) {
  return Response.json({ error: message }, { status });
}

export const methodNotAllowed = () => errorResponse("Method not allowed", 405);

// Turns text like "12" into 12, or null if it isn't a positive integer
export function parseId(text) {
  const id = Number(text);
  if (!text || !/^\d+$/.test(text) || !Number.isSafeInteger(id) || id < 1) return null;
  return id;
}

// Returns { body } (parsed JSON) or { error }
export async function readJson(request) {
  try {
    return { body: await request.json() };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { error: "Invalid JSON" };
  }
}

// CORS preflight: the browser asks what is allowed before the real request
export function preflight() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    }
  });
}

// Adds CORS headers only when the request comes from the allowed origin
export function addCorsHeaders(response, request, env) {
  // Tells caches that the response depends on the Origin header
  response.headers.set("Vary", "Origin");
  if (request.headers.get("Origin") === env.ALLOWED_ORIGIN) {
    response.headers.set("Access-Control-Allow-Origin", env.ALLOWED_ORIGIN);
  }
  return response;
}

// True when a UNIQUE index rejected a write; "target" is e.g. "students.email".
// Drizzle wraps the D1 error, so the SQLite message is on error.cause.
export function isUniqueViolation(error, target) {
  const message = error.cause?.message ?? error.message;
  return message.includes(`UNIQUE constraint failed: ${target}`);
}
