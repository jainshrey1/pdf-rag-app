"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { askQuestion, authenticate, deleteDocument, getDocuments, getSession, signOut, uploadDocument } from "@/lib/api";
import type { ChatMessage, Document, Evidence, User } from "@/lib/types";

type IconName = "mark" | "file" | "upload" | "arrow" | "lock" | "plus" | "trash" | "send" | "close" | "spark" | "book" | "chevron" | "external" | "check" | "logout" | "shield" | "search";

const drawings: Record<IconName, ReactNode> = {
  mark: <><path d="M6 3.5h8l4 4v13H6z" /><path d="M14 3.5v4h4M9 13l2.2 2.2 4.5-4.7" /></>,
  file: <><path d="M6 3.5h8l4 4v13H6z" /><path d="M14 3.5v4h4M9 12h6M9 15.5h6" /></>,
  upload: <><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" /><path d="M5 15v4h14v-4" /></>,
  arrow: <><path d="M4 12h15M13 6l6 6-6 6" /></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  trash: <><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
  send: <><path d="M21 3 10 14" /><path d="m21 3-7 18-4-7-7-4z" /></>,
  close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" /></>,
  book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 5.5v16M8 7h8M8 10.5h8" /></>,
  chevron: <path d="m7 10 5 5 5-5" />,
  external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v6H5V6h6" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  shield: <><path d="M12 3 20 6v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z" /><path d="m9 12 2 2 4-4" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></>,
};

function Icon({ name, size = 18, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {drawings[name]}
    </svg>
  );
}

function bytesLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + " KB";
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}

function dateLabel(value: string): string {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

function pageList(pages: number[]): string {
  return pages.length ? pages.join(", ") : "page range unavailable";
}

function AuthScreen({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await authenticate(mode, email, password);
      onSignedIn(data.user);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your account could not be opened.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="soft-grid flex min-h-screen items-center justify-center px-5 py-12">
      <div className="grid w-full max-w-[980px] overflow-hidden rounded-[28px] border border-[#e1e5dc] bg-white shadow-[0_24px_80px_rgba(37,56,43,.10)] md:grid-cols-[1.02fr_.98fr]">
        <section className="relative flex min-h-[590px] flex-col justify-between overflow-hidden bg-[#243e31] p-8 text-white md:p-11">
          <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full border border-white/10" />
          <div className="absolute -right-10 -top-10 h-52 w-52 rounded-full border border-white/10" />
          <div className="relative flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-white/20 bg-white/10"><Icon name="mark" /></div>
            <span className="text-[15px] font-semibold tracking-[-.02em]">ViralLens</span>
          </div>
          <div className="relative max-w-[390px] py-12">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#afc3af]/30 bg-white/5 px-3 py-1.5 text-[11px] font-medium uppercase tracking-[.13em] text-[#c4d7c5]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#9dcc9f]" /> Evidence before answers
            </div>
            <h1 className="serif text-[42px] leading-[1.06] tracking-[-.035em] md:text-[50px]">Good answers<br />show their work.</h1>
            <p className="mt-5 max-w-[340px] text-[14px] leading-6 text-[#d0dad1]">
              Ask what your PDFs say. Read the exact passage, open its page, and decide for yourself.
            </p>
            <div className="mt-9 flex items-center gap-3 rounded-2xl border border-white/15 bg-white/[.06] p-4">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#dcebdc] text-[#315f44]"><Icon name="lock" size={17} /></div>
              <div>
                <p className="text-[12px] font-medium text-white">Your files stay on this server</p>
                <p className="mt-1 text-[11px] leading-4 text-[#c1cec3]">No third-party AI service is used for answers.</p>
              </div>
            </div>
          </div>
          <div className="relative flex items-center justify-between border-t border-white/15 pt-5 text-[11px] text-[#c1cec3]">
            <span>Private by ownership</span><span>Source-linked by design</span>
          </div>
        </section>

        <section className="flex flex-col justify-center p-8 md:p-12">
          <p className="text-[11px] font-semibold uppercase tracking-[.17em] text-[#718078]">Your document workspace</p>
          <h2 className="serif mt-3 text-[34px] leading-tight tracking-[-.03em] text-[#20352a]">
            {mode === "register" ? "Start with a clean page." : "Welcome back."}
          </h2>
          <p className="mt-3 max-w-[360px] text-[13px] leading-5 text-[#77817a]">
            {mode === "register" ? "Create an account, then add the PDFs you want to search." : "Sign in to open your current documents and evidence."}
          </p>

          <form onSubmit={submit} className="mt-8 space-y-5">
            <label className="block">
              <span className="mb-2 block text-[12px] font-medium text-[#394940]">Email address</span>
              <input className="focus-ring h-12 w-full rounded-xl border border-[#dfe4dc] bg-[#fcfcfa] px-4 text-[13px] outline-none transition focus:border-[#5f9571]" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
            </label>
            <label className="block">
              <span className="mb-2 flex items-center justify-between text-[12px] font-medium text-[#394940]">
                Password {mode === "register" && <span className="font-normal text-[#8b938d]">10 characters minimum</span>}
              </span>
              <input className="focus-ring h-12 w-full rounded-xl border border-[#dfe4dc] bg-[#fcfcfa] px-4 text-[13px] outline-none transition focus:border-[#5f9571]" type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} minLength={mode === "register" ? 10 : undefined} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••••" />
            </label>
            {error && <p role="alert" className="rounded-xl border border-[#eed3c4] bg-[#fff7f2] px-3.5 py-3 text-[12px] leading-5 text-[#9c512d]">{error}</p>}
            <button disabled={busy} className="focus-ring group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#367458] text-[13px] font-medium text-white transition hover:bg-[#2b6148] disabled:cursor-wait disabled:opacity-70">
              {busy ? "Opening your workspace…" : mode === "register" ? "Create private workspace" : "Sign in"}
              {!busy && <Icon name="arrow" size={16} className="transition group-hover:translate-x-0.5" />}
            </button>
          </form>
          <div className="my-6 flex items-center gap-3 text-[10px] uppercase tracking-[.12em] text-[#a1a9a2]">
            <span className="h-px flex-1 bg-[#e8ebe4]" /> Or <span className="h-px flex-1 bg-[#e8ebe4]" />
          </div>
          <p className="text-center text-[12px] text-[#727d75]">
            {mode === "register" ? "Already have a workspace?" : "New to ViralLens?"}{" "}
            <button type="button" onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }} className="font-semibold text-[#367458] hover:underline">
              {mode === "register" ? "Sign in" : "Create an account"}
            </button>
          </p>
          <div className="mt-9 flex items-start gap-2.5 rounded-xl bg-[#f5f7f2] px-3.5 py-3 text-[11px] leading-[17px] text-[#78837a]">
            <Icon name="shield" size={15} className="mt-0.5 shrink-0 text-[#548466]" />
            <span>Each account can access only its own files. This local version stores data on the server running ViralLens.</span>
          </div>
        </section>
      </div>
    </main>
  );
}

