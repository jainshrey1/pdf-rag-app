# Papertrail — Chat with your PDFs

Papertrail is a local-first PDF RAG app. It uses Next.js and Tailwind for the UI, Express for the API, LangChain.js to orchestrate retrieval, Ollama for local embeddings and chat, and Node's built-in SQLite for accounts, chat history, and embedded vector search. Qdrant can provide an optional local vector service.

PDF files, the SQLite database, and Qdrant data stay on the machine running the app. No OpenAI key, cloud vector database, or cloud file storage is used. Initial setup downloads the open models and software packages; model inference runs through the local Ollama API afterward.

## Requirements

- Node.js 22.5 or newer and npm
- [Ollama](https://ollama.com/download)
- Docker Desktop (optional; enables Qdrant acceleration)

## Start the app for the first time

Each teammate runs Papertrail on their own computer. The PDFs, accounts, and chat history stay in that computer's local `data/` directory. There is no shared hosted URL in this local-first setup.

Install [Node.js 22.5 or newer](https://nodejs.org/) and [Ollama](https://ollama.com/download), then clone the repository and run:

```sh
git clone https://github.com/jainshrey1/pdf-rag-app.git
cd pdf-rag-app
npm run start:local
```

On first run, the command creates local configuration and data folders, installs dependencies, starts Ollama when needed, downloads the configured chat and embedding models if they are missing, then starts the API and web app. The initial run needs an internet connection for npm packages and model downloads. Later runs use the same command and the downloaded files.

When Next.js reports that it is ready, open [http://localhost:3000](http://localhost:3000). Press `Ctrl+C` in the terminal to stop the app.

## Manual setup

If you prefer separate setup and run steps, use the scripts below.

### Windows

```powershell
Set-ExecutionPolicy -Scope Process Bypass
./scripts/setup.ps1
npm run dev
```

### macOS/Linux

```sh
sh scripts/setup.sh
npm run dev
```

The setup script optionally starts local Qdrant and downloads `llama3.2:3b` and `nomic-embed-text` to Ollama. Without Docker, the app uses cosine similarity over embeddings stored in SQLite. The web app is at `http://localhost:3000`, and the API health check is at `http://localhost:4000/api/health`.

Copy `.env.example` to `.env` to customize ports, local service URLs, model names, or data paths. If Ollama's CUDA runner crashes on your GPU, set `OLLAMA_NUM_GPU=0` to run chat inference on CPU. Leave it unset on machines where GPU inference works. Restart the API after changing its settings.

## Features

- Local account creation and sign-in with scrypt password hashing and HTTP-only sessions
- PDF upload up to 25 MB, page-based text extraction, OCR fallback, and processing status
- Local chunk embeddings and Qdrant vector search via LangChain.js, with embedded SQLite cosine-search fallback
- User-filtered retrieval and page citations with source excerpts
- Version uploads that activate only after successful processing
- Document deletion removes local PDF, metadata, and vectors
- Conversation persistence in SQLite

## Local data and privacy

Application data is stored under `data/` by default:

```text
data/uploads/    PDFs
data/database/   SQLite database
data/qdrant/     Qdrant vector index and optional local runtime
```

These paths, `.env`, logs, and user files are ignored by Git. Never commit private PDFs or local runtime data.

The API binds to loopback (`127.0.0.1`) and Qdrant ports are also bound to loopback. The app is intended for local use on one computer. Docker and Qdrant are optional because SQLite stores embeddings locally and can perform cosine retrieval itself.

## GitHub workflow

The repository is developed with incremental feature commits. The assignment PDF is intentionally excluded from version control.

## Current limitations

- OCR language is English by default.
- PDF text and tables rely on PDF text order; complex visual layouts may need manual checking.
- The local chat model's speed and answer quality depend on available memory and hardware.
- This is a local single-machine app; it is not configured as a public internet service.
