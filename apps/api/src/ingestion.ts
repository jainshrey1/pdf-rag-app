import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { resolveProjectPath } from "./config.js";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createCanvas } from "@napi-rs/canvas";
import { createWorker } from "tesseract.js";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { db } from "./db.js";
import { indexChunks, removeVersionVectors, setVersionActive } from "./vector-store.js";

const uploadDir = resolveProjectPath(process.env.UPLOAD_DIR ?? "./data/uploads");
const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 1000, chunkOverlap: 180, separators: ["\n\n", "\n", ". ", " ", ""] });

export async function acceptPdf(userId: string, originalName: string, bytes: Buffer, existingDocumentId?: string) {
  await mkdir(uploadDir, { recursive: true });
  const hash = createHash("sha256").update(bytes).digest("hex");
  const documentId = existingDocumentId ?? randomUUID();
  const document = db.prepare("SELECT id, title FROM documents WHERE id = ? AND user_id = ?").get(documentId, userId) as { id: string; title: string } | undefined;
  if (existingDocumentId && !document) throw new Error("Document not found");
  const createdDocument = document ?? { id: documentId, title: originalName.replace(/\.pdf$/i, "") };
  if (!document) db.prepare("INSERT INTO documents (id,user_id,title) VALUES (?,?,?)").run(documentId, userId, createdDocument.title);
  const versionNumber = Number((db.prepare("SELECT COALESCE(MAX(version_number),0)+1 AS next FROM document_versions WHERE document_id=?").get(documentId) as { next: number }).next);
  const versionId = randomUUID();
  const filePath = resolve(uploadDir, `${versionId}.pdf`);
  const old = db.prepare("SELECT id FROM document_versions WHERE document_id=? AND is_active=1").get(documentId) as { id: string } | undefined;
  db.prepare(`INSERT INTO document_versions (id,document_id,version_number,original_name,file_path,content_hash,status,is_active) VALUES (?,?,?,?,?,?,?,0)`)
    .run(versionId, documentId, versionNumber, originalName, filePath, hash, "processing");
  await import("node:fs/promises").then(({ writeFile }) => writeFile(filePath, bytes, { flag: "wx" }));
  void processVersion({ documentId, versionId, userId, filePath, originalName, oldVersionId: old?.id }).catch(async (error: unknown) => {
    db.prepare("UPDATE document_versions SET status='failed', error=? WHERE id=?").run(error instanceof Error ? error.message.slice(0, 300) : "Processing failed", versionId);
    await removeVersionVectors(versionId).catch(() => undefined);
    if (old?.id) {
      await setVersionActive(old.id, true).catch(() => undefined);
      db.prepare("UPDATE document_versions SET is_active=1 WHERE id=?").run(old.id);
    }
  });
  return { id: documentId, versionId, status: "processing" as const };
}

export async function retryFailedVersion(documentId: string, userId: string) {
  const version = db.prepare(`SELECT v.id,v.file_path,v.original_name,v.version_number FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE d.id=? AND d.user_id=? AND v.status='failed' ORDER BY v.version_number DESC LIMIT 1`).get(documentId, userId) as { id: string; file_path: string; original_name: string; version_number: number } | undefined;
  if (!version) return false;
  await removeVersionVectors(version.id).catch(() => undefined);
  db.prepare("UPDATE document_versions SET status='processing',error=NULL WHERE id=?").run(version.id);
  const old = db.prepare("SELECT id FROM document_versions WHERE document_id=? AND is_active=1 AND id<>?").get(documentId, version.id) as { id: string } | undefined;
  void processVersion({ documentId, versionId: version.id, userId, filePath: version.file_path, originalName: version.original_name, oldVersionId: old?.id }).catch(async (error: unknown) => {
    db.prepare("UPDATE document_versions SET status='failed', error=? WHERE id=?").run(error instanceof Error ? error.message.slice(0, 300) : "Processing failed", version.id);
    await removeVersionVectors(version.id).catch(() => undefined);
    if (old?.id) {
      await setVersionActive(old.id, true).catch(() => undefined);
      db.prepare("UPDATE document_versions SET is_active=1 WHERE id=?").run(old.id);
    }
  });
  return true;
}

