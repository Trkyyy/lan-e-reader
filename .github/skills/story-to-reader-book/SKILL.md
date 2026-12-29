---
name: story-to-reader-book
description: Turn story titles or user-provided text into sentence-aligned, annotated Mandarin Chinese or Irish books for the Little Lantern reader.
---

# Story to reader book

Use this skill when creating or importing a story for this repository's reader. Keep the requested work to the selected book; preserve other books, prototypes, and project notes.

## Title-only requests

- After a one-time setup establishes preferences, reuse them for later title-only requests. Otherwise default to a simplified Mandarin Chinese (`zh-Hans`) retelling for an A1/beginner target and produce the complete reader-ready book JSON in one pass. Keep one source sentence per line with one aligned English sentence, mark generated translations and annotations `unreviewed-draft`, and label the level `LEVEL NOT VALIDATED`. Do not ask the user to repeat these defaults or pause for sample approval.
- For recognizable public-domain stories, myths, and folklore, infer a coherent traditional source/version and disclose the choice; do not rely on a modern copyrighted retelling or translation.
- For modern copyrighted works or franchises, do not adapt protected characters, settings, or plot. Instead, when a broad theme can be inferred, create a clearly original story using only non-specific themes, and state that it is not an adaptation of the named work.

## Gather requirements and produce the complete draft

1. Identify the authoritative source text or files, their order, and source language. Determine the reader language, target proficiency, and whether the user wants a faithful conversion or a simplified adaptation from the prompt and conversation. Ask only for essential missing choices that cannot be reasonably inferred. Confirm any text that must remain verbatim.
2. Do not edit the user's source files. Preserve user-provided story text exactly unless the user asks for an adaptation or explicitly authorizes cleanup. Remove export artifacts only when they are clearly identified; flag ambiguous text rather than silently changing it.
3. For an adaptation, preserve the plot, characters, and causal relationships while genuinely simplifying vocabulary and sentence structure for the requested audience. Do not merely replace a few words or invent plot details.
4. Once the essential inputs are clear, produce the complete reader-ready draft in the same task. Do not stop at a sample or require approval of a source-language sample before continuing. If the user explicitly requests a sample, include it alongside the complete draft, never as a gate. User approval of text they cannot fluently read is not a substitute for fluent review.
5. Keep the story language primary in the reader. English is the aligned translation, not a replacement for the source text. This workflow supports Mandarin Chinese (`zh-Hans`) and Irish (`ga`); use the matching language label and language-specific annotation rules below.

## Make sentence-aligned reader lines

- Put exactly one complete source-language sentence on each reader line. Keep each sentence intact, in source order, with its punctuation and dialogue marks. Do not split sentences to meet a character limit or combine adjacent sentences.
- Give each source sentence line exactly one matching English sentence in `translation`. Keep translation sentence count and order aligned one-to-one; do not attach a paragraph translation to every line.
- Keep chapter titles or other non-sentence text separate and mark it with `type: "heading"`. Do not use headings to evade sentence alignment.
- Put any ending sentences in the final story lines with aligned translations and annotations. Leave `endMessage` and `endTranslation` as empty strings; the reader does not display a separate ending message.
- Compare any supplied ending message with the final story lines before importing it. Flag exact or near-duplicate endings for editorial review; do not automatically remove intentional repetition or rewrite user text without authorization.
- Tokenize each source line into reader words and punctuation. Preserve the exact source line when `(prefix || "") + text` is concatenated across its tokens. `prefix`, when present, may contain spaces only. Punctuation tokens have no meaning or pronunciation annotation.
- Give each line a stable lowercase hyphenated `id`. When splitting an existing passage, preserve its original line ID for the first sentence when possible; use `sourcePassageId` to group related sentence lines.

## Add language-appropriate annotations

