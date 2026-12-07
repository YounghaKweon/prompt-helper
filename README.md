# Prompt Proof

A prompt checker that runs entirely in your browser. Paste a prompt and it marks the words that will weaken the answer, says why, and suggests a fix. Nothing is sent anywhere: it is static HTML, CSS and vanilla JavaScript, with Bootstrap 5 from a CDN.

**Live site:** https://younghakweon.github.io/prompt-helper/

## What it does

- Highlights problem text in place, numbered to match a note card for each issue.
- Each note gives the category, a severity, why it hurts the answer, and a concrete fix.
- Shows a quality score out of 100, word count, estimated token count, and the number of notes by severity.
- Analysis runs 250 ms after you stop typing, or when you press "Analyze prompt".
- Three sample buttons load a weak, a strong and a conflicting prompt.

## Files

| File | Purpose |
|---|---|
| `index.html`, `style.css`, `app.js` | The interface: highlight overlay, note cards, metrics, sample buttons |
| `rules.js` | The six rules and `analyze(text)`. No DOM code, so Node can run it too |
| `tests/regex-check.js` | Node test harness for the rules |
| `rules-research.md` | The research behind each rule |
| `ai-log.md` | Every AI prompt I used and what I did with the answer |

## 1. The researched rules

Each rule is either a **pattern** rule (a regex finds text, so it can be highlighted) or an **absence** rule (something is missing, so it gets a card for the whole prompt). The full entry for each, with its regex, calibration, known false positives and testing notes, is in [`rules-research.md`](rules-research.md).

| # | Rule | Severity | Type | What it catches | Fix it suggests |
|---|---|---|---|---|---|
| 1 | Vague modifier | Medium | Pattern | Words like good, short, better, detailed, professional with no quantity in the same sentence | Replace with something measurable: "under 100 words" |
| 2 | Conversational filler | Low | Pattern | hi, please, thanks in advance, I was wondering if, sorry to bother you | Delete it and open with the task verb |
| 3 | Missing output format | Medium | Absence | A task verb and no format or length cue anywhere in the prompt | Name the shape: "as a 5-bullet list" |
| 4 | Negative-only constraint | Medium | Pattern | "Don't use jargon", "never mention X" with no positive version in the sentence | State what to do instead |
| 5 | Missing context | Medium | Absence | A short prompt with a task verb and no role, audience or situation | Say who it is for and why |
| 6 | Conflicting instructions | High | Pattern | Opposing demands in one sentence: brief vs. exhaustive, bullets only vs. full paragraphs | Choose one, or split into stages |

When two rules flag the same words, the higher-priority rule keeps them (conflict, then negative, then vague, then filler).

### Scoring

The score starts at 100 and loses 15 points per high-severity note, 8 per medium and 3 per low, never going below 0. Estimated tokens are the character count divided by 4, rounded up. That is a rough rule of thumb for English, not a real tokenizer.

### Known limits

These are heuristics. A regex reads words, not meaning, so it will sometimes flag a fine prompt and miss a bad one. Cases I know about:

- "thanks" used as a noun ("summarize the thanks section") is flagged as filler.
- A sentence that describes a rule ("this linter rule flags variables that are never read") is flagged as a negative-only constraint.
- Contradictions that need meaning to spot ("always include code examples, and never include code examples") are not caught.
- A short prompt that is fine without an audience ("Translate hello to French.") is flagged for missing context.
- A conflict spread across two sentences ("Keep it brief. Also be thorough.") is not caught.

## 2. How I used AI

The full log, with prompts and results, is in [`ai-log.md`](ai-log.md). In short:

- **Research.** I asked an AI chat for the common failure modes in beginner prompts (three runs), then, for each rule, for a JavaScript regex, five prompts that should trigger it and five lookalikes that should not, and for the regex's false positives.
- **Nothing went in as given.** I ran every regex against its trigger and non-trigger prompts. Each one failed in some way (anchored to the start of the text, a verb list that overlapped its own format list, a window that crossed sentence boundaries), and every rule in `rules.js` is a rebuild after those failures.
- **Code and interface.** I used Claude to plan the project, explain regex and the highlight-overlay technique, review my test file, and write the test harness, `rules.js` and the interface files. I ran the tests, checked the research file against the code, tested the sample prompts in a browser, and ran every git command myself.
- **Final cross-check.** After the rules were built, the AI's own sample prompts (60 in total) were run through the finished engine. 55 agreed at first. That exposed three real gaps, which I fixed with regression tests. 56 agree now, and the four that don't are listed under known limits.

## 3. How to test the sample prompts

Open the live site, or open `index.html` in a browser. Then press each sample button and compare with the table below.

| Button | Score | Notes | Expected highlights |
|---|---|---|---|
| Load weak prompt | 39 | 8 (1 high, 5 medium, 2 low) | "Hi" and "please" (filler), "good" (vague), "short" and "detailed" (conflict), "Don't use jargon" and "don't be boring" (negative-only), plus whole-prompt cards for missing format and missing context |
| Load strong prompt | 100 | 0 | None. The panel says "No problems found" |
| Load conflicting prompt | 70 | 2 (both high) | "one-sentence" and "exhaustive", and "bullet points only" and "essay format" |

Things worth trying by hand:

- Type a sentence and wait a quarter of a second. The notes update on their own.
- Add "in 3 bullet points" to a prompt that was missing a format. The format card disappears.
- Hover a note card to outline its highlight. Click it to scroll to the text. Click inside a highlighted word to jump to its note.
- Paste text containing `<script>` tags. It is escaped and shown as plain text.

### Running the rule tests

The rules also run in Node, with no install step:

```bash
node tests/regex-check.js
```

Every case prints PASS or FAIL, and the last line should read `ALL RULES PASS`. Each rule has cases that should trigger it and cases that must not, plus checks that highlight positions point at the right characters.

## Running it locally

There is no build step. Clone the repo and open `index.html`. The scripts are plain `<script>` tags, so it also works from `file://`. Bootstrap loads from a CDN, so you need a network connection for the styling.
