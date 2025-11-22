/**
 * Trie (Prefix Tree) - Efficient String Storage and Retrieval
 *
 * Ordered tree data structure used to store strings where all descendants of a node
 * have a common prefix associated with that node.
 *
 * Use Case: Autocomplete, username suggestions, prefix-based search
 *
 * Time Complexity:
 *   - Insert: O(m) where m = length of word
 *   - Search: O(m) where m = length of word
 *   - Prefix Search: O(p + n) where p = prefix length, n = number of results
 *
 * Space Complexity: O(ALPHABET_SIZE * N * M) where N = number of words, M = avg length
 */

class TrieNode {
  constructor() {
    this.children = new Map();
    this.isEndOfWord = false;
    this.word = null; // Store complete word at end node
    this.frequency = 0; // For ranking suggestions
  }
}

class Trie {
  constructor() {
    this.root = new TrieNode();
    this.wordCount = 0;
  }

  /**
   * Insert a word into the trie
   */
  insert(word, frequency = 1) {
    const wordLower = word.toLowerCase().trim();
    let node = this.root;

    for (const char of wordLower) {
      if (!node.children.has(char)) {
        node.children.set(char, new TrieNode());
      }
      node = node.children.get(char);
    }

    if (!node.isEndOfWord) {
      this.wordCount++;
    }

    node.isEndOfWord = true;
    node.word = wordLower;
    node.frequency = frequency;
  }

  /**
   * Delete a word from the trie
   * Returns true if word was deleted, false if not found
   */
  delete(word) {
    const wordLower = word.toLowerCase().trim();

    const deleted = this._deleteRecursive(this.root, wordLower, 0);
    if (deleted) {
      this.wordCount--;
    }
    return deleted;
  }

  /**
   * Recursive helper for deletion
   */
  _deleteRecursive(node, word, index) {
    if (index === word.length) {
      // Reached end of word
      if (!node.isEndOfWord) {
        return false; // Word doesn't exist
      }

      node.isEndOfWord = false;
      node.word = null;
      node.frequency = 0;

      // Return true if node has no children (can be deleted)
      return node.children.size === 0;
    }

    const char = word[index];
    const childNode = node.children.get(char);

    if (!childNode) {
      return false; // Word doesn't exist
    }

    const shouldDeleteChild = this._deleteRecursive(childNode, word, index + 1);

    if (shouldDeleteChild) {
      node.children.delete(char);
      // Return true if current node has no children and is not end of another word
      return node.children.size === 0 && !node.isEndOfWord;
    }

    return false;
  }

  /**
   * Search for exact word match
   */
  search(word) {
    const wordLower = word.toLowerCase().trim();
    let node = this.root;

    for (const char of wordLower) {
      if (!node.children.has(char)) {
        return false;
      }
      node = node.children.get(char);
    }

    return node.isEndOfWord;
  }

  /**
   * Check if any word starts with the given prefix
   */
  startsWith(prefix) {
    const prefixLower = prefix.toLowerCase().trim();
    let node = this.root;

    for (const char of prefixLower) {
      if (!node.children.has(char)) {
        return false;
      }
      node = node.children.get(char);
    }

    return true;
  }

  /**
   * Get all words with given prefix (for autocomplete)
   */
  getWordsWithPrefix(prefix, maxResults = 10) {
    const prefixLower = prefix.toLowerCase().trim();
    let node = this.root;

    // Navigate to prefix end
    for (const char of prefixLower) {
      if (!node.children.has(char)) {
        return [];
      }
      node = node.children.get(char);
    }

    // Collect all words from this point
    const results = [];
    this._collectWords(node, results, maxResults);

    // Sort by frequency (most popular first)
    return results
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, maxResults)
      .map((item) => item.word);
  }

  /**
   * Helper method to collect words via DFS
   */
  _collectWords(node, results, maxResults) {
    if (results.length >= maxResults) {
      return;
    }

    if (node.isEndOfWord) {
      results.push({
        word: node.word,
        frequency: node.frequency,
      });
    }

    for (const [char, childNode] of node.children) {
      this._collectWords(childNode, results, maxResults);
    }
  }

  /**
   * Generate username suggestions based on taken username
   */
  generateAlternatives(username, existingUsernames = []) {
    const alternatives = [];
    const base = username.toLowerCase().trim();

    // Strategy 1: Add numbers
    for (let i = 1; i <= 5; i++) {
      const suffix = Math.floor(Math.random() * 1000);
      alternatives.push(`${base}${suffix}`);
    }

    // Strategy 2: Add year
    const currentYear = new Date().getFullYear();
    alternatives.push(`${base}_${currentYear}`);
    alternatives.push(`${base}${currentYear}`);

    // Strategy 3: Add common suffixes
    const suffixes = ["_official", "_real", "_original", "x", "the_", "im_"];
    suffixes.forEach((suffix) => {
      if (
        suffix.startsWith("_") ||
        suffix.startsWith("the_") ||
        suffix.startsWith("im_")
      ) {
        alternatives.push(`${suffix}${base}`);
      } else {
        alternatives.push(`${base}${suffix}`);
      }
    });

    // Strategy 4: Character substitutions
    const substitutions = {
      a: ["4", "@"],
      e: ["3"],
      i: ["1"],
      o: ["0"],
      s: ["5"],
    };

    let substituted = base;
    for (const [char, replacements] of Object.entries(substitutions)) {
      if (base.includes(char) && Math.random() > 0.5) {
        const replacement =
          replacements[Math.floor(Math.random() * replacements.length)];
        substituted = substituted.replace(char, replacement);
      }
    }
    if (substituted !== base) {
      alternatives.push(substituted);
    }

    // Filter out already taken usernames and return unique
    const unique = [...new Set(alternatives)]
      .filter((alt) => !existingUsernames.includes(alt))
      .slice(0, 5);

    return unique;
  }

  /**
   * Get trie statistics
   */
  getStats() {
    return {
      wordCount: this.wordCount,
      estimatedNodes: this._countNodes(this.root),
      depth: this._getMaxDepth(this.root, 0),
    };
  }

  _countNodes(node) {
    let count = 1;
    for (const child of node.children.values()) {
      count += this._countNodes(child);
    }
    return count;
  }

  _getMaxDepth(node, currentDepth) {
    if (node.children.size === 0) {
      return currentDepth;
    }

    let maxDepth = currentDepth;
    for (const child of node.children.values()) {
      const depth = this._getMaxDepth(child, currentDepth + 1);
      maxDepth = Math.max(maxDepth, depth);
    }
    return maxDepth;
  }

  /**
   * Bulk insert for efficiency
   */
  insertBulk(words) {
    words.forEach((word) => {
      if (typeof word === "string") {
        this.insert(word);
      } else if (word.word) {
        this.insert(word.word, word.frequency || 1);
      }
    });
  }
}

module.exports = Trie;
