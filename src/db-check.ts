import { sql } from "drizzle-orm";
import { db, pool } from "./db/db.js";

try {
  const result = await db.execute<{ version: string }>(sql`SELECT version()`);
  const version = result.rows[0]?.version;
  if (!version) {
    throw new Error("Postgres did not return a version.");
  }

  console.log("Postgres version:", version);
} finally {
  await pool.end();
}
