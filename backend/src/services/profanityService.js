/**
 * Profanity Detection Service
 *
 * Multi-layer profanity detection:
 * 1. Fast wordlist filter (simple word matching)
 * 2. Pattern matching (leet-speak, obfuscation)
 * 3. AI/ML detection (Detoxify model via Transformers.js)
 *
 * Uses Redis caching to minimize API calls and improve performance
 */

const DetoxifyService = require("./detoxifyService");

// Simple profanity word list (basic implementation)
const PROFANITY_WORDS = [
  "fuck",
  "shit",
  "ass",
  "bitch",
  "bastard",
  "damn",
  "hell",
  "crap",
  "piss",
  "dick",
  "cock",
  "pussy",
  "fag",
  "whore",
  "slut",
  "nigger",
  "nigga",
  "cunt",
  "twat",
  "wanker",
  "nazi",
  "hitler",
  "kkk",
  "terrorist",
  // Common variants
  "fck",
  "fuk",
  "fuc",
  "shyt",
  "sht",
  "btch",
  "dck",
  "cnt",
];

class ProfanityService {
  constructor(redisCache = null) {
    // Layer 2: Pattern matching for obfuscation
    this.obfuscationPatterns = this._buildObfuscationPatterns();

    // Layer 3: AI/ML detection (Detoxify)
    this.detoxify = new DetoxifyService();

    // Configuration
    this.enabled = process.env.ENABLE_PROFANITY_CHECK !== "false";
    this.confidenceThreshold =
      parseFloat(process.env.PROFANITY_CONFIDENCE_THRESHOLD) || 0.7;
    this.useAIFallback = process.env.USE_DETOXIFY === "true";
    this.redisCache = redisCache;
    this.cacheTTL = parseInt(process.env.PROFANITY_CACHE_TTL) || 604800; // 7 days

    // Statistics
    this.stats = {
      totalChecks: 0,
      wordlistBlocks: 0,
      patternBlocks: 0,
      aiBlocks: 0,
      aiChecks: 0,
      cacheHits: 0,
      averageConfidence: 0,
    };

    console.log("✓ Profanity detection service initialized");
    console.log(
      `  - Wordlist filter: enabled (${PROFANITY_WORDS.length} words)`
    );
    console.log(`  - Pattern matching: enabled`);
    console.log(
      `  - AI detection: ${
        this.detoxify.isConfigured() ? "enabled (Detoxify)" : "disabled"
      }`
    );
    console.log(`  - Confidence threshold: ${this.confidenceThreshold}`);
  }

  /**
   * Main profanity check method
   * @param {string} username - Username to check
   * @returns {Promise<object>} Detection result
   */
  async check(username) {
    if (!this.enabled) {
      return { isProfane: false, method: "disabled" };
    }

    this.stats.totalChecks++;
    const startTime = Date.now();

    // Check cache first
    const cached = await this._checkCache(username);
    if (cached) {
      this.stats.cacheHits++;
      return cached;
    }

    // Layer 1: Fast wordlist check
    const wordlistResult = this._checkWordlist(username);
    if (wordlistResult.isProfane) {
      this.stats.wordlistBlocks++;
      await this._cacheResult(username, wordlistResult);
      return wordlistResult;
    }

    // Layer 2: Pattern matching (leet-speak, obfuscation)
    const patternResult = this._checkPatterns(username);
    if (patternResult.isProfane) {
      this.stats.patternBlocks++;
      await this._cacheResult(username, patternResult);
      return patternResult;
    }

    // Layer 3: AI/ML check (if enabled and available)
    if (this.useAIFallback && this.detoxify.isConfigured()) {
      this.stats.aiChecks++;
      const aiResult = await this._checkAI(username);

      if (aiResult.available) {
        if (aiResult.isProfane) {
          this.stats.aiBlocks++;
        }

        // Update average confidence
        this.stats.averageConfidence =
          (this.stats.averageConfidence * (this.stats.aiChecks - 1) +
            aiResult.confidence) /
          this.stats.aiChecks;

        await this._cacheResult(username, aiResult);
        return aiResult;
      }
    }

    // All checks passed - username is clean
    const cleanResult = {
      isProfane: false,
      method: "multi-layer",
      checkDuration: Date.now() - startTime,
    };

    await this._cacheResult(username, cleanResult);
    return cleanResult;
  }

