# AI Usage Log

Each entry: the tool, the prompt I sent, and what I did with the answer.

## Summary

- Research prompts (entries 1 to 7) went to a general-purpose AI chat tool: Claude.
- Code, test harness, UI and the final cross-check came from Claude (Anthropic), in one long chat. I ran the tests, read the code, and ran every git command myself.
- No AI regex went in as given. Every one was run against trigger and non-trigger prompts, and every rule in `rules.js` is a rebuild after those tests failed.

## 1. Prompt-engineering failure modes (overview)

- Tool: Claude
- Prompt (Prompt A): "What are the most common failure modes in prompts written by beginners? For each one, explain how it degrades the model's output, and give 3-5 example phrases that signal it."
- Runs: 3 (the three replies share the same eight failure modes with slightly different names and examples).
- Result: eight failure modes: underspecified intent, missing output constraints and format, negative-constraint overload, premature anchoring and leading bias, multi-task cramming, vague modifiers and subjective ambiguity, contextual drowning, and roleplay over-indexing, each with signal phrases.
- What I used: four of the AI's failure modes became rules (underspecified intent became missing context, missing output constraints became missing output format, negative-constraint overload became negative-only constraints, vague modifiers stayed vague modifiers). Conversational filler and conflicting instructions were not in the AI's list. They came from the six-category plan Claude suggested at the start of the Claude chat (entry 8). I did not build rules for anchoring, multi-task cramming, contextual drowning or role-play over-indexing.

## 2. Rule 1: vague modifiers

- Tool: Claude
- Prompt (Prompt B): "For the prompt anti-pattern 'vague modifiers', give me: (1) a JavaScript regular expression that detects it in plain text, (2) five prompts that should trigger it, (3) five prompts that look similar but should NOT trigger it."
- Result: a regex built from phrase patterns (an intensifier plus an adjective, "make it better", "in a good way"). Its own note said a regex alone has high false positives and should be paired with a check for numbers or units in the same sentence.
- Follow-up (Prompt C, false positives): it listed literal uses ("the cable is too short"), calibrated prompts ("keep it short, under 50 words"), quoted text and idioms, matches that jump across newlines, and "too + adjective" as a real limit.
- What I changed: the regex missed "a good summary" and "a short story" and flagged "Keep it short, under 50 words." I rebuilt it as a flat word list plus a calibration check that skips a sentence containing a quantity. I also caught two bugs of my own: a unit word like "paragraph" counted as a measurement, and splitting sentences on ";" separated "Keep it short" from "under 50 words".

## 3. Rule 2: conversational filler

- Tool: Claude
- Prompt (Prompt B): same template as entry 2, with 'conversational filler'.
- Result: a regex anchored to the start of the text that required a greeting followed by a lead-in phrase.
- What I changed: it matched only 2 of its 5 trigger prompts and nothing in "Hi, explain recursion". I replaced it with a flat phrase list matched anywhere. "Hi-fi speakers" matched "hi" because \b treats a hyphen as a word boundary, so I added (?!-). I also skip a match that sits right after a quotation mark.

## 4. Rule 3: missing output format

- Tool: Claude
- Prompt (Prompt B): same template, with 'missing output format'.
- Result: a regex that fired on a task verb unless a format word appeared later in the same sentence, with five trigger and five non-trigger prompts.
- Follow-up (Prompt C): it listed formats stated outside the lookahead window, verbs used as nouns, meta-discussion, and the /g flag's lastIndex problem when .test() is reused.
- What I changed: the AI's regex only looked after each verb, and "list" was in both its verb list and its format list, so "as a numbered list" flagged itself. It also missed "under 100 words" and formats stated before the verb. I rebuilt it as a whole-prompt check with separate regexes for the task verb and the format cue, neither with a g flag.

## 5. Rule 4: negative-only constraints

