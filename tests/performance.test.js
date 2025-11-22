/**
 * Performance Tests
 *
 * Test suite to benchmark the system and demonstrate performance improvements
 */

const UsernameService = require("../backend/src/services/usernameService");

class PerformanceTest {
  constructor() {
    this.service = new UsernameService();
    this.results = [];
  }

  /**
   * Run all performance tests
   */
  async runAllTests() {
    console.log("Starting Performance Tests\n");
    console.log("=".repeat(70));

    await this.testCachePerformance();
    await this.testCuckooFilterEfficiency();
    await this.testTrieSuggestions();
    await this.testConcurrentRequests();
    await this.testDatabaseLoadReduction();

    this.printSummary();
  }

  /**
   * Test cache hit rate
   */
  async testCachePerformance() {
    console.log("\n[Test 1] Cache Performance");
    console.log("-".repeat(70));

    const testUsernames = ["john", "alex", "mike", "sarah", "chris"];
    const iterations = 100;

    const startTime = Date.now();

    // First pass - populate cache
    for (const username of testUsernames) {
      await this.service.checkAvailability(username);
    }

    // Second pass - should hit cache
    for (let i = 0; i < iterations; i++) {
      const username = testUsernames[i % testUsernames.length];
      await this.service.checkAvailability(username);
    }

    const duration = Date.now() - startTime;
    const stats = await this.service.getSystemStats();

    console.log(
      `✓ Completed ${iterations + testUsernames.length} checks in ${duration}ms`
    );
    console.log(`✓ Cache Hit Rate: ${stats.performance.cacheHitRate}`);
    console.log(
      `✓ Average time per check: ${(duration / iterations).toFixed(2)}ms`
    );

    this.results.push({
      test: "Cache Performance",
      hitRate: stats.performance.cacheHitRate,
      avgTime: (duration / iterations).toFixed(2) + "ms",
    });
  }

  /**
   * Test Cuckoo Filter efficiency
   */
  async testCuckooFilterEfficiency() {
    console.log("\n[Test 2] Cuckoo Filter Efficiency");
    console.log("-".repeat(70));

    const testUsernames = [];

    // Generate random usernames that definitely don't exist
    for (let i = 0; i < 100; i++) {
      testUsernames.push(
        `random_user_${Math.random().toString(36).substring(7)}_${i}`
      );
    }

    const startTime = Date.now();

    for (const username of testUsernames) {
      await this.service.checkAvailability(username);
    }

    const duration = Date.now() - startTime;
    const stats = await this.service.getSystemStats();

    console.log(`✓ Checked ${testUsernames.length} non-existent usernames`);
    console.log(
      `✓ Cuckoo Filter Saves: ${stats.performance.cuckooFilterSaves}`
    );
    console.log(`✓ Database Queries: ${stats.performance.databaseQueries}`);
    console.log(`✓ Efficiency: ${stats.performance.cuckooFilterEfficiency}`);
    console.log(
      `✓ Average time: ${(duration / testUsernames.length).toFixed(2)}ms`
    );

    this.results.push({
      test: "Cuckoo Filter Efficiency",
      efficiency: stats.performance.cuckooFilterEfficiency,
      avgTime: (duration / testUsernames.length).toFixed(2) + "ms",
    });
  }

  /**
   * Test Trie-based suggestions
   */
  async testTrieSuggestions() {
    console.log("\n[Test 3] Trie Suggestions Performance");
    console.log("-".repeat(70));

    const prefixes = ["jo", "al", "mi", "sa", "ch", "test", "user", "admin"];

    const startTime = Date.now();

    const allSuggestions = [];
    for (const prefix of prefixes) {
      const result = this.service.getSuggestions(prefix, 10);
      allSuggestions.push(...result.suggestions);
    }

    const duration = Date.now() - startTime;

    console.log(`✓ Generated suggestions for ${prefixes.length} prefixes`);
    console.log(`✓ Total suggestions: ${allSuggestions.length}`);
    console.log(
      `✓ Average time per prefix: ${(duration / prefixes.length).toFixed(2)}ms`
    );
    console.log(
      `✓ Sample suggestions for "jo": ${this.service
        .getSuggestions("jo", 5)
        .suggestions.join(", ")}`
    );

    this.results.push({
      test: "Trie Suggestions",
      totalSuggestions: allSuggestions.length,
      avgTime: (duration / prefixes.length).toFixed(2) + "ms",
    });
  }

