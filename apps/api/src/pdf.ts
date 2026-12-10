import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { StoredPage } from "./types.js";

const MAX_PAGES = 1_000;
const MAX_PAGE_TEXT = 80_000;
const MAX_TOTAL_TEXT = 8_000_000;

type TextItem = {
  str: string;
  width: number;
  transform: number[];
};

function readPageText(items: unknown[]): string {
  const textItems = items
    .filter((item): item is TextItem => {
      return Boolean(item && typeof item === "object" && "str" in item && "transform" in item);
    })
    .map((item) => ({
      text: item.str.replace(/\s+/g, " ").trim(),
      x: item.transform[4] || 0,
      y: item.transform[5] || 0,
      width: item.width || 0,
    }))
    .filter((item) => item.text.length > 0)
    .sort((left, right) => right.y - left.y || left.x - right.x);

  const rows: Array<{ y: number; items: typeof textItems }> = [];
  for (const item of textItems) {
    const lastRow = rows.at(-1);
    if (lastRow && Math.abs(lastRow.y - item.y) < 2.5) {
      lastRow.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  return rows
    .map((row) => {
      row.items.sort((left, right) => left.x - right.x);
      let line = "";
      let previousRight = 0;
      for (const item of row.items) {
        const gap = item.x - previousRight;
        const separator = line.length === 0 ? "" : gap > 18 ? " | " : " ";
        line += separator + item.text;
        previousRight = item.x + item.width;
      }
      return line;
    })
    .join("\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractPdf(buffer: Buffer): Promise<{
  pages: StoredPage[];
  pageCount: number;
  unreadablePages: number[];
  truncatedPages: number[];
  status: "ready" | "partial" | "unreadable";
}> {
  const loadingTask = getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    verbosity: 0,
  });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  if (pageCount > MAX_PAGES) {
    await loadingTask.destroy();
    throw new Error("This PDF has more than 1,000 pages. Split it into smaller files and upload again.");
  }

  const pages: StoredPage[] = [];
  const unreadablePages: number[] = [];
  const truncatedPages: number[] = [];
  let totalText = 0;
  try {
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      let text = readPageText(content.items as unknown[]);
      const hadExtractableText = text.trim().length > 0;
      if (!hadExtractableText) unreadablePages.push(pageNumber);
      if (text.length > MAX_PAGE_TEXT) {
        text = text.slice(0, MAX_PAGE_TEXT);
        truncatedPages.push(pageNumber);
      }
      if (totalText + text.length > MAX_TOTAL_TEXT) {
        text = text.slice(0, Math.max(0, MAX_TOTAL_TEXT - totalText));
        if (hadExtractableText && !truncatedPages.includes(pageNumber)) truncatedPages.push(pageNumber);
      }
      totalText += text.length;
      pages.push({ page: pageNumber, text });
      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }

  const searchablePages = pages.filter((page) => page.text.trim().length > 0).length;
  const status = searchablePages === 0
    ? "unreadable"
    : unreadablePages.length > 0 || truncatedPages.length > 0
      ? "partial"
      : "ready";
  return { pages, pageCount, unreadablePages, truncatedPages, status };
}