- Tool: Claude
- Prompt (Prompt B): same template, with 'negative-only constraints'.
- Result: a regex that matched a prohibition word (do not, never, avoid, stop...) up to the end of the sentence unless a positive word such as "use", "include" or "write" appeared later.
- Follow-up (Prompt C): it listed positive steering before the prohibition, positive verbs missing from its list, descriptive uses ("the no-unused-vars rule flags variables never read"), quoted text, and curly apostrophes.
- What I changed: the AI's list used use/include/write as positive words, which are the verbs inside the prohibitions themselves, so it missed "Do not include..." and "never write..." and skipped "Don't use jargon". I cut the match to 40 characters, added "no fluff/jargon", handled the curly apostrophe, and chose replacement cues that cannot appear inside a prohibition. See entry 9 for a later fix.

## 6. Rule 5: missing role or context

- Tool: Claude
- Prompt (Prompt B): same template, with 'missing role or context'.
- Result: a regex anchored with ^ and $ that matched only short one-sentence prompts with a task verb and no listed context phrase. It said itself that a regex cannot prove semantic absence.
- Follow-up (Prompt C): it listed unlisted context phrasing, multi-line prompts under its character cap, and quoted sample prompts.
- What I changed: the 45-character cap and restricted character class meant it only fired on very short prompts. I rebuilt it as a word count (under 25 words) plus three cue lists (role, audience, situation).

## 7. Rule 6: conflicting instructions

- Tool: Claude
- Prompt (Prompt B): same template, with 'conflicting instructions'.
- Result: a regex that looked for opposing words within 80 characters of each other, such as "brief" and "comprehensive".
- Follow-up (Prompt C): it listed cross-sentence bleed, meta-discussion about prompts, quoted examples, and boundary quirks, and suggested splitting on sentence boundaries first.
- What I changed: the 80-character window crossed sentence boundaries and fired on its own should-not examples. I rebuilt it as pairs (brevity vs. depth, bullets-only vs. prose) checked one sentence at a time, with a sequence cue ("first", "then", "appendix") that skips the sentence. I dropped an always/never pair because it rarely signals a real contradiction.

## 8. Code, tests and UI (Claude)

- Tool: Claude (Anthropic), one chat for the whole build.
- What I asked for: a plan for the assignment, explanations of regex and the highlight-overlay technique, review of my regex test file, then finished versions of `rules.js` and the UI files.
- What Claude wrote: the test harness (`tests/regex-check.js`), `rules.js` (analyze, overlap resolution, scoring, metrics), and `index.html`, `style.css` and `app.js`.
- What I did with it: wrote and ran the rule tests myself, fixed my own failures with Claude's explanations, checked the research file against the code, opened the UI in a browser and tested the three presets, and ran all git commands myself.
- Where Claude was wrong: it first told me to split sentences on semicolons. That broke Rules 1 and 4 and would have hidden Rule 6 conflicts, and it was corrected.

## 9. Cross-check of all six rules against the finished engine (Claude, 2026-12-07)

- Tool: Claude (Anthropic). This ran after `rules.js` was finished, so it tested the rules and did not produce them.
- What was run: the AI's own five "should trigger" and five "should not trigger" prompts for each rule (60 in total) went through `analyze()`. Rule 2's set was written by Claude, because that AI reply was not saved.
- Before the fixes: 55 of 60 agreed.
- Fixes Claude made, each with regression tests added to `tests/regex-check.js` and a matching update to `rules-research.md`:
  - Rule 3: "Tell me about..." and "Help me understand..." never fired because neither starts with a verb in the task-verb list. Added both openers.
  - Rule 4: "Avoid passive voice and write in active voice throughout." was flagged although it names the positive version. The prohibition now stops before " and " or " but ", and a positive verb outside it suppresses the flag. A first attempt counted the noun "answer" as a positive verb and stopped flagging "Never mention legacy frameworks in your answer". It was caught by the same cross-check and narrowed to "write/respond/answer/reply" followed by in, with or using.
  - Rule 6: "Keep it brief but explain in great detail." did not fire. Added "in great/full/more/much detail" to the depth pattern.
- After the fixes: 56 of 60 agreed. The remaining four are kept as known limits, listed at the end of `rules-research.md`: "thanks" used as a noun (Rule 2), a descriptive sentence containing "never read" (Rule 4), and two contradictions that need meaning rather than keywords (Rule 6).
- Also checked: the UI's browser test (22 checks) passes with the updated `rules.js`, and the three presets still score 39, 100 and 70.
