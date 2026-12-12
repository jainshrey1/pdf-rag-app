# Local PDF RAG Application — Final Build Plan

## 1. Project objective

Build a multi-user application where users can:

- Sign up and sign in
- Upload their own PDF documents
- Upload newer versions of existing documents
- Ask questions about their documents
- Receive answers with page-level citations
- View the source excerpts used for each answer
- Delete documents permanently

The application will run locally and will not require paid APIs, cloud file storage, OpenAI, Pinecone, or other paid services.

## 2. Final technology stack

### Frontend

- Next.js
- TypeScript
- Tailwind CSS
- shadcn/ui
- React Hook Form
- Zod validation

### Backend

- Express.js
- TypeScript
- Zod
- Pino logging
- Local background processing queue

### RAG and AI

- LangChain.js for RAG orchestration
- Ollama local API for chat generation and embeddings
- Default chat model: `llama3.2:3b`
- Optional stronger chat model: `qwen2.5:7b`
- Embedding model: `nomic-embed-text`

### Storage

- Local filesystem for PDF files
- SQLite for application metadata
- Qdrant running locally through Docker for vector search

### PDF processing

- `pdfjs-dist` for PDF text extraction
- `tesseract.js` for OCR on scanned pages
- Custom table-aware text cleanup

### Testing

- Vitest for unit tests
- Supertest for API tests
- Playwright for browser end-to-end tests

## 3. Why Qdrant is used

Qdrant will be used as the vector database because it is:

- Free and open source
- Self-hosted on the local computer
- Compatible with LangChain.js
- Suitable for metadata filtering
- Suitable for document version filtering
- Capable of deleting vectors permanently
- More appropriate for a real RAG application than an in-memory vector store

Qdrant data will be stored in a local Docker volume. No document embeddings will be sent to a cloud vector database.

SQLite will store users, documents, versions, conversations, messages, and processing status. Qdrant will store document chunks, embeddings, and retrieval metadata.

## 4. Why LangChain.js is used

LangChain.js will simplify the RAG implementation by providing:

- `Document` objects
- Text splitters
- Ollama chat integration
- Ollama embedding integration
- Qdrant vector-store integration
- Retriever interfaces
- Prompt templates
- Runnable chains
- Streaming model responses

Custom application logic will remain outside LangChain where direct code provides better control:

- Authentication
- Authorization
- Local file storage
- User ownership checks
- Version management
- Permanent deletion
- Conversation persistence
- Citation validation

The application will not use LangSmith tracing because it may send prompts or document information to an external service.

## 5. System architecture

```text
Browser
  |
  v
Next.js frontend
  |
  v
Express TypeScript API
  |
  +--> SQLite application database
  |
  +--> Local PDF storage
  |
  +--> Local processing worker
  |       |
  |       +--> pdfjs-dist / Tesseract OCR
  |       +--> LangChain text splitting
  |       +--> Ollama embeddings
  |       +--> Qdrant local vector database
  |
  +--> LangChain retrieval chain
          |
          +--> Qdrant retriever
          +--> Ollama chat model
```

## 6. Local data layout

```text
data/
  uploads/       # Private user PDF files
  database/      # SQLite database
  qdrant/        # Qdrant local storage if mounted directly
  logs/          # Application logs without document contents
```

The following files will never be committed to GitHub:

- Uploaded PDFs
- SQLite database files
- Qdrant storage files
- `.env` files
- Logs
- Node modules

## 7. Authentication and authorization

The application will support:

- User registration
- User login
- User logout
- Current-user lookup
- Secure HTTP-only cookies
- Password hashing with Node.js `crypto.scrypt`

Every protected request will verify ownership before accessing:

- Documents
- Document versions
- Chunks
- Conversations
- Messages
- Uploaded files

User IDs will also be stored as Qdrant payload metadata so retrieval can be filtered by the authenticated user.

## 8. Document upload and ingestion pipeline

When a user uploads a PDF:

1. Validate the file extension and MIME type.
2. Enforce a maximum file size.
3. Generate an internal file ID.
4. Save the file under the local uploads directory.
5. Create a document and version record in SQLite.
6. Mark the document as `processing`.
7. Start a local background processing job.
8. Extract text page by page using `pdfjs-dist`.
9. Detect pages with little or no text.
10. Run OCR using `tesseract.js` when required.
11. Preserve page numbers and source metadata.
12. Convert table content into readable structured text.
13. Split text into overlapping LangChain documents.
14. Generate embeddings through Ollama.
15. Store chunks and metadata in Qdrant.
16. Mark the document version as `ready`.

If ingestion fails, the version will be marked as `failed` with a user-visible error message.

## 9. RAG question-answering pipeline

For each user question:

1. Verify the authenticated user.
2. Load the selected document scope or all active documents.
3. Create an embedding for the question using Ollama.
4. Retrieve relevant chunks from Qdrant.
5. Apply filters for:
   - Current user ID
   - Active document versions
   - Selected documents, if applicable
6. Optionally combine semantic retrieval with keyword matching.
7. Format the retrieved chunks with page metadata.
8. Send the context to the local Ollama chat model through LangChain.
9. Require the model to answer only from the supplied context.
10. Require the model to say when the answer is not available.
11. Validate and display citations.
12. Save the conversation and message metadata in SQLite.

Example answer format:

```text
The agreement allows cancellation within 30 days. [agreement.pdf, page 4]

Sources:
- agreement.pdf — Page 4
  “Customers may cancel the agreement within thirty days...”
```

## 10. Accuracy and hallucination controls

The system prompt will instruct the model to:

- Use only retrieved document context
- Never invent missing information
- Clearly state when the documents do not contain an answer
- Preserve numbers, dates, names, and conditions accurately
- Include citations for factual claims
- Avoid citing unrelated chunks

