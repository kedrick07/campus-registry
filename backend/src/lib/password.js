// Password hashing with Web Crypto only, so it runs in the Worker and in Node

// Cloudflare Workers rejects PBKDF2 above 100,000 iterations, so this is the
// highest value that works there. (OWASP suggests 600,000 for SHA-256, so use
// long passwords.) The count is stored in each hash, so it can change later.
const ITERATIONS = 100_000;

const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

// Stored as pbkdf2:iterations:salt:hash (no "$", which shells would expand)
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS);
  return `pbkdf2:${ITERATIONS}:${toBase64(salt)}:${toBase64(hash)}`;
}

// Looks at every byte, so the time taken doesn't reveal where the first difference is
function constantTimeEqual(a, b) {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

export async function verifyPassword(password, stored) {
  const [, iterations, salt, hash] = stored.split(":");
  const actual = await derive(password, fromBase64(salt), Number(iterations));
  return constantTimeEqual(actual, fromBase64(hash));
}
