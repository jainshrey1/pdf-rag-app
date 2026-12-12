import "dotenv/config";
import cors from "cors";
import express from "express";
import pinoHttp from "pino-http";
import { ZodError, z } from "zod";
import { clearSessionCookie, requireUser, revokeSession, signIn, signUp } from "./auth.js";
import { db } from "./db.js";

const app = express();
const port = Number(process.env.API_PORT ?? 4000);

app.disable("x-powered-by");
app.use(cors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:3000", credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(pinoHttp({ redact: ["req.headers.cookie", "req.headers.authorization"] }));

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok", service: "pdf-rag-api" });
});

const credentials = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
});

app.post("/api/auth/signup", async (request, response, next) => {
  try {
    const input = credentials.parse(request.body);
    const user = await signUp(input.email, input.password, response);
    response.status(201).json({ user });
  } catch (error) {
    if (error instanceof ZodError) return response.status(400).json({ error: "Enter a valid email and a password of at least 8 characters" });
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) return response.status(409).json({ error: "An account with this email already exists" });
    next(error);
  }
});

app.post("/api/auth/login", async (request, response, next) => {
  try {
    const input = credentials.parse(request.body);
    const user = await signIn(input.email, input.password, response);
    if (!user) return response.status(401).json({ error: "Email or password is incorrect" });
    response.json({ user });
  } catch (error) {
    if (error instanceof ZodError) return response.status(400).json({ error: "Enter a valid email and password" });
    next(error);
  }
});

app.post("/api/auth/logout", (request, response) => {
  revokeSession(request);
  clearSessionCookie(response);
  response.status(204).end();
});

app.get("/api/auth/me", requireUser, (request, response) => {
  response.json({ user: request.user });
});

app.get("/api/documents", requireUser, (request, response) => {
  const documents = db.prepare(`
    SELECT d.id, d.title, d.created_at, v.id AS version_id, v.original_name, v.status, v.page_count, v.version_number, v.created_at AS version_created_at
    FROM documents d LEFT JOIN document_versions v ON v.document_id = d.id AND v.is_active = 1
    WHERE d.user_id = ? ORDER BY d.created_at DESC
  `).all(request.user!.id);
  response.json({ documents });
});

app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  requestLoggerError(error);
  response.status(500).json({ error: "Something went wrong" });
});

function requestLoggerError(error: unknown) {
  console.error(error);
}

app.listen(port, "127.0.0.1", () => {
  console.log(`API listening on http://127.0.0.1:${port}`);
});
