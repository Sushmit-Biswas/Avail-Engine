/**
 * Redis Cache - Distributed Caching Layer
 *
 * Distributed cache implementation using Redis for multi-server deployments.
 * Replaces or supplements in-memory LRU cache for scalability.
 *
 * Benefits:
 *   - Shared cache across multiple backend instances
 *   - Persistent cache (survives server restarts)
 *   - Higher capacity than in-memory cache
 *   - Built-in expiration (TTL)
 *
 * Time Complexity: O(1) for get/set operations
 * Space Complexity: Configurable, typically much larger than LRU
 */

const redis = require("redis");

class RedisCache {
  constructor(config = {}) {
    this.config = {
      host: config.host || process.env.REDIS_HOST || "localhost",
      port: config.port || process.env.REDIS_PORT || 6379,
      password: config.password || process.env.REDIS_PASSWORD || undefined,
      db: config.db || 0,
      ttl: config.ttl || 3600, // Default TTL: 1 hour
      keyPrefix: config.keyPrefix || "username:",
      maxRetries: config.maxRetries || 3,
      retryDelay: config.retryDelay || 1000,
    };

    this.client = null;
    this.connected = false;

    // Statistics
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      errors: 0,
      totalRequests: 0,
    };
  }

  /**
   * Connect to Redis server
   */
  async connect() {
    try {
      // Create Redis client
      this.client = redis.createClient({
        socket: {
          host: this.config.host,
          port: this.config.port,
          reconnectStrategy: (retries) => {
            if (retries > this.config.maxRetries) {
              console.error("Redis: Max reconnection attempts reached");
              return new Error("Max retries reached");
            }
            console.log(`Redis: Reconnecting... (attempt ${retries})`);
            return this.config.retryDelay;
          },
        },
        password: this.config.password,
        database: this.config.db,
      });

      // Event handlers
      this.client.on("connect", () => {
        console.log("Redis: Connecting...");
      });

      this.client.on("ready", () => {
        this.connected = true;
        console.log("Redis: Connected and ready");
      });

      this.client.on("error", (err) => {
        this.stats.errors++;
        console.error("Redis Error:", err.message);
      });

      this.client.on("end", () => {
        this.connected = false;
        console.log("Redis: Connection closed");
      });

      // Connect
      await this.client.connect();

      // Test connection
      await this.client.ping();
      console.log("Redis: Ping successful");

      return true;
    } catch (error) {
      console.error("Redis connection failed:", error.message);
      console.log("Falling back to in-memory cache");
      this.connected = false;
      return false;
    }
  }

  /**
   * Get value from cache
   */
  async get(key) {
    this.stats.totalRequests++;

    if (!this.connected) {
      this.stats.misses++;
      return null;
    }

    try {
      const fullKey = this.config.keyPrefix + key;
      const value = await this.client.get(fullKey);

      if (value !== null) {
        this.stats.hits++;
        return JSON.parse(value);
      } else {
        this.stats.misses++;
        return null;
      }
    } catch (error) {
      this.stats.errors++;
      console.error("Redis GET error:", error.message);
      return null;
    }
  }

  /**
   * Set value in cache with optional TTL
   */
  async set(key, value, ttl = null) {
    if (!this.connected) {
      return false;
    }

    try {
      const fullKey = this.config.keyPrefix + key;
      const serialized = JSON.stringify(value);
      const expiry = ttl || this.config.ttl;

      // Set with expiration
      await this.client.setEx(fullKey, expiry, serialized);
      this.stats.sets++;
      return true;
    } catch (error) {
      this.stats.errors++;
      console.error("Redis SET error:", error.message);
      return false;
    }
  }

  /**
   * Set if not exists (for distributed locking)
   * Returns true if key was set, false if it already existed
   */
  async setNX(key, value, ttl = null) {
    if (!this.connected) {
      return false;
    }

    try {
      const fullKey = this.config.keyPrefix + key;
      const serialized = JSON.stringify(value);
      const expiry = ttl || this.config.ttl;

      // SET with NX (only if not exists) and EX (expiration)
      const result = await this.client.set(fullKey, serialized, {
        NX: true,
        EX: expiry,
      });

      if (result === "OK") {
        this.stats.sets++;
        return true;
      }
      return false;
    } catch (error) {
      this.stats.errors++;
      console.error("Redis SETNX error:", error.message);
      return false;
    }
  }

  /**
   * Delete value from cache
   */
  async delete(key) {
    if (!this.connected) {
      return false;
    }

    try {
      const fullKey = this.config.keyPrefix + key;
      const result = await this.client.del(fullKey);
      this.stats.deletes++;
      return result > 0;
    } catch (error) {
      this.stats.errors++;
      console.error("Redis DELETE error:", error.message);
      return false;
    }
  }

  /**
   * Check if key exists
   */
  async exists(key) {
    if (!this.connected) {
      return false;
    }

    try {
      const fullKey = this.config.keyPrefix + key;
      const result = await this.client.exists(fullKey);
      return result === 1;
    } catch (error) {
      this.stats.errors++;
      console.error("Redis EXISTS error:", error.message);
      return false;
    }
  }

  /**
   * Set expiration on existing key
   */
  async expire(key, ttl) {
    if (!this.connected) {
      return false;
    }

    try {
      const fullKey = this.config.keyPrefix + key;
      const result = await this.client.expire(fullKey, ttl);
      return result === 1;
    } catch (error) {
      this.stats.errors++;
      console.error("Redis EXPIRE error:", error.message);
      return false;
    }
  }

  /**
   * Get time-to-live for a key
   */
  async ttl(key) {
    if (!this.connected) {
      return -1;
    }

    try {
      const fullKey = this.config.keyPrefix + key;
      return await this.client.ttl(fullKey);
    } catch (error) {
      this.stats.errors++;
      console.error("Redis TTL error:", error.message);
      return -1;
    }
  }

  /**
   * Get multiple keys at once (batch operation)
   */
  async mget(keys) {
    if (!this.connected || keys.length === 0) {
      return [];
    }

    try {
      const fullKeys = keys.map((k) => this.config.keyPrefix + k);
      const values = await this.client.mGet(fullKeys);

      return values.map((v) => {
        try {
          return v ? JSON.parse(v) : null;
        } catch {
          return null;
        }
      });
    } catch (error) {
      this.stats.errors++;
      console.error("Redis MGET error:", error.message);
      return keys.map(() => null);
    }
  }

  /**
   * Set multiple keys at once (batch operation)
   */
  async mset(keyValuePairs, ttl = null) {
    if (!this.connected || Object.keys(keyValuePairs).length === 0) {
      return false;
    }

    try {
      const pipeline = this.client.multi();

      for (const [key, value] of Object.entries(keyValuePairs)) {
        const fullKey = this.config.keyPrefix + key;
        const serialized = JSON.stringify(value);
        const expiry = ttl || this.config.ttl;

        pipeline.setEx(fullKey, expiry, serialized);
      }

      await pipeline.exec();
      this.stats.sets += Object.keys(keyValuePairs).length;
      return true;
    } catch (error) {
      this.stats.errors++;
      console.error("Redis MSET error:", error.message);
      return false;
    }
  }

  /**
   * Increment a counter
   */
  async increment(key, amount = 1) {
    if (!this.connected) {
      return null;
    }

    try {
      const fullKey = this.config.keyPrefix + key;
      return await this.client.incrBy(fullKey, amount);
    } catch (error) {
      this.stats.errors++;
      console.error("Redis INCR error:", error.message);
      return null;
    }
  }

  /**
   * Clear all keys with the configured prefix
   */
  async clear() {
    if (!this.connected) {
      return false;
    }

    try {
      const pattern = this.config.keyPrefix + "*";
      const keys = await this.client.keys(pattern);

      if (keys.length > 0) {
        await this.client.del(keys);
        this.stats.deletes += keys.length;
      }

      return true;
    } catch (error) {
      this.stats.errors++;
      console.error("Redis CLEAR error:", error.message);
      return false;
    }
  }

  /**
   * Get cache size (number of keys)
   */
  async size() {
    if (!this.connected) {
      return 0;
    }

    try {
      const pattern = this.config.keyPrefix + "*";
      const keys = await this.client.keys(pattern);
      return keys.length;
    } catch (error) {
      this.stats.errors++;
      console.error("Redis SIZE error:", error.message);
      return 0;
    }
  }

  /**
   * Get cache statistics
   */
  getStats() {
    const hitRate =
      this.stats.totalRequests > 0
        ? ((this.stats.hits / this.stats.totalRequests) * 100).toFixed(2)
        : "0.00";

    return {
      connected: this.connected,
      hits: this.stats.hits,
      misses: this.stats.misses,
      sets: this.stats.sets,
      deletes: this.stats.deletes,
      errors: this.stats.errors,
      totalRequests: this.stats.totalRequests,
      hitRate: hitRate + "%",
      config: {
        host: this.config.host,
        port: this.config.port,
        db: this.config.db,
        ttl: this.config.ttl,
        keyPrefix: this.config.keyPrefix,
      },
    };
  }

  /**
   * Get Redis server info
   */
  async getServerInfo() {
    if (!this.connected) {
      return null;
    }

    try {
      const info = await this.client.info();
      return this._parseRedisInfo(info);
    } catch (error) {
      this.stats.errors++;
      console.error("Redis INFO error:", error.message);
      return null;
    }
  }

  /**
   * Parse Redis INFO command output
   */
  _parseRedisInfo(infoString) {
    const lines = infoString.split("\r\n");
    const info = {};

    lines.forEach((line) => {
      if (line && !line.startsWith("#")) {
        const [key, value] = line.split(":");
        if (key && value) {
          info[key] = value;
        }
      }
    });

    return {
      version: info.redis_version,
      uptime: info.uptime_in_seconds,
      connectedClients: info.connected_clients,
      usedMemory: info.used_memory_human,
      maxMemory: info.maxmemory_human || "unlimited",
      evictedKeys: info.evicted_keys || 0,
    };
  }

  /**
   * Health check
   */
  async healthCheck() {
    if (!this.connected) {
      return {
        status: "disconnected",
        connected: false,
        message: "Not connected to Redis",
      };
    }

    try {
      const start = Date.now();
      await this.client.ping();
      const latency = Date.now() - start;

      return {
        status: "healthy",
        connected: true,
        latency: latency + "ms",
        message: "Redis connection is healthy",
      };
    } catch (error) {
      return {
        status: "unhealthy",
        connected: false,
        error: error.message,
        message: "Redis connection is unhealthy",
      };
    }
  }

  /**
   * Disconnect from Redis
   */
  async disconnect() {
    if (this.client && this.connected) {
      await this.client.quit();
      console.log("Redis: Disconnected gracefully");
    }
  }
}

module.exports = RedisCache;