- For Mandarin, set `hasPinyin: true`. Give every meaningful word token its contextual Pinyin and a concise, in-context meaning. Supply `characters` entries for every character used by meaningful word tokens; each entry is a two-item array of Pinyin and a concise character note. Use contextual readings, including tone changes, rather than mechanical character-by-character readings.
- For Irish, set `hasPinyin: false` and omit `characters`. Add useful word meanings, but do not invent Pinyin or unsupported pronunciation guidance.
- Preserve punctuation and meaningful word boundaries in both languages. Ensure annotations follow the source sentence and are not attached to neighboring words.

## Mark generated work honestly

- Treat model-generated adaptations, translations, word meanings, Pinyin, character notes, and proficiency judgments as unreviewed until a fluent, qualified human has actually reviewed them.
- For generated material, use `reviewStatus: "unreviewed-draft"` and a clear level label such as `LEVEL NOT VALIDATED`. Record in `provenance.review` which materials are drafts and that fluent review and proficiency validation have not occurred.
- Never infer human review from user-provided source text, previous versions, a requested level, or successful tests. Set `reviewStatus: "reviewed"` only with explicit evidence that a human review occurred; claim a proficiency level was validated only when a qualified reviewer explicitly assessed that level.

## Create the repository data

For ChatGPT or another generation step, request the complete reader-ready output directly: a JSON object with `book` and `catalogEntry` properties. `book` must already match the reader schema and be ready for `content/books/<id>/v<version>.json`; `catalogEntry` must be ready to append to `content/catalog.v1.json`. Do not use an intermediate retelling schema or require a second structural-conversion step.

- Use a semver string such as `"1.0.0"` for `version`. Map each source sentence's English text to `translation`, and mark non-sentence headings with `type: "heading"`.
- Tokenize every line into `words`, including punctuation tokens, so concatenating `(prefix || "") + text` reconstructs the exact source line. Keep Hanzi notes in the top-level `characters` map as `[pinyin, concise note]`, not as per-word `hanziNotes`. Preserve `chapter` and source IDs when useful. Preserve unused people profiles in an optional `characterProfiles` field when present.

Append a catalog entry to `content/catalog.v1.json`; do not replace unrelated entries. The catalog uses `schemaVersion: 1` and a `books` array. Each entry contains `id`, `version`, `file`, `language`, `languageLabel`, `title`, and `englishTitle`. Use the path `books/<id>/v<version>.json` for `file`, matching the version in the book.

Create the book at `content/books/<id>/v<version>.json` using the current schema:

- Top-level fields: `schemaVersion: 1`, `version`, `id`, `language`, `languageLabel`, `hasPinyin`, `title`, `englishTitle`, `description`, `endMessage`, `endTranslation`, `provenance` (`source` and `review`), and `lines`.
- Include `reviewStatus`, `levelLabel`, and `characters` when applicable. Chinese books require `characters`; Irish books do not.
- Each line has a unique slug `id`, a nonempty `translation`, and a nonempty `words` array of tokens with `text`, optional space-only `prefix`, and a `meaning` for every word token. Sentence lines have a one-sentence English translation; heading lines have a short matching heading translation. Meaningful Mandarin tokens also need `pinyin`; punctuation tokens have no meaning or Pinyin. Optional line fields are `type: "heading"` and `sourcePassageId`.
- If a revision removes a previously published line, add a `lineIdAliases` object mapping its old ID directly to an appropriate current line ID so saved positions continue to work.
- Catalog metadata (`id`, `version`, `language`, `languageLabel`, `title`, and `englishTitle`) must exactly match the book. Follow `src/content-validation.js` as the authoritative schema validator; do not invent extra required fields.

## Verify and report

1. Reconstruct each source sentence from its tokens and compare it with the authoritative text, checking order, punctuation, and any authorized cleanup. Confirm each source line contains one sentence and its English translation contains one matching sentence.
2. Check that the generated annotations are complete for the selected language and that no unrelated catalog entries or books were removed or rewritten.
3. Run `npm run validate` and `npm test`; add focused regression tests for new content when appropriate. Review `git diff --check`.
4. Report the source and adaptation choices, any ambiguity, whether translations and annotations remain unreviewed, and what needs fluent review. Clearly distinguish a requested proficiency target from a validated proficiency level.
