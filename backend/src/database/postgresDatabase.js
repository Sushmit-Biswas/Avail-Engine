/**
 * PostgreSQL Database Layer
 *
 * Production-grade database implementation with:
 * - Connection pooling
 * - Prepared statements
 * - Transaction support
 * - Proper indexing
 * - Error handling
 */

const { Pool } = require("pg");

class PostgresDatabase {
  constructor() {
    // Connection pool configuration
    this.pool = new Pool({
      host: process.env.POSTGRES_HOST || "localhost",
      port: process.env.POSTGRES_PORT || 5432,
      database: process.env.POSTGRES_DB || "username_checker",
      user: process.env.POSTGRES_USER || "postgres",
      password: process.env.POSTGRES_PASSWORD || "postgres",
      max: parseInt(process.env.POSTGRES_POOL_SIZE) || 20, // Maximum pool size
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });

    // Statistics tracking
    this.stats = {
      totalQueries: 0,
      totalInserts: 0,
      totalUpdates: 0,
      avgQueryTime: 0,
      slowQueries: 0,
      errors: 0,
    };

    // Initialize database schema
    this.initialized = false;
    this._initializeDatabase();
  }

  /**
   * Initialize database tables and indexes
   */
  async _initializeDatabase() {
    try {
      const client = await this.pool.connect();

      try {
        // Create users table with optimized schema
        await client.query(`
          CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            username VARCHAR(20) UNIQUE NOT NULL,
            email VARCHAR(255),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            is_active BOOLEAN DEFAULT true,
            metadata JSONB DEFAULT '{}'::jsonb
          )
        `);

        // Create indexes for performance
        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
          CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at DESC);
          CREATE INDEX IF NOT EXISTS idx_users_is_active ON users(is_active);
          CREATE INDEX IF NOT EXISTS idx_users_username_lower ON users(LOWER(username));
        `);

        // Create GIN index for JSONB metadata (for advanced queries)
        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_users_metadata ON users USING GIN (metadata);
        `);

        // Create audit log table for tracking changes (best practice for compliance)
        await client.query(`
          CREATE TABLE IF NOT EXISTS user_audit_log (
            id SERIAL PRIMARY KEY,
            user_id INTEGER,
            username VARCHAR(20),
            action VARCHAR(20) NOT NULL,
            old_data JSONB,
            new_data JSONB,
            ip_address VARCHAR(45),
            performed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          )
        `);

        await client.query(`
          CREATE INDEX IF NOT EXISTS idx_audit_username ON user_audit_log(username);
          CREATE INDEX IF NOT EXISTS idx_audit_action ON user_audit_log(action);
          CREATE INDEX IF NOT EXISTS idx_audit_performed_at ON user_audit_log(performed_at DESC);
        `);

        // Create function for updated_at trigger
        await client.query(`
          CREATE OR REPLACE FUNCTION update_updated_at_column()
          RETURNS TRIGGER AS $$
          BEGIN
            NEW.updated_at = CURRENT_TIMESTAMP;
            RETURN NEW;
          END;
          $$ language 'plpgsql';
        `);

        // Create trigger
        await client.query(`
          DROP TRIGGER IF EXISTS update_users_updated_at ON users;
          CREATE TRIGGER update_users_updated_at
            BEFORE UPDATE ON users
            FOR EACH ROW
            EXECUTE FUNCTION update_updated_at_column();
        `);

        // Initialize with sample data if table is empty
        const result = await client.query("SELECT COUNT(*) FROM users");
        const count = parseInt(result.rows[0].count);

        if (count === 0) {
          await this._insertSampleData(client);
        }

        this.initialized = true;
        console.log(
          `PostgreSQL database initialized with ${
            count > 0 ? count : "sample"
          } records`
        );
      } finally {
        client.release();
      }
    } catch (error) {
      console.error("Failed to initialize PostgreSQL database:", error.message);
      console.log(
        "Make sure PostgreSQL is running and credentials are correct"
      );
      this.initialized = false;
    }
  }

  /**
   * Insert comprehensive sample data
   */
  async _insertSampleData(client) {
    console.log("Inserting sample data into PostgreSQL...");

    const usernames = this._generateSampleUsernames();

    // Use batch insert for better performance
    const batchSize = 100;
    let totalInserted = 0;

    for (let i = 0; i < usernames.length; i += batchSize) {
      const batch = usernames.slice(i, i + batchSize);
      const values = batch
        .map((username, idx) => `($${idx + 1}, $${idx + 1})`)
        .join(",");

      const query = `
        INSERT INTO users (username, email)
        VALUES ${batch
          .map((_, idx) => `($${idx * 2 + 1}, $${idx * 2 + 2})`)
          .join(",")}
        ON CONFLICT (username) DO NOTHING
      `;

      const params = batch.flatMap((username) => [
        username,
        `${username}@example.com`,
      ]);

      try {
        const result = await client.query(query, params);
        totalInserted += result.rowCount;
      } catch (error) {
        console.error(
          `Error inserting batch starting at index ${i}:`,
          error.message
        );
      }
    }

    console.log(`Inserted ${totalInserted} sample usernames`);
  }

  /**
   * Generate 10,000+ realistic sample usernames
   */
  _generateSampleUsernames() {
    const usernames = new Set();

    // Common names
    const firstNames = [
      "alex",
      "jordan",
      "taylor",
      "morgan",
      "casey",
      "riley",
      "avery",
      "quinn",
      "john",
      "james",
      "michael",
      "david",
      "robert",
      "william",
      "richard",
      "joseph",
      "emma",
      "olivia",
      "ava",
      "isabella",
      "sophia",
      "mia",
      "charlotte",
      "amelia",
      "chris",
      "sam",
      "pat",
      "jamie",
      "drew",
      "blake",
      "charlie",
      "skyler",
      "admin",
      "user",
      "test",
      "demo",
      "guest",
      "root",
      "system",
      "support",
    ];

    const lastNames = [
      "smith",
      "johnson",
      "williams",
      "brown",
      "jones",
      "garcia",
      "miller",
      "davis",
      "rodriguez",
      "martinez",
      "hernandez",
      "lopez",
      "gonzalez",
      "wilson",
      "anderson",
      "thomas",
      "taylor",
      "moore",
      "jackson",
      "martin",
      "lee",
      "perez",
      "thompson",
      "white",
    ];

    const adjectives = [
      "cool",
      "super",
      "mega",
      "ultra",
      "awesome",
      "epic",
      "pro",
      "master",
      "ninja",
      "legend",
      "king",
      "queen",
      "boss",
      "chief",
      "captain",
      "prime",
      "swift",
      "quick",
      "fast",
      "rapid",
      "smart",
      "clever",
      "wise",
      "bright",
    ];

    const nouns = [
      "coder",
      "hacker",
      "developer",
      "designer",
      "artist",
      "creator",
      "maker",
      "builder",
      "gamer",
      "player",
      "warrior",
      "fighter",
      "hunter",
      "ranger",
      "scout",
      "explorer",
      "writer",
      "blogger",
      "vlogger",
      "streamer",
      "influencer",
      "content",
      "media",
      "digital",
      "tech",
      "geek",
      "nerd",
      "guru",
      "expert",
      "pro",
      "ace",
      "champion",
    ];

    // 1. Simple usernames
    firstNames.forEach((name) => usernames.add(name));
    lastNames.forEach((name) => usernames.add(name));

    // 2. Name combinations (1000+ variations)
    firstNames.forEach((first) => {
      lastNames.forEach((last) => {
        usernames.add(`${first}${last}`);
        usernames.add(`${first}_${last}`);
        usernames.add(`${first}.${last}`);
      });
    });

    // 3. Names with numbers (2000+ variations)
    firstNames.forEach((name) => {
      for (let i = 1; i <= 100; i++) {
        usernames.add(`${name}${i}`);
        if (i <= 25) {
          usernames.add(`${name}_${i}`);
          usernames.add(`${name}${i}${i}`);
        }
      }
    });

    // 4. Adjective + Noun combinations (1000+ variations)
    adjectives.forEach((adj) => {
      nouns.forEach((noun) => {
        usernames.add(`${adj}${noun}`);
        usernames.add(`${adj}_${noun}`);
        usernames.add(`the${adj}${noun}`);
      });
    });

    // 5. Tech/gaming usernames (500+ variations)
    const techPrefixes = [
      "dev",
      "code",
      "tech",
      "web",
      "app",
      "cloud",
      "data",
      "cyber",
    ];
    const techSuffixes = [
      "master",
      "guru",
      "wizard",
      "ninja",
      "pro",
      "expert",
      "geek",
      "dev",
    ];

    techPrefixes.forEach((prefix) => {
      techSuffixes.forEach((suffix) => {
        usernames.add(`${prefix}${suffix}`);
        usernames.add(`${prefix}_${suffix}`);
        for (let i = 1; i <= 10; i++) {
          usernames.add(`${prefix}${suffix}${i}`);
        }
      });
    });

    // 6. Year-based usernames (1000+ variations)
    const years = [2020, 2021, 2022, 2023, 2024, 2025];
    firstNames.forEach((name) => {
      years.forEach((year) => {
        usernames.add(`${name}${year}`);
        usernames.add(`${name}_${year}`);
      });
    });

    // 7. Gaming/streaming usernames (1000+ variations)
    const gamingPrefixes = [
      "pro",
      "epic",
      "legend",
      "god",
      "king",
      "lord",
      "master",
      "dark",
    ];
    const gamingNouns = [
      "gamer",
      "player",
      "sniper",
      "warrior",
      "knight",
      "wizard",
      "dragon",
      "phoenix",
    ];

    gamingPrefixes.forEach((prefix) => {
      gamingNouns.forEach((noun) => {
        usernames.add(`${prefix}${noun}`);
        usernames.add(`${prefix}_${noun}`);
        for (let i = 1; i <= 10; i++) {
          usernames.add(`${prefix}${noun}${i}`);
        }
      });
    });

    // 8. Three-part usernames (500+ variations)
    const positions = ["the", "real", "official", "original", "true", "one"];
    positions.forEach((pos) => {
      firstNames.slice(0, 10).forEach((name) => {
        adjectives.slice(0, 10).forEach((adj) => {
          usernames.add(`${pos}${name}${adj}`);
          usernames.add(`${pos}_${name}_${adj}`);
        });
      });
    });

    // 9. Random realistic patterns (2000+ variations)
    for (let i = 0; i < 2000; i++) {
      const randomFirst =
        firstNames[Math.floor(Math.random() * firstNames.length)];
      const randomNum = Math.floor(Math.random() * 10000);
      usernames.add(`${randomFirst}${randomNum}`);
    }

    // 10. Popular platform-style usernames (500+ variations)
    const platforms = ["ig", "yt", "tw", "fb", "tiktok", "snap"];
    platforms.forEach((platform) => {
      firstNames.slice(0, 20).forEach((name) => {
        usernames.add(`${name}_${platform}`);
        usernames.add(`${platform}_${name}`);
        for (let i = 1; i <= 5; i++) {
          usernames.add(`${name}${i}_${platform}`);
        }
      });
    });

    console.log(
      `Generated ${usernames.size.toLocaleString()} unique usernames`
    );
    return Array.from(usernames);
  }

  /**
   * Check if username exists
   */
  async checkUsername(username) {
    if (!this.initialized) {
      throw new Error("Database not initialized");
    }

    const startTime = Date.now();
    this.stats.totalQueries++;

    try {
      const result = await this.pool.query(
        "SELECT username, created_at FROM users WHERE LOWER(username) = LOWER($1) AND is_active = true",
        [username.trim()]
      );

      const queryTime = Date.now() - startTime;

      if (queryTime > 50) {
        this.stats.slowQueries++;
      }

      this._updateAvgQueryTime(queryTime);

      return {
        exists: result.rows.length > 0,
        username: result.rows[0]?.username,
        queryTime,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.stats.errors++;
      throw error;
    }
  }

  /**
   * Register new username
   */
  async registerUsername(username, metadata = {}) {
    if (!this.initialized) {
      throw new Error("Database not initialized");
    }

    const startTime = Date.now();
    this.stats.totalInserts++;

    try {
      // First check if username exists but is inactive (soft deleted)
      const existing = await this.pool.query(
        "SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND is_active = false",
        [username.trim().toLowerCase()]
      );

      if (existing.rows.length > 0) {
        // Re-activate the soft-deleted user
        const result = await this.pool.query(
          `UPDATE users SET is_active = true, updated_at = CURRENT_TIMESTAMP 
           WHERE id = $1 
           RETURNING id, username, created_at`,
          [existing.rows[0].id]
        );

        // Audit log
        await this.pool.query(
          `INSERT INTO user_audit_log (user_id, username, action, new_data) 
           VALUES ($1, $2, $3, $4)`,
          [
            result.rows[0].id,
            result.rows[0].username,
            "REACTIVATE",
            JSON.stringify({ is_active: true }),
          ]
        );

        const queryTime = Date.now() - startTime;
        return {
          success: true,
          user: result.rows[0],
          queryTime,
          reactivated: true,
          timestamp: new Date().toISOString(),
        };
      }

      // Insert new user
      const result = await this.pool.query(
        `INSERT INTO users (username, email, metadata) 
         VALUES ($1, $2, $3) 
         RETURNING id, username, created_at`,
        [username.trim().toLowerCase(), `${username}@example.com`, metadata]
      );

      // Audit log
      await this.pool.query(
        `INSERT INTO user_audit_log (user_id, username, action, new_data) 
         VALUES ($1, $2, $3, $4)`,
        [
          result.rows[0].id,
          result.rows[0].username,
          "CREATE",
          JSON.stringify(result.rows[0]),
        ]
      );

      const queryTime = Date.now() - startTime;

      return {
        success: true,
        user: result.rows[0],
        queryTime,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.stats.errors++;

      if (error.code === "23505") {
        // Unique violation
        return {
          success: false,
          error: "Username already taken",
          queryTime: Date.now() - startTime,
        };
      }

      throw error;
    }
  }

  /**
   * Delete username (soft delete - marks as inactive)
   */
  async deleteUsername(username) {
    if (!this.initialized) {
      throw new Error("Database not initialized");
    }

    const startTime = Date.now();

    try {
      // Soft delete - mark as inactive
      const result = await this.pool.query(
        `UPDATE users SET is_active = false, updated_at = CURRENT_TIMESTAMP 
         WHERE LOWER(username) = LOWER($1) AND is_active = true 
         RETURNING id, username`,
        [username.trim()]
      );

      const queryTime = Date.now() - startTime;

      if (result.rows.length === 0) {
        return {
          success: false,
          error: "Username not found or already deleted",
          queryTime,
        };
      }

      // Audit log
      await this.pool.query(
        `INSERT INTO user_audit_log (user_id, username, action, old_data) 
         VALUES ($1, $2, $3, $4)`,
        [
          result.rows[0].id,
          result.rows[0].username,
          "DELETE",
          JSON.stringify({ is_active: false }),
        ]
      );

      return {
        success: true,
        username: result.rows[0].username,
        queryTime,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.stats.errors++;
      throw error;
    }
  }

  /**
   * Update username (rename)
   */
  async updateUsername(oldUsername, newUsername) {
    if (!this.initialized) {
      throw new Error("Database not initialized");
    }

    const startTime = Date.now();
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");

      // Ensure current username exists and is active
      const existsRes = await client.query(
        `SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND is_active = true FOR UPDATE`,
        [oldUsername.trim()]
      );

      if (existsRes.rowCount === 0) {
        await client.query("ROLLBACK");
        return {
          success: false,
          error: "Current username not found",
          code: 404,
          queryTime: Date.now() - startTime,
        };
      }

      // Attempt rename (unique constraint will protect duplicates)
      try {
        const updateRes = await client.query(
          `UPDATE users SET username = $2, updated_at = CURRENT_TIMESTAMP
           WHERE id = $1 RETURNING username`,
          [existsRes.rows[0].id, newUsername.trim()]
        );

        // Audit log
        await client.query(
          `INSERT INTO user_audit_log (user_id, username, action, old_data, new_data) 
           VALUES ($1, $2, $3, $4, $5)`,
          [
            existsRes.rows[0].id,
            updateRes.rows[0].username,
            "UPDATE",
            JSON.stringify({ old_username: oldUsername.trim() }),
            JSON.stringify({ new_username: updateRes.rows[0].username }),
          ]
        );

        await client.query("COMMIT");
        return {
          success: true,
          oldUsername: oldUsername.trim(),
          newUsername: updateRes.rows[0].username,
          queryTime: Date.now() - startTime,
          timestamp: new Date().toISOString(),
        };
      } catch (error) {
        await client.query("ROLLBACK");
        if (error.code === "23505") {
          return {
            success: false,
            error: "New username already taken",
            code: 409,
            queryTime: Date.now() - startTime,
          };
        }
        throw error;
      }
    } catch (err) {
      this.stats.errors++;
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Get all usernames (for cache initialization)
   */
  async getAllUsernames(limit = 100000) {
    if (!this.initialized) {
      return [];
    }

    try {
      const result = await this.pool.query(
        "SELECT username FROM users WHERE is_active = true ORDER BY created_at DESC LIMIT $1",
        [limit]
      );
      return result.rows.map((row) => row.username);
    } catch (error) {
      console.error("Error fetching all usernames:", error);
      return [];
    }
  }

  /**
   * Get usernames by prefix (for autocomplete)
   */
  async getUsernamesByPrefix(prefix, limit = 10) {
    if (!this.initialized) {
      return [];
    }

    try {
      const result = await this.pool.query(
        `SELECT username FROM users 
         WHERE LOWER(username) LIKE LOWER($1) 
         AND is_active = true 
         ORDER BY username 
         LIMIT $2`,
        [`${prefix}%`, limit]
      );
      return result.rows.map((row) => row.username);
    } catch (error) {
      console.error("Error fetching usernames by prefix:", error);
      return [];
    }
  }

  /**
   * Batch check multiple usernames
   */
  async batchCheck(usernames) {
    if (!this.initialized) {
      throw new Error("Database not initialized");
    }

    const startTime = Date.now();

    try {
      const placeholders = usernames.map((_, i) => `$${i + 1}`).join(",");
      const result = await this.pool.query(
        `SELECT username FROM users WHERE LOWER(username) IN (${placeholders})`,
        usernames.map((u) => u.toLowerCase())
      );

      const existingUsernames = new Set(
        result.rows.map((row) => row.username.toLowerCase())
      );
      const results = {};

      usernames.forEach((username) => {
        results[username] = existingUsernames.has(username.toLowerCase());
      });

      return {
        results,
        queryTime: Date.now() - startTime,
        count: usernames.length,
      };
    } catch (error) {
      this.stats.errors++;
      throw error;
    }
  }

  /**
   * Get database statistics
   */
  async getStats() {
    if (!this.initialized) {
      return {
        status: "disconnected",
        error: "Database not initialized",
      };
    }

    try {
      // Get total users count
      const userCountResult = await this.pool.query(
        "SELECT COUNT(*) as total FROM users WHERE is_active = true"
      );
      const totalUsers = parseInt(userCountResult.rows[0].total);

      // Get database size
      const dbSizeResult = await this.pool.query(
        `SELECT pg_size_pretty(pg_database_size($1)) as size`,
        [process.env.POSTGRES_DB || "username_checker"]
      );

      // Get table size
      const tableSizeResult = await this.pool.query(
        `SELECT pg_size_pretty(pg_total_relation_size('users')) as size`
      );

      // Get index information
      let indexes = [];
      try {
        const indexSizeResult = await this.pool.query(
          `SELECT 
             i.relname as indexname,
             pg_size_pretty(pg_relation_size(i.oid)) as size
           FROM pg_class i
           JOIN pg_index ix ON i.oid = ix.indexrelid
           JOIN pg_class t ON ix.indrelid = t.oid
           WHERE t.relname = 'users' AND t.relkind = 'r'
           ORDER BY pg_relation_size(i.oid) DESC`
        );
        indexes = indexSizeResult.rows;
      } catch (err) {
        // Index query might fail on older PostgreSQL versions
        console.warn("Could not fetch index stats:", err.message);
      }

      return {
        status: "connected",
        totalUsers,
        totalQueries: this.stats.totalQueries,
        totalInserts: this.stats.totalInserts,
        avgQueryTime: this.stats.avgQueryTime.toFixed(2) + "ms",
        slowQueries: this.stats.slowQueries,
        slowQueryRate:
          this.stats.totalQueries > 0
            ? (
                (this.stats.slowQueries / this.stats.totalQueries) *
                100
              ).toFixed(2) + "%"
            : "0%",
        errors: this.stats.errors,
        database: {
          size: dbSizeResult.rows[0].size,
          tableSize: tableSizeResult.rows[0].size,
          indexes: indexes,
        },
        pool: {
          total: this.pool.totalCount,
          idle: this.pool.idleCount,
          waiting: this.pool.waitingCount,
        },
      };
    } catch (error) {
      console.error("Error getting database stats:", error);
      return {
        status: "error",
        error: error.message,
      };
    }
  }

  /**
   * Update average query time
   */
  _updateAvgQueryTime(queryTime) {
    this.stats.avgQueryTime =
      (this.stats.avgQueryTime * (this.stats.totalQueries - 1) + queryTime) /
      this.stats.totalQueries;
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      const result = await this.pool.query("SELECT NOW()");
      return {
        status: "healthy",
        database: "PostgreSQL",
        connected: true,
        timestamp: result.rows[0].now,
      };
    } catch (error) {
      return {
        status: "unhealthy",
        database: "PostgreSQL",
        connected: false,
        error: error.message,
      };
    }
  }

  /**
   * Close connection pool
   */
  async close() {
    await this.pool.end();
    console.log("PostgreSQL connection pool closed");
  }
}

module.exports = PostgresDatabase;
