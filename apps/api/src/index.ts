import "dotenv/config";
import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual, createHmac } from "node:crypto";
import { promisify } from "node:util";
import { basename, resolve } from "node:path";
import { unlink, writeFile } from "node:fs/promises";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { extractPdf } from "./pdf.js";
import { describeEvidence, retrieveEvidence } from "./retrieval.js";
import { dataDirectory, getSessionSecret, getState, initializeStore, persistState, uploadsDirectory } from "./store.js";
import type { PublicDocument, StoredDocument, StoredSession, StoredUser } from "./types.js";

const scrypt = promisify(scryptCallback);
const app = express();
const port = Number(process.env.PORT || 4000);
const sessionLifetime = 1000 * 60 * 60 * 24 * 14;
const maxUploadBytes = 25 * 1024 * 1024;
const maxUserBytes = 250 * 1024 * 1024;
const maxDocuments = 25;
const failedLogins = new Map<string, { count: number; until: number }>();

type AuthRequest = Request & { userId?: string };

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

function base64Url(buffer: Buffer): string {
  return buffer.toString("base64url");
}

function sessionCookie(id: string, secret: string): string {
  const signature = createHmac("sha256", secret).update(id).digest();
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return "vl_session=" + id + "." + base64Url(signature) +
    "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" + Math.floor(sessionLifetime / 1000) + secure;
}

function clearSessionCookie(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return "vl_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0" + secure;
}

function cookieValue(request: Request, name: string): string | null {
  const cookieHeader = request.headers.cookie || "";
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim();
  }
  return null;
}

function signedSessionId(request: Request, secret: string): string | null {
  const cookie = cookieValue(request, "vl_session");
  if (!cookie) return null;
  const [id, suppliedSignature] = cookie.split(".");
  if (!id || !suppliedSignature) return null;
  const expected = createHmac("sha256", secret).update(id).digest();
  let supplied: Buffer;
  try {
    supplied = Buffer.from(suppliedSignature, "base64url");
  } catch {
    return null;
  }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
  return id;
}

function publicDocument(document: StoredDocument): PublicDocument {
  const { ownerId: _ownerId, storageKey: _storageKey, pages: _pages, ...safeDocument } = document;
  return safeDocument;
}

function requireSession(secret: string) {
  return (request: AuthRequest, response: Response, next: NextFunction): void => {
    const sessionId = signedSessionId(request, secret);
    const state = getState();
    const session = sessionId
      ? state.sessions.find((item) => item.id === sessionId && item.expiresAt > Date.now())
      : undefined;
    const user = session ? state.users.find((item) => item.id === session.userId) : undefined;
    if (!session || !user) {
      response.status(401).json({ error: "Sign in to continue." });
      return;
    }
    request.userId = user.id;
    next();
  };
}

function currentUser(request: AuthRequest): StoredUser {
  const user = getState().users.find((item) => item.id === request.userId);
  if (!user) throw new Error("Signed-in user is missing.");
  return user;
}

async function hashPassword(password: string, salt: string): Promise<Buffer> {
  return (await scrypt(password, salt, 64)) as Buffer;
}

async function issueSession(user: StoredUser, secret: string, response: Response): Promise<void> {
  const session: StoredSession = {
    id: randomBytes(32).toString("base64url"),
    userId: user.id,
    expiresAt: Date.now() + sessionLifetime,
  };
  const state = getState();
  state.sessions.push(session);
  await persistState();
  response.setHeader("Set-Cookie", sessionCookie(session.id, secret));
}

function loginLimitKey(request: Request, email: string): string {
  return (request.ip || "unknown") + ":" + email;
}

function loginIsLimited(request: Request, email: string): boolean {
  const record = failedLogins.get(loginLimitKey(request, email));
  if (!record) return false;
  if (record.until <= Date.now()) {
    failedLogins.delete(loginLimitKey(request, email));
    return false;
  }
  return record.count >= 8;
}

function rememberFailedLogin(request: Request, email: string): void {
  const key = loginLimitKey(request, email);
  const existing = failedLogins.get(key);
  if (!existing || existing.until <= Date.now()) {
    failedLogins.set(key, { count: 1, until: Date.now() + 15 * 60 * 1000 });
  } else {
    existing.count += 1;
  }
}

function ownedDocument(request: AuthRequest, documentId: string): StoredDocument | undefined {
  return getState().documents.find((item) => item.id === documentId && item.ownerId === request.userId);
}

function routeParam(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : value?.[0] || "";
}

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