  /**
   * Test concurrent request handling
   */
  async testConcurrentRequests() {
    console.log("\n[Test 4] Concurrent Request Handling");
    console.log("-".repeat(70));

    const usernames = [];
    for (let i = 0; i < 50; i++) {
      usernames.push(`user${i}`);
      usernames.push(`test${i}`);
    }

    const startTime = Date.now();

    // Simulate concurrent requests
    const promises = usernames.map((username) =>
      this.service.checkAvailability(username)
    );

    await Promise.all(promises);

    const duration = Date.now() - startTime;
    const throughput = (usernames.length / (duration / 1000)).toFixed(2);

    console.log(`✓ Processed ${usernames.length} concurrent requests`);
    console.log(`✓ Total time: ${duration}ms`);
    console.log(`✓ Throughput: ${throughput} requests/second`);
    console.log(
      `✓ Average response time: ${(duration / usernames.length).toFixed(2)}ms`
    );

    this.results.push({
      test: "Concurrent Requests",
      throughput: throughput + " req/s",
      avgTime: (duration / usernames.length).toFixed(2) + "ms",
    });
  }

  /**
   * Test database load reduction
   */
  async testDatabaseLoadReduction() {
    console.log("\n[Test 5] Database Load Reduction");
    console.log("-".repeat(70));

    const initialStats = await this.service.getSystemStats();
    const initialDbQueries = initialStats.performance.databaseQueries;

    // Mix of existing and new usernames
    const testUsernames = [
      "john",
      "alex",
      "mike",
      "sarah",
      "chris", // Existing
      "john",
      "alex",
      "mike", // Repeat (cache hit)
      "newuser1",
      "newuser2",
      "newuser3", // New (filter save)
      "john",
      "alex", // Repeat again (cache hit)
    ];

    for (const username of testUsernames) {
      await this.service.checkAvailability(username);
    }

    const finalStats = await this.service.getSystemStats();
    const dbQueriesUsed =
      finalStats.performance.databaseQueries - initialDbQueries;
    const reduction = (
      (1 - dbQueriesUsed / testUsernames.length) *
      100
    ).toFixed(2);

    console.log(`✓ Total checks: ${testUsernames.length}`);
    console.log(`✓ Database queries: ${dbQueriesUsed}`);
    console.log(`✓ Queries saved: ${testUsernames.length - dbQueriesUsed}`);
    console.log(`✓ Database load reduction: ${reduction}%`);
    console.log(
      `✓ Cache hits: ${
        finalStats.performance.cacheHits - initialStats.performance.cacheHits
      }`
    );
    console.log(
      `✓ Filter saves: ${
        finalStats.performance.cuckooFilterSaves -
        initialStats.performance.cuckooFilterSaves
      }`
    );

    this.results.push({
      test: "Database Load Reduction",
      reduction: reduction + "%",
      queriesSaved: testUsernames.length - dbQueriesUsed,
    });
  }

  /**
   * Print test summary
   */
  printSummary() {
    console.log("\n" + "=".repeat(70));
    console.log("PERFORMANCE TEST SUMMARY");
    console.log("=".repeat(70));

    this.results.forEach((result, index) => {
      console.log(`\n${index + 1}. ${result.test}`);
      Object.keys(result).forEach((key) => {
        if (key !== "test") {
          console.log(`   ${key}: ${result[key]}`);
        }
      });
    });

    console.log("\n" + "=".repeat(70));
    console.log("All tests completed successfully!\n");
  }
}

// Run tests if executed directly
if (require.main === module) {
  const test = new PerformanceTest();
  test.runAllTests().catch(console.error);
}

module.exports = PerformanceTest;
