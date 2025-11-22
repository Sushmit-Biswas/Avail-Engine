/**
 * Express Server - Entry Point
 *
 * Main server file that initializes all services and starts the API
 */

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const UsernameService = require("./services/usernameService");
const {
  router: usernameRoutes,
  initService,
} = require("./routes/usernameRoutes");
const { globalLimiter, rateLimitInfo } = require("./middleware/rateLimiter");

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Apply global rate limiting (except for health check)
app.use(globalLimiter);

// Add rate limit info to all responses
app.use(rateLimitInfo);

// Request logging middleware
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.url}`);
  next();
});

// Initialize Username Service
console.log("Initializing Username Availability Checker...\n");
const usernameService = new UsernameService();
initService(usernameService);

// Routes
app.use("/api/username", usernameRoutes);
app.use("/api", usernameRoutes); // For stats, metrics, health

// Root endpoint
app.get("/", (req, res) => {
  res.json({
    message: "Username Availability Checker API",
    version: "1.0.0",
    description:
      "Scalable username checker using Cuckoo Filter (with deletions), Trie, and multi-layer caches (LRU + Redis)",
    documentation: {
      endpoints: {
        "GET /api/username/check/:username": "Check if username is available",
        "POST /api/username/register": "Register a new username",
        "PUT /api/username/:username": "Update/rename an existing username",
        "DELETE /api/username/:username": "Delete a username (soft delete)",
        "GET /api/username/suggest/:prefix": "Get username suggestions",
        "GET /api/stats": "Get system statistics",
        "GET /api/metrics": "Get performance metrics",
        "GET /api/health": "Health check",
        "GET /api/username/rules": "Get username validation rules",
      },
      examples: {
        checkUsername: "/api/username/check/john_doe",
        getSuggestions: "/api/username/suggest/john",
        getStats: "/api/stats",
      },
    },
    author: "Sushmit",
    timestamp: new Date().toISOString(),
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: "Endpoint not found",
    requestedUrl: req.url,
    availableEndpoints: [
      "GET /",
      "GET /api/username/check/:username",
      "POST /api/username/register",
      "PUT /api/username/:username",
      "DELETE /api/username/:username",
      "GET /api/username/suggest/:prefix",
      "GET /api/stats",
      "GET /api/metrics",
      "GET /api/health",
      "GET /api/username/rules",
    ],
    timestamp: new Date().toISOString(),
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error("Error:", err);
  res.status(500).json({
    error: "Internal server error",
    message: err.message,
    timestamp: new Date().toISOString(),
  });
});

// Start server
app.listen(PORT, () => {
  console.log("\n" + "=".repeat(60));
  console.log("Server started successfully!");
  console.log("=".repeat(60));
  console.log(`API running on: http://localhost:${PORT}`);
  console.log(`Stats endpoint: http://localhost:${PORT}/api/stats`);
  console.log(`Health check: http://localhost:${PORT}/api/health`);
  console.log("=".repeat(60));
  console.log("\nExample requests:");
  console.log(`   curl http://localhost:${PORT}/api/username/check/john`);
  console.log(`   curl http://localhost:${PORT}/api/username/suggest/alex`);
  console.log(`   curl http://localhost:${PORT}/api/stats`);
  console.log("\nSystem ready to handle requests!\n");

  // Display initial stats
  setTimeout(async () => {
    try {
      const health = await usernameService.healthCheck();
      console.log("Initial System Status:");
      console.log(`   Total Users: ${health.metrics.currentLoad.totalUsers}`);
      console.log(`   LRU Cache: ${health.metrics.currentLoad.lruCacheSize}`);
      console.log(
        `   Redis Cache: ${health.metrics.currentLoad.redisCacheSize}`
      );
      console.log(`   Trie Words: ${health.metrics.currentLoad.trieWords}`);
      console.log("\nReady for production!\n");
    } catch (error) {
      console.error("Error fetching initial stats:", error.message);
    }
  }, 1000);
});

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("\nSIGTERM received. Shutting down gracefully...");
  process.exit(0);
});

process.on("SIGINT", async () => {
  console.log("\n\nSIGINT received. Shutting down gracefully...");
  console.log("Final Statistics:");
  const finalStats = await usernameService.getSystemStats();
  console.log(JSON.stringify(finalStats.overview, null, 2));
  process.exit(0);
});

module.exports = app;