The application will also show the source excerpts so users can verify the answer themselves.

## 11. Document versioning

Each logical document will have multiple versions.

Stored information will include:

- Logical document ID
- Version ID
- Original filename
- Content hash
- Upload time
- Processing status
- Active-version status

When a newer version finishes processing:

- It becomes the active version.
- The previous version becomes inactive.
- Normal retrieval excludes inactive versions.
- Version history remains visible to the user.

This prevents answers from coming from an outdated PDF.

## 12. Permanent deletion

When a user deletes a document:

1. Remove the PDF from local storage.
2. Remove its chunks from Qdrant.
3. Remove its metadata from SQLite.
4. Remove related source references from conversations where appropriate.
5. Rebuild or compact the Qdrant collection if required.
6. Ensure the deleted document cannot appear in future retrieval results.

Deletion will be tested to verify that removed content is no longer searchable.

## 13. Frontend pages

The frontend will include:

- Sign-up page
- Sign-in page
- Dashboard
- Upload PDF interface
- Document list
- Processing status indicators
- Document version history
- Chat interface
- Conversation history
- Citation panel
- Source excerpt viewer
- Delete confirmation dialog
- Loading, empty, and error states

## 14. Backend API

Planned endpoints:

```text
POST   /api/auth/signup
POST   /api/auth/login
POST   /api/auth/logout
GET    /api/auth/me

POST   /api/documents
GET    /api/documents
GET    /api/documents/:id
DELETE /api/documents/:id

GET    /api/documents/:id/versions
POST   /api/documents/:id/versions

GET    /api/jobs/:id

POST   /api/chat
GET    /api/conversations
GET    /api/conversations/:id
```

## 15. Local setup for another computer

The receiving computer will need:

- Node.js LTS
- Ollama
- Docker Desktop
- Git

The setup process will be documented and automated where possible:

```bash
ollama pull llama3.2:3b
ollama pull nomic-embed-text
docker compose up -d qdrant
npm install
npm run db:migrate
npm run dev
```

Environment variables will be configurable:

```env
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_CHAT_MODEL=llama3.2:3b
OLLAMA_EMBEDDING_MODEL=nomic-embed-text
QDRANT_URL=http://localhost:6333
DATABASE_PATH=./data/database/app.sqlite
UPLOAD_DIR=./data/uploads
```

The model files will not be committed to GitHub because they are large. The setup script will download them once on the target computer. After that, the application can run locally without a paid API.

## 16. Testing plan

### Unit tests

- Text cleanup
- Table formatting
- Chunk creation
- Citation formatting
- Version selection
- Password hashing
- Retrieval filters

### Integration tests

- Registration and login
- PDF upload
- PDF processing
- Ollama connectivity
- Qdrant insertion and search
- User isolation
- Version replacement
- Permanent deletion
- Chat response generation

### End-to-end tests

- User signs up
- User uploads a PDF
- User waits for processing
- User asks a question
- User sees an answer and citation
- User uploads a newer version
- User confirms the new version is used
- User deletes the document
- Deleted content is no longer retrieved

## 17. Implementation phases

1. Initialize the TypeScript monorepo.
2. Configure Next.js, Express, shared types, and environment variables.
3. Add SQLite schema and local data directories.
4. Implement authentication and sessions.
5. Implement local PDF upload and document metadata.
6. Add PDF extraction and OCR.
7. Add LangChain text splitting.
8. Add Ollama embeddings and chat integration.
9. Add Qdrant local vector storage and retrieval filters.
10. Add RAG answers and citations.
11. Add document versioning and permanent deletion.
12. Build dashboard, upload, document, and chat interfaces.
13. Add tests and security checks.
14. Add setup scripts, Docker Compose, README, and grading instructions.
15. Create the final GitHub commits and push the project.

## 18. Planned Git commit history

The project will be committed incrementally using meaningful chronological commits:

```text
chore: initialize TypeScript monorepo
chore: configure Next.js and Express applications
feat: add SQLite schema and local data directories
feat: add user registration and authentication
feat: add local PDF upload and document management
feat: add PDF text extraction and OCR fallback
feat: add LangChain and Ollama integrations
feat: add local Qdrant vector storage
feat: add document versioning and deletion
feat: add RAG retrieval with citations
feat: add dashboard and document interface
feat: add chat interface and source viewer
test: add authentication and RAG integration tests
docs: add setup and deployment instructions
chore: add Docker Compose and grading scripts
```

These will be real commits made as features are completed. Commit dates will not be artificially backdated.

## 19. Connecting the project to GitHub

Create an empty GitHub repository, then connect the local project:

```bash
git init
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

If GitHub CLI is installed, the repository can also be created with:

```bash
gh repo create YOUR_REPOSITORY --private --source=. --remote=origin
git push -u origin main
```

The `.gitignore` file will exclude:

```text
node_modules/
.env
.env.*
data/uploads/
data/database/
data/qdrant/
qdrant_storage/
logs/
```

No user documents, local databases, model files, passwords, or API keys will be pushed to GitHub.

## 20. Definition of completion

The application will be considered complete when:

- A new user can register and log in.
- A user can upload a PDF locally.
- The PDF can be processed, including scanned pages where possible.
- Embeddings are created using Ollama.
- Vectors are stored and searched in local Qdrant.
- Answers are generated using LangChain and Ollama.
- Answers display page-level citations.
- Users cannot access another user’s documents.
- New document versions replace older versions in retrieval.
- Deleted documents no longer appear in answers.
- The application runs without OpenAI, Pinecone, cloud storage, or paid APIs.
- The project can be installed on another computer using the README and setup scripts.
- The repository contains a clear chronological commit history on GitHub.
