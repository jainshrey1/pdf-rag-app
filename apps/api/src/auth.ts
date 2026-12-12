import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual, randomUUID } from "node:crypto";
import { promisify } from "node:util";
import type { Request, Response, NextFunction } from "express";
import { db } from "./db.js";

const scrypt = promisify(scryptCallback);
const cookieName = "papertrail_session";
const sessionLifetimeMs = 1000 * 60 * 60 * 24 * 14;

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(hash, "hex");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

function setSessionCookie(response: Response, token: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader("Set-Cookie", `${cookieName}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionLifetimeMs / 1000}${secure}`);
}

export function clearSessionCookie(response: Response) {
  response.setHeader("Set-Cookie", `${cookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

export async function signUp(email: string, password: string, response: Response) {
  const id = randomUUID();
  const passwordHash = await hashPassword(password);
  db.prepare("INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)").run(id, email, passwordHash);
  const token = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessions (id_hash, user_id, expires_at) VALUES (?, ?, ?)").run(digest(token), id, Date.now() + sessionLifetimeMs);
  setSessionCookie(response, token);
  return { id, email };
}

export async function signIn(email: string, password: string, response: Response) {
  const user = db.prepare("SELECT id, email, password_hash FROM users WHERE email = ?").get(email) as { id: string; email: string; password_hash: string } | undefined;
  if (!user || !(await verifyPassword(password, user.password_hash))) return null;
  const token = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessions (id_hash, user_id, expires_at) VALUES (?, ?, ?)").run(digest(token), user.id, Date.now() + sessionLifetimeMs);
  setSessionCookie(response, token);
  return { id: user.id, email: user.email };
}

declare global {
  namespace Express { interface Request { user?: { id: string; email: string } } }
}

export function requireUser(request: Request, response: Response, next: NextFunction) {
  const cookieHeader = request.headers.cookie ?? "";
  const token = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  if (!token) return response.status(401).json({ error: "Authentication required" });
  const row = db.prepare(`SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.id_hash = ? AND sessions.expires_at > ?`).get(digest(token), Date.now()) as { id: string; email: string } | undefined;
  if (!row) return response.status(401).json({ error: "Session expired" });
  request.user = row;
  next();
}

export function revokeSession(request: Request) {
  const token = (request.headers.cookie ?? "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  if (token) db.prepare("DELETE FROM sessions WHERE id_hash = ?").run(digest(token));
}
