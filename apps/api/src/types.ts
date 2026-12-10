export type StoredUser = {
  id: string;
  email: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
};

export type StoredPage = {
  page: number;
  text: string;
};

export type StoredDocument = {
  id: string;
  ownerId: string;
  name: string;
  storageKey: string;
  mimeType: "application/pdf";
  bytes: number;
  version: number;
  uploadedAt: string;
  pageCount: number;
  searchablePages: number;
  unreadablePages: number[];
  truncatedPages: number[];
  status: "ready" | "partial" | "unreadable";
  pages: StoredPage[];
};

export type StoredSession = {
  id: string;
  userId: string;
  expiresAt: number;
};

export type AppState = {
  users: StoredUser[];
  documents: StoredDocument[];
  sessions: StoredSession[];
};

export type PublicDocument = Omit<StoredDocument, "ownerId" | "storageKey" | "pages">;

export type Evidence = {
  documentId: string;
  fileName: string;
  page: number;
  version: number;
  quote: string;
};

export type ExtractionNotice = {
  fileName: string;
  unreadablePages: number[];
  truncatedPages: number[];
};
