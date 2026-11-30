// Load connection settings from local environment files when present.
import { config } from "dotenv";
// Create a Drizzle client using the node-postgres driver.
import { drizzle } from "drizzle-orm/node-postgres";
// Provide the PostgreSQL connection pool used by the driver.
import { Pool } from "pg";

// Prefer .env.local while also supporting the standard .env file.
config({ path: [".env.local", ".env"], quiet: true });

// Read the pooled URL used by normal application queries.
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required to connect to Neon.");
}

// Reuse database connections instead of opening one for every query.
export const pool = new Pool({ connectionString });

// Report errors emitted by idle or background pool connections.
pool.on("error", (error) => {
  console.error("Postgres pool error:", error.message);
});

// Export the ORM client shared by the rest of the application.
export const db = drizzle(pool);
