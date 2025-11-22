/**
 * LRU Cache - Least Recently Used Cache
 * 
 * Cache implementation that removes the least recently used items when capacity is reached.
 * Uses a hash map + doubly linked list for O(1) operations.
 * 
 * Use Case: Cache frequently checked usernames to reduce database load
 * 
 * Time Complexity:
 *   - Get: O(1)
 *   - Put: O(1)
 * 
 * Space Complexity: O(capacity)
 */

class Node {
  constructor(key, value) {
    this.key = key;
    this.value = value;
    this.prev = null;
    this.next = null;
    this.timestamp = Date.now();
  }
}

class LRUCache {
  constructor(capacity = 1000) {
    this.capacity = capacity;
    this.cache = new Map();
    this.head = new Node(0, 0); // Dummy head
    this.tail = new Node(0, 0); // Dummy tail
    this.head.next = this.tail;
    this.tail.prev = this.head;

    // Statistics
    this.stats = {
      hits: 0,
      misses: 0,
      evictions: 0,
      totalGets: 0,
      totalPuts: 0
    };
  }

  /**
   * Get value from cache
   * Returns null if not found
   */
  get(key) {
    this.stats.totalGets++;

    if (!this.cache.has(key)) {
      this.stats.misses++;
      return null;
    }

    const node = this.cache.get(key);
    this.stats.hits++;

    // Move to front (most recently used)
    this._remove(node);
    this._addToFront(node);

    return node.value;
  }

  /**
   * Put key-value pair in cache
   * Evicts LRU item if at capacity
   */
  put(key, value, ttl = null) {
    this.stats.totalPuts++;

    // If key exists, update and move to front
    if (this.cache.has(key)) {
      const node = this.cache.get(key);
      node.value = value;
      node.timestamp = Date.now();
      this._remove(node);
      this._addToFront(node);
      return;
    }

    // Create new node
    const newNode = new Node(key, value);

    // If at capacity, remove LRU item
    if (this.cache.size >= this.capacity) {
      const lru = this.tail.prev;
      this._remove(lru);
      this.cache.delete(lru.key);
      this.stats.evictions++;
    }

    // Add new node
    this.cache.set(key, newNode);
    this._addToFront(newNode);
  }

  /**
   * Check if key exists in cache
   */
  has(key) {
    return this.cache.has(key);
  }

  /**
   * Remove a node from linked list
   */
  _remove(node) {
    node.prev.next = node.next;
    node.next.prev = node.prev;
  }

  /**
   * Add node to front (most recently used position)
   */
  _addToFront(node) {
    node.next = this.head.next;
    node.prev = this.head;
    this.head.next.prev = node;
    this.head.next = node;
  }

  /**
   * Delete specific key
   */
  delete(key) {
    if (!this.cache.has(key)) {
      return false;
    }

    const node = this.cache.get(key);
    this._remove(node);
    this.cache.delete(key);
    return true;
  }

  /**
   * Clear all cache
   */
  clear() {
    this.cache.clear();
    this.head.next = this.tail;
    this.tail.prev = this.head;
    this.stats.evictions += this.cache.size;
  }

  /**
   * Get cache hit rate
   */
  getHitRate() {
    if (this.stats.totalGets === 0) return 0;
    return ((this.stats.hits / this.stats.totalGets) * 100).toFixed(2);
  }

  /**
   * Get cache statistics
   */
  getStats() {
    return {
      capacity: this.capacity,
      currentSize: this.cache.size,
      hits: this.stats.hits,
      misses: this.stats.misses,
      hitRate: this.getHitRate() + '%',
      evictions: this.stats.evictions,
      totalGets: this.stats.totalGets,
      totalPuts: this.stats.totalPuts
    };
  }

  /**
   * Get all keys in order (MRU to LRU)
   */
  getAllKeys() {
    const keys = [];
    let current = this.head.next;

    while (current !== this.tail) {
      keys.push(current.key);
      current = current.next;
    }

    return keys;
  }

  /**
   * Get current size
   */
  size() {
    return this.cache.size;
  }

  /**
   * Clean up expired entries (if TTL is implemented)
   */
  cleanup(maxAge = 3600000) { // Default 1 hour
    const now = Date.now();
    const keysToDelete = [];

    for (const [key, node] of this.cache) {
      if (now - node.timestamp > maxAge) {
        keysToDelete.push(key);
      }
    }

    keysToDelete.forEach(key => this.delete(key));
    return keysToDelete.length;
  }
}

module.exports = LRUCache;
