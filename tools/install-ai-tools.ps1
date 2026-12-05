# One Node - AI tools installer for Windows
# Installs: FreeLLMAPI, claude-mem, Agent Reach, and the official Anthropic plugin marketplace.
# Run in PowerShell:
#   powershell -ExecutionPolicy Bypass -File .\tools\install-ai-tools.ps1
# Safe to run again: it updates what is already installed.

$ErrorActionPreference = "Continue"
$Base = Join-Path $HOME "onenode-tools"
$Results = [ordered]@{}

function Say($msg, $color = "Cyan") { Write-Host "`n== $msg" -ForegroundColor $color }
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Refresh-Path {
    $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
                [Environment]::GetEnvironmentVariable("Path", "User") + ";" +
                (Join-Path $HOME ".local\bin")
}

# ---------- 0. Check the basics ----------
Say "Checking what's on this PC"
$missing = @()
if (-not (Has git))    { $missing += "Git           -> https://git-scm.com/download/win" }
if (-not (Has node))   { $missing += "Node.js 22 LTS -> https://nodejs.org" }
if (-not (Has claude)) { $missing += "Claude Code   -> after Node: npm install -g @anthropic-ai/claude-code" }
if ($missing.Count -gt 0) {
    Write-Host "Install these first, close PowerShell, open a new one and run this script again:" -ForegroundColor Red
    $missing | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
    exit 1
}
$nodeMajor = [int]((node -v).TrimStart("v").Split(".")[0])
if ($nodeMajor -lt 20 -or $nodeMajor -ge 25) {
    Write-Host "FreeLLMAPI needs Node.js 20.18 to 24. You have $(node -v). Install Node 22 LTS from https://nodejs.org" -ForegroundColor Red
    exit 1
}
New-Item -ItemType Directory -Force -Path $Base | Out-Null
Write-Host "OK. Tools folder: $Base"

# ---------- 1. FreeLLMAPI ----------
Say "1/4 FreeLLMAPI"
try {
    $dir = Join-Path $Base "freellmapi"
    if (Test-Path (Join-Path $dir ".git")) { git -C $dir pull --ff-only }
    else { git clone https://github.com/tashfeenahmed/freellmapi.git $dir }
    if ($LASTEXITCODE -ne 0) { throw "git failed" }
    Push-Location $dir
    npm install
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "npm install failed" }
    $envFile = Join-Path $dir ".env"
    if (-not (Test-Path $envFile)) {
        $key  = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
        $text = Get-Content (Join-Path $dir ".env.example") -Raw
        $text = [regex]::Replace($text, "(?m)^ENCRYPTION_KEY=.*$", "ENCRYPTION_KEY=$key")
        # Bind to this PC only, so nobody else on the Wi-Fi can use it
        $text = $text -replace "(?m)^# HOST=::\s*$", "HOST=127.0.0.1"
        [IO.File]::WriteAllText($envFile, $text)   # no BOM
        Write-Host "Created .env with a new encryption key (keep this file private)."
    }
    # Start script
    $start = Join-Path $Base "start-freellmapi.cmd"
    Set-Content -Path $start -Encoding ascii -Value "@echo off`r`ncd /d `"$dir`"`r`nstart `"`" http://localhost:5173`r`nnpm run dev"
    Pop-Location
    $Results["FreeLLMAPI"] = "Installed. Start it with: $start"
} catch { $Results["FreeLLMAPI"] = "FAILED: $_" }

# ---------- 2. claude-mem (Claude Code plugin) ----------
Say "2/4 claude-mem"
try {
    claude plugin marketplace add thedotmack/claude-mem
    claude plugin install claude-mem@thedotmack
    if ($LASTEXITCODE -ne 0) { throw "plugin install returned $LASTEXITCODE" }
    $Results["claude-mem"] = "Installed. Restart Claude Code to switch it on."
} catch {
    $Results["claude-mem"] = "Do it inside Claude Code: /plugin marketplace add thedotmack/claude-mem  then  /plugin install claude-mem@thedotmack"
}

# ---------- 3. Agent Reach ----------
Say "3/4 Agent Reach"
try {
    if (-not (Has uv)) {
        Write-Host "Installing uv (small installer tool, no admin needed)..."
        powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
        Refresh-Path
    }
    if (-not (Has uv)) { throw "uv not found after install - open a new PowerShell and run this script again" }
    # Never 'pip install agent-reach' - that PyPI package is a different project.
    uv tool install --force https://github.com/Panniantong/Agent-Reach/releases/latest/download/agent-reach.zip
    if ($LASTEXITCODE -ne 0) { throw "uv tool install failed" }
    uv tool update-shell | Out-Null
    Refresh-Path
    agent-reach setup
    $Results["Agent Reach"] = "Installed. Check it any time with: agent-reach doctor"
} catch { $Results["Agent Reach"] = "FAILED: $_" }

# ---------- 4. Official Anthropic plugins ----------
Say "4/4 Anthropic official plugins"
try {
    claude plugin marketplace add anthropics/claude-plugins-official
    if ($LASTEXITCODE -ne 0) { throw "returned $LASTEXITCODE" }
    $Results["Official plugins"] = "Marketplace added. In Claude Code type /plugin to browse and install."
} catch {
    $Results["Official plugins"] = "Do it inside Claude Code: /plugin marketplace add anthropics/claude-plugins-official"
}

# ---------- Summary ----------
Say "Done" "Green"
$Results.GetEnumerator() | ForEach-Object { Write-Host ("{0,-17} {1}" -f $_.Key, $_.Value) }
Write-Host "`nClose and reopen PowerShell so new commands are found." -ForegroundColor Yellow
