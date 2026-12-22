// Creates an admin user. There is no public sign-up.
//   npm run create-admin -- <username>          adds it to the LOCAL database
//   npm run create-admin -- <username> --print  only prints the command for production
import { execFileSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../src/lib/password.js";

const backend = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const printOnly = args.includes("--print");
const username = args.find((arg) => !arg.startsWith("--"))?.toLowerCase();

// The strict pattern also makes it safe to put the name inside the SQL text
if (!username || !/^[a-z0-9_.-]{3,32}$/.test(username)) {
  console.error("Usage: npm run create-admin -- <username> [--print]  (3-32 of a-z 0-9 _ . -)");
  process.exit(1);
}

async function askPassword() {
  let muted = false;
  // Stops the typed characters from being shown
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    }
  });
  const readline = createInterface({ input: process.stdin, output, terminal: true });

  async function ask(prompt) {
    muted = false;
    const answer = readline.question(prompt);
    muted = true;
    const value = await answer;
    process.stdout.write("\n");
    return value;
  }

  const password = await ask("Password (at least 12 characters): ");
  const repeat = await ask("Repeat password: ");
  readline.close();
  if (password !== repeat) throw new Error("Passwords do not match");
  if (password.length < 12 || password.length > 200) throw new Error("Password must be 12-200 characters");
  return password;
}

try {
  if (!process.stdin.isTTY) throw new Error("Run this in an interactive terminal");
  const hash = await hashPassword(await askPassword());
  const sql = `INSERT INTO users (username, password_hash, role) VALUES ('${username}', '${hash}', 'admin');`;

  if (printOnly) {
    console.log("\nRun this from backend/ to create the production admin:\n");
    console.log(`npx wrangler d1 execute campus-registry-db --remote --command "${sql}"`);
  } else {
    // No shell is involved, and --local keeps this away from the real database
    execFileSync("npx", ["wrangler", "d1", "execute", "campus-registry-db", "--local", "--command", sql], {
      cwd: backend,
      stdio: "inherit"
    });
    console.log(`Created local admin "${username}".`);
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
