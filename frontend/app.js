/**
 * Frontend Application - Avail Engine UI
 *
 * Interactive UI for the Avail Engine username availability service
 */

// Auto-detect API URL based on environment
const API_BASE_URL =
  window.location.hostname === "localhost" && window.location.port === "8080"
    ? "/api" // Docker environment (served via nginx on port 8080)
    : "http://localhost:3000/api"; // Local development (direct file access)

// DOM Elements
const usernameInput = document.getElementById("usernameInput");
const checkButton = document.getElementById("checkButton");
const resultContainer = document.getElementById("resultContainer");
const resultCard = document.getElementById("resultCard");
const suggestionsContainer = document.getElementById("suggestionsContainer");
const suggestionsList = document.getElementById("suggestionsList");
const autocompleteContainer = document.getElementById("autocompleteContainer");
const autocompleteList = document.getElementById("autocompleteList");
const checkPathViz = document.getElementById("checkPathViz");
const refreshStatsBtn = document.getElementById("refreshStatsBtn");
const systemStats = document.getElementById("systemStats");
const newUsernameInput = document.getElementById("newUsernameInput");

// State
let debounceTimer;
let currentRequest;
let statsRefreshInterval;

// Initialize
document.addEventListener("DOMContentLoaded", () => {
  initializeApp();
});

function initializeApp() {
  // Event listeners
  checkButton.addEventListener("click", handleCheck);
  document
    .getElementById("registerButton")
    .addEventListener("click", handleRegister);
  document
    .getElementById("deleteButton")
    .addEventListener("click", handleDelete);
  document
    .getElementById("updateButton")
    .addEventListener("click", handleUpdate);
  usernameInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") handleCheck();
  });
  usernameInput.addEventListener("input", handleAutocomplete);
  refreshStatsBtn.addEventListener("click", loadSystemStats);

  // Load initial stats
  loadSystemStats();
  loadMetrics();

  // Auto-refresh metrics every 5 seconds
  setInterval(loadMetrics, 5000);

  // Auto-refresh system stats every 10 seconds
  statsRefreshInterval = setInterval(loadSystemStats, 10000);

  console.log("App initialized");
}

/**
 * Handle username availability check
 */
async function handleCheck() {
  const username = usernameInput.value.trim();

  if (!username) {
    showError("Please enter a username");
    return;
  }

  if (!validateUsername(username)) {
    showError(
      "Invalid username format. Use 3-20 characters, a-z, 0-9, underscore only."
    );
    return;
  }

  // Show loading state
  checkButton.disabled = true;
  checkButton.innerHTML = "<span>Checking...</span>";
  hideAutocomplete();

  try {
    const startTime = Date.now();
    const response = await fetch(`${API_BASE_URL}/username/check/${username}`);
    const data = await response.json();
    const clientTime = Date.now() - startTime;

    console.log("Check result:", data);

    // Display result
    displayResult(data, clientTime);

    // Update metrics
    loadMetrics();
  } catch (error) {
    console.error("Error checking username:", error);
    showError("Failed to check username. Is the server running?");
  } finally {
    checkButton.disabled = false;
    checkButton.innerHTML = "<span>Check Availability</span>";
  }
}

/**
 * Display check result
 */
