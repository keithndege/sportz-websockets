// Import Express to create and configure the HTTP application.
import express from "express";
// Import Node's HTTP module so Express and WebSockets share one server.
import http from "node:http";

// Import the router that handles match-related API requests.
import { matchRouter } from "./routes/matches.js";
// Import the helper that attaches the WebSocket server to the HTTP server.
import { attachWebSocketServer } from "./ws/server.js";
import { securityMiddleware } from "./arcjet.js";

// Create the Express application instance.
const app = express();

// Read the listening port from the environment or use 5000 for local development.
const PORT = Number(process.env.PORT || 5000);
// Read the listening address or bind to all interfaces locally.
const HOST = process.env.HOST || "0.0.0.0";

// Parse incoming JSON request bodies before route handlers run.
app.use(express.json());

// Create one HTTP server that both Express and WebSocketServer can use.
const server = http.createServer(app);

// Register the root endpoint.
app.get("/", (req, res) => {
  // Return a plain-text greeting from the application.
  return res.send("Hello from the Sportz server!");
});

app.use(securityMiddleware());

// Mount match routes below the /matches URL prefix.
app.use("/matches", matchRouter);

// Attach WebSockets to the shared HTTP server.
const { broadcastMatchCreated } = attachWebSocketServer(server);

// Expose the broadcast function to route handlers through Express app locals.
app.locals.broadcastMatchCreated = broadcastMatchCreated;

// Start only the shared HTTP server, which also serves WebSocket upgrades.
server.listen(PORT, HOST, () => {
  // Build a browser-friendly HTTP URL for logging.
  const baseUrl =
    HOST === "0.0.0.0" ? `http://localhost:${PORT}` : `http://${HOST}:${PORT}`;

  // Report the HTTP server address.
  console.log(`Server is running on ${baseUrl}`);
  // Report the WebSocket endpoint address.
  console.log(`WebSocket Server is running on ws://localhost:${PORT}/ws`);
});