# ViralLens

ViralLens is a private PDF question workspace built with a Next.js and Tailwind frontend and an Express API. Each reply contains source passages copied from the current PDF text, with a page link to open the exact document used.

## Run locally

Use Node.js 22.13 or newer on the 22.x line, or Node.js 24 or newer, and pnpm.

```powershell
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). The first screen lets you create an account or sign in. The API listens on port 4000. Both services run from the root `pnpm dev` command.

To build and start the production app:

```powershell
pnpm build
pnpm start
```

Copy `.env.example` to `.env` to configure the API. Development generates a local session secret automatically. For production, set `SESSION_SECRET` to a random value with at least 32 characters, set `NODE_ENV=production`, and point `DATA_DIR` at persistent private storage. Set `API_URL` before building the web app if the API is not at `http://127.0.0.1:4000`.

## How it works

- Express accepts PDF uploads and extracts text page by page with PDF.js. It preserves page boundaries and uses horizontal spacing to retain simple table columns.
- Search splits page text into overlapping passages and ranks them by the question's matching terms. It returns the best passages from the signed-in user's current PDFs.
- The answer itself is extractive: it quotes retrieved document text and never writes a factual paraphrase. Each quote names its current file and page. The link opens that current PDF, where the reader can verify the full context.
- If no passage has enough matching terms, the answer says what search could not establish and what it cannot rule out. If relevant passages contain different values or both allowing and prohibiting language, ViralLens shows the excerpts and says it cannot determine which applies.
- No hosted model or third-party AI service receives document text. Chat is not stored; the question and result live in browser memory for that session.
- Registration uses per-account scrypt password hashes. The API signs an HttpOnly, SameSite session cookie and scopes every document, chat, PDF, and deletion request to its owner.
- Uploading a PDF with the same name replaces the current copy. It gets a new document ID, version number, extracted text, and source links. The previous file and text are removed from the workspace. Deleting a document removes its searchable text and stored PDF.

## Storage and limits

By default, the API writes its JSON index, session secret, and PDFs under `data/` at the repository root. That directory is Git-ignored. Files use generated storage names; the original name is shown only in the signed-in workspace.

- 25 PDFs per account, 25 MB per PDF, and 250 MB of current PDFs per account.
- At most 1,000 pages per PDF.
- Text indexing is capped at 80,000 characters per page and 8 million characters per PDF. The UI identifies pages with no extractable text and pages whose extracted text was truncated.
- Image-only pages are not OCRed. ViralLens reports them as pages it could not search; it does not treat them as empty evidence.
- PDF extraction follows the text layer. Complex multi-column layouts and tables can be flattened imperfectly, so open the cited page to check its visual context.
- Search is lexical rather than semantic. Different wording can be missed. Its conflict signal catches differing values and some opposite permission wording among retrieved passages; it is not a complete legal or semantic conflict detector. The response never says that unquoted information is true.
- Local storage is not encrypted at rest. Use a private, persistent disk and HTTPS if exposing the app beyond a trusted development machine.

## Tradeoffs and risk

I left OCR, embeddings, free-form model summaries, and persistent chat history out of this version. OCR can turn image artifacts into plausible but incorrect text; embeddings and hosted generation would add an external processing path; and generated summaries would need a stronger claim-to-source verifier. Exact quotations keep each document statement reviewable, while lexical search makes the first version easy to run without model credentials.

The largest product risk is retrieval recall: a useful passage can be missed when a question uses different wording or when a PDF's visual layout does not match its text order. The app exposes that limitation and links to the full source page, but this version does not prove that a no-result answer means the document contains no answer. Evaluate with contracts, policies, and table-heavy PDFs before relying on it for decisions.

## Project layout

```text
apps/
  api/    Express 5 API, TypeScript, PDF extraction, sessions, retrieval
  web/    Next.js App Router, TypeScript, Tailwind CSS
data/     Local PDFs and index at runtime; ignored by Git
```

The Next.js rewrite keeps browser requests on one origin while forwarding `/api/*` to Express.

## AI setup and review notes

See [AI_SETUP.md](./AI_SETUP.md) for the implementation prompt, the choice to keep document processing local and extractive, and one issue caught during review. [DEMO_SCRIPT.md](./DEMO_SCRIPT.md) contains a short walkthrough and the design decision to defend.
