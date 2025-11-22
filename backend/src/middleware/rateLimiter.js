/**
 * Rate Limiting Middleware
 *
 * Implements multiple rate limiting strategies:
 * - Global API rate limiting
 * - Per-endpoint rate limiting
 * - IP-based limiting
 * - User-based limiting (for authenticated users)
 */

const rateLimit = require("express-rate-limit");

/**
 * Global API rate limiter
 * Limits: 10000 requests per minute per IP
 */
const globalLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW) || 60 * 1000, // 1 minute
  max: parseInt(process.env.RATE_LIMIT_MAX) || 10000,
  message: {
    error: "Too many requests from this IP, please try again later",
    retryAfter: "1 minute",
    limit: 10000,
    window: "1 minute",
  },
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
  handler: (req, res) => {
    res.status(429).json({
      error: "Rate limit exceeded",
      message: "Too many requests from this IP, please try again later",
      retryAfter: req.rateLimit.resetTime,
      limit: req.rateLimit.limit,
      current: req.rateLimit.current,
      remaining: 0,
      timestamp: new Date().toISOString(),
    });
  },
  skip: (req) => {
    // Skip rate limiting for health checks
    return req.path === "/api/health";
  },
});

/**
 * Strict rate limiter for check endpoint
 * Limits: 5000 requests per minute per IP
 */
const checkLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: parseInt(process.env.RATE_LIMIT_CHECK_MAX) || 5000,
  message: {
    error: "Too many username checks, please slow down",
    retryAfter: "1 minute",
    limit: parseInt(process.env.RATE_LIMIT_CHECK_MAX) || 5000,
    window: "1 minute",
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: "Username check rate limit exceeded",
      message:
        "You are checking usernames too quickly. Please wait before trying again.",
      retryAfter: req.rateLimit.resetTime,
      limit: req.rateLimit.limit,
      remaining: 0,
      timestamp: new Date().toISOString(),
    });
  },
});

/**
 * Test rate limiter for load testing verification
 * Limits: 50 requests per minute per IP
 */
const testLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 50,
  message: {
    error: "Test rate limit exceeded",
    retryAfter: "1 minute",
    limit: 50,
    window: "1 minute",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Registration rate limiter
 * More forgiving: 10 requests per minute per IP
 * Only counts failed requests (successful ones are skipped)
 */
const registerLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: parseInt(process.env.RATE_LIMIT_REGISTER_MAX) || 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => req.ip,
  message: {
    error: "Too many registration attempts",
    retryAfter: "1 minute",
    limit: parseInt(process.env.RATE_LIMIT_REGISTER_MAX) || 10,
    window: "1 minute",
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: "Registration rate limit exceeded",
      message:
        "Too many username registration attempts. Please try again in a minute.",
      retryAfter: req.rateLimit.resetTime,
      limit: req.rateLimit.limit,
      remaining: 0,
      timestamp: new Date().toISOString(),
    });
  },
});

/**
 * Deletion rate limiter
 * 20 requests per minute per IP, skip successful deletions
 */
const deleteLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => req.ip,
  message: {
    error: "Too many deletion attempts",
    retryAfter: "1 minute",
    limit: 20,
    window: "1 minute",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Lenient rate limiter for suggestions/autocomplete
 * Limits: 5000 requests per minute per IP
 */
const suggestLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: parseInt(process.env.RATE_LIMIT_SUGGEST_MAX) || 5000,
  message: {
    error: "Too many suggestion requests",
    retryAfter: "1 minute",
    limit: parseInt(process.env.RATE_LIMIT_SUGGEST_MAX) || 5000,
    window: "1 minute",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Stats endpoint limiter
 * Limits: 120 requests per minute per IP (for auto-refresh every 2 seconds)
 */
const statsLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Update rate limiter
 * 20 requests per minute per IP, skip successful updates
 */
const updateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => req.ip,
  message: {
    error: "Too many update attempts",
    retryAfter: "1 minute",
    limit: 20,
    window: "1 minute",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Custom rate limiter creator
 * Allows creating custom rate limiters on the fly
 */
function createRateLimiter(options = {}) {
  return rateLimit({
    windowMs: options.windowMs || 60 * 1000,
    max: options.max || 100,
    message: options.message || "Too many requests",
    standardHeaders: true,
    legacyHeaders: false,
    ...options,
  });
}

/**
 * Rate limit info middleware
 * Adds rate limit information to response headers
 */
function rateLimitInfo(req, res, next) {
  res.locals.rateLimitInfo = {
    limit: req.rateLimit?.limit || "N/A",
    remaining: req.rateLimit?.remaining || "N/A",
    reset: req.rateLimit?.resetTime || "N/A",
  };
  next();
}

module.exports = {
  globalLimiter,
  checkLimiter,
  testLimiter,
  registerLimiter,
  deleteLimiter,
  updateLimiter,
  suggestLimiter,
  statsLimiter,
  createRateLimiter,
  rateLimitInfo,
};
