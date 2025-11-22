/**
 * User Database - Simulated Database Layer
 *
 * In production, this would be replaced with:
 * - PostgreSQL with proper indexing
 * - MongoDB with sharding
 * - Cassandra for distributed storage
 *
 * This simulation includes:
 * - Query latency simulation
 * - Connection pool simulation
 * - Sharding concept demonstration
 */

class UserDatabase {
  constructor() {
    // Simulated database storage
    this.users = new Set();

    // Statistics
    this.stats = {
      totalQueries: 0,
      totalInserts: 0,
      avgQueryTime: 0,
      slowQueries: 0,
    };

    // Initialize with sample data
    this._initializeSampleData();
  }

  /**
   * Initialize with realistic sample usernames
   */
  _initializeSampleData() {
    const commonUsernames = [
      "admin",
      "user",
      "test",
      "john",
      "jane",
      "alex",
      "mike",
      "sarah",
      "chris",
      "david",
      "emma",
      "olivia",
      "james",
      "robert",
      "maria",
      "admin123",
      "user123",
      "test123",
      "john_doe",
      "jane_smith",
      "alex_official",
      "mike2024",
      "sarah_real",
      "chris_original",
      "davidx",
      "emma1",
      "olivia123",
      "james_official",
      "robert2024",
      // Popular handles
      "theking",
      "queen",
      "boss",
      "legend",
      "ninja",
      "master",
      "pro",
      "gamer",
      "coder",
      "hacker",
      "developer",
      "designer",
      "artist",
      "musician",
      "writer",
      "blogger",
      "influencer",
      "creator",
      "maker",
      // Tech-related
      "techie",
      "geek",
      "nerd",
      "programmer",
      "engineer",
      "architect",
      "analyst",
      "scientist",
      "researcher",
      "student",
      "teacher",
      "mentor",
      // Random popular combinations
      "cool_guy",
      "awesome_girl",
      "super_user",
      "mega_mind",
      "ultra_pro",
      "best_player",
      "top_scorer",
      "fast_runner",
      "smart_brain",
      "quick_learner",
    ];

    commonUsernames.forEach((username) =>
      this.users.add(username.toLowerCase())
    );

    // Add some random usernames for variety
    for (let i = 1; i <= 100; i++) {
      this.users.add(`user${i}`);
      this.users.add(`test${i}`);
    }

    console.log(`Database initialized with ${this.users.size} usernames`);
  }

  /**
   * Simulate network/database latency
   */
  async _simulateLatency() {
    // Simulate 5-20ms database query time
    const latency = Math.floor(Math.random() * 15) + 5;
    await new Promise((resolve) => setTimeout(resolve, latency));
    return latency;
  }

  /**
   * Check if username exists in database
   */
  async checkUsername(username) {
    const startTime = Date.now();
    this.stats.totalQueries++;

    // Simulate database query latency
    await this._simulateLatency();

    const exists = this.users.has(username.toLowerCase().trim());
    const queryTime = Date.now() - startTime;

    // Track slow queries (>50ms)
    if (queryTime > 50) {
      this.stats.slowQueries++;
    }

    // Update average query time
    this.stats.avgQueryTime =
      (this.stats.avgQueryTime * (this.stats.totalQueries - 1) + queryTime) /
      this.stats.totalQueries;

    return {
      exists,
      queryTime,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Register new username
   */
  async registerUsername(username) {
    const startTime = Date.now();
    this.stats.totalInserts++;

    await this._simulateLatency();

    const usernameLower = username.toLowerCase().trim();

    if (this.users.has(usernameLower)) {
      return {
        success: false,
        error: "Username already taken",
        queryTime: Date.now() - startTime,
      };
    }

    this.users.add(usernameLower);

    return {
      success: true,
      username: usernameLower,
      queryTime: Date.now() - startTime,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Delete username (account deletion)
   */
  async deleteUsername(username) {
    const startTime = Date.now();
    await this._simulateLatency();

    const usernameLower = username.toLowerCase().trim();

    if (!this.users.has(usernameLower)) {
      return {
        success: false,
        error: "Username not found",
        queryTime: Date.now() - startTime,
      };
    }

    this.users.delete(usernameLower);

    return {
      success: true,
      username: usernameLower,
      queryTime: Date.now() - startTime,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Update username (rename)
   */
  async updateUsername(oldUsername, newUsername) {
    const startTime = Date.now();
    await this._simulateLatency();

    const oldLower = oldUsername.toLowerCase().trim();
    const newLower = newUsername.toLowerCase().trim();

    if (!this.users.has(oldLower)) {
      return {
        success: false,
        error: "Current username not found",
        code: 404,
        queryTime: Date.now() - startTime,
      };
    }

    if (this.users.has(newLower)) {
      return {
        success: false,
        error: "New username already taken",
        code: 409,
        queryTime: Date.now() - startTime,
      };
    }

    this.users.delete(oldLower);
    this.users.add(newLower);

    return {
      success: true,
      oldUsername: oldLower,
      newUsername: newLower,
      queryTime: Date.now() - startTime,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Get all usernames (for initialization of other data structures)
   */
  getAllUsernames() {
    return Array.from(this.users);
  }

  /**
   * Get usernames by prefix (for suggestions)
   */
  async getUsernamesByPrefix(prefix, limit = 10) {
    await this._simulateLatency();

    const prefixLower = prefix.toLowerCase().trim();
    const matches = Array.from(this.users)
      .filter((username) => username.startsWith(prefixLower))
      .slice(0, limit);

    return matches;
  }

  /**
   * Batch check multiple usernames
   */
  async batchCheck(usernames) {
    const startTime = Date.now();
    const results = {};

    for (const username of usernames) {
      results[username] = this.users.has(username.toLowerCase().trim());
    }

    return {
      results,
      queryTime: Date.now() - startTime,
      count: usernames.length,
    };
  }

  /**
   * Get database statistics
   */
  getStats() {
    return {
      totalUsers: this.users.size,
      totalQueries: this.stats.totalQueries,
      totalInserts: this.stats.totalInserts,
      avgQueryTime: this.stats.avgQueryTime.toFixed(2) + "ms",
      slowQueries: this.stats.slowQueries,
      slowQueryRate:
        ((this.stats.slowQueries / this.stats.totalQueries) * 100).toFixed(2) +
        "%",
    };
  }

  /**
   * Simulate database sharding (conceptual)
   */
  getShardInfo(username) {
    // Simple hash-based sharding simulation
    const hash = username
      .split("")
      .reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const shardCount = 4;
    const shardId = hash % shardCount;

    return {
      username,
      shardId,
      shardCount,
      description: `Username would be stored in shard ${shardId} of ${shardCount}`,
    };
  }

  /**
   * Clear all data (for testing)
   */
  clear() {
    this.users.clear();
    this.stats = {
      totalQueries: 0,
      totalInserts: 0,
      avgQueryTime: 0,
      slowQueries: 0,
    };
  }
}

module.exports = UserDatabase;
