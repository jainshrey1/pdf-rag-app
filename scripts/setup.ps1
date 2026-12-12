$ErrorActionPreference = "Stop"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Install Node.js 22.5 or newer, then rerun this script." }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw "npm was not found. Reopen PowerShell after installing Node.js." }
if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) { throw "Install Ollama, then rerun this script." }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Install Docker Desktop, then rerun this script." }

if (-not (Test-Path .env)) { Copy-Item .env.example .env }
New-Item -ItemType Directory -Force -Path data/uploads, data/database, data/qdrant | Out-Null
docker compose up -d qdrant
ollama pull llama3.2:3b
ollama pull nomic-embed-text
npm install
Write-Host "Setup complete. Run: npm run dev"
