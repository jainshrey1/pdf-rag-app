import { FileText, LockKeyhole, Plus, Search, Sparkles } from "lucide-react";

const examples = [
  { title: "Employment Agreement", meta: "PDF · 18 pages · Updated today", color: "bg-[#e9e4d8]", initials: "EA" },
  { title: "Product Safety Manual", meta: "PDF · 42 pages · Updated yesterday", color: "bg-[#dce9e2]", initials: "PS" },
  { title: "Q3 Research Report", meta: "PDF · 26 pages · Updated Oct 12", color: "bg-[#e6e1ed]", initials: "QR" },
];

export default function Home() {
  return (
    <main className="min-h-screen">
      <header className="border-b border-black/[0.07] bg-white/80">
        <div className="mx-auto flex h-[68px] max-w-[1240px] items-center justify-between px-6">
          <a className="flex items-center gap-2.5 font-semibold tracking-[-0.03em]" href="#">
            <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[#253c32] text-white"><FileText size={17} /></span>
            <span className="text-[17px]">papertrail</span>
          </a>
          <div className="flex items-center gap-2 rounded-full border border-[#e8e9e5] bg-[#fbfbf9] px-3 py-1.5 text-xs text-[#626762]">
            <LockKeyhole size={13} className="text-[#557664]" /> Stored on this device
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1240px] gap-10 px-6 py-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section>
          <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="mb-2 text-sm text-[#858a84]">Your workspace</p>
              <h1 className="text-[32px] font-semibold tracking-[-0.045em]">Good morning, Shrey</h1>
              <p className="mt-2 text-[15px] text-[#777c76]">Pick up where you left off, or add a document.</p>
            </div>
            <button className="flex h-11 items-center gap-2 rounded-xl bg-[#253c32] px-4 text-sm font-medium text-white shadow-sm transition hover:bg-[#304b3e]">
              <Plus size={17} /> Add documents
            </button>
          </div>

          <div className="mb-9 flex items-center gap-3 rounded-2xl border border-[#e8e9e5] bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(24,32,26,0.025)]">
            <Search size={18} className="text-[#929791]" />
            <input aria-label="Search documents" className="w-full bg-transparent text-sm outline-none placeholder:text-[#a2a6a0]" placeholder="Search your documents..." />
            <kbd className="hidden rounded-md border border-[#ecece8] px-1.5 py-1 text-[11px] text-[#9a9e98] sm:block">⌘ K</kbd>
          </div>

          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">Your documents <span className="ml-1 font-normal text-[#939891]">3</span></h2>
            <button className="text-xs text-[#777c76] hover:text-[#253c32]">Recently updated ↓</button>
          </div>
          <div className="space-y-2.5">
            {examples.map((doc) => (
              <button key={doc.title} className="group flex w-full items-center gap-4 rounded-2xl border border-[#e9eae6] bg-white p-4 text-left shadow-[0_2px_10px_rgba(24,32,26,0.02)] transition hover:border-[#c8d3cc] hover:shadow-sm">
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${doc.color} text-xs font-semibold tracking-wide text-[#4b5a50]`}>{doc.initials}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{doc.title}</span>
                  <span className="mt-1 block text-xs text-[#929791]">{doc.meta}</span>
                </span>
                <span className="rounded-full bg-[#f0f5f1] px-2.5 py-1 text-[11px] font-medium text-[#567360]">Ready</span>
              </button>
            ))}
          </div>
        </section>

        <aside className="space-y-4 lg:pt-[84px]">
          <div className="rounded-2xl border border-[#e9eae6] bg-white p-5">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold"><Sparkles size={16} className="text-[#6e8c78]" /> Ask your library</div>
            <p className="mb-4 text-[13px] leading-5 text-[#777c76]">Ask across all your active documents and get answers with page references.</p>
            <div className="rounded-xl border border-[#e9eae6] bg-[#fbfbf9] p-3 text-[13px] text-[#a1a59f]">What is the notice period in my agreement?</div>
            <button className="mt-3 w-full rounded-xl bg-[#253c32] py-2.5 text-sm font-medium text-white">Start a chat</button>
          </div>
          <div className="rounded-2xl border border-[#e9eae6] bg-[#f1f4f0] p-5">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#34483b]"><LockKeyhole size={15} /> Private by design</div>
            <p className="text-xs leading-5 text-[#69766d]">Your files and conversations stay on this computer. Nothing is sent to a cloud AI service.</p>
          </div>
        </aside>
      </div>
    </main>
  );
}