  /**
   * Layer 1: Wordlist-based detection
   */
  _checkWordlist(username) {
    const normalized = username.toLowerCase();

    // Check for profane words with word boundaries
    // Use regex to match whole words or words with underscores/numbers
    for (const word of PROFANITY_WORDS) {
      // Create regex: word must be standalone or surrounded by non-letters
      const pattern = new RegExp(`(?:^|[^a-z])${word}(?:[^a-z]|$)`, "i");
      if (pattern.test(normalized)) {
        return {
          isProfane: true,
          method: "wordlist",
          confidence: 1.0,
          reason: `Contains profane word: ${word}`,
        };
      }
    }

    return {
      isProfane: false,
      method: "wordlist",
      confidence: 0.0,
      reason: null,
    };
  }

  /**
   * Layer 2: Pattern matching for obfuscated profanity
   */
  _checkPatterns(username) {
    const normalized = username.toLowerCase();

    for (const pattern of this.obfuscationPatterns) {
      if (pattern.regex.test(normalized)) {
        return {
          isProfane: true,
          method: "pattern",
          confidence: 0.85,
          reason: `Matches obfuscation pattern: ${pattern.description}`,
          pattern: pattern.description,
        };
      }
    }

    return { isProfane: false };
  }

  /**
   * Layer 3: AI/ML detection using Detoxify
   */
  async _checkAI(username) {
    try {
      const result = await this.detoxify.analyze(username);

      if (!result.available) return result;

      const isProfane = result.maxScore >= this.confidenceThreshold;

      return {
        isProfane,
        method: "ai",
        confidence: result.maxScore,
        reason: isProfane
          ? `High ${result.maxCategory?.toLowerCase()} score detected`
          : null,
        categories: result.scores,
        available: true,
      };
    } catch (error) {
      console.error("AI check error:", error.message);
      return { isProfane: false, available: false, error: error.message };
    }
  }

  /**
   * Check Redis cache for previous results
   */
  async _checkCache(username) {
    if (!this.redisCache) {
      return null;
    }

    try {
      const cacheKey = `profanity:${username.toLowerCase()}`;
      const cached = await this.redisCache.get(cacheKey);

      if (cached) {
        return JSON.parse(cached);
      }
    } catch (error) {
      console.error("Cache check error:", error.message);
    }

    return null;
  }

  /**
   * Cache profanity check result
   */
  async _cacheResult(username, result) {
    if (!this.redisCache) {
      return;
    }

    try {
      const cacheKey = `profanity:${username.toLowerCase()}`;
      await this.redisCache.set(
        cacheKey,
        JSON.stringify(result),
        this.cacheTTL
      );
    } catch (error) {
      console.error("Cache set error:", error.message);
    }
  }

  /**
   * Build regex patterns for obfuscation detection
   */
  _buildObfuscationPatterns() {
    return [
      // Leet-speak substitutions
      {
        regex: /[a@][s$5][s$5]h[o0]l[e3]/i,
        description: "leet-speak asshole variant",
      },
      {
        regex: /b[i1!][t7][c<(][h#]/i,
        description: "leet-speak bitch variant",
      },
      {
        regex: /f[uvw*][c<(][k]/i,
        description: "leet-speak fuck variant",
      },
      {
        regex: /[s$5]h[i1!][t7]/i,
        description: "leet-speak shit variant",
      },
      // Character separation
      {
        regex: /f[\W_]*u[\W_]*c[\W_]*k/i,
        description: "separated characters (f.u.c.k)",
      },
      {
        regex: /b[\W_]*i[\W_]*t[\W_]*c[\W_]*h/i,
        description: "separated characters (b.i.t.c.h)",
      },
      // Repeated characters
      {
        regex: /(ass){2,}/i,
        description: "repeated profanity",
      },
    ];
  }

  /**
   * Get detection statistics
   */
  getStats() {
    return {
      ...this.stats,
      cacheHitRate:
        this.stats.totalChecks > 0
          ? ((this.stats.cacheHits / this.stats.totalChecks) * 100).toFixed(2) +
            "%"
          : "0%",
      blockRate:
        this.stats.totalChecks > 0
          ? (
              ((this.stats.wordlistBlocks +
                this.stats.patternBlocks +
                this.stats.aiBlocks) /
                this.stats.totalChecks) *
              100
            ).toFixed(2) + "%"
          : "0%",
    };
  }
}

module.exports = ProfanityService;
