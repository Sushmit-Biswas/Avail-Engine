/**
 * Username Routes - API Endpoints
 *
 * RESTful API for username operations with rate limiting
 */

const express = require("express");
const router = express.Router();
const {
  checkLimiter,
  testLimiter,
  registerLimiter,
  deleteLimiter,
  updateLimiter,
  suggestLimiter,
  statsLimiter,
} = require("../middleware/rateLimiter");

let usernameService = null;

// Initialize service
function initService(service) {
  usernameService = service;
}

/**
 * Check username availability
 * GET /api/username/check/:username
 * Rate limit: 50 requests/minute
 */
router.get("/check/:username", checkLimiter, async (req, res) => {
  try {
    const { username } = req.params;

    if (!username || username.trim().length === 0) {
      return res.status(400).json({
        error: "Username is required",
        timestamp: new Date().toISOString(),
      });
    }

    const result = await usernameService.checkAvailability(username);

    res.json(result);
  } catch (error) {
    console.error("Error checking username:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * Register new username
 * POST /api/username/register
 * Body: { "username": "john_doe" }
 * Rate limit: 10 requests/hour
 */
router.post("/register", registerLimiter, async (req, res) => {
  try {
    const { username } = req.body;

    if (!username || username.trim().length === 0) {
      return res.status(400).json({
        error: "Username is required",
        timestamp: new Date().toISOString(),
      });
    }

    const result = await usernameService.registerUsername(username);

    if (result.success) {
      res.status(201).json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error("Error registering username:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * Delete username
 * DELETE /api/username/:username
 * Rate limit: 10 requests/hour (same as register)
 */
router.delete("/:username", deleteLimiter, async (req, res) => {
  try {
    const { username } = req.params;

    if (!username || username.trim().length === 0) {
      return res.status(400).json({
        error: "Username is required",
        timestamp: new Date().toISOString(),
      });
    }

    const result = await usernameService.deleteUsername(username);

    if (result.success) {
      res.status(200).json(result);
    } else {
      res.status(404).json(result);
    }
  } catch (error) {
    console.error("Error deleting username:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * Update username (rename)
 * PUT /api/username/:username
 * Body: { "newUsername": "new_name" }
 */
router.put("/:username", updateLimiter, async (req, res) => {
  try {
    const { username } = req.params;
    const { newUsername } = req.body || {};

    if (!username || username.trim().length === 0) {
      return res.status(400).json({ error: "Current username is required" });
    }
    if (!newUsername || newUsername.trim().length === 0) {
      return res.status(400).json({ error: "New username is required" });
    }

    const result = await usernameService.updateUsername(username, newUsername);

    if (result.success) {
      res.status(200).json(result);
    } else {
      res.status(result.code || 400).json(result);
    }
  } catch (error) {
    console.error("Error updating username:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * Get username suggestions (autocomplete)
 * GET /api/username/suggest/:prefix
 * Rate limit: 200 requests/minute
 */
router.get("/suggest/:prefix", suggestLimiter, (req, res) => {
  try {
    const { prefix } = req.params;
    const limit = parseInt(req.query.limit) || 10;

    if (!prefix || prefix.trim().length === 0) {
      return res.status(400).json({
        error: "Prefix is required",
        timestamp: new Date().toISOString(),
      });
    }

    const result = usernameService.getSuggestions(prefix, limit);

    res.json(result);
  } catch (error) {
    console.error("Error getting suggestions:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * Get system statistics
 * GET /api/stats
 * Rate limit: 30 requests/minute
 */
router.get("/stats", statsLimiter, async (req, res) => {
  try {
    const stats = await usernameService.getSystemStats();
    res.json(stats);
  } catch (error) {
    console.error("Error getting stats:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * Get performance metrics
 * GET /api/metrics
 * Rate limit: 30 requests/minute
 */
router.get("/metrics", statsLimiter, async (req, res) => {
  try {
    const metrics = await usernameService.getPerformanceMetrics();
    res.json(metrics);
  } catch (error) {
    console.error("Error getting metrics:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * Health check
 * GET /api/health
 */
router.get("/health", (req, res) => {
  try {
    const health = usernameService.healthCheck();
    res.json(health);
  } catch (error) {
    console.error("Error in health check:", error);
    res.status(500).json({
      status: "unhealthy",
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * Get username validation rules
 * GET /api/username/rules
 */
router.get("/rules", (req, res) => {
  try {
    const rules = usernameService._getUsernameRules();
    res.json({
      rules,
      examples: {
        valid: ["john_doe", "alex123", "user_2024"],
        invalid: [
          "ab",
          "verylongusernamethatexceedstwentycharacters",
          "invalid@user",
          "has space",
        ],
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
    });
  }
});

/**
 * Test rate limit endpoint
 * GET /api/username/test-rate-limit
 * Rate limit: 50 requests/minute
 */
router.get("/test-rate-limit", testLimiter, (req, res) => {
  res.json({ message: "Request successful" });
});

module.exports = { router, initService };
