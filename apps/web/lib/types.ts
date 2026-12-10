export type User = { id: string; email: string };

export type Document = {
  id: string;
  name: string;
  mimeType: "application/pdf";
  bytes: number;
  version: number;
  uploadedAt: string;
  pageCount: number;
  searchablePages: number;
  unreadablePages: number[];
  truncatedPages: number[];
  status: "ready" | "partial" | "unreadable";
};

export type Evidence = {
  documentId: string;
  fileName: string;
  page: number;
  version: number;
  quote: string;
};

export type Answer = {
  kind: "none" | "quotes" | "different-values" | "different-permissions" | "multiple-passages";
  message: string;
  details: string[];
};

export type ChatResult = {
  answer: Answer;
  evidence: Evidence[];
  unreadableDocuments: { documentId: string; fileName: string; pages: number[] }[];
  partialDocuments: { documentId: string; fileName: string; unreadablePages: number[]; truncatedPages: number[] }[];
  currentDocumentCount: number;
};

export type ApiDocumentResult = { documents: Document[] };

export type ChatMessage =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; result: ChatResult };