async function processVersion(input: { documentId: string; versionId: string; userId: string; filePath: string; originalName: string; oldVersionId?: string }) {
  const data = new Uint8Array(await readFile(input.filePath));
  const pdf = await getDocument({ data, useSystemFonts: true }).promise;
  const pages: Array<{ pageContent: string; metadata: Record<string, string | number | boolean> }> = [];
  let ocrWorker: Awaited<ReturnType<typeof createWorker>> | undefined;
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    let text = content.items.map((item) => "str" in item ? item.str : "").join(" ").replace(/\s+/g, " ").trim();
    if (text.length < 30) {
      if (!ocrWorker) ocrWorker = await createWorker("eng");
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({ canvas: canvas as never, canvasContext: canvas.getContext("2d") as never, viewport }).promise;
      const result = await ocrWorker.recognize(canvas.toBuffer("image/png"));
      text = result.data.text.replace(/\s+/g, " ").trim();
    }
    if (text) pages.push({ pageContent: text, metadata: { page: pageNumber, documentId: input.documentId, versionId: input.versionId, userId: input.userId, originalName: input.originalName, active: false } });
  }
  await ocrWorker?.terminate();
  if (pages.length === 0) throw new Error("No selectable text was found. OCR for image-only PDFs is not available yet.");
  const chunks = await splitter.splitDocuments(pages as never[]);
  await indexChunks(chunks as never[]);
  if (input.oldVersionId) {
    await setVersionActive(input.oldVersionId, false);
    db.prepare("UPDATE document_versions SET is_active=0 WHERE id=?").run(input.oldVersionId);
  }
  await setVersionActive(input.versionId, true);
  db.prepare("UPDATE document_versions SET status='ready', is_active=1, page_count=? WHERE id=?").run(pdf.numPages, input.versionId);
}

export async function deleteDocumentData(documentId: string, userId: string) {
  const versions = db.prepare("SELECT id,file_path FROM document_versions WHERE document_id=? AND document_id IN (SELECT id FROM documents WHERE user_id=?)").all(documentId, userId) as Array<{ id: string; file_path: string }>;
  if (!versions.length) return false;
  const versionIds = versions.map((version) => version.id);
  const relatedIds = new Set<string>();
  for (const versionId of versionIds) {
    const related = db.prepare("SELECT DISTINCT conversation_id FROM messages WHERE citations_json LIKE ?").all(`%${versionId}%`) as Array<{ conversation_id: string }>;
    related.forEach((row) => relatedIds.add(row.conversation_id));
  }
  for (const conversationId of relatedIds) {
    const cites = db.prepare("SELECT citations_json FROM messages WHERE conversation_id=? AND role='assistant'").all(conversationId) as Array<{ citations_json: string }>;
    const referencesDeletedDoc = cites.some((row) => {
      try { return (JSON.parse(row.citations_json) as Array<{ versionId?: string }>).some((citation) => versionIds.includes(citation.versionId ?? "")); }
      catch { return false; }
    });
    if (referencesDeletedDoc) db.prepare("DELETE FROM conversations WHERE id=?").run(conversationId);
  }
  for (const version of versions) {
    await unlink(version.file_path).catch((error: unknown) => {
      if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
    });
  }
  // Local deletion must succeed even when the vector service is temporarily offline.
  // Retrieval checks active version IDs in SQLite, so any unreachable stale points are ignored.
  db.prepare("DELETE FROM documents WHERE id=? AND user_id=?").run(documentId, userId);
  for (const version of versions) await removeVersionVectors(version.id).catch(() => undefined);
  return true;
}
