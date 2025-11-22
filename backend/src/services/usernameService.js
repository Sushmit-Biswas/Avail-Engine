/**
 * Username Service - Core Business Logic
 *
 * Orchestrates the multi-layer architecture:
 * 1. Cache check (fastest)
 * 2. Cuckoo filter check (probabilistic with deletion support)
 * 3. Database check (authoritative)
 */

const CuckooFilter = require("../data-structures/cuckooFilter");
const Trie = require("../data-structures/trie");
const LRUCache = require("../data-structures/lruCache");
const RedisCache = require("../data-structures/redisCache");
const UserDatabase = require("../database/userDatabase");
const PostgresDatabase = require("../database/postgresDatabase");
const ProfanityService = require("./profanityService");

class UsernameService {
  constructor() {
    // Initialize all data structures
    this.lruCache = new LRUCache(1000); // In-memory fallback cache
    this.redisCache = null; // Will be initialized if Redis is available
    this.useRedis = process.env.ENABLE_REDIS === "true";
    this.cuckooFilter = new CuckooFilter(100000, 4, 8); // Supports deletions unlike Bloom Filter
    this.trie = new Trie();

    // Database selection (PostgreSQL or in-memory)
    const usePostgres = process.env.USE_POSTGRES === "true";
    this.database = usePostgres ? new PostgresDatabase() : new UserDatabase();
    this.databaseType = usePostgres ? "PostgreSQL" : "In-Memory";

    console.log(`Using ${this.databaseType} database`);

    // Profanity detection service
    this.profanityService = null;

    // Performance tracking
    this.stats = {
      totalChecks: 0,
      cacheHits: 0,
      cuckooFilterSaves: 0,
      databaseQueries: 0,
      totalResponseTime: 0,
      redisEnabled: false,
      totalRegistrations: 0,
      totalDeletions: 0,
      totalUpdates: 0,
      profanityChecks: 0,
      profanityBlocks: 0,
    };

    // Initialize cuckoo filter and trie with existing usernames
    this._initializeDataStructures();

    console.log("Username Service initialized");

    // Initialize Redis asynchronously if enabled (non-blocking)
    if (this.useRedis) {
      this._initializeRedis().catch((err) => {
        console.error("Redis initialization failed:", err.message);
      });
    } else {
      // Initialize profanity service immediately when Redis is disabled
      this.profanityService = new ProfanityService(null);
    }
  }

  /**
   * Initialize Redis cache
   */
  async _initializeRedis() {
    try {
      this.redisCache = new RedisCache({
        host: process.env.REDIS_HOST,
        port: process.env.REDIS_PORT,
        password: process.env.REDIS_PASSWORD,
        db: process.env.REDIS_DB,
        ttl: parseInt(process.env.REDIS_TTL) || 3600,
      });

      const connected = await this.redisCache.connect();

      if (connected) {
        console.log("Redis cache enabled");
        this.stats.redisEnabled = true;

        // Initialize profanity service with Redis cache
        this.profanityService = new ProfanityService(this.redisCache);
      } else {
        console.log("Redis unavailable, using in-memory LRU cache");
        this.redisCache = null;
        this.stats.redisEnabled = false;

        // Initialize profanity service without Redis cache
        this.profanityService = new ProfanityService(null);
      }
    } catch (error) {
      console.error("Redis initialization error:", error.message);
      this.redisCache = null;
      this.stats.redisEnabled = false;

      // Initialize profanity service without Redis cache
      this.profanityService = new ProfanityService(null);
    }
  }

