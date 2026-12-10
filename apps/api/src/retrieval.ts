import type { Evidence, StoredDocument, StoredPage } from "./types.js";

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "by", "can", "could",
  "did", "do", "does", "for", "from", "had", "has", "have", "how", "i", "in", "into",
  "is", "it", "its", "may", "might", "must", "of", "on", "or", "our", "shall", "should",
  "that", "the", "their", "there", "these", "this", "those", "to", "was", "were", "what",
  "when", "where", "which", "who", "why", "will", "with", "would", "you", "your",
]);

function normalizeWord(word: string): string {
  const value = word.toLocaleLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  if (value.length > 5 && value.endsWith("ies")) return value.slice(0, -3) + "y";
  if (value.length > 5 && value.endsWith("ing")) return value.slice(0, -3);
  if (value.length > 4 && value.endsWith("ed")) return value.slice(0, -2);
  if (value.length > 4 && value.endsWith("es")) return value.slice(0, -2);
  if (value.length > 3 && value.endsWith("s")) return value.slice(0, -1);
  return value;
}

function terms(text: string): string[] {
  return (text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
    .map(normalizeWord)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

function chunksForPage(page: StoredPage): string[] {
  const text = page.text.trim();
  if (!text) return [];
  const size = 1_200;
  const overlap = 140;
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + size, text.length);
    if (end < text.length) {
      const boundary = text.lastIndexOf(" ", end);
      if (boundary > start + size * 0.7) end = boundary;
    }
    const chunk = text.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= text.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}

type ScoredPassage = Evidence & { score: number; terms: Set<string> };

export function retrieveEvidence(
  question: string,
  documents: StoredDocument[],
  maxEvidence = 5,
): Evidence[] {
  const queryTerms = [...new Set(terms(question))];
  if (queryTerms.length === 0) return [];
  const requiredMatches = Math.min(2, Math.max(1, Math.ceil(queryTerms.length * 0.3)));
  const candidates: ScoredPassage[] = [];

  for (const document of documents) {
    if (document.status === "unreadable") continue;
    for (const page of document.pages) {
      for (const quote of chunksForPage(page)) {
        const passageTerms = new Set(terms(quote));
        const matchingTerms = queryTerms.filter((term) => passageTerms.has(term));
        if (matchingTerms.length < requiredMatches) continue;
        const exactPhrase = quote.toLocaleLowerCase().includes(question.trim().toLocaleLowerCase());
        const score = matchingTerms.length / Math.sqrt(passageTerms.size + 1) + (exactPhrase ? 1.5 : 0);
        candidates.push({
          documentId: document.id,
          fileName: document.name,
          page: page.page,
          version: document.version,
          quote,
          score,
          terms: new Set(matchingTerms),
        });
      }
    }
  }

  candidates.sort((left, right) => right.score - left.score || right.terms.size - left.terms.size);
  const selected: ScoredPassage[] = [];
  for (const candidate of candidates) {
    const overlapsExisting = selected.some((item) => {
      if (item.documentId !== candidate.documentId || item.page !== candidate.page) return false;
      const common = [...item.terms].filter((term) => candidate.terms.has(term)).length;
      return common >= Math.min(2, item.terms.size, candidate.terms.size);
    });
    if (!overlapsExisting) selected.push(candidate);
    if (selected.length >= maxEvidence) break;
  }
  return selected.map(({ score: _score, terms: _terms, ...evidence }) => evidence);
}

function valuesInQuote(quote: string): string[] {
  const matches = quote.match(/\b\d+(?:[,.]\d+)?\s*(?:%(?!\w)|percent\b|calendar days?\b|business days?\b|days?\b|weeks?\b|months?\b|years?\b|hours?\b|minutes?\b)/gi) || [];
  return matches.map((value) => value.toLocaleLowerCase().replace(/\s+/g, " ").trim());
}

const NEGATIVE_PERMISSION_PHRASE =
  /\b(?:not\s+(?:allowed|permitted|eligible|entitled)|(?:may|must|shall|can)\s+not(?:\s+\w+)?|cannot(?:\s+\w+)?|can't(?:\s+\w+)?|prohibited|forbidden|no\s+(?:one|employee|user|person|party|customer|member|account)[^.;:\n]{0,80}\b(?:may|can|is|are|allowed|permitted)\b|never[^.;:\n]{0,80}\b(?:may|can|allowed|permitted)\b)/i;
const POSITIVE_WORDS = /\b(allowed|permitted|may|can|must|shall|eligible|entitled)\b/i;

export function describeEvidence(question: string, evidence: Evidence[]): {
  kind: "none" | "quotes" | "different-values" | "different-permissions" | "multiple-passages";
  message: string;
  details: string[];
} {
  if (evidence.length === 0) {
    return {
      kind: "none",
      message:
        "I couldn't establish an answer from the searchable text in your current documents. This search found no passage with enough matching terms to quote as support. It cannot confirm whether the information appears in a scanned image or is phrased differently.",
      details: [],
    };
  }

  const valuesByPassage = evidence.map((item) => [...new Set(valuesInQuote(item.quote))]);
  const values = [...new Set(valuesByPassage.flat())];
  const valuesAppearAcrossPassages = valuesByPassage.some((left, leftIndex) =>
    valuesByPassage.slice(leftIndex + 1).some((right) =>
      left.some((leftValue) => right.some((rightValue) => leftValue !== rightValue))));
  if (values.length > 1 && valuesAppearAcrossPassages) {
    return {
      kind: "different-values",
      message:
        "The quoted passages mention different values. I can confirm that the excerpts differ, but I can't establish from them whether they describe the same situation or which value applies.",
      details: values.slice(0, 4),
    };
  }

  const hasNegative = evidence.some((item) => NEGATIVE_PERMISSION_PHRASE.test(item.quote));
  const hasPositive = evidence.some((item) =>
    POSITIVE_WORDS.test(item.quote.replace(NEGATIVE_PERMISSION_PHRASE, " ")));
  if (hasPositive && hasNegative) {
    return {
      kind: "different-permissions",
      message:
        "The quoted passages use both allowing and prohibiting language. I can't establish from these excerpts whether they refer to the same case or which instruction applies.",
      details: [],
    };
  }

  if (evidence.length > 1) {
    return {
      kind: "multiple-passages",
      message:
        "Several current passages match this question. I can establish the quoted wording below, but keyword search can't determine whether they conflict, describe the same situation, or which one governs.",
      details: [],
    };
  }

  return {
    kind: "quotes",
    message:
      "These are the relevant passages I could retrieve from the current documents. I can't confirm details beyond what the quoted text says.",
    details: [],
  };
}
