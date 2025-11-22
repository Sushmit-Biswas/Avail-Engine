/**
 * Load Testing Script
 *
 * Benchmarks system capacity, throughput, and performance under load
 * Use this to generate realistic metrics for system analysis
 */

const http = require("http");

class LoadTester {
  constructor(baseUrl = "http://localhost:3000") {
    this.baseUrl = baseUrl;
    this.results = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      totalLatency: 0,
      minLatency: Infinity,
      maxLatency: 0,
      latencies: [],
      statusCodes: {},
      startTime: 0,
      endTime: 0,
    };
  }

  /**
   * Make a single HTTP request
   */
  async makeRequest(path) {
    return new Promise((resolve) => {
      const startTime = Date.now();
      const url = new URL(path, this.baseUrl);

      const req = http.get(url, (res) => {
        let data = "";

        res.on("data", (chunk) => {
          data += chunk;
        });

        res.on("end", () => {
          const latency = Date.now() - startTime;
          resolve({
            success: res.statusCode === 200,
            statusCode: res.statusCode,
            latency: latency,
          });
        });
      });

      req.on("error", (err) => {
        const latency = Date.now() - startTime;
        resolve({
          success: false,
          statusCode: 0,
          latency: latency,
          error: err.message,
        });
      });

      req.setTimeout(5000, () => {
        req.destroy();
        resolve({
          success: false,
          statusCode: 0,
          latency: 5000,
          error: "Timeout",
        });
      });
    });
  }

  /**
   * Record result
   */
  recordResult(result) {
    this.results.totalRequests++;

    if (result.success) {
      this.results.successfulRequests++;
    } else {
      this.results.failedRequests++;
    }

    this.results.totalLatency += result.latency;
    this.results.latencies.push(result.latency);
    this.results.minLatency = Math.min(this.results.minLatency, result.latency);
    this.results.maxLatency = Math.max(this.results.maxLatency, result.latency);

    const code = result.statusCode || 0;
    this.results.statusCodes[code] = (this.results.statusCodes[code] || 0) + 1;
  }

  /**
   * Calculate percentile
   */
  getPercentile(percentile) {
    const sorted = [...this.results.latencies].sort((a, b) => a - b);
    const index = Math.ceil((percentile / 100) * sorted.length) - 1;
    return sorted[index] || 0;
  }

  /**
   * Test 1: Burst Load Test (Random/New Usernames - Bloom Filter Stress)
   */
  async testBurstLoad() {
    console.log("\n[Test 1] Burst Load (100 concurrent requests - New Usernames)");
    console.log("-".repeat(70));

    const numRequests = 100;
    const promises = [];

    this.results.startTime = Date.now();

    for (let i = 0; i < numRequests; i++) {
      // Use random timestamp to ensure unique/new usernames (Cold path/Bloom Filter)
      const username = `user_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      promises.push(this.makeRequest(`/api/username/check/${username}`));
    }

    const results = await Promise.all(promises);
    results.forEach((result) => this.recordResult(result));

    this.results.endTime = Date.now();

    this.printResults("Burst Load Test (Bloom Filter/Cold Path)");
  }

  /**
   * Test 2: Sustained Load Test
   */
  async testSustainedLoad() {
    console.log("\n[Test 2] Sustained Load (500 requests over 10 seconds)");
    console.log("-".repeat(70));

    this.resetResults();
    const numRequests = 500;
    const duration = 10000; // 10 seconds
    const interval = duration / numRequests;

    this.results.startTime = Date.now();

    for (let i = 0; i < numRequests; i++) {
      // Mix of new and potentially existing users
      const username = i % 2 === 0 ? `sustained_user${i}` : `new_user_${Date.now()}_${i}`;
      const result = await this.makeRequest(`/api/username/check/${username}`);
      this.recordResult(result);

      // Small delay to simulate sustained load
      if (i < numRequests - 1) {
        await new Promise((resolve) => setTimeout(resolve, interval));
      }
    }

    this.results.endTime = Date.now();

    this.printResults("Sustained Load Test");
  }

  /**
   * Test 3: Cache Performance Test (Warm Cache)
   */
  async testCachePerformance() {
    console.log("\n[Test 3] Cache Performance (Warm Cache - Repeated Requests)");
    console.log("-".repeat(70));

    this.resetResults();
    const numRequests = 200;
    const username = "cached_user_test";

    // Prime the cache first
    await this.makeRequest(`/api/username/check/${username}`);

    this.results.startTime = Date.now();

    for (let i = 0; i < numRequests; i++) {
      const result = await this.makeRequest(`/api/username/check/${username}`);
      this.recordResult(result);
    }

    this.results.endTime = Date.now();

    this.printResults("Cache Performance Test (Warm)");
  }

  /**
   * Test 4: Mixed Endpoint Load
   */
  async testMixedEndpoints() {
    console.log("\n[Test 4] Mixed Endpoint Load (Various endpoints)");
    console.log("-".repeat(70));

    this.resetResults();
    const endpoints = [
      "/api/username/check/john",
      "/api/username/check/alice",
      "/api/username/check/testuser",
      "/api/username/check/admin",
      "/api/stats",
      "/api/health",
    ];

    this.results.startTime = Date.now();

    const numRequests = 300;
    const promises = [];

    for (let i = 0; i < numRequests; i++) {
      const endpoint = endpoints[i % endpoints.length];
      promises.push(this.makeRequest(endpoint));
    }

    const results = await Promise.all(promises);
    results.forEach((result) => this.recordResult(result));

    this.results.endTime = Date.now();

    this.printResults("Mixed Endpoint Load Test");
  }

  /**
   * Test 5: Rate Limit Test
   */
  async testRateLimit() {
    console.log("\n[Test 5] Rate Limit Verification (Exceed limits)");
    console.log("-".repeat(70));

    this.resetResults();
    const numRequests = 60; // Check endpoint limit is 50/min

    this.results.startTime = Date.now();

    for (let i = 0; i < numRequests; i++) {
      const result = await this.makeRequest(`/api/username/test-rate-limit`);
      this.recordResult(result);

      if (result.statusCode === 429) {
        console.log(`> Rate limit triggered at request ${i + 1}`);
        break;
      }
    }

    this.results.endTime = Date.now();

    this.printResults("Rate Limit Test");
  }

  /**
   * Reset results for new test
   */
  resetResults() {
    this.results = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      totalLatency: 0,
      minLatency: Infinity,
      maxLatency: 0,
      latencies: [],
      statusCodes: {},
      startTime: 0,
      endTime: 0,
    };
  }

  /**
   * Print test results
   */
  printResults(testName) {
    const duration = (this.results.endTime - this.results.startTime) / 1000;
    const avgLatency = this.results.totalLatency / this.results.totalRequests;
    const throughput = this.results.totalRequests / duration;
    const successRate = (
      (this.results.successfulRequests / this.results.totalRequests) *
      100
    ).toFixed(2);

    console.log(`\n[Results] ${testName}:`);
    console.log("=".repeat(70));
    console.log(`Total Requests:        ${this.results.totalRequests}`);
    console.log(
      `Successful:            ${this.results.successfulRequests} (${successRate}%)`
    );
    console.log(`Failed:                ${this.results.failedRequests}`);
    console.log(`Duration:              ${duration.toFixed(2)}s`);
    console.log(`Throughput:            ${throughput.toFixed(2)} req/s`);
    console.log("\nLatency Statistics:");
    console.log(`  Average:             ${avgLatency.toFixed(2)}ms`);
    console.log(`  Minimum:             ${this.results.minLatency}ms`);
    console.log(`  Maximum:             ${this.results.maxLatency}ms`);
    console.log(`  P50 (Median):        ${this.getPercentile(50)}ms`);
    console.log(`  P95:                 ${this.getPercentile(95)}ms`);
    console.log(`  P99:                 ${this.getPercentile(99)}ms`);
    console.log("\nStatus Codes:");
    Object.entries(this.results.statusCodes).forEach(([code, count]) => {
      console.log(`  ${code}: ${count}`);
    });
  }

  /**
   * Print final summary
   */
  printFinalSummary() {
    console.log(
      "\n\n╔═══════════════════════════════════════════════════════════╗"
    );
    console.log(
      "║              LOAD TESTING - FINAL SUMMARY                 ║"
    );
    console.log(
      "╚═══════════════════════════════════════════════════════════╝\n"
    );

    console.log("[Success] All load tests completed successfully.\n");
    console.log("See individual test results above for detailed metrics.\n");
  }

  /**
   * Run all tests
   */
  async runAllTests() {
    console.log(
      "\n╔═══════════════════════════════════════════════════════════╗"
    );
    console.log(
      "║         USERNAME CHECKER - LOAD TESTING SUITE             ║"
    );
    console.log(
      "╚═══════════════════════════════════════════════════════════╝"
    );

    try {
      // Test server availability
      console.log("\n> Checking server availability...");
      const healthCheck = await this.makeRequest("/api/health");
      if (!healthCheck.success) {
        console.error("\n[Error] Server not responding at", this.baseUrl);
        console.error("Please start the server with: npm start");
        process.exit(1);
      }
      console.log("> Server is running and healthy\n");

      await this.testBurstLoad();
      await new Promise((resolve) => setTimeout(resolve, 2000)); // Cool down

      await this.testSustainedLoad();
      await new Promise((resolve) => setTimeout(resolve, 2000));

      await this.testCachePerformance();
      await new Promise((resolve) => setTimeout(resolve, 2000));

      await this.testMixedEndpoints();
      await new Promise((resolve) => setTimeout(resolve, 2000));

      await this.testRateLimit();

      this.printFinalSummary();
    } catch (error) {
      console.error("\n[Error] during load testing:", error);
      process.exit(1);
    }
  }
}

// Run tests if executed directly
if (require.main === module) {
  const baseUrl = process.argv[2] || "http://localhost:3000";
  const tester = new LoadTester(baseUrl);
  tester.runAllTests().catch(console.error);
}

module.exports = LoadTester;