function EvidenceCard({ item, index, onOpen }: { item: Evidence; index: number; onOpen: (item: Evidence) => void }) {
  return (
    <div className="evidence-paper fade-in overflow-hidden rounded-xl border border-[#e9e5da]">
      <blockquote className="px-5 py-4 pl-12 text-[13px] leading-[1.8] text-[#34433a]">
        <span className="mr-1 text-[#79917e]">“</span>{item.quote}<span className="ml-1 text-[#79917e]">”</span>
      </blockquote>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e9e5da] bg-[#fffefa]/75 px-4 py-2.5">
        <button type="button" onClick={() => onOpen(item)} className="focus-ring group flex min-w-0 items-center gap-2 rounded-md text-left text-[11px] font-medium text-[#38694b] hover:text-[#234d35]">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-[#e7efe5] text-[10px] font-semibold text-[#416c50]">{index + 1}</span>
          <span className="truncate">{item.fileName}</span>
          <span className="shrink-0 text-[#8b958d]">· p. {item.page}</span>
        </button>
        <a href={"/api/documents/" + encodeURIComponent(item.documentId) + "/file#page=" + item.page} target="_blank" rel="noreferrer" className="focus-ring inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[10px] text-[#858e86] hover:bg-white hover:text-[#38694b]">
          Open page <Icon name="external" size={12} />
        </a>
      </div>
    </div>
  );
}

function AuthenticatedApp({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const documentRef = useRef<Document[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedEvidence, setSelectedEvidence] = useState<Evidence | null>(null);
  const [deletingId, setDeletingId] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const commitDocuments = useCallback((next: Document[]) => {
    documentRef.current = next;
    setDocuments(next);
  }, []);

  const refreshDocuments = useCallback(async () => {
    const next = await getDocuments();
    commitDocuments(next);
    setMessages((current) => current.filter((message) => {
      if (message.role === "user") return true;
      return message.result.evidence.every((item) => next.some((document) => document.id === item.documentId));
    }));
    setSelectedEvidence((current) => current && next.some((document) => document.id === current.documentId) ? current : null);
  }, [commitDocuments]);

  useEffect(() => {
    let live = true;
    getDocuments()
      .then((result) => { if (live) commitDocuments(result); })
      .catch((reason) => { if (live) setError(reason instanceof Error ? reason.message : "Documents couldn't be loaded."); })
      .finally(() => { if (live) setLoadingDocs(false); });
    return () => { live = false; };
  }, [commitDocuments]);

  useEffect(() => {
    const onFocus = () => { void refreshDocuments().catch(() => undefined); };
    const onVisibility = () => {
      if (document.visibilityState === "visible") onFocus();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refreshDocuments]);

  async function onFileChosen(file?: File) {
    if (!file) return;
    setError("");
    setNotice("");
    if (!file.name.toLocaleLowerCase().endsWith(".pdf")) {
      setError("Choose a PDF file to add.");
      return;
    }
    setUploading(true);
    try {
      const result = await uploadDocument(file);
      await refreshDocuments();
      setMessages([]);
      setSelectedEvidence(null);
      setNotice(result.replaced
        ? "Current copy updated. The previous file and searchable text were removed."
        : "PDF added. Answers will use its current searchable text.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "This PDF couldn't be added.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function removeDocument(document: Document) {
    const approved = window.confirm("Delete “" + document.name + "” and its searchable text? This cannot be undone.");
    if (!approved) return;
    setDeletingId(document.id);
    setError("");
    setNotice("");
    try {
      await deleteDocument(document.id);
      await refreshDocuments();
      setMessages([]);
      setSelectedEvidence(null);
      setNotice("Document and searchable text deleted.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The document couldn't be deleted.");
    } finally {
      setDeletingId("");
    }
  }

  async function submitQuestion(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const value = question.trim();
    if (value.length < 3 || sending || documents.length === 0) return;
    setError("");
    setNotice("");
    setQuestion("");
    setSending(true);
    setMessages((current) => [...current, { id: crypto.randomUUID(), role: "user", text: value }]);
    const documentIdsAtStart = documentRef.current.map((item) => item.id).sort().join("|");
    try {
      const result = await askQuestion(value);
      const latestDocuments = await getDocuments();
      commitDocuments(latestDocuments);
      const latestIds = latestDocuments.map((item) => item.id).sort().join("|");
      if (documentIdsAtStart !== latestIds) {
        setMessages((current) => current.filter((message) => {
          if (message.role === "user") return true;
          return message.result.evidence.every((item) => latestDocuments.some((document) => document.id === item.documentId));
        }));
        setSelectedEvidence(null);
        setNotice("The source set changed while this question was being searched. Ask again so every page link points to the current files.");
        return;
      }
      const currentIds = documentRef.current.map((item) => item.id).sort().join("|");
      if (documentIdsAtStart !== currentIds) {
        setNotice("The source set changed while this question was being searched. Ask again so every page link points to the current files.");
        return;
      }
      setMessages((current) => [...current, { id: crypto.randomUUID(), role: "assistant", result }]);
      if (result.evidence[0]) setSelectedEvidence(result.evidence[0]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The question couldn't be searched.");
    } finally {
      setSending(false);
    }
  }

  async function exitWorkspace() {
    try { await signOut(); } catch { /* Clear the view even if the connection closed. */ }
    onSignOut();
  }

  const activeDocument = selectedEvidence
    ? documents.find((document) => document.id === selectedEvidence.documentId)
    : undefined;
  const currentQuestionCount = messages.filter((message) => message.role === "user").length;
  const isEmpty = documents.length === 0;

  return (
    <div className="min-h-screen bg-[#f5f6f1]">
      <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(event) => { void onFileChosen(event.target.files?.[0]); }} />
      <div className="mx-auto flex min-h-screen max-w-[1600px]">
        <aside className="hidden w-[248px] shrink-0 flex-col border-r border-[#e4e8df] bg-[#fbfcf8] px-4 py-5 lg:flex">
          <div className="flex items-center gap-2.5 px-2">
            <div className="grid h-9 w-9 place-items-center rounded-[11px] bg-[#315c43] text-white shadow-sm"><Icon name="mark" size={19} /></div>
            <div>
              <div className="text-[14px] font-semibold tracking-[-.025em] text-[#26392e]">ViralLens</div>
              <div className="mt-0.5 text-[9px] font-medium uppercase tracking-[.16em] text-[#87928a]">Document workspace</div>
            </div>
          </div>

          <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="focus-ring mt-8 flex h-10 items-center justify-center gap-2 rounded-[10px] bg-[#367458] text-[12px] font-medium text-white transition hover:bg-[#2b6148] disabled:opacity-60">
            <Icon name="plus" size={15} /> {uploading ? "Adding PDF…" : "Add a PDF"}
          </button>

          <div className="mt-8 flex items-center justify-between px-2">
            <span className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#9aa39b]">Your sources</span>
            <span className="rounded-full bg-[#edf1e9] px-2 py-0.5 text-[10px] font-medium text-[#6c7c70]">{documents.length}</span>
          </div>
          <div className="subtle-scrollbar mt-3 flex-1 space-y-1 overflow-y-auto">
            {loadingDocs && <div className="mx-2 mt-2 h-12 animate-pulse rounded-xl bg-[#f0f2eb]" />}
            {!loadingDocs && documents.length === 0 && (
              <div className="mx-2 rounded-xl border border-dashed border-[#dfe5db] px-3 py-4 text-[11px] leading-5 text-[#87928a]">
                Your current PDFs will appear here.
              </div>
            )}
            {documents.map((document) => (
              <div key={document.id} className="group flex items-start gap-2 rounded-xl px-2.5 py-2.5 transition hover:bg-[#f1f4ee]">
                <span className={"mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg " + (document.status === "unreadable" ? "bg-[#fff0e7] text-[#b6744d]" : "bg-[#eaf1e8] text-[#4f795b]")}><Icon name="file" size={14} /></span>
                <button type="button" title={document.name + " · " + bytesLabel(document.bytes) + " · added " + dateLabel(document.uploadedAt)} onClick={() => {
                  const item = messages.flatMap((message) => message.role === "assistant" ? message.result.evidence : []).find((evidence) => evidence.documentId === document.id);
                  if (item) setSelectedEvidence(item);
                  else window.open("/api/documents/" + encodeURIComponent(document.id) + "/file", "_blank", "noopener,noreferrer");
                }} className="focus-ring min-w-0 flex-1 text-left">
                  <span title={document.name} className="block truncate text-[11px] font-medium text-[#47574c]">{document.name}</span>
                  <span className="mt-1 block text-[10px] text-[#929b93]">
                    {document.status === "unreadable" ? "No searchable text" : document.status === "partial" ? document.searchablePages + "/" + document.pageCount + " pages searchable" : document.pageCount + " pages"} · v{document.version}
                  </span>
                </button>
                <button type="button" onClick={() => void removeDocument(document)} disabled={deletingId === document.id} aria-label={"Delete " + document.name} title="Delete document" className="focus-ring mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-md text-[#a1aaa2] opacity-100 transition hover:bg-[#fff0e9] hover:text-[#a75f3e] disabled:opacity-40 lg:opacity-0 lg:group-hover:opacity-100">
                  <Icon name="trash" size={13} />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-xl border border-[#e4e9e1] bg-white p-3">
            <div className="flex items-center gap-2 text-[11px] font-medium text-[#3d5f47]"><Icon name="lock" size={14} /> Local evidence search</div>
            <p className="mt-1.5 pl-[22px] text-[10px] leading-[15px] text-[#8b968e]">No third-party AI service receives your document text.</p>
          </div>
          <div className="mt-4 flex items-center gap-2.5 border-t border-[#e5e9e2] px-1 pt-4">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-[#e5eee3] text-[11px] font-semibold uppercase text-[#52745a]">{user.email.slice(0, 1)}</div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[10px] font-medium text-[#526157]">{user.email}</div>
              <div className="mt-0.5 text-[9px] text-[#98a199]">Private workspace</div>
            </div>
            <button onClick={() => void exitWorkspace()} aria-label="Sign out" title="Sign out" className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-[#8a948c] hover:bg-[#edf1ea] hover:text-[#385e45]"><Icon name="logout" size={15} /></button>
          </div>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col">
          <header className="flex min-h-[62px] items-center justify-between border-b border-[#e5e8e0] bg-[#fbfcf9] px-4 sm:px-7">
            <div className="flex items-center gap-3">
              <div className="grid h-8 w-8 place-items-center rounded-[9px] bg-[#315c43] text-white lg:hidden"><Icon name="mark" size={17} /></div>
              <div className="text-[11px] text-[#909a92]">Workspace <span className="px-1.5 text-[#c0c6be]">/</span> <span className="font-medium text-[#526157]">Ask your PDFs</span></div>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-1.5 rounded-full border border-[#e4e8df] bg-white px-2.5 py-1.5 text-[10px] text-[#738078] sm:flex"><Icon name="shield" size={13} className="text-[#5c8b68]" /> Sources are owner-only</div>
              <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="focus-ring flex h-8 items-center gap-1.5 rounded-lg border border-[#dfe5dc] bg-white px-3 text-[11px] font-medium text-[#45644d] shadow-[0_1px_2px_rgba(30,48,35,.03)] transition hover:border-[#afc4b2] hover:bg-[#f9fbf8] disabled:opacity-60 lg:hidden">
                <Icon name="plus" size={14} /> Add PDF
              </button>
              <button type="button" onClick={() => void exitWorkspace()} className="focus-ring text-[11px] font-medium text-[#7e8980] hover:text-[#355b43] lg:hidden">Sign out</button>
            </div>
          </header>
          {documents.length > 0 && (
            <div className="subtle-scrollbar flex items-center gap-2 overflow-x-auto border-b border-[#e5e8e0] bg-[#fbfcf9] px-4 py-2 lg:hidden">
              <span className="shrink-0 text-[9px] font-semibold uppercase tracking-[.12em] text-[#9aa39b]">Sources</span>
              {documents.map((document) => (
                <div key={document.id} className="flex shrink-0 items-center gap-1 rounded-lg border border-[#e3e8df] bg-white px-2 py-1">
                  <button type="button" title={document.name} onClick={() => window.open("/api/documents/" + encodeURIComponent(document.id) + "/file", "_blank", "noopener,noreferrer")} className="focus-ring max-w-[135px] truncate text-[10px] text-[#647369]">{document.name}</button>
                  {document.status !== "ready" && <span title={document.status === "unreadable" ? "No searchable text" : "Partial extraction"} className="h-1.5 w-1.5 rounded-full bg-[#c88858]" />}
                  <button type="button" onClick={() => void removeDocument(document)} aria-label={"Delete " + document.name} className="focus-ring ml-1 grid h-5 w-5 place-items-center rounded text-[#9da69e] hover:bg-[#fff0e9] hover:text-[#a75f3e]"><Icon name="trash" size={11} /></button>
                </div>
              ))}
            </div>
          )}

          <div className="grid flex-1 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px]">
            <section className="flex min-h-[calc(100vh-62px)] min-w-0 flex-col">
              <div className="mx-auto flex w-full max-w-[900px] flex-1 flex-col px-4 pb-5 pt-7 sm:px-7 sm:pt-9">
                <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#e4e8df] pb-5">
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.16em] text-[#63816a]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#69a077]" /> Evidence-led document search
                    </div>
                    <h1 className="serif text-[32px] leading-[1.08] tracking-[-.035em] text-[#25382d] sm:text-[38px]">Ask your documents.</h1>
                    <p className="mt-2 max-w-[540px] text-[12px] leading-5 text-[#7d887f]">Every answer is a passage you can open in its current PDF. If search can’t support an answer, it says so.</p>
                  </div>
                  <div className="hidden items-center gap-4 text-[10px] text-[#929a93] sm:flex">
                    <span>{documents.length} {documents.length === 1 ? "source" : "sources"}</span><span className="h-3 w-px bg-[#dfe4dc]" /><span>{currentQuestionCount} {currentQuestionCount === 1 ? "question" : "questions"} this session</span>
                  </div>
                </div>

                {(error || notice) && (
                  <div role={error ? "alert" : "status"} className={"mb-4 flex items-start gap-2 rounded-xl border px-3.5 py-3 text-[11px] leading-5 " + (error ? "border-[#efd8ce] bg-[#fff8f4] text-[#9b5635]" : "border-[#dbe8da] bg-[#f3f8f1] text-[#4e7858]")}>
                    <span className="mt-0.5">{error ? <Icon name="close" size={14} /> : <Icon name="check" size={14} />}</span>
                    <span className="min-w-0 flex-1">{error || notice}</span>
                    <button type="button" onClick={() => { setError(""); setNotice(""); }} aria-label="Dismiss" className="focus-ring -mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-md hover:bg-black/5"><Icon name="close" size={13} /></button>
                  </div>
                )}

                {loadingDocs ? (
                  <div className="flex flex-1 items-center justify-center"><div className="h-7 w-7 animate-spin rounded-full border-2 border-[#dce5dc] border-t-[#4d8060]" /></div>
                ) : isEmpty ? (
                  <div className="fade-in flex flex-1 flex-col items-center justify-center py-8">
                    <div className="relative mb-6 grid h-[108px] w-[108px] place-items-center rounded-[30px] border border-[#dce6da] bg-[#eff5ed]">
                      <div className="grid h-[67px] w-[57px] place-items-center rounded-xl border border-[#d7e1d4] bg-white text-[#578061] shadow-[0_6px_20px_rgba(48,90,57,.08)]"><Icon name="file" size={27} /></div>
                      <span className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-xl border-[3px] border-[#f5f6f1] bg-[#367458] text-white"><Icon name="plus" size={15} /></span>
                    </div>
                    <div className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#79907d]">A thoughtful place to start</div>
                    <h2 className="serif mt-3 text-center text-[30px] tracking-[-.03em] text-[#2b4033]">Bring one PDF into view.</h2>
                    <p className="mt-2 max-w-[360px] text-center text-[12px] leading-5 text-[#818b82]">Add a contract, policy, report, or manual. ViralLens will find readable text and keep every passage attached to its page.</p>
                    <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="focus-ring mt-6 flex h-10 items-center gap-2 rounded-lg bg-[#367458] px-4 text-[12px] font-medium text-white shadow-[0_3px_8px_rgba(44,95,64,.14)] hover:bg-[#2d6349] disabled:opacity-60">
                      <Icon name="upload" size={15} /> {uploading ? "Adding your PDF…" : "Choose a PDF"}
                    </button>
                    <div className="mt-3 text-[10px] text-[#a1a9a1]">PDF · up to 25 MB each · text extraction stays on this server</div>
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col">
                    {messages.length === 0 && (
                      <div className="fade-in flex flex-1 flex-col justify-center py-8">
                        <div className="mb-4 grid h-10 w-10 place-items-center rounded-[13px] bg-[#e7f0e6] text-[#4d7957]"><Icon name="spark" size={20} /></div>
                        <p className="serif max-w-[470px] text-[26px] leading-[1.25] tracking-[-.02em] text-[#304337]">What would you like to find in your files?</p>
                        <p className="mt-2 max-w-[480px] text-[12px] leading-5 text-[#858f87]">Search returns exact passages from current PDFs. A page link sits under every quote.</p>
                        <div className="mt-6 flex flex-wrap gap-2">
                          {["What does the document say about notice periods?", "Find the payment deadline", "Which dates are mentioned?"].map((prompt) => (
                            <button key={prompt} type="button" onClick={() => { setQuestion(prompt); textareaRef.current?.focus(); }} className="focus-ring rounded-full border border-[#e0e6dd] bg-white px-3 py-2 text-left text-[10px] text-[#65746a] shadow-[0_1px_2px_rgba(30,48,35,.025)] transition hover:border-[#b7cbb9] hover:bg-[#f7faf6] hover:text-[#3f6349]">{prompt}</button>
                          ))}
                        </div>
                        <div className="mt-9 grid max-w-[650px] grid-cols-1 gap-2 sm:grid-cols-3">
                          {[
                            { num: "01", title: "Ask plainly", detail: "Search the current PDF set" },
                            { num: "02", title: "Read the quote", detail: "No unsupported summary" },
                            { num: "03", title: "Open the page", detail: "Check the full context" },
                          ].map((item) => (
                            <div key={item.num} className="rounded-xl border border-[#e6eae2] bg-[#fbfcf9] p-3.5">
                              <div className="text-[9px] font-medium tracking-[.14em] text-[#86a08a]">{item.num}</div>
                              <div className="mt-2 text-[11px] font-medium text-[#4f5f53]">{item.title}</div>
                              <div className="mt-1 text-[10px] text-[#929a92]">{item.detail}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className={"subtle-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto pb-4 " + (messages.length === 0 ? "max-h-0" : "max-h-[calc(100vh-270px)]")}>
                      {messages.map((message) => message.role === "user" ? (
                        <div key={message.id} className="fade-in flex justify-end">
                          <div className="max-w-[82%] rounded-[18px] rounded-br-[5px] bg-[#e7eee5] px-4 py-3 text-[12px] leading-5 text-[#33483a]">{message.text}</div>
                        </div>
                      ) : (
                        <article key={message.id} className="fade-in max-w-[760px]">
                          <div className="mb-3 flex items-center gap-2">
                            <span className="grid h-7 w-7 place-items-center rounded-[9px] bg-[#315d43] text-white"><Icon name="mark" size={14} /></span>
                            <span className="text-[11px] font-medium text-[#405548]">ViralLens</span>
                            <span className="text-[10px] text-[#9ca59d]">· evidence search</span>
                          </div>
                          <p className="mb-3 pl-9 text-[12px] leading-[1.7] text-[#526157]">{message.result.answer.message}</p>
                          {message.result.evidence.length > 0 && (
                            <div className="mb-3 flex flex-wrap items-center gap-1.5 pl-9">
                              <span className="mr-1 text-[9px] font-semibold uppercase tracking-[.12em] text-[#9aa39b]">Evidence</span>
                              {message.result.evidence.map((item, index) => (
                                <button key={item.documentId + ":" + item.page + ":cite:" + index} type="button" onClick={() => setSelectedEvidence(item)} className="focus-ring inline-flex max-w-[220px] items-center gap-1.5 truncate rounded-md border border-[#dfe8dc] bg-[#f7faf5] px-2 py-1 text-[9px] font-medium text-[#527458] hover:border-[#b9cdb9] hover:bg-white">
                                  <span className="grid h-4 w-4 shrink-0 place-items-center rounded bg-[#e6efe4] text-[8px]">{index + 1}</span>
                                  <span className="truncate">{item.fileName}</span><span className="shrink-0 text-[#8a968c]">p. {item.page}</span>
                                </button>
                              ))}
                            </div>
                          )}
                          {message.result.answer.details.length > 0 && (
                            <div className="mb-3 ml-9 flex flex-wrap gap-1.5">
                              {message.result.answer.details.map((detail, index) => <span key={detail + index} className="rounded-md border border-[#e4e8de] bg-[#f7f8f4] px-2 py-1 text-[10px] text-[#66756a]">{detail}</span>)}
                            </div>
                          )}
                          {message.result.evidence.length > 0 && (
                            <div className="space-y-2.5 pl-9">
                              {message.result.evidence.map((item, index) => <EvidenceCard key={item.documentId + ":" + item.page + ":" + index} item={item} index={index} onOpen={setSelectedEvidence} />)}
                            </div>
                          )}
                          {message.result.unreadableDocuments.length > 0 && (
                            <div className="ml-9 mt-3 rounded-xl border border-[#eedbcf] bg-[#fff8f2] px-3.5 py-3 text-[10px] leading-[17px] text-[#8e5c40]">
                              <span className="font-semibold">Pages without extractable text:</span>{" "}
                              {message.result.unreadableDocuments.map((item, index) => <span key={item.fileName}>
                                {index > 0 ? "; " : ""}
                                <a href={"/api/documents/" + encodeURIComponent(item.documentId) + "/file#page=" + (item.pages[0] || 1)} target="_blank" rel="noreferrer" className="font-medium underline decoration-[#d7b8a6] underline-offset-2 hover:text-[#6d432d]">{item.fileName}</a>
                                {" (pages " + pageList(item.pages) + ")"}
                              </span>)}. I couldn’t search those pages, so this answer only covers text extracted from the other pages.
                            </div>
                          )}
                          {message.result.partialDocuments.length > 0 && (
                            <div className="ml-9 mt-2 rounded-xl border border-[#eee2c6] bg-[#fffcf3] px-3.5 py-3 text-[10px] leading-[17px] text-[#856e3f]">
                              <span className="font-semibold">Extraction limits:</span>{" "}
                              {message.result.partialDocuments.map((item, index) => <span key={item.fileName}>
                                {index > 0 ? "; " : ""}
                                <a href={"/api/documents/" + encodeURIComponent(item.documentId) + "/file#page=" + (item.unreadablePages[0] || item.truncatedPages[0] || 1)} target="_blank" rel="noreferrer" className="font-medium underline decoration-[#d9cc9f] underline-offset-2 hover:text-[#67542d]">{item.fileName}</a>
                                {item.unreadablePages.length > 0 && <> (no text on pages <a href={"/api/documents/" + encodeURIComponent(item.documentId) + "/file#page=" + item.unreadablePages[0]} target="_blank" rel="noreferrer" className="underline underline-offset-2">{pageList(item.unreadablePages)}</a>)</>}
                                {item.truncatedPages.length > 0 && <> (text truncated on pages <a href={"/api/documents/" + encodeURIComponent(item.documentId) + "/file#page=" + item.truncatedPages[0]} target="_blank" rel="noreferrer" className="underline underline-offset-2">{pageList(item.truncatedPages)}</a>)</>}
                              </span>)}. I couldn’t search missing text or any text beyond the indexed portion of those pages.
                            </div>
                          )}
                          {message.result.evidence.length === 0 && message.result.unreadableDocuments.length === 0 && (
                            <div className="ml-9 rounded-xl border border-dashed border-[#dfe5dc] bg-[#fbfcf9] px-4 py-3 text-[10px] leading-5 text-[#869188]">Try another wording, or open a PDF from the source list to check it directly.</div>
                          )}
                        </article>
                      ))}
                      {sending && (
                        <div className="fade-in flex items-center gap-2.5 pl-1 text-[11px] text-[#89948b]">
                          <span className="grid h-7 w-7 place-items-center rounded-[9px] bg-[#315d43] text-white"><Icon name="search" size={14} /></span>
                          Searching current page text…
                          <span className="ml-1 flex gap-1"><i className="h-1 w-1 animate-pulse rounded-full bg-[#6b9271]" /><i className="h-1 w-1 animate-pulse rounded-full bg-[#6b9271] [animation-delay:100ms]" /><i className="h-1 w-1 animate-pulse rounded-full bg-[#6b9271] [animation-delay:200ms]" /></span>
                        </div>
                      )}
                    </div>

                    <form onSubmit={(event) => void submitQuestion(event)} className="sticky bottom-0 mt-auto pt-4">
                      <div className="rounded-[17px] border border-[#dfe5dc] bg-white p-2 shadow-[0_8px_28px_rgba(42,65,48,.06)] transition focus-within:border-[#9db69e] focus-within:shadow-[0_8px_30px_rgba(42,85,53,.09)]">
                        <textarea
                          ref={textareaRef}
                          value={question}
                          onChange={(event) => setQuestion(event.target.value)}
                          onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void submitQuestion(); } }}
                          rows={2}
                          maxLength={2000}
                          placeholder="Ask a question about the current PDFs…"
                          aria-label="Ask a question about your PDFs"
                          className="focus-ring min-h-[49px] w-full resize-y border-0 bg-transparent px-2.5 py-2 text-[12px] leading-5 text-[#34463a] outline-none placeholder:text-[#a2aaa3]"
                        />
                        <div className="flex items-center justify-between px-1 pb-0.5">
                          <div className="flex items-center gap-1.5 text-[10px] text-[#959e96]"><Icon name="lock" size={12} /> Search is scoped to your files</div>
                          <button disabled={sending || !question.trim() || isEmpty} type="submit" className="focus-ring flex h-8 items-center gap-1.5 rounded-[9px] bg-[#367458] px-3 text-[10px] font-medium text-white transition hover:bg-[#2b6148] disabled:cursor-not-allowed disabled:bg-[#b7c6b8]">
                            {sending ? "Searching" : "Find evidence"} <Icon name="send" size={13} />
                          </button>
                        </div>
                      </div>
                      <p className="mt-2 text-center text-[9px] leading-4 text-[#a0a8a0]">ViralLens returns matched passages. It does not infer facts that the searchable text cannot support.</p>
                    </form>
                  </div>
                )}
              </div>
            </section>

            <aside className="hidden border-l border-[#e5e8e0] bg-[#fafbf8] xl:flex xl:flex-col">
              <div className="flex h-[53px] items-center justify-between border-b border-[#e5e8e0] px-5">
                <div className="flex items-center gap-2 text-[11px] font-medium text-[#536258]"><Icon name="book" size={15} className="text-[#64846a]" /> Evidence reader</div>
                {selectedEvidence && <button type="button" onClick={() => setSelectedEvidence(null)} aria-label="Close evidence reader" className="focus-ring grid h-7 w-7 place-items-center rounded-md text-[#89948b] hover:bg-[#edf1e9]"><Icon name="close" size={14} /></button>}
              </div>
              {selectedEvidence && activeDocument ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="border-b border-[#e8ebe4] px-4 py-3">
                    <div className="truncate text-[11px] font-medium text-[#46564b]">{selectedEvidence.fileName}</div>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-[#929c94]"><span>Page {selectedEvidence.page} of {activeDocument.pageCount}</span><span>·</span><span>Current version {activeDocument.version}</span></div>
                  </div>
                  <div className="min-h-[240px] flex-1 bg-[#f0f1ec]">
                    <iframe key={selectedEvidence.documentId + ":" + selectedEvidence.page} title={"Current PDF, page " + selectedEvidence.page} className="h-full min-h-[280px] w-full border-0" src={"/api/documents/" + encodeURIComponent(selectedEvidence.documentId) + "/file#page=" + selectedEvidence.page + "&zoom=page-width"} />
                  </div>
                  <div className="border-t border-[#e8ebe4] bg-white p-4">
                    <div className="mb-2 text-[9px] font-semibold uppercase tracking-[.14em] text-[#87958a]">Retrieved excerpt</div>
                    <p className="evidence-paper rounded-lg border border-[#ebe7dc] px-3 py-3 pl-7 text-[11px] leading-[1.7] text-[#58655b]">“{selectedEvidence.quote}”</p>
                    <a href={"/api/documents/" + encodeURIComponent(selectedEvidence.documentId) + "/file#page=" + selectedEvidence.page} target="_blank" rel="noreferrer" className="focus-ring mt-3 inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-[10px] font-medium text-[#477252] hover:text-[#294f36]">
                      Open current PDF <Icon name="external" size={13} />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="grid h-10 w-10 place-items-center rounded-[13px] border border-[#e3e9df] bg-white text-[#66846b]"><Icon name="book" size={18} /></div>
                    <h2 className="serif mt-4 text-[20px] tracking-[-.025em] text-[#38493c]">The page is part of the answer.</h2>
                    <p className="mt-2 text-[11px] leading-[18px] text-[#879188]">Select any page citation in a reply. The current PDF opens here so you can read the passage in context.</p>
                  </div>
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-[#e4e9e1] bg-white p-3.5">
                      <div className="flex items-center gap-2 text-[10px] font-medium text-[#56675a]"><Icon name="check" size={14} className="text-[#5c8c65]" /> Direct source text</div>
                      <p className="mt-1.5 pl-[22px] text-[10px] leading-4 text-[#929b93]">Quotes link to a page in the current PDF version.</p>
                    </div>
                    <div className="rounded-xl border border-[#e4e9e1] bg-white p-3.5">
                      <div className="flex items-center gap-2 text-[10px] font-medium text-[#56675a]"><Icon name="search" size={14} className="text-[#729278]" /> Search limits are visible</div>
                      <p className="mt-1.5 pl-[22px] text-[10px] leading-4 text-[#929b93]">Scanned or partially extracted files are called out in the reply.</p>
                    </div>
                  </div>
                  <div className="border-t border-[#e5e9e2] pt-4 text-[10px] leading-[16px] text-[#9aa39b]">Hardest choice: quote the source and show uncertainty instead of generating an uncited summary.</div>
                </div>
              )}
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [startupError, setStartupError] = useState("");

  useEffect(() => {
    let live = true;
    getSession()
      .then((signedInUser) => { if (live) setUser(signedInUser); })
      .catch((reason) => { if (live) setStartupError(reason instanceof Error ? reason.message : "ViralLens couldn't connect to its local API."); })
      .finally(() => { if (live) setChecking(false); });
    return () => { live = false; };
  }, []);

  if (checking) {
    return <main className="grid min-h-screen place-items-center bg-[#f5f6f1]"><div className="flex items-center gap-3 text-[12px] text-[#77857a]"><span className="h-5 w-5 animate-spin rounded-full border-2 border-[#dce5dc] border-t-[#4d8060]" /> Opening ViralLens</div></main>;
  }
  if (startupError) {
    return <main className="soft-grid flex min-h-screen items-center justify-center px-5"><div className="max-w-[450px] rounded-2xl border border-[#eaded4] bg-white p-7 shadow-sm"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#fff0e7] text-[#aa673f]"><Icon name="close" size={18} /></div><h1 className="serif mt-4 text-[25px] text-[#33443a]">The workspace hasn’t opened yet.</h1><p className="mt-2 text-[12px] leading-5 text-[#818a83]">{startupError}</p><p className="mt-3 text-[11px] leading-5 text-[#8b958d]">Start the app from the project folder with <code className="rounded bg-[#f1f3ed] px-1.5 py-0.5 text-[#4f6854]">pnpm dev</code>, then refresh this page.</p></div></main>;
  }
  if (!user) return <AuthScreen onSignedIn={setUser} />;
  return <AuthenticatedApp key={user.id} user={user} onSignOut={() => setUser(null)} />;
}
