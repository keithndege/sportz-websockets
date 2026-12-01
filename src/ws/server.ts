// Import Node's HTTP server type so WebSocketServer is attached to the Express server.
import type { Server as HttpServer } from "node:http";
// Import WebSocket classes and the server implementation from the ws package.
import { WebSocket, WebSocketServer } from "ws";

// Send one JSON message only if the target client is currently open.
function sendJson(socket: WebSocket, payload: unknown): void {
  // Avoid sending to sockets that are closing or closed.
  if (socket.readyState !== WebSocket.OPEN) return;

  // Serialize the payload and send it over the WebSocket connection.
  socket.send(JSON.stringify(payload));
}

// Broadcast one JSON payload to every currently open client.
function broadcast(wss: WebSocketServer, payload: unknown): void {
  // Iterate through the server's set of connected clients.
  for (const client of wss.clients) {
    // Skip a client that is not ready for new messages.
    if (client.readyState !== WebSocket.OPEN) continue;

    // Serialize and send the payload to this open client.
    client.send(JSON.stringify(payload));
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

  // Handle each newly accepted WebSocket connection.
  wss.on("connection", (socket) => {
    // Confirm the connection with a welcome message.
    sendJson(socket, { type: "welcome" });

    // Log unexpected socket errors to the server console.
    socket.on("error", console.error);
  });

  // Broadcast an inserted match to all currently connected clients.
  function broadcastMatchCreated(match: unknown): void {
    // Use the shared broadcaster and identify the event by type.
    broadcast(wss, { type: "match_created", data: match });
  }

  // Return only the API needed by route handlers and stop the server on close if needed.
  return { broadcastMatchCreated };
}
