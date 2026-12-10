# AI setup and review notes

## Implementation prompt

Implementation assistant: Codex, GPT-6.

The working brief was: build the PDF take-home as a new app with TypeScript, Next.js, Tailwind CSS, and an Express backend; keep user documents private; make current-version page evidence visible for every factual answer; and say exactly what could not be established when evidence is missing, unreadable, or contradictory.

The app does not call a hosted language model. It uses page-level retrieval and returns exact excerpts, so generated prose cannot introduce an uncited document fact or send private document text to a model provider. Its short response text describes the retrieval limits. It flags different values and opposite permission language when those occur in the retrieved passages, then leaves the source passages open for review.

## AI-generated issue caught

An initial conflict-checking draft searched for positive words and negative words independently. That would classify a single phrase such as “the action is not permitted” as both positive and negative because “permitted” appears inside “not permitted.” I caught the overlap while reviewing the negation patterns and changed the check to remove a matched negative phrase before looking for positive permission language.

The conflict check is intentionally a narrow signal, not a general contradiction proof. The README describes the cases it checks and its limits.

## Runtime and secrets

No AI provider key is needed. PDF parsing and passage retrieval run in the Express process. The local session secret is generated under the ignored data directory in development; production must provide `SESSION_SECRET` through the deployment environment.
