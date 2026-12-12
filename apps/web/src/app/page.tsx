"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { FileText, LockKeyhole, Plus, Search, Sparkles, Trash2, Send, LogOut, Upload, LoaderCircle, MessageSquareText, RotateCw } from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
type User = { id: string; email: string };
type DocumentItem = { id: string; title: string; original_name?: string; status?: string; error?: string | null; page_count?: number; version_number?: number };
type Citation = { file: string; page: number; excerpt: string };
type Message = { role: "user" | "assistant"; content: string; citations?: Citation[] };

async function callApi(path: string, init: RequestInit = {}) {
  const response = await fetch(`${API}${path}`, { ...init, credentials: "include" });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed (${response.status})`);
  }
  return response.status === 204 ? null : response.json();
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("signup");
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [chatDocumentId, setChatDocumentId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const versionFileRef = useRef<HTMLInputElement>(null);
  const [versionTarget, setVersionTarget] = useState<string>();
  const feedRef = useRef<HTMLDivElement>(null);

  async function refreshDocuments() {
    const result = await callApi("/documents");
    setDocuments(result.documents);
  }

  useEffect(() => {
    callApi("/auth/me").then((result) => { setUser(result.user); return refreshDocuments(); }).catch(() => undefined);
  }, []);

  useEffect(() => { feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight, behavior: "smooth" }); }, [messages, busy]);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      const result = await callApi(`/auth/${authMode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: form.get("email"), password: form.get("password") }) });
      setUser(result.user); await refreshDocuments();
    } catch (issue) { setError(issue instanceof Error ? issue.message : "Could not sign in"); }
    finally { setBusy(false); }
  }

  async function uploadFile(file?: File) {
    if (!file) return;
    setBusy(true); setError("");
    const form = new FormData(); form.append("file", file);
    try { await callApi("/documents", { method: "POST", body: form }); await refreshDocuments(); }
    catch (issue) { setError(issue instanceof Error ? issue.message : "Upload failed"); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function uploadVersion(file?: File) {
    if (!file || !versionTarget) return;
    setBusy(true); setError("");
    const form = new FormData(); form.append("file", file);
    try { await callApi(`/documents/${versionTarget}/versions`, { method: "POST", body: form }); await refreshDocuments(); }
    catch (issue) { setError(issue instanceof Error ? issue.message : "Version upload failed"); }
    finally { setBusy(false); setVersionTarget(undefined); if (versionFileRef.current) versionFileRef.current.value = ""; }
  }

  async function removeDocument(id: string) {
    if (!window.confirm("Delete this PDF, its versions, and its searchable content?")) return;
    try { await callApi(`/documents/${id}`, { method: "DELETE" }); await refreshDocuments(); }
    catch (issue) { setError(issue instanceof Error ? issue.message : "Could not delete document"); }
  }

  async function retryDocument(id: string) {
    setError("");
    try { await callApi(`/documents/${id}/retry`, { method: "POST" }); await refreshDocuments(); }
    catch (issue) { setError(issue instanceof Error ? issue.message : "Could not retry processing"); }
  }

  async function sendQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!question.trim() || busy) return;
    const prompt = question.trim(); setQuestion(""); setMessages((items) => [...items, { role: "user", content: prompt }]); setBusy(true); setError("");
    try {
      const result = await callApi("/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: prompt, conversationId, ...(chatDocumentId ? { documentId: chatDocumentId } : {}) }) });
      setConversationId(result.conversationId); setMessages((items) => [...items, { role: "assistant", content: result.answer, citations: result.citations }]);
    } catch (issue) { setError(issue instanceof Error ? issue.message : "Chat failed"); }
    finally { setBusy(false); }
  }

  async function logout() {
    await callApi("/auth/logout", { method: "POST" }).catch(() => undefined);
    setUser(null); setDocuments([]); setMessages([]); setConversationId(undefined);
  }

  useEffect(() => {
    if (!user || !documents.some((doc) => doc.status === "processing")) return;
    const timer = window.setInterval(() => { void refreshDocuments().catch(() => undefined); }, 2500);
    return () => window.clearInterval(timer);
  }, [user, documents]);

  useEffect(() => {
    if (chatDocumentId && !documents.some((doc) => doc.id === chatDocumentId && doc.status === "ready")) {
      setChatDocumentId("");
      setConversationId(undefined);
      setMessages([]);
    }
  }, [chatDocumentId, documents]);

  if (!user) return <main className="grid min-h-screen place-items-center px-5 py-12">
    <section className="w-full max-w-[410px] rounded-3xl border border-[#e8e9e5] bg-white p-8 shadow-sm">
      <div className="mb-8 flex items-center gap-2.5 font-semibold tracking-[-0.03em]"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#253c32] text-white"><FileText size={18}/></span><span className="text-lg">papertrail</span></div>
      <p className="text-sm text-[#858a84]">Your private PDF workspace</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">{authMode === "signup" ? "Create your account" : "Welcome back"}</h1>
      <p className="mt-2 text-sm text-[#777c76]">Your documents stay on this device.</p>
      <form method="post" className="mt-7 space-y-4" onSubmit={authenticate}>
        <label className="block text-sm font-medium">Email<input required name="email" type="email" autoComplete="email" className="mt-1.5 h-11 w-full rounded-xl border border-[#e5e7e2] px-3 outline-none focus:border-[#718a79]" /></label>
        <label className="block text-sm font-medium">Password<input required name="password" type="password" minLength={8} autoComplete={authMode === "signup" ? "new-password" : "current-password"} className="mt-1.5 h-11 w-full rounded-xl border border-[#e5e7e2] px-3 outline-none focus:border-[#718a79]" /></label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#253c32] text-sm font-medium text-white disabled:opacity-60">{busy && <LoaderCircle className="animate-spin" size={16}/>} {authMode === "signup" ? "Create account" : "Sign in"}</button>
      </form>
      <button className="mt-5 w-full text-sm text-[#66766b]" onClick={() => { setAuthMode(authMode === "signup" ? "login" : "signup"); setError(""); }}>{authMode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}</button>
      <div className="mt-7 flex items-center gap-2 border-t border-[#f0f0ec] pt-5 text-xs text-[#767d76]"><LockKeyhole size={14}/> Local storage · Local AI · No cloud APIs</div>
    </section>
  </main>;

  const visibleDocs = documents.filter((doc) => (doc.title + (doc.original_name ?? "")).toLowerCase().includes(search.toLowerCase()));
  return <main className="min-h-screen">
    <header className="border-b border-black/[0.07] bg-white/80"><div className="mx-auto flex h-[68px] max-w-[1240px] items-center justify-between px-6">
      <a className="flex items-center gap-2.5 font-semibold tracking-[-0.03em]" href="#"><span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[#253c32] text-white"><FileText size={17}/></span><span className="text-[17px]">papertrail</span></a>
      <div className="flex items-center gap-4"><span className="hidden text-sm text-[#6f756f] sm:block">{user.email}</span><span className="flex items-center gap-2 rounded-full border border-[#e8e9e5] bg-[#fbfbf9] px-3 py-1.5 text-xs text-[#626762]"><LockKeyhole size={13} className="text-[#557664]"/>Stored on this device</span><button onClick={logout} title="Sign out" className="rounded-lg p-2 text-[#787e78] hover:bg-[#f1f2ef]"><LogOut size={17}/></button></div>
    </div></header>
    <div className="mx-auto grid max-w-[1240px] gap-8 px-6 py-10 lg:grid-cols-[minmax(0,1fr)_390px]">
      <section>
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5"><div><p className="mb-2 text-sm text-[#858a84]">Your workspace</p><h1 className="text-[32px] font-semibold tracking-[-0.045em]">Your documents</h1><p className="mt-2 text-[15px] text-[#777c76]">Upload PDFs and ask questions grounded in their contents.</p></div>
          <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(event) => void uploadFile(event.target.files?.[0])}/><button onClick={() => fileRef.current?.click()} disabled={busy} className="flex h-11 items-center gap-2 rounded-xl bg-[#253c32] px-4 text-sm font-medium text-white shadow-sm hover:bg-[#304b3e] disabled:opacity-60"><Plus size={17}/>Add PDF</button>
        </div>
        <div className="mb-7 flex items-center gap-3 rounded-2xl border border-[#e8e9e5] bg-white px-4 py-3.5"><Search size={18} className="text-[#929791]"/><input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search documents" className="w-full bg-transparent text-sm outline-none placeholder:text-[#a2a6a0]" placeholder="Search your documents..."/></div>
        {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
        <div className="mb-3 flex justify-between text-sm"><h2 className="font-semibold">Library <span className="ml-1 font-normal text-[#939891]">{documents.length}</span></h2><span className="text-xs text-[#939891]">PDF · up to 25 MB</span></div>
        {visibleDocs.length === 0 ? <div className="rounded-2xl border border-dashed border-[#d9ddd7] bg-white/60 px-6 py-12 text-center"><Upload className="mx-auto mb-3 text-[#8b988e]"/><p className="text-sm font-medium">{documents.length ? "No matching documents" : "Your library is ready"}</p><p className="mt-1 text-sm text-[#858a84]">Add a PDF to start asking questions.</p></div> : <div className="space-y-2.5">{visibleDocs.map((doc) => <article key={doc.id} className="flex items-center gap-4 rounded-2xl border border-[#e9eae6] bg-white p-4 shadow-[0_2px_10px_rgba(24,32,26,0.02)]">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#e9e4d8] text-[#4b5a50]"><FileText size={20}/></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{doc.title}</span><span className="mt-1 block text-xs text-[#929791]">{doc.page_count ? `${doc.page_count} pages · ` : ""}Version {doc.version_number ?? 1}</span>{doc.error && <span className="mt-1 block truncate text-[11px] text-red-700" title={doc.error}>{doc.error}</span>}</span>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${doc.status === "ready" ? "bg-[#f0f5f1] text-[#567360]" : doc.status === "failed" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>{doc.status === "processing" ? <><LoaderCircle size={12} className="animate-spin"/>Processing locally</> : doc.status ?? "processing"}</span>{doc.status === "failed" && <button onClick={() => void retryDocument(doc.id)} title="Retry processing" className="rounded-lg p-2 text-[#839087] hover:bg-[#f1f4f0]"><RotateCw size={16}/></button>}<button onClick={() => { setVersionTarget(doc.id); versionFileRef.current?.click(); }} title="Upload newer version" className="rounded-lg p-2 text-[#839087] hover:bg-[#f1f4f0]"><Upload size={16}/></button><button onClick={() => void removeDocument(doc.id)} title="Delete document" className="rounded-lg p-2 text-[#a0a49e] hover:bg-red-50 hover:text-red-700"><Trash2 size={16}/></button>
        </article>)}</div>}
        <input ref={versionFileRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(event) => void uploadVersion(event.target.files?.[0])}/>
      </section>
      <aside className="flex min-h-[560px] flex-col overflow-hidden rounded-2xl border border-[#e9eae6] bg-white lg:mt-[68px] lg:max-h-[calc(100vh-120px)]">
        <div className="border-b border-[#eff0ec] p-5"><div className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={16} className="text-[#6e8c78]"/>Ask your documents</div><p className="mt-1 text-xs text-[#858a84]">Choose a document or search all ready PDFs. Answers include sources.</p><label className="mt-3 block text-xs font-medium text-[#6d756e]">Chat with<select aria-label="Choose documents for chat" value={chatDocumentId} onChange={(event) => { setChatDocumentId(event.target.value); setConversationId(undefined); setMessages([]); }} className="mt-1.5 h-10 w-full rounded-xl border border-[#e5e7e2] bg-white px-3 text-sm text-[#303632] outline-none focus:border-[#718a79]"><option value="">All ready documents</option>{documents.filter((doc) => doc.status === "ready").map((doc) => <option key={doc.id} value={doc.id}>{doc.title}</option>)}</select></label></div>
        <div ref={feedRef} className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 && <div className="grid h-full content-center justify-items-center px-5 text-center"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#f1f4f0] text-[#557664]"><MessageSquareText size={20}/></span><p className="mt-3 text-sm font-medium">What would you like to find?</p><p className="mt-1 text-xs leading-5 text-[#858a84]">Try a question about a date, policy, clause, or figure in your PDFs.</p></div>}
          {messages.map((message, index) => <div key={index} className={`max-w-[95%] rounded-2xl px-3.5 py-3 text-[13px] leading-5 ${message.role === "user" ? "ml-auto bg-[#253c32] text-white" : "bg-[#f5f6f3] text-[#303632]"}`}><p className="whitespace-pre-wrap">{message.content}</p>{message.citations?.length ? <div className="mt-3 border-t border-black/10 pt-2"><p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#647469]">Sources</p>{message.citations.map((source, i) => <details key={i} className="mt-1"><summary className="cursor-pointer text-xs text-[#52675a]">{source.file} · page {source.page}</summary><p className="mt-1 rounded-lg bg-white/70 p-2 text-xs text-[#666d66]">{source.excerpt}</p></details>)}</div> : null}</div>)}
          {busy && user && messages.length > 0 && <div className="flex items-center gap-2 text-xs text-[#777c76]"><LoaderCircle size={14} className="animate-spin"/>Searching documents and generating an answer…</div>}
        </div>
        <form onSubmit={sendQuestion} className="border-t border-[#eff0ec] p-3"><div className="flex items-end gap-2 rounded-xl border border-[#e5e7e2] bg-[#fbfbf9] p-2"><textarea value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} rows={2} placeholder="Ask a question about your PDFs…" className="max-h-28 min-h-10 flex-1 resize-y bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-[#a2a6a0]"/><button disabled={busy || !question.trim()} aria-label="Send question" className="grid h-9 w-9 place-items-center rounded-lg bg-[#253c32] text-white disabled:opacity-40"><Send size={16}/></button></div><p className="mt-2 text-center text-[10px] text-[#9a9e98]">Verify important answers against the cited page.</p></form>
      </aside>
    </div>
  </main>;
}
