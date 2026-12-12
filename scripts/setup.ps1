$ErrorActionPreference = "Stop"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Install Node.js 22.5 or newer, then rerun this script." }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw "npm was not found. Reopen PowerShell after installing Node.js." }
if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) { throw "Install Ollama, then rerun this script." }
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
New-Item -ItemType Directory -Force -Path data/uploads, data/database, data/qdrant | Out-Null
if (Get-Command docker -ErrorAction SilentlyContinue) {
  try { docker compose up -d qdrant } catch { Write-Host "Qdrant is unavailable; the app will use embedded SQLite vector search." }
} else { Write-Host "Docker is optional; the app will use embedded SQLite vector search." }
ollama pull llama3.2:3b
ollama pull nomic-embed-text
npm install
Write-Host "Setup complete. Run: npm run dev"
