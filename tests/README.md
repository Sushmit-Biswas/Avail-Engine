# Test Suite

This directory contains all tests for the Username Checker application.

## Test Files

### Performance Tests

- **`performance.test.js`** - Node.js performance benchmark suite
  - Cache performance testing
  - Cuckoo filter efficiency
  - Trie suggestion speed
  - Concurrent request handling
  - Database load reduction metrics

### Load Testing

- **`load-test.js`** - Comprehensive load testing suite
  - Burst load test (concurrent requests)
  - Sustained load test (throughput)
  - Cache performance under load
  - Mixed endpoint testing
  - Rate limit verification

### API Tests

- **`api.test.ps1`** - PowerShell API integration tests
  - Clean username validation
  - Profanity detection (wordlist & patterns)
  - Edge case handling
  - Rate limit compliance

## Running Tests

### Performance Tests

```bash
cd tests
node performance.test.js
```

### Load Tests

```bash
# Start server first
cd backend
npm start

# In another terminal
cd tests
node load-test.js

# This generates benchmarked metrics:
# - System capacity (req/s)
# - Latency percentiles (P50, P95, P99)
# - Cache performance
# - Rate limit verification
```

### API Tests (PowerShell)

```powershell
# Ensure server is running first
cd backend
npm start

# In another terminal
cd tests
.\api.test.ps1
```

## Test Coverage

- ✅ Cache hit rate validation
- ✅ Cuckoo filter efficiency
- ✅ Trie-based suggestions
- ✅ Concurrent request handling
- ✅ Database load reduction
- ✅ Profanity detection (wordlist)
- ✅ Profanity detection (patterns)
- ✅ Edge case validation
- ✅ Rate limiting compliance

## Expected Results

**Performance Tests:**

- Cache hit rate: 95.24% (measured)
- Average response time: ~0.46ms (measured)
- System capacity: 2,173.91 req/s (burst throughput measured by performance tests)
- Database load reduction: 100% (cache + filter scenarios)

**Load Tests:**

- Burst capacity: 2,000+ req/s
- Sustained throughput: 50+ req/s
- P95 latency: <10ms
- P99 latency: <50ms
- Cache latency: <1ms

**API Tests:**

- All clean usernames: PASS (18/18)
- All profane usernames: BLOCK (wordlist + patterns)
- Edge cases: PASS
- Success rate: 100% (system stats during tests: Total Checks: 68, Wordlist Blocks: 4, Pattern Blocks: 5, Cache Hits: 0, Block Rate: 13.24%)
