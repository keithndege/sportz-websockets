// Load environment variables so Drizzle Kit can access Neon connection URLs.
import { config } from "dotenv";
// Import the typed configuration helper for Drizzle Kit.
import { defineConfig } from "drizzle-kit";

// Read local environment files without replacing variables already in the process.
config({ path: [".env.local", ".env"], quiet: true });

// Use the direct connection for schema migrations rather than the pooled app URL.
const databaseUrl = process.env.DATABASE_URL_UNPOOLED;
if (!databaseUrl) {
  throw new Error("DATABASE_URL_UNPOOLED is required to run Drizzle Kit.");
}

// Tell Drizzle Kit where the schema, generated migrations, and database are.
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: databaseUrl,
  },
});
