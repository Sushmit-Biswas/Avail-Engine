/**
 * Cuckoo Filter - Probabilistic Data Structure with Deletion Support
 *
 * Unlike Bloom Filter, Cuckoo Filter supports:
 * - Deletions (removes items)
 * - Better space efficiency
 * - Guaranteed O(1) lookup time
 *
 * Use case: Track taken usernames with ability to free them when deleted
 *
 * How it works:
 * - Uses two hash functions to find two possible bucket positions
 * - Each bucket holds multiple fingerprints (partial hashes)
 * - If both buckets full, "kicks out" existing item (cuckoo hashing)
 * - Supports deletion by removing fingerprint from bucket
 */

class CuckooFilter {
  constructor(capacity = 100000, bucketSize = 4, fingerprintSize = 8) {
    this.capacity = capacity;
    this.bucketSize = bucketSize; // Number of fingerprints per bucket
    this.fingerprintSize = fingerprintSize; // Bits for fingerprint
    this.numBuckets = Math.ceil(capacity / bucketSize);

    // Initialize buckets - each bucket is an array of fingerprints
    this.buckets = Array(this.numBuckets)
      .fill(null)
      .map(() => []);

    // Statistics
    this.stats = {
      itemCount: 0,
      totalAdds: 0,
      totalDeletes: 0,
      totalChecks: 0,
      kicks: 0, // Number of times we had to kick out items
      failures: 0, // Failed insertions
    };

    this.maxKicks = 500; // Maximum relocation attempts before declaring failure
  }

  /**
   * Generate fingerprint from item
   */
  _fingerprint(item) {
    let hash = 0;
    const str = String(item).toLowerCase().trim();

    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash = hash & hash; // Convert to 32-bit integer
    }

    // Use only fingerprintSize bits
    const mask = (1 << this.fingerprintSize) - 1;
    const fingerprint = hash & mask || 1; // Ensure non-zero

