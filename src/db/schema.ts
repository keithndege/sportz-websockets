import {
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// Keep match lifecycle values constrained to the states used by the app.
export const matchStatus = pgEnum("match_status", [
  "scheduled",
  "live",
  "finished",
]);

// Store each scheduled or completed sports event and its current score.
export const matches = pgTable("matches", {
  // Use a generated integer as the match's primary key.
  id: serial("id").primaryKey(),
  // Identify the sport and the competing teams.
  sport: text("sport").notNull(),
  homeTeam: text("home_team").notNull(),
  awayTeam: text("away_team").notNull(),
  // New matches begin scheduled until their status changes.
  status: matchStatus("status").notNull().default("scheduled"),
  // Record the planned start and optional actual/expected end timestamps.
  startTime: timestamp("start_time", { withTimezone: true }).notNull(),
  endTime: timestamp("end_time", { withTimezone: true }),
  // Initialize both sides' scores at zero.
  homeScore: integer("home_score").notNull().default(0),
  awayScore: integer("away_score").notNull().default(0),
  // Record when the row was first created.
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Store ordered events and text commentary associated with a match.
export const commentary = pgTable("commentary", {
  // Identify each commentary event.
  id: serial("id").primaryKey(),
  // Require every event to belong to an existing match.
  matchId: integer("match_id")
    .notNull()
    .references(() => matches.id),
  // Describe when in the game and in which sequence the event occurred.
  minute: integer("minute").notNull(),
  sequence: integer("sequence").notNull(),
  period: text("period").notNull(),
  // Categorize the event and optionally identify its actor and team.
  eventType: text("event_type").notNull(),
  actor: text("actor"),
  team: text("team"),
  // Store the human-readable commentary text.
  message: text("message").notNull(),
  // Allow additional event-specific structured attributes.
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  // Attach zero or more searchable labels to the event.
  tags: text("tags").array().notNull().default([]),
  // Record when this commentary row was created.
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
