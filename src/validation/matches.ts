// Use Zod to validate request data before it reaches application logic.
import { z } from "zod";

// Provide the canonical match lifecycle values for application code.
export const MATCH_STATUS = {
  SCHEDULED: "scheduled",
  LIVE: "live",
  FINISHED: "finished",
} as const;

// Accept ISO 8601 date-time strings, including UTC and explicit offsets.
const isoDateTimeSchema = z.string().refine(
  (value) => z.iso.datetime({ offset: true }).safeParse(value).success,
  "Must be a valid ISO 8601 date-time string.",
);

// Validate the optional list limit after converting string query values to numbers.
export const listMatchesQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(100).optional(),
});

// Validate the route's required match identifier and convert it to a number.
export const matchIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

// Validate the required match details, timestamps, and optional initial scores.
export const createMatchSchema = z
  .object({
    sport: z.string().min(1),
    homeTeam: z.string().min(1),
    awayTeam: z.string().min(1),
    startTime: isoDateTimeSchema,
    endTime: isoDateTimeSchema,
    homeScore: z.coerce
      .number()
      .int()
      .nonnegative()
      .max(2_147_483_647)
      .optional(),
    awayScore: z.coerce
      .number()
      .int()
      .nonnegative()
      .max(2_147_483_647)
      .optional(),
  })
  // Reject time ranges whose end is not strictly later than their start.
  .superRefine((match, ctx) => {
    const startTime = Date.parse(match.startTime);
    const endTime = Date.parse(match.endTime);

    if (Number.isNaN(startTime) || Number.isNaN(endTime)) {
      return;
    }

    if (endTime <= startTime) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "endTime must be after startTime.",
      });
    }
  });

// Validate a score update, requiring both values to be non-negative integers.
export const updateScoreSchema = z.object({
  homeScore: z.coerce.number().int().nonnegative().max(2_147_483_647),
  awayScore: z.coerce.number().int().nonnegative().max(2_147_483_647),
});
