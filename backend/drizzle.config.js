import { defineConfig } from "drizzle-kit";

// Only used to generate SQL files from schema.js; Wrangler applies them to D1
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/schema.js",
  out: "./migrations"
});
