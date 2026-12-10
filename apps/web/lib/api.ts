import type { ApiDocumentResult, ChatResult, Document, User } from "./types";

type ApiError = { error?: string };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: init?.body instanceof FormData
      ? init.headers
      : { "Content-Type": "application/json", ...init?.headers },
  });
  const data = (await response.json().catch(() => ({}))) as T & ApiError;
  if (!response.ok) throw new Error(data.error || "The request could not be completed.");
  return data;
}

export async function getSession(): Promise<User | null> {
  try {
    const data = await request<{ user: User }>("/api/auth/session");
    return data.user;
  } catch (error) {
    if (error instanceof Error && error.message === "Sign in to continue.") return null;
    throw error;
  }
}

export function authenticate(
  mode: "login" | "register",
  email: string,
  password: string,
): Promise<{ user: User }> {
  return request("/api/auth/" + mode, {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function signOut(): Promise<void> {
  await request("/api/auth/logout", { method: "POST", body: "{}" });
}

export async function getDocuments(): Promise<Document[]> {
  const data = await request<ApiDocumentResult>("/api/documents");
  return data.documents;
}

export async function uploadDocument(file: File): Promise<{ document: Document; replaced: boolean }> {
  const body = new FormData();
  body.append("file", file);
  return request("/api/documents", { method: "POST", body });
}

export async function deleteDocument(documentId: string): Promise<void> {
  await request("/api/documents/" + encodeURIComponent(documentId), { method: "DELETE" });
}

export function askQuestion(question: string): Promise<ChatResult> {
  return request("/api/chat", { method: "POST", body: JSON.stringify({ question }) });
}
