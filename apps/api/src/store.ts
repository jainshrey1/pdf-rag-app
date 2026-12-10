import { randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import dotenv from "dotenv";
import type { AppState } from "./types.js";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

const configuredDataDirectory = process.env.DATA_DIR || "../../data";
export const dataDirectory = resolve(process.cwd(), configuredDataDirectory);
export const uploadsDirectory = resolve(dataDirectory, "uploads");
const stateFile = resolve(dataDirectory, "state.json");
const secretFile = resolve(dataDirectory, "session-secret");

const emptyState: AppState = { users: [], documents: [], sessions: [] };
let state: AppState = emptyState;
let writeQueue = Promise.resolve();

export async function initializeStore(): Promise<void> {
  await mkdir(uploadsDirectory, { recursive: true });
  try {
    const raw = await readFile(stateFile, "utf8");
    const parsed = JSON.parse(raw) as Partial<AppState>;
    state = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    state = emptyState;
    await persistState();
  }

  const now = Date.now();
  state.sessions = state.sessions.filter((session) => session.expiresAt > now);
  await persistState();
}

export function getState(): AppState {
  return state;
}

export async function persistState(): Promise<void> {
  const snapshot = JSON.stringify(state);
  const nextWrite = writeQueue.then(async () => {
    await mkdir(dirname(stateFile), { recursive: true });
    const temporaryFile = stateFile + "." + randomBytes(8).toString("hex") + ".tmp";
    await writeFile(temporaryFile, snapshot, { encoding: "utf8", mode: 0o600 });
    await rename(temporaryFile, stateFile);
  });
  writeQueue = nextWrite.catch(() => undefined);
  await nextWrite;
}

export async function getSessionSecret(): Promise<string> {
  const configuredSecret = process.env.SESSION_SECRET;
  if (configuredSecret && configuredSecret.length >= 32) return configuredSecret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must contain at least 32 characters in production.");
  }

  try {
    return (await readFile(secretFile, "utf8")).trim();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const generatedSecret = randomBytes(48).toString("base64url");
    await mkdir(dirname(secretFile), { recursive: true });
    await writeFile(secretFile, generatedSecret, { encoding: "utf8", mode: 0o600 });
    return generatedSecret;
  }
}