    return fingerprint;
  }

  /**
   * Primary hash function - determines first bucket
   */
  _hash1(item) {
    let hash = 5381;
    const str = String(item).toLowerCase().trim();

    for (let i = 0; i < str.length; i++) {
      hash = (hash << 5) + hash + str.charCodeAt(i);
    }

    return Math.abs(hash) % this.numBuckets;
  }

  /**
   * Secondary hash function - determines alternate bucket
   * Uses fingerprint to ensure we can compute alternate bucket without storing original item
   */
  _hash2(index1, fingerprint) {
    // XOR-based alternate index calculation
    const hash = index1 ^ this._fingerprintHash(fingerprint);
    return Math.abs(hash) % this.numBuckets;
  }

  /**
   * Hash the fingerprint itself
   */
  _fingerprintHash(fingerprint) {
    let hash = fingerprint;
    hash = ((hash >> 16) ^ hash) * 0x45d9f3b;
    hash = ((hash >> 16) ^ hash) * 0x45d9f3b;
    hash = (hash >> 16) ^ hash;
    return hash;
  }

  /**
   * Add an item to the filter
   * Returns true if successful, false if filter is full
   */
  add(item) {
    this.stats.totalAdds++;
    const fingerprint = this._fingerprint(item);
    const index1 = this._hash1(item);
    const index2 = this._hash2(index1, fingerprint);

    // Try to insert into first bucket
    if (this.buckets[index1].length < this.bucketSize) {
      this.buckets[index1].push(fingerprint);
      this.stats.itemCount++;
      return true;
    }

    // Try to insert into second bucket
    if (this.buckets[index2].length < this.bucketSize) {
      this.buckets[index2].push(fingerprint);
      this.stats.itemCount++;
      return true;
    }

    // Both buckets full - need to kick out existing item (cuckoo hashing)
    let currentIndex = Math.random() < 0.5 ? index1 : index2;
    let currentFingerprint = fingerprint;

    for (let i = 0; i < this.maxKicks; i++) {
      this.stats.kicks++;

      // Randomly select a fingerprint to kick out
      const kickIndex = Math.floor(Math.random() * this.bucketSize);
      const kickedFingerprint = this.buckets[currentIndex][kickIndex];

      // Replace with new fingerprint
      this.buckets[currentIndex][kickIndex] = currentFingerprint;

      // Find alternate location for kicked fingerprint
      currentFingerprint = kickedFingerprint;
      currentIndex = this._hash2(currentIndex, currentFingerprint);

      // Try to insert kicked fingerprint
      if (this.buckets[currentIndex].length < this.bucketSize) {
        this.buckets[currentIndex].push(currentFingerprint);
        this.stats.itemCount++;
        return true;
      }
    }

    // Failed to insert after max kicks - filter is too full
    this.stats.failures++;
    console.warn(
      `Cuckoo Filter: Failed to insert item after ${this.maxKicks} kicks. Filter may be too full.`
    );
    return false;
  }

  /**
   * Check if item might exist in filter
   * Returns true if possibly exists, false if definitely doesn't exist
   */
  mightContain(item) {
    this.stats.totalChecks++;
    const fingerprint = this._fingerprint(item);
    const index1 = this._hash1(item);
    const index2 = this._hash2(index1, fingerprint);

    // Check both possible buckets
    return (
      this.buckets[index1].includes(fingerprint) ||
      this.buckets[index2].includes(fingerprint)
    );
  }

  /**
   * Delete an item from the filter
   * Returns true if item was found and deleted, false otherwise
   *
   * This is the key advantage over Bloom Filter!
   */
  delete(item) {
    this.stats.totalDeletes++;
    const fingerprint = this._fingerprint(item);
    const index1 = this._hash1(item);
    const index2 = this._hash2(index1, fingerprint);

    // Try to delete from first bucket
    const idx1 = this.buckets[index1].indexOf(fingerprint);
    if (idx1 !== -1) {
      this.buckets[index1].splice(idx1, 1);
      this.stats.itemCount--;
      return true;
    }

    // Try to delete from second bucket
    const idx2 = this.buckets[index2].indexOf(fingerprint);
    if (idx2 !== -1) {
      this.buckets[index2].splice(idx2, 1);
      this.stats.itemCount--;
      return true;
    }

    // Item not found
    return false;
  }

  /**
   * Bulk add items
   */
  addBulk(items) {
    let successCount = 0;
    for (const item of items) {
      if (this.add(item)) {
        successCount++;
      }
    }
    return successCount;
  }

  /**
   * Get filter statistics
   */
  getStats() {
    const loadFactor = ((this.stats.itemCount / this.capacity) * 100).toFixed(
      2
    );
    const avgBucketOccupancy = (this.stats.itemCount / this.numBuckets).toFixed(
      2
    );

    // Estimate false positive rate based on load factor
    // Cuckoo filter FPR ≈ 2b/2^f where b = bucket size, f = fingerprint bits
    const estimatedFPR = (
      ((2 * this.bucketSize) / Math.pow(2, this.fingerprintSize)) *
      100
    ).toFixed(4);

    return {
      capacity: this.capacity,
      itemCount: this.stats.itemCount,
      numBuckets: this.numBuckets,
      bucketSize: this.bucketSize,
      fingerprintSize: this.fingerprintSize,
      loadFactor: `${loadFactor}%`,
      avgBucketOccupancy,
      estimatedFPR: `${estimatedFPR}%`,
      totalAdds: this.stats.totalAdds,
      totalDeletes: this.stats.totalDeletes,
      totalChecks: this.stats.totalChecks,
      kicks: this.stats.kicks,
      failures: this.stats.failures,
    };
  }

  /**
   * Clear all data
   */
  clear() {
    this.buckets = Array(this.numBuckets)
      .fill(null)
      .map(() => []);
    this.stats = {
      itemCount: 0,
      totalAdds: 0,
      totalDeletes: 0,
      totalChecks: 0,
      kicks: 0,
      failures: 0,
    };
  }
}

module.exports = CuckooFilter;