function displayResult(data, clientTime) {
  resultContainer.classList.remove("hidden");

  // Check for policy violation
  if (data.reason === "violates_community_guidelines") {
    resultCard.className = "result-card error";
    resultCard.innerHTML = `
        <div class="result-header">
            <div class="result-icon">
                <span class="material-symbols-outlined icon-error">block</span>
            </div>
            <div class="result-title">
                <h3>Username Not Allowed</h3>
                <p class="status-text">Policy Violation</p>
            </div>
        </div>
        <div class="result-details">
            <p style="margin-bottom: 10px;"><strong>Username violates community guidelines</strong></p>
            <p style="color: #666; margin-bottom: 10px;">
                The username "${escapeHtml(
                  usernameInput.value
                )}" violates our community guidelines.
                Please choose a different name that is respectful and appropriate.
            </p>
            ${
              data.profanityDetails
                ? `
            <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid #ddd; font-size: 0.85em; color: #888;">
                <p>Detection Method: ${
                  data.profanityDetails.method === "ai"
                    ? "AI"
                    : data.profanityDetails.method.charAt(0).toUpperCase() +
                      data.profanityDetails.method
                        .slice(1)
                        .replace("wordlist", "Wordlist")
                        .replace("pattern", "Pattern")
                }</p>
                <p>Confidence: ${Math.round(
                  data.profanityDetails.confidence * 100
                )}%</p>
                ${
                  data.profanityDetails.explanation
                    ? `<p>${escapeHtml(data.profanityDetails.explanation)}</p>`
                    : ""
                }
            </div>
            `
                : ""
            }
        </div>
    `;

    // Hide suggestions and check path for policy violations
    suggestionsContainer.classList.add("hidden");
    checkPathViz.classList.add("hidden");

    resultContainer.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }

  const available = data.available;
  const statusClass = available ? "available" : "taken";
  const statusIcon = available
    ? '<span class="material-symbols-outlined icon-success">check_circle</span>'
    : '<span class="material-symbols-outlined icon-error">cancel</span>';
  const statusText = available ? "Available" : "Already Taken";

  resultCard.className = `result-card ${statusClass}`;
  resultCard.innerHTML = `
        <div class="result-header">
            <div class="result-icon">${statusIcon}</div>
            <div class="result-title">
                <h3>${data.username}</h3>
                <p class="status-text">${statusText}</p>
            </div>
        </div>
        <div class="result-details">
            <div class="detail-item">
                <span class="detail-label">Source:</span>
                <span class="detail-value">
                    ${getSourceBadge(data.source)}
                </span>
            </div>
            <div class="detail-item">
                <span class="detail-label tooltip" data-tooltip="Backend processing time (cache/filter/database lookup)">Server Time:</span>
                <span class="detail-value">${data.checkDuration}</span>
            </div>
            <div class="detail-item">
                <span class="detail-label tooltip" data-tooltip="Complete round-trip time (client → server → client)">Total Time:</span>
                <span class="detail-value">${clientTime}ms</span>
            </div>
        </div>
    `;

  // Show check path visualization
  if (data.checkedAt) {
    visualizeCheckPath(data.checkedAt, data.source);
  }

  // Show suggestions if username is taken
  if (!available && data.suggestions && data.suggestions.length > 0) {
    displaySuggestions(data.suggestions);
  } else {
    suggestionsContainer.classList.add("hidden");
  }

  // Smooth scroll to result
  resultContainer.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/**
 * Get source badge HTML
 */
function getSourceBadge(source) {
  const badges = {
    cache:
      '<span class="badge badge-cache"><span class="material-symbols-outlined">memory</span> Cache</span>',
    "cuckoo-filter":
      '<span class="badge badge-bloom"><span class="material-symbols-outlined">filter_alt</span> Cuckoo Filter</span>',
    database:
      '<span class="badge badge-db"><span class="material-symbols-outlined">database</span> Database</span>',
  };
  return badges[source] || source;
}

/**
 * Visualize the check path
 */
function visualizeCheckPath(checkedAt, source) {
  if (!checkedAt) {
    checkPathViz.classList.add("hidden");
    return;
  }

  checkPathViz.classList.remove("hidden");

  const steps = {
    cache: document.getElementById("step-cache"),
    cuckoo: document.getElementById("step-cuckoo"),
    db: document.getElementById("step-db"),
  };

  // Reset all steps
  Object.values(steps).forEach((step) => {
    step.className = "path-step";
    step.querySelector(".step-status").textContent = "-";
  });

  // Highlight path
  if (checkedAt.cache) {
    steps.cache.classList.add("active", "success");
    steps.cache.querySelector(".step-status").innerHTML =
      '<span class="material-symbols-outlined">check</span> Hit';
  } else {
    steps.cache.classList.add("active", "skip");
    steps.cache.querySelector(".step-status").innerHTML =
      '<span class="material-symbols-outlined">radio_button_unchecked</span> Miss';
  }

  if (checkedAt.bloomFilter) {
    steps.cuckoo.classList.add("active");
    if (source === "cuckoo-filter") {
      steps.cuckoo.classList.add("success");
      steps.cuckoo.querySelector(".step-status").innerHTML =
        '<span class="material-symbols-outlined icon-success">check_circle</span> Available';
    } else {
      steps.cuckoo.classList.add("maybe");
      steps.cuckoo.querySelector(".step-status").innerHTML =
        '<span class="material-symbols-outlined icon-warning">help</span> Might exist';
    }
  }

  if (checkedAt.database) {
    steps.db.classList.add("active", "success");
    steps.db.querySelector(".step-status").innerHTML =
      '<span class="material-symbols-outlined">check</span> Verified';
  }
}

/**
 * Display username suggestions
 */
function displaySuggestions(suggestions) {
  suggestionsContainer.classList.remove("hidden");
  suggestionsList.innerHTML = suggestions
    .map(
      (suggestion) => `
        <button class="suggestion-item" onclick="selectSuggestion('${suggestion}')">
            <span class="suggestion-name">${suggestion}</span>
            <span class="suggestion-action">Check →</span>
        </button>
    `
    )
    .join("");
}

/**
 * Select a suggestion
 */
function selectSuggestion(username) {
  usernameInput.value = username;
  handleCheck();
}
window.selectSuggestion = selectSuggestion; // Make it globally accessible

/**
 * Handle autocomplete
 */
function handleAutocomplete() {
  const value = usernameInput.value.trim();

  clearTimeout(debounceTimer);

  if (value.length < 2) {
    hideAutocomplete();
    return;
  }

  debounceTimer = setTimeout(async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/username/suggest/${value}?limit=5`
      );
      const data = await response.json();

      if (data.suggestions && data.suggestions.length > 0) {
        displayAutocomplete(data.suggestions);
      } else {
        hideAutocomplete();
      }
    } catch (error) {
      console.error("Autocomplete error:", error);
      hideAutocomplete();
    }
  }, 300);
}

/**
 * Display autocomplete suggestions
 */
function displayAutocomplete(suggestions) {
  autocompleteContainer.classList.remove("hidden");
  autocompleteList.innerHTML = suggestions
    .map(
      (suggestion) => `
        <div class="autocomplete-item" onclick="selectSuggestion('${suggestion}')">
            ${highlightMatch(suggestion, usernameInput.value)}
        </div>
    `
    )
    .join("");
}

/**
 * Hide autocomplete
 */
function hideAutocomplete() {
  autocompleteContainer.classList.add("hidden");
}

/**
 * Highlight matching part in autocomplete
 */
function highlightMatch(text, query) {
  const index = text.toLowerCase().indexOf(query.toLowerCase());
  if (index === -1) return text;

  return (
    text.substring(0, index) +
    "<strong>" +
    text.substring(index, index + query.length) +
    "</strong>" +
    text.substring(index + query.length)
  );
}

/**
 * Load performance metrics
 */
async function loadMetrics() {
  try {
    const response = await fetch(`${API_BASE_URL}/metrics`);
    const metrics = await response.json();

    document.getElementById("responseTime").textContent = metrics.responseTime;
    document.getElementById("cacheHitRate").textContent = metrics.cacheHitRate;
    document.getElementById("cuckooFilterEff").textContent =
      metrics.cuckooFilterEfficiency;
    document.getElementById("dbReduction").textContent =
      metrics.databaseQueryReduction;
  } catch (error) {
    console.error("Failed to load metrics:", error);
  }
}

/**
 * Load system statistics
 */
async function loadSystemStats() {
  try {
    refreshStatsBtn.disabled = true;
    refreshStatsBtn.innerHTML =
      '<span class="material-symbols-outlined">refresh</span> Loading...';

    const response = await fetch(`${API_BASE_URL}/stats`);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const stats = await response.json();

    if (!stats || !stats.overview) {
      throw new Error("Invalid stats data received");
    }

    displaySystemStats(stats);
  } catch (error) {
    console.error("Failed to load stats:", error);
    console.error("Error details:", error.message);
    systemStats.innerHTML = `<p class="error">Failed to load statistics: ${error.message}</p>`;
  } finally {
    refreshStatsBtn.disabled = false;
    refreshStatsBtn.innerHTML =
      '<span class="material-symbols-outlined">refresh</span> Refresh';
  }
}

/**
 * Display system statistics
 */
function displaySystemStats(stats) {
  console.log("Displaying stats:", stats);

  // Validate stats object
  if (!stats || !stats.lruCache || !stats.redisCache) {
    console.error("Invalid stats structure:", stats);
    throw new Error("Missing required stats properties");
  }

  systemStats.innerHTML = `
        <div class="stats-grid">
            <div class="stat-group">
                <h3><span class="material-symbols-outlined">analytics</span> Overview</h3>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Total username availability checks performed">Total Checks:</span>
                    <strong>${stats.overview.totalChecks}</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Average response time across all requests">Avg Response:</span>
                    <strong>${stats.overview.averageResponseTime}</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Server uptime since last restart">Uptime:</span>
                    <strong>${stats.overview.uptime}</strong>
                </div>
            </div>

            <div class="stat-group">
                <h3><span class="material-symbols-outlined">bolt</span> Performance</h3>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Percentage of requests served from cache (Redis + LRU)">Cache Hit Rate:</span>
                    <strong class="text-success">${
                      stats.performance.cacheHitRate
                    }</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Requests filtered out before database check">Cuckoo Filter:</span>
                    <strong class="text-success">${
                      stats.performance.cuckooFilterEfficiency
                    }</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Total database queries executed this session">DB Queries:</span>
                    <strong>${stats.performance.databaseQueries}</strong>
                </div>
            </div>

            <div class="stat-group">
                <h3><span class="material-symbols-outlined">memory</span> LRU Cache</h3>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Current items stored / Maximum capacity">Size:</span>
                    <strong>${stats.lruCache.currentSize}/${
    stats.lruCache.capacity
  }</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Successful cache lookups">Hits:</span>
                    <strong>${stats.lruCache.hits}</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Items removed to make space for new entries">Evictions:</span>
                    <strong>${stats.lruCache.evictions}</strong>
                </div>
            </div>

            <div class="stat-group">
                <h3><span class="material-symbols-outlined">cloud_sync</span> Redis Cache</h3>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Connection status to Redis server">Status:</span>
                    <strong class="${
                      stats.redisCache.connected ? "text-success" : "text-error"
                    }">
                        ${
                          stats.redisCache.connected
                            ? '<span class="material-symbols-outlined icon-success">check_circle</span> Connected'
                            : '<span class="material-symbols-outlined icon-error">cancel</span> Disconnected'
                        }
                    </strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Percentage of successful Redis cache hits">Hit Rate:</span>
                    <strong>${stats.redisCache.hitRate || "N/A"}</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Total requests handled by Redis">Total Requests:</span>
                    <strong>${stats.redisCache.totalRequests || 0}</strong>
                </div>
            </div>
        </div>

        <div class="stats-grid stats-grid-secondary">
            <div class="stat-group">
                <h3><span class="material-symbols-outlined">filter_alt</span> Cuckoo Filter</h3>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Number of usernames stored in the filter">Items:</span>
                    <strong>${stats.cuckooFilter.itemCount}</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Percentage of buckets filled (capacity utilization)">Load Factor:</span>
                    <strong>${stats.cuckooFilter.loadFactor}</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Rate of incorrect 'exists' responses (false alarms)">False Positive:</span>
                    <strong>${stats.cuckooFilter.estimatedFPR}</strong>
                </div>
            </div>

            <div class="stat-group">
                <h3><span class="material-symbols-outlined">account_tree</span> Trie</h3>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Total usernames stored in the Trie">Words:</span>
                    <strong>${stats.trie.wordCount}</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Total tree nodes created (one per character)">Nodes:</span>
                    <strong>${stats.trie.estimatedNodes}</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Longest username length in the tree">Max Depth:</span>
                    <strong>${stats.trie.depth}</strong>
                </div>
            </div>

            <div class="stat-group">
                <h3><span class="material-symbols-outlined">database</span> Database</h3>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Total active usernames in PostgreSQL">Total Users:</span>
                    <strong>${stats.database.totalUsers || "N/A"}</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Total database queries executed">Queries:</span>
                    <strong>${stats.database.totalQueries || "N/A"}</strong>
                </div>
                <div class="stat-item">
                    <span class="tooltip" data-tooltip="Average time to execute a database query">Avg Query Time:</span>
                    <strong>${stats.database.avgQueryTime || "N/A"}</strong>
                </div>
            </div>
        </div>

        <div class="efficiency-highlight">
            <h3><span class="material-symbols-outlined">target</span> System Efficiency</h3>
            <p class="efficiency-value">${stats.efficiency.value}</p>
            <p class="efficiency-desc">${stats.efficiency.impact}</p>
        </div>
    `;
}

/**
 * Validate username format
 */
function validateUsername(username) {
  const regex = /^[a-z0-9_]{3,20}$/;
  return regex.test(username);
}

/**
 * Show error message
 */
function showError(message) {
  resultContainer.classList.remove("hidden");
  resultCard.className = "result-card error";
  resultCard.innerHTML = `
        <div class="result-header">
            <div class="result-icon"><span class="material-symbols-outlined icon-warning">warning</span></div>
            <div class="result-title">
                <h3>Error</h3>
                <p class="status-text">${message}</p>
            </div>
        </div>
    `;
  suggestionsContainer.classList.add("hidden");
  checkPathViz.classList.add("hidden");
}

/**
 * Handle username registration
 */
async function handleRegister() {
  const username = usernameInput.value.trim();

  if (!username) {
    showError("Please enter a username to register");
    return;
  }

  if (!validateUsername(username)) {
    showError(
      "Invalid username format. Use 3-20 characters, a-z, 0-9, underscore only."
    );
    return;
  }

  const registerButton = document.getElementById("registerButton");
  registerButton.disabled = true;
  registerButton.innerHTML =
    '<span class="material-symbols-outlined">hourglass_empty</span> Registering...';

  try {
    const response = await fetch(`${API_BASE_URL}/username/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ username }),
    });

    const data = await response.json();

    if (data.success) {
      resultContainer.classList.remove("hidden");
      resultCard.className = "result-card available";
      resultCard.innerHTML = `
        <div class="result-header">
          <div class="result-icon"><span class="material-symbols-outlined icon-success">check_circle</span></div>
          <div class="result-title">
            <h3>Registration Successful</h3>
            <p class="username-display">${username}</p>
          </div>
        </div>
        <div class="result-details">
          <div class="detail-item">
            <span class="detail-label">Query Time:</span>
            <span class="detail-value">${data.queryTime}ms</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Total Time:</span>
            <span class="detail-value">${data.totalTime}</span>
          </div>
        </div>
      `;
      loadMetrics();
      loadSystemStats();
    } else {
      showError(data.message || "Registration failed");
    }
  } catch (error) {
    console.error("Registration error:", error);
    showError("Failed to register username. Server error.");
  } finally {
    registerButton.disabled = false;
    registerButton.innerHTML =
      '<span class="material-symbols-outlined">person_add</span> Register Username';
  }
}

