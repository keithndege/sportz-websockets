// Import the Express framework to create and configure the web server.
import express from "express";
// Import the router that handles match-related API requests.
import { matchRouter } from "./routes/matches.js";
// Create an Express application instance for defining middleware and routes.
const app = express();
// Define the network port on which the server will accept requests.
const port = 8000;

// Enable built-in JSON body parsing for incoming HTTP requests.
app.use(express.json());

// Register a GET route that responds to requests for the root URL.
app.get("/", (req, res) => {
  // Send a plain text greeting in the HTTP response for the root route.
  res.send("Hello from the Sportz server!");
});

// Mount all match routes under the /matches URL prefix.
app.use('/matches', matchRouter);

// Start listening for incoming connections on the configured port.
app.listen(port, () => {
  // Log the local server address once the server has started successfully.
  console.log(`Server listening at http://localhost:${port}`);
});