async function registerRoutes(secret: string): Promise<void> {
  const sessionGuard = requireSession(secret);

  app.post("/api/auth/register", async (request, response) => {
    const email = typeof request.body?.email === "string" ? request.body.email.trim().toLocaleLowerCase() : "";
    const password = typeof request.body?.password === "string" ? request.body.password : "";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      response.status(400).json({ error: "Enter a valid email address." });
      return;
    }
    if (password.length < 10 || password.length > 256) {
      response.status(400).json({ error: "Use a password with at least 10 characters." });
      return;
    }

    const state = getState();
    if (state.users.some((user) => user.email === email)) {
      response.status(409).json({ error: "An account with that email already exists." });
      return;
    }
    const salt = randomBytes(16).toString("hex");
    const user: StoredUser = {
      id: randomUUID(),
      email,
      salt,
      passwordHash: (await hashPassword(password, salt)).toString("hex"),
      createdAt: new Date().toISOString(),
    };
    state.users.push(user);
    try {
      await persistState();
      await issueSession(user, secret, response);
    } catch (error) {
      state.users = state.users.filter((item) => item.id !== user.id);
      throw error;
    }
    response.status(201).json({ user: { id: user.id, email: user.email } });
  });

  app.post("/api/auth/login", async (request, response) => {
    const email = typeof request.body?.email === "string" ? request.body.email.trim().toLocaleLowerCase() : "";
    const password = typeof request.body?.password === "string" ? request.body.password : "";
    if (loginIsLimited(request, email)) {
      response.status(429).json({ error: "Too many attempts. Wait 15 minutes, then try again." });
      return;
    }
    const user = getState().users.find((item) => item.email === email);
    const attemptedHash = user ? await hashPassword(password, user.salt) : Buffer.alloc(64);
    const expectedHash = user ? Buffer.from(user.passwordHash, "hex") : Buffer.alloc(64);
    const valid = timingSafeEqual(attemptedHash, expectedHash);
    if (!user || !valid) {
      rememberFailedLogin(request, email);
      response.status(401).json({ error: "Email or password wasn't recognized." });
      return;
    }
    failedLogins.delete(loginLimitKey(request, email));
    await issueSession(user, secret, response);
    response.json({ user: { id: user.id, email: user.email } });
  });

  app.get("/api/auth/session", sessionGuard, (request: AuthRequest, response) => {
    const user = currentUser(request);
    response.json({ user: { id: user.id, email: user.email } });
  });

  app.post("/api/auth/logout", sessionGuard, async (request: AuthRequest, response) => {
    const sessionId = signedSessionId(request, secret);
    const state = getState();
    state.sessions = state.sessions.filter((session) => session.id !== sessionId);
    await persistState();
    response.setHeader("Set-Cookie", clearSessionCookie());
    response.json({ ok: true });
  });

  app.get("/api/documents", sessionGuard, (request: AuthRequest, response) => {
    const documents = getState().documents
      .filter((item) => item.ownerId === request.userId)
      .sort((left, right) => right.uploadedAt.localeCompare(left.uploadedAt))
      .map(publicDocument);
    response.json({ documents });
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxUploadBytes, files: 1 },
  });

  app.post("/api/documents", sessionGuard, upload.single("file"), async (request: AuthRequest, response) => {
    const file = request.file;
    if (!file) {
      response.status(400).json({ error: "Choose a PDF to upload." });
      return;
    }
    if (file.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      response.status(400).json({ error: "This file doesn't have a readable PDF signature." });
      return;
    }

    const state = getState();
    const ownerId = request.userId as string;
    const currentDocuments = state.documents.filter((item) => item.ownerId === ownerId);
    const cleanName = basename(file.originalname)
      .replace(/[\u0000-\u001f<>:"/\\|?*]/g, "_")
      .trim()
      .slice(0, 180) || "document.pdf";
    if (!cleanName.toLocaleLowerCase().endsWith(".pdf")) {
      response.status(400).json({ error: "Upload a file with a .pdf extension." });
      return;
    }
    const matchingName = (document: StoredDocument) =>
      document.name.toLocaleLowerCase() === cleanName.toLocaleLowerCase();
    const replaced = currentDocuments.find(matchingName);
    const otherDocuments = currentDocuments.filter((document) => !matchingName(document));
    const otherBytes = otherDocuments.reduce((total, document) => total + document.bytes, 0);
    if (!replaced && currentDocuments.length >= maxDocuments) {
      response.status(400).json({ error: "This workspace has reached its 25-document limit." });
      return;
    }
    if (otherBytes + file.size > maxUserBytes) {
      response.status(400).json({ error: "This workspace has reached its 250 MB storage limit." });
      return;
    }

    let extraction;
    try {
      extraction = await extractPdf(file.buffer);
    } catch (error) {
      const message = error instanceof Error && error.message.includes("more than 1,000 pages")
        ? error.message
        : "This PDF couldn't be read. Check that it opens correctly, then try again.";
      response.status(400).json({ error: message });
      return;
    }

    const document: StoredDocument = {
      id: randomUUID(),
      ownerId,
      name: cleanName,
      storageKey: randomUUID() + ".pdf",
      mimeType: "application/pdf",
      bytes: file.size,
      version: (replaced?.version || 0) + 1,
      uploadedAt: new Date().toISOString(),
      pageCount: extraction.pageCount,
      searchablePages: extraction.pages.filter((page) => page.text.trim().length > 0).length,
      unreadablePages: extraction.unreadablePages,
      truncatedPages: extraction.truncatedPages,
      status: extraction.status,
      pages: extraction.pages,
    };
    const savedFile = resolve(uploadsDirectory, document.storageKey);
    try {
      await writeFile(savedFile, file.buffer, { flag: "wx", mode: 0o600 });
      const previousDocuments = state.documents;
      state.documents = previousDocuments.filter((item) => item.id !== replaced?.id);
      state.documents.push(document);
      try {
        await persistState();
      } catch (error) {
        state.documents = previousDocuments;
        throw error;
      }
    } catch (error) {
      await unlink(savedFile).catch(() => undefined);
      throw error;
    }

    if (replaced) {
      await unlink(resolve(uploadsDirectory, replaced.storageKey)).catch(() => undefined);
    }
    response.status(201).json({ document: publicDocument(document), replaced: Boolean(replaced) });
  });

  app.post("/api/chat", sessionGuard, (request: AuthRequest, response) => {
    const question = typeof request.body?.question === "string" ? request.body.question.trim() : "";
    if (question.length < 3 || question.length > 2_000) {
      response.status(400).json({ error: "Enter a question between 3 and 2,000 characters." });
      return;
    }
    const documents = getState().documents.filter((item) => item.ownerId === request.userId);
    const evidence = retrieveEvidence(question, documents);
    const answer = describeEvidence(question, evidence);
    const unreadableDocuments = documents
      .filter((item) => item.status === "unreadable")
      .map((item) => ({ documentId: item.id, fileName: item.name, pages: item.unreadablePages }));
    const partialDocuments = documents
      .filter((item) => item.status === "partial")
      .map((item) => ({
        documentId: item.id,
        fileName: item.name,
        unreadablePages: item.unreadablePages,
        truncatedPages: item.truncatedPages,
      }));
    response.json({
      answer,
      evidence,
      unreadableDocuments,
      partialDocuments,
      currentDocumentCount: documents.length,
    });
  });

  app.get("/api/documents/:documentId/file", sessionGuard, async (request: AuthRequest, response) => {
    const document = ownedDocument(request, routeParam(request.params.documentId));
    if (!document) {
      response.status(404).json({ error: "This current document could not be found." });
      return;
    }
    const file = resolve(uploadsDirectory, document.storageKey);
    response.setHeader("Content-Type", "application/pdf");
    response.setHeader("Content-Disposition", "inline; filename=\"document.pdf\"");
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    try {
      const { readFile } = await import("node:fs/promises");
      response.end(await readFile(file));
    } catch {
      response.status(404).json({ error: "The stored PDF is missing." });
    }
  });

  app.delete("/api/documents/:documentId", sessionGuard, async (request: AuthRequest, response) => {
    const document = ownedDocument(request, routeParam(request.params.documentId));
    if (!document) {
      response.status(404).json({ error: "This current document could not be found." });
      return;
    }
    const state = getState();
    const previousDocuments = state.documents;
    state.documents = previousDocuments.filter((item) => item.id !== document.id);
    try {
      await persistState();
    } catch (error) {
      state.documents = previousDocuments;
      throw error;
    }
    await unlink(resolve(uploadsDirectory, document.storageKey)).catch(() => undefined);
    response.json({ ok: true });
  });
}

async function start(): Promise<void> {
  await initializeStore();
  const secret = await getSessionSecret();
  await registerRoutes(secret);

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    if (error instanceof multer.MulterError) {
      const message = error.code === "LIMIT_FILE_SIZE"
        ? "PDFs must be 25 MB or smaller."
        : "Only one PDF can be uploaded at a time.";
      response.status(400).json({ error: message });
      return;
    }
    response.status(500).json({ error: "Something went wrong. Your document contents were not included in this error." });
  });

  app.listen(port, () => {
    console.log("ViralLens API listening on port " + port);
    console.log("Private document data directory: " + dataDirectory);
  });
}

start().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "The API could not start.");
  process.exitCode = 1;
});
