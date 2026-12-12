import "dotenv/config";
import { QdrantClient } from "@qdrant/js-client-rest";
import { OllamaEmbeddings } from "@langchain/ollama";
import { QdrantVectorStore } from "@langchain/qdrant";

export const collectionName = "papertrail_chunks";
export const qdrant = new QdrantClient({ url: process.env.QDRANT_URL ?? "http://127.0.0.1:6333", checkCompatibility: false });
export const embeddings = new OllamaEmbeddings({
  baseUrl: process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434",
  model: process.env.OLLAMA_EMBEDDING_MODEL ?? "nomic-embed-text",
});

export async function ensureVectorCollection() {
  const exists = await qdrant.collectionExists(collectionName);
  if (!exists.exists) await qdrant.createCollection(collectionName, { vectors: { size: 768, distance: "Cosine" } });
}

export async function indexChunks(chunks: Array<{ pageContent: string; metadata: Record<string, string | number> }>) {
  await ensureVectorCollection();
  const store = await QdrantVectorStore.fromExistingCollection(embeddings, {
    client: qdrant,
    collectionName,
  });
  await store.addDocuments(chunks as never[]);
}

export async function findChunks(question: string, userId: string, limit = 6) {
  await ensureVectorCollection();
  const store = await QdrantVectorStore.fromExistingCollection(embeddings, { client: qdrant, collectionName });
  const retriever = store.asRetriever({ k: limit, filter: { must: [{ key: "metadata.userId", match: { value: userId } }, { key: "metadata.active", match: { value: true } }] } });
  return retriever.invoke(question);
}

export async function removeVersionVectors(versionId: string) {
  if (!(await qdrant.collectionExists(collectionName)).exists) return;
  await qdrant.delete(collectionName, {
    wait: true,
    filter: { must: [{ key: "metadata.versionId", match: { value: versionId } }] },
  });
}

export async function setVersionActive(versionId: string, active: boolean) {
  if (!(await qdrant.collectionExists(collectionName)).exists) return;
  await qdrant.setPayload(collectionName, {
    payload: { "metadata.active": active },
    points: (await qdrant.scroll(collectionName, { limit: 10000, with_payload: true, filter: { must: [{ key: "metadata.versionId", match: { value: versionId } }] } })).points.map((point) => point.id),
    wait: true,
  });
}
