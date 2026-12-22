import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  // Read the real migration files so tests use the same schema as D1
  const migrations = await readD1Migrations(path.join(import.meta.dirname, "migrations"));

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          // Test-only values; these override anything in .dev.vars
          bindings: {
            TEST_MIGRATIONS: migrations,
            JWT_SECRET: "test-only-secret-not-used-anywhere-else-0123456789"
          },
          // A second empty database, used to test upgrading old data
          d1Databases: { MIGRATION_DB: "migration-test-db" }
        }
      })
    ],
    test: {
      setupFiles: ["./test/apply-migrations.js"]
    }
  };
});
