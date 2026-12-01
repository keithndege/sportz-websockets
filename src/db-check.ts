// Use Drizzle's SQL helper to issue a lightweight database check.
import { sql } from "drizzle-orm";
// Reuse the application's configured database client and connection pool.
import { db, pool } from "./db/db.js";

// Query PostgreSQL's version to verify that the configured connection works.
try {
  const result = await db.execute<{ version: string }>(sql`SELECT version()`);
  // Read the version from the first returned row.
  const version = result.rows[0]?.version;
  if (!version) {
    throw new Error("Postgres did not return a version.");
  }

  // Print the server version so the successful check is visible in the terminal.
  console.log("Postgres version:", version);
} finally {
  // Close the pool whether the query succeeds or throws an error.
  await pool.end();
}
