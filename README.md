<div align="center">

# Avail Engine

### High-performance username availability engine leveraging advanced data structures (Cuckoo Filter, Trie), multi-layer caching, and scalable system design patterns

[![Node.js](https://img.shields.io/badge/Node.js-18.x-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4.x-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![Redis](https://img.shields.io/badge/Redis-7.x-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15.x-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)

</div>

## 📋 Table of Contents

1. **[Key Features](#-key-features)**
2. **[Architecture](#️-architecture)**
3. **[Tech Stack](#️-tech-stack)**
4. **[Project Structure](#-project-structure)**
5. **[Quick Start](#-quick-start)**
6. **[API Endpoints](#-api-endpoints)**
7. **[Testing](#-testing)**
8. **[Core Components](#-core-components)**
9. **[Scaling](#-scaling-considerations)**
10. **[Additional Documentation](#-additional-documentation)**

---

## ✨ Key Features

This project provides a low-latency username availability service built with fast, production-ready building blocks.

<table>
  <tr>
    <td>
      <strong>🧠 Multi-layer caching</strong><br/>Redis + local LRU for fast hits and lower DB load.
    </td>
    <td>
      <strong>🔍 Probabilistic filters</strong><br/>Cuckoo/Bloom for very fast negative checks.
    </td>
  </tr>
  <tr>
    <td>
      <strong>🪢 Trie suggestions</strong><br/>Prefix autocomplete for quick, relevant alternatives.
    </td>
    <td>
      <strong>🛡️ Rate limiting</strong><br/>Token-bucket to protect the API from bursts.
    </td>
  </tr>
  <tr>
    <td>
      <strong>🧹 Profanity & ML checks</strong><br/>Wordlist + pattern + ML model for content safety.
    </td>
    <td>
      <strong>🔒 Safe updates & persistence</strong><br/>Postgres as source of truth + Redis locks for concurrency.
    </td>
  </tr>
  <tr>
    <td>
      <strong>📡 Observability</strong><br/>Health and metrics endpoints for monitoring.
    </td>
    <td>
      <strong>🐳 Dockerized stack</strong><br/>Compose-ready for reproducible testing and benchmarking.
    </td>
  </tr>
</table>

## 🏛️ Architecture

```mermaid
graph TD
    Client[Client Request]:::clientStyle --> RateLimiter[Rate Limiter]:::middlewareStyle
    RateLimiter --> API[API Layer<br/>Express.js]:::apiStyle

    subgraph Check [Check Availability]
        API --> Redis{Redis Cache<br/>Distributed}:::cacheStyle
        Redis -->|Hit ~2ms| Return[Return Result]:::returnStyle
        Redis -->|Miss| LRU{LRU Cache<br/>In-Memory}:::cacheStyle
        LRU -->|Hit| Return
        LRU -->|Miss| Cuckoo{Cuckoo Filter<br/>Probabilistic}:::filterStyle
        Cuckoo -->|Available| Return
        Cuckoo -->|Might Exist| DB[(PostgreSQL<br/>Database)]:::dbStyle
        DB --> Return
    end

    API --> Suggest{Suggestion<br/>Endpoint?}:::decisionStyle
    Suggest -->|Yes| Trie[Trie<br/>Autocomplete]:::trieStyle
    Trie --> Return
    Suggest -->|No| Return

    classDef clientStyle fill:#e1f5ff,stroke:#01579b,stroke-width:3px,color:#000
    classDef middlewareStyle fill:#fff3e0,stroke:#e65100,stroke-width:2px,color:#000
    classDef apiStyle fill:#f3e5f5,stroke:#4a148c,stroke-width:3px,color:#000
    classDef cacheStyle fill:#e8f5e9,stroke:#1b5e20,stroke-width:2px,color:#000
    classDef filterStyle fill:#fff9c4,stroke:#f57f17,stroke-width:2px,color:#000
    classDef dbStyle fill:#ffebee,stroke:#b71c1c,stroke-width:3px,color:#000
    classDef returnStyle fill:#e0f2f1,stroke:#004d40,stroke-width:2px,color:#000
    classDef trieStyle fill:#fce4ec,stroke:#880e4f,stroke-width:2px,color:#000
    classDef decisionStyle fill:#f0f4c3,stroke:#827717,stroke-width:2px,color:#000
```

### System design patterns

- Multi-layer caching: Redis → LRU → Probabilistic filter → Database
- Probabilistic membership: Bloom/Cuckoo filters for quick negative checks
- Trie for autocomplete / prefix suggestions
- Rate limiting (token bucket) for abuse protection
- Health endpoints for observability and graceful degradation

## 🛠️ Tech Stack

### Backend

- **Runtime**: Node.js 18.x
- **Framework**: Express.js 4.x
- **Database**: PostgreSQL 15.x (with in-memory fallback)
- **Cache**: Redis 7.x + Custom LRU implementation
- **AI/ML**: Hugging Face Transformers (Detoxify)

### DevOps

- **Containerization**: Docker + Docker Compose
- **Reverse Proxy**: Nginx
- **Testing**: Custom Node.js load testing suite

### Frontend

- Vanilla JavaScript (ES6+)
- HTML5 + CSS3
- Responsive design

---

## 📁 Project Structure

```
search-query/
├─ backend/              # Application server
│  ├─ src/
│  │  ├─ data-structures/  # bloomFilter.js, cuckooFilter.js, lruCache.js, redisCache.js, trie.js
│  │  ├─ services/         # usernameService.js, profanityService.js, detoxifyService.js
│  │  ├─ routes/           # usernameRoutes.js
│  │  └─ server.js
│  └─ package.json
├─ frontend/             # Minimal UI (index.html, app.js, styles.css)
├─ tests/                # load-test.js, performance.test.js, api.test.ps1
├─ docker-compose.yml
├─ Dockerfile
├─ BENCHMARKS.md
└─ README.md
```

---

## 🚀 Quick Start

### Option 1: Docker (Recommended)

```bash
# Start all services
docker-compose up -d

# Access the application
# Frontend: http://localhost:8080
# API: http://localhost:3000
# Redis: localhost:6379

# Stop services
docker-compose down
```

### Option 2: Local Development

**Prerequisites:** Node.js 14+, Redis (optional)

```bash
# Install dependencies
cd backend
npm install

# Configure environment
cp .env.example .env
# Edit .env with your settings

# Start server
npm start

# Open frontend
# Open frontend/index.html in browser
# Or: npx serve frontend
```

## 📡 API Endpoints

### Check Username Availability

```bash
GET /api/username/check/:username
```

<details>
<summary>Example response (click to expand)</summary>

```json
{
  "username": "john_doe",
  "available": false,
  "checkDuration": "15ms",
  "checkedAt": {
    "cache": false,
    "cuckooFilter": true,
    "database": true
  },
  "suggestions": ["john_doe123", "john_doe_2024"]
}
```

</details>

### Register Username

```bash
POST /api/username/register
Body: { "username": "new_user" }
```

<details>
<summary>Example response (click to expand)</summary>

```json
{
  "success": true,
  "username": "new_user",
  "message": "Username registered successfully"
}
```

</details>

### Get Suggestions

```bash
GET /api/username/suggest/:prefix
```

<details>
<summary>Example response (click to expand)</summary>

```json
{
  "prefix": "john",
  "suggestions": ["johnny", "johnathan", "johndoe"],
  "count": 3
}
```

</details>

### System Statistics

```bash
GET /api/stats
```

<details>
<summary>Example response (click to expand)</summary>

```json
{
  "totalChecks": 1500,
  "cacheHitRate": "82.5%",
  "cuckooFilterEfficiency": "94.3%",
  "averageResponseTime": "23ms"
}
```

</details>

### Health Check

```bash
GET /api/health
```

<details>
<summary>Example response (click to expand)</summary>

```json
{
  "status": "healthy",
  "uptime": "5h 23m",
  "memory": "45.2 MB"
}
```

</details>

## 🧪 Testing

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

# Or use npm script
npm run test:load
```

### API Tests

```powershell
# Ensure server is running
cd backend
npm start

# In another terminal
cd tests
.\api.test.ps1
```

## 💡 Core Components

### 🔧 Architecture Building Blocks

| Component           | Role                                   | Why It Matters                                 | Example File                                  |
| ------------------- | -------------------------------------- | ---------------------------------------------- | --------------------------------------------- |
| API Layer (Express) | HTTP routing & orchestration           | Coordinates caching + persistence flows        | `backend/src/server.js`                       |
| Redis Cache         | Distributed hot data store             | First quick lookup; enables horizontal scaling | `backend/src/data-structures/redisCache.js`   |
| LRU Cache           | In-process micro-cache                 | Ultra-fast hits for recent items               | `backend/src/data-structures/lruCache.js`     |
| Cuckoo Filter       | Probabilistic membership (deletable)   | Fast negative checks; avoids full DB queries   | `backend/src/data-structures/cuckooFilter.js` |
| Bloom Filter        | Probabilistic membership (append-only) | Memory efficient for early rejection           | `backend/src/data-structures/bloomFilter.js`  |
| Trie                | Prefix search & suggestions            | Generates human-friendly alternatives rapidly  | `backend/src/data-structures/trie.js`         |
| Rate Limiter        | Request throttling                     | Protects core endpoints & stabilizes latency   | `backend/src/middleware/rateLimiter.js`       |
| PostgreSQL          | Persistent store                       | Authoritative record of registered usernames   | `backend/src/database/userDatabase.js`        |

### 🧠 Data Structure Summary

| Structure     | Strength                         | Trade-Off                            |
| ------------- | -------------------------------- | ------------------------------------ |
| Cuckoo Filter | High accuracy, supports deletion | Slightly more complex operations     |
| Bloom Filter  | Very memory efficient negatives  | Cannot delete entries (must rebuild) |
| Trie          | Fast prefix traversal            | Memory grows with vocabulary size    |
| LRU Cache     | O(1) get/put & eviction          | Limited to single process memory     |
| Redis         | Shared, durable cache            | Network hop vs local memory          |

## 📈 Scaling Considerations

| Current Implementation                                                                                                                                                                                              | Production Enhancements                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 💠 Multi-layer caching (Redis → LRU → filters)<br/>💠 Probabilistic filters short-circuit DB lookups<br/>💠 PostgreSQL persistence layer<br/>💠 Docker Compose reproducible stack<br/>💠 Rate limiting per endpoint | 💠 Add authentication (JWT/OAuth)<br/>💠 Load balancer (Nginx/HAProxy) & autoscaling<br/>💠 Monitoring stack (Prometheus + Grafana)<br/>💠 Kubernetes orchestration<br/>💠 CI/CD pipeline (GitHub Actions) |

## 📄 Additional Documentation

- **[BENCHMARKS.md](BENCHMARKS.md)** — Detailed performance benchmarks with testing methodology
- **[tests/README.md](tests/README.md)** — Testing documentation and guide

---
