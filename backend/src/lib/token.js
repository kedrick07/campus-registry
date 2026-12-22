// A minimal JWT (HMAC-SHA256) built with Web Crypto

const encoder = new TextEncoder();
export const TOKEN_SECONDS = 8 * 60 * 60;

// JWTs use "base64url": no padding, and - _ instead of + /
const encode = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const decode = (text) =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
const encodeJson = (value) => encode(encoder.encode(JSON.stringify(value)));

const HEADER = encodeJson({ alg: "HS256", typ: "JWT" });

function importSecret(secret) {
  // Fail loudly rather than sign with a missing or guessable secret
  if (!secret || secret.length < 32) throw new Error("JWT_SECRET must be set (at least 32 characters)");
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function createToken(user, secret, now = Math.floor(Date.now() / 1000)) {
  const payload = encodeJson({ sub: user.id, username: user.username, role: user.role, iat: now, exp: now + TOKEN_SECONDS });
  const data = `${HEADER}.${payload}`;
  const signature = await crypto.subtle.sign("HMAC", await importSecret(secret), encoder.encode(data));
  return `${data}.${encode(new Uint8Array(signature))}`;
}

// Returns the payload, or null if the token is malformed, forged or expired
export async function verifyToken(token, secret) {
  const key = await importSecret(secret);
  const [header, payload, signature, extra] = token.split(".");
  // Only our own header is accepted, so a token can't choose its algorithm
  if (header !== HEADER || !payload || !signature || extra !== undefined) return null;

  try {
    // verify() compares the signature in constant time
    const valid = await crypto.subtle.verify("HMAC", key, decode(signature), encoder.encode(`${header}.${payload}`));
    if (!valid) return null;
    const data = JSON.parse(new TextDecoder().decode(decode(payload)));
    return Number.isSafeInteger(data.sub) && data.sub > 0 &&
      typeof data.username === "string" && ["admin", "user"].includes(data.role) &&
      typeof data.exp === "number" && data.exp > Date.now() / 1000 ? data : null;
  } catch {
    // Not valid base64
    return null;
  }
}