  /**
   * Initialize Bloom Filter and Trie with existing data
   */
  async _initializeDataStructures() {
    try {
      // For PostgreSQL, wait for initialization before loading data
      if (
        this.database.initialized === false &&
        this.databaseType === "PostgreSQL"
      ) {
        console.log("Waiting for PostgreSQL initialization...");
        // Wait up to 5 seconds for database initialization
        for (let i = 0; i < 10; i++) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          if (this.database.initialized) break;
        }

        // If still not initialized, fallback to in-memory database
        if (!this.database.initialized) {
          console.warn(
            "PostgreSQL initialization failed or timed out. Falling back to In-Memory database."
          );
          // Close the failed Postgres connection pool
          if (this.database.close) {
            try {
              await this.database.close();
            } catch (err) {
              console.error(
                "Error closing failed Postgres connection:",
                err.message
              );
            }
          }
          this.database = new UserDatabase();
          this.databaseType = "In-Memory (Fallback)";
        }
      }

      const existingUsers =
        this.databaseType === "PostgreSQL"
          ? await this.database.getAllUsernames()
          : this.database.getAllUsernames();

      console.log(
        `Initializing with ${existingUsers.length.toLocaleString()} existing usernames...`
      );

      // Populate Cuckoo Filter
      const addedCount = this.cuckooFilter.addBulk(existingUsers);
      console.log(
        `Cuckoo Filter populated with ${addedCount.toLocaleString()} usernames`
      );

      // Populate Trie (for autocomplete)
      this.trie.insertBulk(
        existingUsers.map((username) => ({
          word: username,
          frequency: Math.floor(Math.random() * 100) + 1, // Simulated popularity
        }))
      );

      console.log("Trie populated");
    } catch (error) {
      console.error("Error initializing data structures:", error.message);
    }
  }

  /**
   * Main method: Check if username is available
   *
   * This demonstrates the layered architecture used by big tech companies
   */
  async checkAvailability(username) {
    const startTime = Date.now();
    this.stats.totalChecks++;

    const usernameLower = username.toLowerCase().trim();
    const checkPath = {
      cache: false,
      bloomFilter: false,
      database: false,
    };

    let available = true;
    let source = "unknown";
    let reason = "";

    // LAYER 0: Profanity check (before any availability check)
    if (this.profanityService) {
      this.stats.profanityChecks++;
      const profanityCheck = await this.profanityService.check(usernameLower);

      if (profanityCheck.isProfane) {
        this.stats.profanityBlocks++;
        const responseTime = Date.now() - startTime;
        this.stats.totalResponseTime += responseTime;

        return {
          available: false,
          username: usernameLower,
          source: "profanity-filter",
          reason: "violates_community_guidelines",
          profanityDetails: {
            method: profanityCheck.method,
            confidence: profanityCheck.confidence,
            explanation: profanityCheck.reason,
          },
          checkPath,
          checkedAt: checkPath,
          checkDuration: `${responseTime}ms`,
          responseTime,
          suggestions: [],
          timestamp: new Date().toISOString(),
        };
      }
    }

    // LAYER 1: Check Cache (fastest - O(1))
    let cacheResult = null;
    if (this.redisCache && this.redisCache.connected) {
      cacheResult = await this.redisCache.get(usernameLower);
    }
    if (cacheResult === null) {
      cacheResult = this.lruCache.get(usernameLower);
    }

    if (cacheResult !== null) {
      this.stats.cacheHits++;
      checkPath.cache = true;
      available = !cacheResult.taken;
      source = "cache";
      console.log(`Cache hit for "${usernameLower}"`);
    }
    // LAYER 2: Check Cuckoo Filter (very fast - O(1))
    else if (!this.cuckooFilter.mightContain(usernameLower)) {
      // Cuckoo filter says definitely NOT taken
      this.stats.cuckooFilterSaves++;
      checkPath.bloomFilter = true;
      available = true;
      source = "cuckoo-filter";

      // Write to cache
      const cacheData = { taken: false, timestamp: Date.now() };
      this.lruCache.put(usernameLower, cacheData);
      if (this.redisCache && this.redisCache.connected) {
        await this.redisCache.set(usernameLower, cacheData);
      }

      console.log(`Cuckoo filter: "${usernameLower}" definitely available`);
    }
    // LAYER 3: Database Query (authoritative)
    else {
      this.stats.databaseQueries++;
      checkPath.bloomFilter = true;
      checkPath.database = true;

      const dbResult = await this.database.checkUsername(usernameLower);
      available = !dbResult.exists;
      source = "database";

      // Write to cache
      const cacheData = { taken: dbResult.exists, timestamp: Date.now() };
      this.lruCache.put(usernameLower, cacheData);
      if (this.redisCache && this.redisCache.connected) {
        await this.redisCache.set(usernameLower, cacheData);
      }

      console.log(
        `Database query for "${usernameLower}": ${
          available ? "available" : "taken"
        }`
      );
    }

    const responseTime = Date.now() - startTime;
    this.stats.totalResponseTime += responseTime;

    // Generate suggestions if username is taken
    let suggestions = [];
    if (!available) {
      const existingUsernames =
        this.databaseType === "PostgreSQL"
          ? await this.database.getAllUsernames()
          : this.database.getAllUsernames();
      suggestions = this.trie.generateAlternatives(
        usernameLower,
        existingUsernames
      );
    }

    return {
      username: usernameLower,
      available,
      source,
      suggestions,
      checkDuration: `${responseTime}ms`,
      checkedAt: checkPath,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Register a new username
   */
  async registerUsername(username) {
    const startTime = Date.now();
    const usernameLower = username.toLowerCase().trim();

    // Validation
    if (!this._validateUsername(usernameLower)) {
      return {
        success: false,
        error: "Invalid username format",
        rules: this._getUsernameRules(),
      };
    }

    // Profanity check
    if (this.profanityService) {
      this.stats.profanityChecks++;
      const profanityCheck = await this.profanityService.check(usernameLower);

      if (profanityCheck.isProfane) {
        this.stats.profanityBlocks++;
        return {
          success: false,
          error: "Username violates community guidelines",
          reason: "policy_violation",
          details: {
            method: profanityCheck.method,
            confidence: profanityCheck.confidence,
            explanation: profanityCheck.reason,
          },
          timestamp: new Date().toISOString(),
        };
      }
    }

    // Use distributed lock to prevent race conditions
    const lockKey = `lock:register:${usernameLower}`;
    const lockAcquired = await this._acquireLock(lockKey, 5000);

    if (!lockAcquired) {
      return {
        success: false,
        error: "Unable to acquire lock. Please try again.",
        timestamp: new Date().toISOString(),
      };
    }

    try {
      // Register in database (handles UNIQUE constraint race conditions)
      const dbResult = await this.database.registerUsername(usernameLower);

      if (dbResult.success) {
        // Update data structures and invalidate caches
        this.cuckooFilter.add(usernameLower);
        this.trie.insert(usernameLower);

        // Invalidate cache so next check will fetch fresh data from database
        this.lruCache.delete(usernameLower);
        if (this.redisCache && this.redisCache.connected) {
          await this.redisCache.delete(usernameLower);
        }

        this.stats.totalRegistrations++;
        console.log(`Registered new username: "${usernameLower}"`);
      }

      return {
        ...dbResult,
        totalTime: `${Date.now() - startTime}ms`,
      };
    } finally {
      // Always release lock
      await this._releaseLock(lockKey);
    }
  }

  /**
   * Delete a username (e.g., account deletion)
   * Handles cache invalidation across all layers
   */
  async deleteUsername(username) {
    const startTime = Date.now();
    const usernameLower = username.toLowerCase().trim();

    // Use distributed lock to prevent race conditions
    const lockKey = `lock:delete:${usernameLower}`;
    const lockAcquired = await this._acquireLock(lockKey, 5000);

    if (!lockAcquired) {
      return {
        success: false,
        error: "Unable to acquire lock. Please try again.",
        timestamp: new Date().toISOString(),
      };
    }

    try {
      // Delete from database
      const dbResult = (await this.database.deleteUsername)
        ? await this.database.deleteUsername(usernameLower)
        : { success: false, error: "Delete not supported by database" };

      if (dbResult.success) {
        // Invalidate all caches (write-through invalidation)
        this.cuckooFilter.delete(usernameLower);
        this.trie.delete(usernameLower);
        this.lruCache.delete(usernameLower);

        if (this.redisCache && this.redisCache.connected) {
          await this.redisCache.delete(usernameLower);
        }

        this.stats.totalDeletions++;
        console.log(`Deleted username: "${usernameLower}"`);
      }

      return {
        ...dbResult,
        totalTime: `${Date.now() - startTime}ms`,
      };
    } finally {
      await this._releaseLock(lockKey);
    }
  }

  /**
   * Update (rename) a username
   */
  async updateUsername(oldUsername, newUsername) {
    const startTime = Date.now();
    const oldLower = oldUsername.toLowerCase().trim();
    const newLower = newUsername.toLowerCase().trim();

    if (
      !this._validateUsername(oldLower) ||
      !this._validateUsername(newLower)
    ) {
      return {
        success: false,
        error: "Invalid username format",
        rules: this._getUsernameRules(),
      };
    }
    if (oldLower === newLower) {
      return { success: false, error: "New username must be different" };
    }

    // Profanity check for new username
    if (this.profanityService) {
      this.stats.profanityChecks++;
      const profanityCheck = await this.profanityService.check(newLower);

      if (profanityCheck.isProfane) {
        this.stats.profanityBlocks++;
        return {
          success: false,
          error: "New username violates community guidelines",
          reason: "policy_violation",
          details: {
            method: profanityCheck.method,
            confidence: profanityCheck.confidence,
            explanation: profanityCheck.reason,
          },
          timestamp: new Date().toISOString(),
        };
      }
    }

    // Acquire two locks in deterministic order to avoid deadlocks
    const keys = [`lock:update:${oldLower}`, `lock:update:${newLower}`].sort();
    const acquired1 = await this._acquireLock(keys[0], 5000);
    if (!acquired1) {
      return {
        success: false,
        error: "Unable to acquire lock. Please try again.",
      };
    }
    const acquired2 = await this._acquireLock(keys[1], 5000);
    if (!acquired2) {
      await this._releaseLock(keys[0]);
      return {
        success: false,
        error: "Unable to acquire lock. Please try again.",
      };
    }

    try {
      const dbResult = (await this.database.updateUsername)
        ? await this.database.updateUsername(oldLower, newLower)
        : { success: false, error: "Update not supported by database" };

      if (dbResult.success) {
        // Update data structures
        this.cuckooFilter.delete(oldLower);
        this.cuckooFilter.add(newLower);
        this.trie.delete(oldLower);
        this.trie.insert(newLower);

        // Invalidate both old and new username caches
        this.lruCache.delete(oldLower);
        this.lruCache.delete(newLower);
        if (this.redisCache && this.redisCache.connected) {
          await this.redisCache.delete(oldLower);
          await this.redisCache.delete(newLower);
        }

        this.stats.totalUpdates++;
        return {
          success: true,
          oldUsername: oldLower,
          newUsername: newLower,
          totalTime: `${Date.now() - startTime}ms`,
        };
      }

      return { ...dbResult, totalTime: `${Date.now() - startTime}ms` };
    } finally {
      await this._releaseLock(keys[1]);
      await this._releaseLock(keys[0]);
    }
  }

  /**
   * Acquire distributed lock using Redis (prevents race conditions)
   * Uses SET NX (set if not exists) with expiration
   */
  async _acquireLock(key, timeoutMs = 5000) {
    if (!this.redisCache || !this.redisCache.connected) {
      // No Redis - fallback to local locking (not safe for multi-instance)
      console.warn("No Redis available - lock is local only");
      return true;
    }

    const lockValue = `${Date.now()}-${Math.random()}`;
    const acquired = await this.redisCache.setNX(
      key,
      lockValue,
      Math.ceil(timeoutMs / 1000)
    );
    return acquired;
  }

  /**
   * Release distributed lock
   */
  async _releaseLock(key) {
    if (this.redisCache && this.redisCache.connected) {
      await this.redisCache.delete(key);
    }
  }

  /**
   * Get username suggestions based on prefix
   */
  getSuggestions(prefix, limit = 10) {
    const suggestions = this.trie.getWordsWithPrefix(prefix, limit);

    return {
      prefix,
      suggestions,
      count: suggestions.length,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Validate username format
   */
  _validateUsername(username) {
    // Rules: 3-20 characters, alphanumeric + underscore, no spaces
    const regex = /^[a-z0-9_]{3,20}$/;
    return regex.test(username);
  }

  /**
   * Get username validation rules
   */
  _getUsernameRules() {
    return {
      minLength: 3,
      maxLength: 20,
      allowedCharacters: "a-z, 0-9, underscore (_)",
      restrictions: "No spaces, no special characters except underscore",
    };
  }

  /**
   * Get comprehensive system statistics
   */
  async getSystemStats() {
    const avgResponseTime =
      this.stats.totalChecks > 0
        ? (this.stats.totalResponseTime / this.stats.totalChecks).toFixed(2)
        : 0;

    const cacheHitRate =
      this.stats.totalChecks > 0
        ? ((this.stats.cacheHits / this.stats.totalChecks) * 100).toFixed(2)
        : 0;

    const cuckooFilterEfficiency =
      this.stats.totalChecks > 0
        ? (
            (this.stats.cuckooFilterSaves / this.stats.totalChecks) *
            100
          ).toFixed(2)
        : 0;

    const databaseQueryRate =
      this.stats.totalChecks > 0
        ? ((this.stats.databaseQueries / this.stats.totalChecks) * 100).toFixed(
            2
          )
        : 0;

    // Get database stats (handle both sync and async)
    let databaseStats;
    try {
      const stats = this.database.getStats();
      databaseStats = stats instanceof Promise ? await stats : stats;
    } catch (error) {
      console.error("Error getting database stats:", error);
      databaseStats = {
        error: "Failed to fetch database stats",
        totalUsers: 0,
        totalQueries: 0,
        avgQueryTime: "0ms",
      };
    }

    return {
      overview: {
        totalChecks: this.stats.totalChecks,
        averageResponseTime: `${avgResponseTime}ms`,
        uptime: process.uptime().toFixed(2) + "s",
      },
      performance: {
        cacheHits: this.stats.cacheHits,
        cacheHitRate: `${cacheHitRate}%`,
        cuckooFilterSaves: this.stats.cuckooFilterSaves,
        cuckooFilterEfficiency: `${cuckooFilterEfficiency}%`,
        databaseQueries: this.stats.databaseQueries,
        databaseQueryRate: `${databaseQueryRate}%`,
        queriesSavedByOptimization:
          this.stats.cacheHits + this.stats.cuckooFilterSaves,
        totalRegistrations: this.stats.totalRegistrations,
        totalDeletions: this.stats.totalDeletions,
        totalUpdates: this.stats.totalUpdates,
      },
      lruCache: this.lruCache.getStats(),
      redisCache:
        this.redisCache && this.redisCache.connected
          ? this.redisCache.getStats()
          : { connected: false },
      cuckooFilter: this.cuckooFilter.getStats(),
      trie: this.trie.getStats(),
      database: databaseStats,
      profanity: this.profanityService
        ? this.profanityService.getStats()
        : { enabled: false },
      efficiency: {
        description: "Percentage of checks that avoided database query",
        value: `${(100 - parseFloat(databaseQueryRate)).toFixed(2)}%`,
        impact: `Saved ${
          this.stats.cacheHits + this.stats.cuckooFilterSaves
        } database queries`,
      },
    };
  }

  /**
   * Get real-time performance metrics
   */
  async getPerformanceMetrics() {
    const stats = await this.getSystemStats();

    return {
      responseTime: stats.overview.averageResponseTime,
      cacheHitRate: stats.performance.cacheHitRate,
      cuckooFilterEfficiency: stats.performance.cuckooFilterEfficiency,
      databaseQueryReduction: stats.efficiency.value,
      totalOptimizedChecks: stats.performance.queriesSavedByOptimization,
      currentLoad: {
        lruCacheSize: this.lruCache.size(),
        redisCacheSize:
          this.redisCache && this.redisCache.connected
            ? "connected"
            : "disconnected",
        totalUsers: stats.database.totalUsers || 0,
        trieWords: this.trie.getStats().wordCount,
      },
    };
  }

  /**
   * Health check
   */
  async healthCheck() {
    const redisHealth =
      this.redisCache && this.redisCache.connected
        ? await this.redisCache.healthCheck()
        : { status: "disabled", connected: false };

    return {
      status: "healthy",
      timestamp: new Date().toISOString(),
      components: {
        lruCache: "operational",
        redisCache: redisHealth.status,
        cuckooFilter: "operational",
        trie: "operational",
        database: "operational",
      },
      redis: redisHealth,
      metrics: await this.getPerformanceMetrics(),
    };
  }
}

module.exports = UsernameService;
