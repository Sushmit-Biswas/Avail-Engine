/**
 * Bloom Filter - Probabilistic Data Structure
 *
 * NOTE: This is a reference implementation. The application uses CuckooFilter instead,
 * which provides deletion support. This file is kept for educational purposes.
 *
 * Space-efficient probabilistic data structure to test whether an element is a member of a set.
 * False positives are possible, but false negatives are not.
 *
 * Use Case: Quickly determine if a username is definitely NOT taken without database access
 *
 * Time Complexity: O(k) where k = number of hash functions
 * Space Complexity: O(m) where m = size of bit array
 *
 * Limitations: Does NOT support deletion (use CuckooFilter for that)
 */

class BloomFilter {
  constructor(size = 100000, numHashFunctions = 3) {
    this.size = size;
    this.numHashFunctions = numHashFunctions;
    this.bitArray = new Array(size).fill(0);
    this.itemCount = 0;

    // Statistics
    this.stats = {
      totalAdds: 0,
      totalChecks: 0,
      falsePositives: 0,
    };
  }

  /**
   * Hash function family - generates different hash values
   */
  _hash(item, seed) {
    let hash = seed;
    for (let i = 0; i < item.length; i++) {
      hash = ((hash << 5) - hash + item.charCodeAt(i)) & 0xffffffff;
    }
    return Math.abs(hash) % this.size;
  }

  /**
   * Add an item to the bloom filter
   */
  add(item) {
    const itemStr = item.toLowerCase().trim();

    for (let i = 0; i < this.numHashFunctions; i++) {
      const index = this._hash(itemStr, i);
      this.bitArray[index] = 1;
    }

    this.itemCount++;
    this.stats.totalAdds++;
  }

  /**
   * Check if an item might exist (or definitely doesn't exist)
   *
   * Returns:
   *   true: Item MIGHT exist (need to check database)
   *   false: Item DEFINITELY doesn't exist (save database query!)
   */
  mightContain(item) {
    const itemStr = item.toLowerCase().trim();
    this.stats.totalChecks++;

    for (let i = 0; i < this.numHashFunctions; i++) {
      const index = this._hash(itemStr, i);
      if (this.bitArray[index] === 0) {
        return false; // Definitely not in set
      }
    }

    return true; // Might be in set (could be false positive)
  }

  /**
   * Calculate false positive probability
   * Formula: (1 - e^(-kn/m))^k
   * where k = hash functions, n = items, m = bit array size
   */
  getFalsePositiveProbability() {
    const k = this.numHashFunctions;
    const n = this.itemCount;
    const m = this.size;

    const probability = Math.pow(1 - Math.exp((-k * n) / m), k);

    return (probability * 100).toFixed(2);
  }

  /**
   * Get bloom filter statistics
   */
  getStats() {
    return {
      size: this.size,
      itemCount: this.itemCount,
      hashFunctions: this.numHashFunctions,
      bitsSet: this.bitArray.filter((bit) => bit === 1).length,
      fillRatio:
        (
          (this.bitArray.filter((bit) => bit === 1).length / this.size) *
          100
        ).toFixed(2) + "%",
      falsePositiveProbability: this.getFalsePositiveProbability() + "%",
      totalChecks: this.stats.totalChecks,
      totalAdds: this.stats.totalAdds,
    };
  }

  /**
   * Add multiple items at once (bulk operation)
   */
  addBulk(items) {
    items.forEach((item) => this.add(item));
  }

  /**
   * Clear the bloom filter
   */
  clear() {
    this.bitArray = new Array(this.size).fill(0);
    this.itemCount = 0;
  }
}

module.exports = BloomFilter;
