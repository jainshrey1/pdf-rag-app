#!/usr/bin/env sh
set -eu
command -v node >/dev/null || { echo "Install Node.js 22.5 or newer."; exit 1; }
command -v npm >/dev/null || { echo "Install npm."; exit 1; }
command -v ollama >/dev/null || { echo "Install Ollama."; exit 1; }
[ -f .env ] || cp .env.example .env
mkdir -p data/uploads data/database data/qdrant
if command -v docker >/dev/null; then
  docker compose up -d qdrant || echo "Qdrant is unavailable; using embedded SQLite vector search."
else
  echo "Docker is optional; using embedded SQLite vector search."
fi
ollama pull llama3.2:3b
ollama pull nomic-embed-text
npm install
echo "Setup complete. Run: npm run dev"
