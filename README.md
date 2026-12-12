# Papertrail — Chat with your PDFs

A local-first PDF RAG application. The frontend uses Next.js and Tailwind; an Express API will manage local accounts, document ingestion, and chat. LangChain.js will orchestrate retrieval and generation using Ollama, with Qdrant for local vector search and SQLite for application data.

## Current status

The initial TypeScript workspace is scaffolded with a dashboard shell and API health endpoint. Authentication, ingestion, vector retrieval, and chat are being added in feature-sized steps.

## Prerequisites

- Node.js LTS and npm
- Ollama for local chat and embedding models
- Docker Desktop for local Qdrant

## Development

```bash
npm install
npm run dev
```

The web app runs at `http://localhost:3000`; the API health check is at `http://127.0.0.1:4000/api/health`.

Copy `.env.example` to `.env` to customize local service addresses and model names. Do not commit `.env`, user PDFs, database files, or Qdrant data.
