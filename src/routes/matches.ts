// Import Express's router factory to group match-related endpoints.
import { Router } from "express";
// Import the schemas that validate match-list queries and match creation bodies.
import {
  createMatchSchema,
  listMatchesQuerySchema,
} from "../validation/matches.js";
// Import the Drizzle table used to read and persist matches.
import { matches } from "../db/schema.js";
// Import the shared Drizzle database client.
import { db } from "../db/db.js";
// Import the helper that derives a match's initial status from its timestamps.
import { getMatchStatus } from "../utils/match-status.js";
// Import descending sort order for the newest matches.
import { desc } from "drizzle-orm";

// Create the router that the main application mounts under /matches.
export const matchRouter = Router();

// Cap match-list responses to prevent callers requesting too many rows.
const MAX_LIMIT = 100;

// Register a GET endpoint that returns the newest matches with a bounded limit.
matchRouter.get("/", async (req, res) => {
  // Parse and validate the optional query string limit.
  const parsed = listMatchesQuerySchema.safeParse(req.query);

  // Reject invalid query values and include the Zod validation issues.
  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid query",
      details: parsed.error.issues,
    });
  }

  // Default to 50 rows and enforce the route's maximum result count.
  const limit = Math.min(parsed.data.limit ?? 50, MAX_LIMIT);

  // Query the database and handle any database failures explicitly.
  try {
    // Select matches, newest first, and fetch no more than the chosen limit.
    const data = await db
      .select()
      .from(matches)
      .orderBy(desc(matches.createdAt))
      .limit(limit);

    // Return the selected match rows in the response data property.
    return res.json({ data });
  } catch (error) {
    // Log the underlying database error for server-side diagnosis.
    console.error("Failed to list matches:", error);

    // Avoid exposing internal database details to the client.
    return res.status(500).json({ error: "Failed to list matches." });
  }
});

// Register an endpoint for creating a match from a validated request body.
matchRouter.post("/", async (req, res) => {
  // Parse and validate the incoming body without throwing on invalid input.
  const parsed = createMatchSchema.safeParse(req.body);

  // Reject invalid input with the individual Zod validation issues.
  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid payload",
      details: parsed.error.issues,
    });
  }

  // Calculate the initial status from the validated match time range.
  const status = getMatchStatus(parsed.data.startTime, parsed.data.endTime);

  // Reject timestamps that cannot be converted into a valid match status.
  if (!status) {
    return res.status(400).json({ error: "Invalid match times." });
  }

  // Attempt to persist the validated match and return the inserted row.
  try {
    // Insert the match, converting ISO strings into Date values for PostgreSQL.
    const [createdMatch] = await db
      .insert(matches)
      .values({
        ...parsed.data,
        startTime: new Date(parsed.data.startTime),
        endTime: new Date(parsed.data.endTime),
        homeScore: parsed.data.homeScore ?? 0,
        awayScore: parsed.data.awayScore ?? 0,
        status,
      })
      .returning();

    // Treat an empty RETURNING result as an insertion failure.
    if (!createdMatch) {
      throw new Error("Match insert returned no row.");
    }
    
    // Broadcast best-effort; a WebSocket failure must not turn a saved insert into an HTTP 500.
    try {
      if (res.app.locals.broadcastMatchCreated) {
        res.app.locals.broadcastMatchCreated(createdMatch);
      }
    } catch (error) {
      console.error("Failed to broadcast created match:", error);
    }
    // Return the newly created match with the HTTP 201 Created status.
    return res.status(201).json({ data: createdMatch });
  } catch (error) {
    // Log the underlying database error for server-side diagnosis.
    console.error("Failed to create match:", error);

    // Report the failure without exposing internal database details to clients.
    return res.status(500).json({ error: "Failed to create match." });
  }
});
