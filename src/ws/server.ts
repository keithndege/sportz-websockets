// Import Node HTTP types for the shared server and WebSocket upgrade request.
import type { IncomingMessage, Server as HttpServer } from "node:http";
// Import WebSocket classes and the server implementation from the ws package.
import { WebSocket, WebSocketServer } from "ws";
// Import Arcjet rules for protecting incoming WebSocket upgrade requests.
import { wsArcjet } from "../arcjet.js";

// Limit the number of open subscribers and the outbound bytes queued per socket.
const MAX_WEB_SOCKET_CLIENTS = 100;
const MAX_BUFFERED_BYTES = 1024 * 1024;
const HEARTBEAT_INTERVAL_MS = 30_000;

// Track liveness and Arcjet approval for each connected socket.
type LiveSocket = WebSocket & { isAlive: boolean; isAuthorized: boolean };

// Send one JSON message only if the target client is currently open.
function sendJson(socket: WebSocket, payload: unknown): void {
  // Avoid sending to sockets that are closing or closed.
  if (socket.readyState !== WebSocket.OPEN) return;

  // Catch serialization or socket send failures without stopping other clients.
  try {
    socket.send(JSON.stringify(payload));
  } catch (error) {
    console.error("WebSocket send failed:", error);
  }
}

// Broadcast one JSON payload to every currently open client.
function broadcast(wss: WebSocketServer, payload: unknown): void {
  // Iterate through the server's set of connected clients.
  for (const client of wss.clients) {
    // Keep sockets pending Arcjet approval out of all application broadcasts.
    const socket = client as LiveSocket;
    if (!socket.isAuthorized) continue;

    // Skip a client that is not ready for new messages.
    if (client.readyState !== WebSocket.OPEN) continue;

    // Terminate a slow client instead of allowing its outbound queue to grow.
    if (client.bufferedAmount > MAX_BUFFERED_BYTES) {
      client.terminate();
      continue;
    }

    // Catch send failures so one broken socket does not abort the broadcast.
    try {
      client.send(JSON.stringify(payload));
    } catch (error) {
      console.error("WebSocket broadcast failed:", error);
      client.terminate();
    }
  }
}

// Attach a WebSocket endpoint and a match-created broadcast function to the HTTP server.
export function attachWebSocketServer(server: HttpServer) {
  // Create a server at /ws with a 1 MiB maximum incoming message size.
  const wss = new WebSocketServer({
    server,
    path: "/ws",
    maxPayload: 1024 * 1024,
  });

  // Handle new connections and enforce a process-level subscriber limit.
  wss.on("connection", async (socket: LiveSocket, req: IncomingMessage) => {
    // Install the error handler before checks or awaits to prevent unhandled errors.
    socket.on("error", (error) => {
      console.error("WebSocket connection error:", error);
    });

    // Initialize heartbeat and authorization state before asynchronous protection.
    socket.isAlive = true;
    socket.isAuthorized = false;
    socket.on("pong", () => {
      socket.isAlive = true;
    });

    // Close excess connections before running security checks.
    if (wss.clients.size > MAX_WEB_SOCKET_CLIENTS) {
      socket.close(1013, "Server is at its WebSocket connection limit");
      return;
    }

    // Evaluate the HTTP upgrade request against WebSocket-specific Arcjet rules.
    try {
      const decision = await wsArcjet.protect(req);
      // Treat Arcjet evaluation errors as server failures, not successful approvals.
      if (decision.isErrored()) {
        console.error("Arcjet returned an error for a WebSocket connection.");
        socket.close(1011, "WebSocket security check failed");
        return;
      }

      if (decision.isDenied()) {
        // Close rate-limited connections with a retryable status code.
        const code = decision.reason.isRateLimit() ? 1013 : 1008;
        const reason = decision.reason.isRateLimit()
          ? "Rate limit exceeded"
          : "Access denied by Arcjet";
        socket.close(code, reason);
        return;
      }
    } catch (error) {
      // Log Arcjet failures and reject the connection instead of bypassing protection.
      console.error("WebSocket Arcjet error:", error);
      socket.close(1011, "Server security error");
      return;
    }

    // Authorize the socket only after Arcjet explicitly allows the request.
    socket.isAuthorized = true;

    // Confirm the connection with a welcome message.
    sendJson(socket, { type: "welcome" });
  });

  // Ping all open clients periodically and terminate those that missed the deadline.
  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      const socket = client as LiveSocket;

      // A socket that missed the previous pong deadline is no longer healthy.
      if (!socket.isAlive) {
        socket.terminate();
        continue;
      }

      // Mark it unresponsive until it answers the next ping.
      socket.isAlive = false;
      socket.ping();
    }
  }, HEARTBEAT_INTERVAL_MS);

  // Do not leave the heartbeat timer running after the WebSocket server closes.
  wss.on("close", () => {
    clearInterval(heartbeat);
  });

  // Broadcast an inserted match to all currently connected clients.
  function broadcastMatchCreated(match: unknown): void {
    // Use the shared broadcaster and identify the event by type.
    broadcast(wss, { type: "match_created", data: match });
  }

  // Expose the match-created broadcaster to HTTP route handlers.
  return { broadcastMatchCreated };
}
