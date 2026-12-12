import "dotenv/config";
import { QdrantClient } from "@qdrant/js-client-rest";
import { OllamaEmbeddings } from "@langchain/ollama";
import { QdrantVectorStore } from "@langchain/qdrant";
import { Document } from "@langchain/core/documents";
import { db } from "./db.js";
import { randomUUID } from "node:crypto";

export const collectionName = "papertrail_chunks";
export const qdrant = new QdrantClient({ url: process.env.QDRANT_URL ?? "http://127.0.0.1:6333", checkCompatibility: false });
export const embeddings = new OllamaEmbeddings({
  baseUrl: process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434",
  model: process.env.OLLAMA_EMBEDDING_MODEL ?? "nomic-embed-text",
  fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(90_000) }),
});

export async function ensureVectorCollection() {
  const exists = await qdrant.collectionExists(collectionName);
  if (!exists.exists) await qdrant.createCollection(collectionName, { vectors: { size: 768, distance: "Cosine" } });
}

export async function indexChunks(chunks: Array<{ pageContent: string; metadata: Record<string, string | number | boolean> }>) {
  const insert = db.prepare("INSERT INTO document_chunks (id,document_id,version_id,user_id,page_number,page_content,embedding_json,metadata_json,active) VALUES (?,?,?,?,?,?,?,?,?)");
  for (let offset = 0; offset < chunks.length; offset += 32) {
    const batch = chunks.slice(offset, offset + 32);
    const vectors = await embeddings.embedDocuments(batch.map((chunk) => chunk.pageContent));
    db.exec("BEGIN");
    try {
      batch.forEach((chunk, index) => {
        const metadata = chunk.metadata;
        insert.run(randomUUID(), String(metadata.documentId), String(metadata.versionId), String(metadata.userId), Number(metadata.page), chunk.pageContent, JSON.stringify(vectors[index]), JSON.stringify(metadata), metadata.active === true ? 1 : 0);
      });
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  // Qdrant is the planned vector service; SQLite retains the local vectors so a
  // Windows machine without Docker/WSL can still use the same offline RAG flow.
  try {
    await ensureVectorCollection();
    const store = await QdrantVectorStore.fromExistingCollection(embeddings, { client: qdrant, collectionName });
    await store.addDocuments(chunks as never[]);
  } catch {
    // The SQLite cosine-search path below remains available while Qdrant is offline.
  }
}

export async function findChunks(question: string, userId: string, limit = 6, documentId?: string) {
  const active = db.prepare(`SELECT v.id FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE d.user_id=? AND v.is_active=1 AND v.status='ready' ${documentId ? "AND d.id=?" : ""}`).all(...(documentId ? [userId, documentId] : [userId])) as Array<{ id: string }>;
  const activeIds = new Set(active.map((row) => row.id));
  if (!activeIds.size) return [];
  try {
    await ensureVectorCollection();
    const store = await QdrantVectorStore.fromExistingCollection(embeddings, { client: qdrant, collectionName });
    const retriever = store.asRetriever({ k: Math.max(limit * 5, 20), filter: { must: [{ key: "metadata.userId", match: { value: userId } }, { key: "metadata.active", match: { value: true } }] } });
    const matches = await retriever.invoke(question);
    const current = matches.filter((doc) => activeIds.has(String(doc.metadata.versionId))).slice(0, limit);
    if (current.length) return current;
  } catch {
    // Fall through to the embedded SQLite vector index.
  }

  const queryVector = await embeddings.embedQuery(question);
  const placeholders = [...activeIds].map(() => "?").join(",");
  const rows = db.prepare(`SELECT page_content,embedding_json,metadata_json FROM document_chunks WHERE user_id=? AND active=1 AND version_id IN (${placeholders})`).all(userId, ...activeIds) as Array<{ page_content: string; embedding_json: string; metadata_json: string }>;
  const scored = rows.map((row) => {
    const vector = JSON.parse(row.embedding_json) as number[];
    let dot = 0; let queryNorm = 0; let vectorNorm = 0;
    for (let index = 0; index < queryVector.length; index += 1) {
      const a = queryVector[index] ?? 0; const b = vector[index] ?? 0;
      dot += a * b; queryNorm += a * a; vectorNorm += b * b;
    }
    const score = dot / (Math.sqrt(queryNorm) * Math.sqrt(vectorNorm) || 1);
    return { row, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ row }) => new Document({ pageContent: row.page_content, metadata: JSON.parse(row.metadata_json) as Record<string, unknown> }));
}

export async function removeVersionVectors(versionId: string) {
  db.prepare("DELETE FROM document_chunks WHERE version_id=?").run(versionId);
  if (!(await qdrant.collectionExists(collectionName)).exists) return;
  await qdrant.delete(collectionName, {
    wait: true,
    filter: { must: [{ key: "metadata.versionId", match: { value: versionId } }] },
  });
}

export async function setVersionActive(versionId: string, active: boolean) {
  db.prepare("UPDATE document_chunks SET active=? WHERE version_id=?").run(active ? 1 : 0, versionId);
  try {
    if (!(await qdrant.collectionExists(collectionName)).exists) return;
    await qdrant.setPayload(collectionName, {
      payload: { "metadata.active": active },
      points: (await qdrant.scroll(collectionName, { limit: 10000, with_payload: true, filter: { must: [{ key: "metadata.versionId", match: { value: versionId } }] } })).points.map((point) => point.id),
      wait: true,
    });
  } catch {
    // SQLite active-version metadata is authoritative when Qdrant is unavailable.
  }
}
