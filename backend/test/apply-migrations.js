import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

// Skips migrations that are already applied, so running it again is safe
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
