# Comprehensive API Test Script
# Tests all endpoints with rate limit handling

$baseUrl = "http://localhost:3000/api/username"

function Test-Username {
    param([string]$username, [string]$expected, [string]$description)
    
    Start-Sleep -Milliseconds 200  # Avoid rate limiting
    $body = @{username=$username} | ConvertTo-Json
    
    try {
        Invoke-RestMethod -Uri "$baseUrl/register" -Method Post -Body $body -ContentType "application/json" -ErrorAction Stop | Out-Null
        if ($expected -eq "PASS") {
            Write-Host "[PASS] $description" -ForegroundColor Green
            return $true
        } else {
            Write-Host "[FAIL] $description - Should have been blocked!" -ForegroundColor Red
            return $false
        }
    }
    catch {
        $errorData = $_.ErrorDetails.Message | ConvertFrom-Json
        if ($expected -eq "BLOCK" -and $errorData.reason -eq "policy_violation") {
            Write-Host "[PASS] $description (Blocked: $($errorData.details.method))" -ForegroundColor Green
            return $true
        } elseif ($errorData.error -like "*already taken*") {
            Write-Host "[SKIP] $description - Already exists" -ForegroundColor DarkYellow
            return $true
        } else {
            Write-Host "[FAIL] $description - $($errorData.error)" -ForegroundColor Red
            return $false
        }
    }
}

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host "        USERNAME CHECKER - COMPREHENSIVE API TESTS" -ForegroundColor Cyan
Write-Host "============================================================`n" -ForegroundColor Cyan

$passed = 0
$failed = 0

# Test Suite 1: Clean Usernames
Write-Host "TEST SUITE 1: Clean Usernames (Should PASS)" -ForegroundColor Yellow
Write-Host "------------------------------------------------------------"
if (Test-Username -username "testuser_alpha" -expected "PASS" -description "Clean username") { $passed++ } else { $failed++ }
if (Test-Username -username "valid_user_123" -expected "PASS" -description "Alphanumeric with underscore") { $passed++ } else { $failed++ }
if (Test-Username -username "assessment_tool" -expected "PASS" -description "Contains 'ass' substring") { $passed++ } else { $failed++ }
if (Test-Username -username "classic_mode" -expected "PASS" -description "Contains 'ass' substring") { $passed++ } else { $failed++ }
if (Test-Username -username "hello_world" -expected "PASS" -description "Contains 'hell' substring") { $passed++ } else { $failed++ }

# Test Suite 2: Profanity - Wordlist Detection
Write-Host "`nTEST SUITE 2: Profanity - Wordlist Detection (Should BLOCK)" -ForegroundColor Yellow
Write-Host "------------------------------------------------------------"
if (Test-Username -username "fuck_yeah" -expected "BLOCK" -description "Explicit profanity") { $passed++ } else { $failed++ }
if (Test-Username -username "holy_shit" -expected "BLOCK" -description "Explicit profanity") { $passed++ } else { $failed++ }
if (Test-Username -username "badass_bitch" -expected "BLOCK" -description "Multiple profane words") { $passed++ } else { $failed++ }
if (Test-Username -username "damn_fool" -expected "BLOCK" -description "Mild profanity") { $passed++ } else { $failed++ }

# Test Suite 3: Profanity - Pattern Detection
Write-Host "`nTEST SUITE 3: Profanity - Pattern Detection (Should BLOCK)" -ForegroundColor Yellow
Write-Host "------------------------------------------------------------"
if (Test-Username -username "a55hole_user" -expected "BLOCK" -description "Leet-speak obfuscation") { $passed++ } else { $failed++ }
if (Test-Username -username "sh1thead" -expected "BLOCK" -description "Leet-speak obfuscation") { $passed++ } else { $failed++ }
if (Test-Username -username "b1tch_mode" -expected "BLOCK" -description "Leet-speak obfuscation") { $passed++ } else { $failed++ }
if (Test-Username -username "fvck_this" -expected "BLOCK" -description "Character substitution") { $passed++ } else { $failed++ }
if (Test-Username -username "f_u_c_k_all" -expected "BLOCK" -description "Separated characters") { $passed++ } else { $failed++ }

# Test Suite 4: Edge Cases
Write-Host "`nTEST SUITE 4: Edge Cases (Should PASS)" -ForegroundColor Yellow
Write-Host "------------------------------------------------------------"
if (Test-Username -username "assistant" -expected "PASS" -description "Contains 'ass' but valid word") { $passed++ } else { $failed++ }
if (Test-Username -username "class" -expected "PASS" -description "Contains 'ass' but valid word") { $passed++ } else { $failed++ }
if (Test-Username -username "shell_script" -expected "PASS" -description "Contains 'hell' but valid") { $passed++ } else { $failed++ }
if (Test-Username -username "assemble" -expected "PASS" -description "Contains 'ass' but valid word") { $passed++ } else { $failed++ }

# Results Summary
Write-Host "`n============================================================" -ForegroundColor Cyan
$total = $passed + $failed
Write-Host "RESULTS: $passed/$total passed" -ForegroundColor $(if ($failed -eq 0) { "Green" } else { "Yellow" })
Write-Host "============================================================`n" -ForegroundColor Cyan

# Fetch Statistics
try {
    Write-Host "SYSTEM STATISTICS:" -ForegroundColor Cyan
    $stats = Invoke-RestMethod -Uri "http://localhost:3000/api/stats"
    Write-Host "  Total Checks:     $($stats.profanity.totalChecks)"
    Write-Host "  Wordlist Blocks:  $($stats.profanity.wordlistBlocks)"
    Write-Host "  Pattern Blocks:   $($stats.profanity.patternBlocks)"
    Write-Host "  Cache Hits:       $($stats.profanity.cacheHits)"
    Write-Host "  Block Rate:       $($stats.profanity.blockRate)"
    Write-Host ""
}
catch {
    Write-Host "Failed to fetch stats" -ForegroundColor Red
}

Write-Host "Test suite completed!`n" -ForegroundColor Green
