// Import Arcjet and the request protection rules used by this application.
import arcjet, { detectBot, shield, slidingWindow } from "@arcjet/node";
// Import Express middleware types so the security handler is type-safe.
import type { NextFunction, Request, Response } from "express";

// Read the Arcjet actor key from the process environment.
const arcjetKey = process.env.ARCJET_KEY;
// Allow dry-run mode for testing; enforce rules by default.
const arcjetMode = process.env.ARCJET_MODE === "DRY_RUN" ? "DRY_RUN" : "LIVE";

// Fail explicitly if the application has not been configured with an actor key.
if (!arcjetKey) {
  throw new Error(
    "ARCJET_KEY environment variable is not set. Please set it to your Arcjet API key.",
  );
}

// Create the shared Arcjet client and rules for HTTP requests.
export const httpArcjet = arcjet({
    key: arcjetKey,
    rules: [
        shield({ mode: arcjetMode }),
        detectBot({
            mode: arcjetMode,
            allow: ["CATEGORY:SEARCH_ENGINE", "CATEGORY:PREVIEW"],
        }),
        slidingWindow({ mode: arcjetMode, interval: "10s", max: 50 }),
    ]
});

// Create separate rules with a tighter rate limit for WebSocket connections.
export const wsArcjet = arcjet({
    key: arcjetKey,
    rules: [
        shield({ mode: arcjetMode }),
        detectBot({
            mode: arcjetMode,
            allow: ["CATEGORY:SEARCH_ENGINE", "CATEGORY:PREVIEW"],
        }),
        slidingWindow({ mode: arcjetMode, interval: "2s", max: 5 }),
    ]
});

// Return Express middleware that applies the shared HTTP Arcjet rules.
export function securityMiddleware() {
    return async (
        req: Request,
        res: Response,
        next: NextFunction,
    ): Promise<void> => {
        try {
            // Evaluate this request against the configured Arcjet rules.
            const decision = await httpArcjet.protect(req);
            // Fail closed when Arcjet could not produce a security verdict.
            if (decision.isErrored()) {
                console.error("Arcjet returned an error for an HTTP request.");
                res.status(503).json({ error: "Security check unavailable" });
                return;
            }

            if (decision.isDenied()) {
                // Use HTTP 429 for rate limits and 403 for other denials.
                if (decision.reason.isRateLimit()) {
                    res.status(429).json({ error: "Too Many Requests" });
                    return;
                }

                res.status(403).json({ error: "Forbidden" });
                return;
            }
        } catch (error) {
            // Log Arcjet failures and return an explicit server error.
            console.error("Arcjet middleware error:", error);
            res.status(500).json({ error: "Service Unavailable" });
            return;
        }
        // Continue to the next middleware or route when Arcjet allows the request.
        next();
    }
}