/**
 * Handle username deletion
 */
async function handleDelete() {
  const username = usernameInput.value.trim();

  if (!username) {
    showError("Please enter a username to delete");
    return;
  }

  if (!validateUsername(username)) {
    showError(
      "Invalid username format. Use 3-20 characters, a-z, 0-9, underscore only."
    );
    return;
  }

  // Ensure username exists before attempting deletion
  try {
    const checkResp = await fetch(`${API_BASE_URL}/username/check/${username}`);
    const checkJson = await checkResp.json();
    if (checkJson.available) {
      showError(`Username "${username}" does not exist.`);
      return;
    }
  } catch (err) {
    console.error("Existence pre-check failed:", err);
    showError("Couldn't verify existence. Please try again.");
    return;
  }

  if (!confirm(`Are you sure you want to delete username "${username}"?`)) {
    return;
  }

  const deleteButton = document.getElementById("deleteButton");
  deleteButton.disabled = true;
  deleteButton.innerHTML =
    '<span class="material-symbols-outlined">hourglass_empty</span> Deleting...';

  try {
    const response = await fetch(`${API_BASE_URL}/username/${username}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.message || `HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.success) {
      resultContainer.classList.remove("hidden");
      resultCard.className = "result-card taken";
      resultCard.innerHTML = `
        <div class="result-header">
          <div class="result-icon"><span class="material-symbols-outlined icon-error">delete</span></div>
          <div class="result-title">
            <h3>Deletion Successful</h3>
            <p class="username-display">${username}</p>
          </div>
        </div>
        <div class="result-details">
          <div class="detail-item">
            <span class="detail-label">Query Time:</span>
            <span class="detail-value">${data.queryTime}ms</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Total Time:</span>
            <span class="detail-value">${data.totalTime}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Cache Invalidation:</span>
            <span class="detail-value">Complete (Cuckoo Filter, Trie, LRU, Redis)</span>
          </div>
        </div>
      `;
      loadMetrics();
      loadSystemStats();
    } else {
      showError(data.message || "Deletion failed");
    }
  } catch (error) {
    console.error("Deletion error:", error);
    showError("Failed to delete username. Server error.");
  } finally {
    deleteButton.disabled = false;
    deleteButton.innerHTML =
      '<span class="material-symbols-outlined">delete</span> Delete Username';
  }
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// Close autocomplete when clicking outside
document.addEventListener("click", (e) => {
  if (!autocompleteContainer.contains(e.target) && e.target !== usernameInput) {
    hideAutocomplete();
  }
});

console.log("Username Checker App loaded");

/**
 * Handle username update (rename)
 */
async function handleUpdate() {
  const oldUsername = usernameInput.value.trim();
  const newUsername = newUsernameInput.value.trim();

  if (!oldUsername || !newUsername) {
    showError("Enter both current and new username");
    return;
  }
  if (!validateUsername(oldUsername) || !validateUsername(newUsername)) {
    showError("Usernames must be 3-20 chars: a-z, 0-9, underscore");
    return;
  }
  if (oldUsername === newUsername) {
    showError("New username must be different");
    return;
  }

  // Pre-checks: old must exist, new must be available
  try {
    const [oldResp, newResp] = await Promise.all([
      fetch(`${API_BASE_URL}/username/check/${oldUsername}`),
      fetch(`${API_BASE_URL}/username/check/${newUsername}`),
    ]);
    const oldJson = await oldResp.json();
    const newJson = await newResp.json();
    if (oldJson.available) {
      showError(`Current username "${oldUsername}" does not exist`);
      return;
    }
    if (!newJson.available) {
      showError(`New username "${newUsername}" is already registered`);
      return;
    }
  } catch (e) {
    console.error("Update pre-check failed:", e);
    showError("Failed to verify usernames. Try again.");
    return;
  }

  const updateBtn = document.getElementById("updateButton");
  updateBtn.disabled = true;
  updateBtn.innerHTML =
    '<span class="material-symbols-outlined">hourglass_empty</span> Updating...';

  try {
    const resp = await fetch(`${API_BASE_URL}/username/${oldUsername}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newUsername }),
    });

    const data = await resp.json();
    if (!resp.ok || !data.success) {
      throw new Error(data.message || data.error || `HTTP ${resp.status}`);
    }

    resultContainer.classList.remove("hidden");
    resultCard.className = "result-card available";
    resultCard.innerHTML = `
      <div class="result-header">
        <div class="result-icon"><span class="material-symbols-outlined icon-success">edit</span></div>
        <div class="result-title">
          <h3>Username Updated</h3>
          <p class="status-text">${oldUsername} → ${newUsername}</p>
        </div>
      </div>
    `;
    loadMetrics();
    loadSystemStats();
  } catch (err) {
    console.error("Update error:", err);
    showError(err.message || "Failed to update username");
  } finally {
    updateBtn.disabled = false;
    updateBtn.innerHTML =
      '<span class="material-symbols-outlined">edit</span> Update Username';
  }
}
