/**
 * DetoxifyService
 *
 * Uses open models equivalent to Detoxify via transformers.js (@xenova/transformers)
 * to score toxicity-related categories locally (no external API calls).
 *
 * Default model: 'unitary/unbiased-toxic-roberta' (multi-label toxicity)
 * Alternative multilingual model: 'unitary/multilingual-toxic-xlm-roberta'
 */

class DetoxifyService {
  constructor() {
    this.modelName =
      process.env.DETOXIFY_MODEL || "unitary/unbiased-toxic-roberta";
    this.enabled = process.env.USE_DETOXIFY === "true";
    this.pipeline = null; // Lazy-loaded
    this.loading = null; // Promise to avoid duplicate loads
    this.cache = new Map(); // Small in-memory cache for repeated checks
  }

  isConfigured() {
    return this.enabled;
  }

  async _loadPipeline() {
    if (this.pipeline) return this.pipeline;
    if (this.loading) return this.loading;

    this.loading = (async () => {
      try {
        const { pipeline, env } = await import("@xenova/transformers");

        // Configure cache directory
        env.cacheDir = "/app/.cache";

        console.log(
          `🤖 Loading Detoxify model: ${this.modelName} (this may take a minute on first run)...`
        );

        // text-classification with topk set to null returns all labels
        const classifier = await pipeline(
          "text-classification",
          this.modelName,
          {
            quantized: true,
            // Some models are multi-label; return all labels
            topk: null,
          }
        );

        console.log("✓ Detoxify model loaded successfully");
        this.pipeline = classifier;
        return classifier;
      } catch (err) {
        console.error("DetoxifyService load error:", err.message);
        console.error("Full error:", err);
        this.enabled = false;
        return null;
      } finally {
        this.loading = null;
      }
    })();

    return this.loading;
  }

  /**
   * Analyze a short text (username) and return toxicity scores
   * @param {string} text
   * @returns {Promise<{available:boolean, scores?:Record<string,number>, maxScore?:number, maxCategory?:string, error?:string}>}
   */
  async analyze(text) {
    if (!this.enabled) {
      return { available: false, error: "Detoxify disabled" };
    }

    const key = text.toLowerCase();
    if (this.cache.has(key)) return this.cache.get(key);

    const classifier = await this._loadPipeline();
    if (!classifier) return { available: false, error: "Model not available" };

    try {
      // Some models accept a single string and return an array of {label, score}
      const output = await classifier(text, { topk: null });
      // output can be either an array or nested depending on model; normalize
      const results = Array.isArray(output)
        ? output
        : Array.isArray(output?.[0])
        ? output[0]
        : [output];

      const scores = {};
      let maxScore = 0;
      let maxCategory = null;

      for (const item of results) {
        if (!item || typeof item.label !== "string") continue;
        const label = this._normalizeLabel(item.label);
        const score =
          typeof item.score === "number"
            ? item.score
            : item?.score?.toFixed
            ? Number(item.score)
            : 0;
        scores[label] = score;
        if (score > maxScore) {
          maxScore = score;
          maxCategory = label;
        }
      }

      const result = { available: true, scores, maxScore, maxCategory };

      // bound cache size
      if (this.cache.size > 1000) {
        const firstKey = this.cache.keys().next().value;
        this.cache.delete(firstKey);
      }
      this.cache.set(key, result);
      return result;
    } catch (err) {
      console.error("Detoxify inference error:", err.message);
      return { available: false, error: err.message };
    }
  }

  _normalizeLabel(label) {
    // Normalize common variants to a consistent naming
    return label
      .toLowerCase()
      .replace("identity_hate", "identity_attack")
      .replace("toxic", "toxicity")
      .replace("severe_toxic", "severe_toxicity")
      .replace("sexual_explicit", "sexual_explicit");
  }
}

module.exports = DetoxifyService;
