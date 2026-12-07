# Rule Research

Detection type: **pattern** = a regex finds text, so it can be highlighted.
**absence** = something is missing, so it only gets a card.

---

## Rule 1: Vague modifiers

- **Category:** Ambiguity
- **Severity:** medium
- **Detection type:** pattern (one span per match), with a calibration check
- **Detects:** subjective quality or size words: good, nice, better, best, short, long, brief, detailed, concise, punchy, professional, simple, clear
- **Calibration:** skip a sentence if it contains a digit or a number word (one to ten, single). A unit word alone does not count, because "a long paragraph" names a unit but is still vague.
- **Regex:** `/\b(good|nice|better|best|short|long|brief|detailed|concise|punchy|professional|simple|clear)\b/gi`, run on each sentence. A sentence is skipped when it matches `/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|single)\b/i`. Sentences split on `.`, `!`, `?` and newlines.
- **Why it hurts:** the model has to guess what "short" or "good" means, so each run uses a different standard and the answer rarely matches what the writer wanted.
- **Fix:** replace the word with something measurable: "short" becomes "under 100 words".
- **Known false positives:** "too short" describing a physical object; no regex can read intent. Misses: a number word that is not a measurement still counts as calibration, so "Give me one good example." is not flagged.
- **Testing notes:** the AI's regex missed "a good summary" and "a short story", and flagged "Keep it short, under 50 words." Rebuilt as a flat word list plus a calibration check. Two bugs of my own: I first counted a unit word ("paragraph") as a measurement, so "Write a long paragraph." was skipped; calibration now requires a quantity. I also split sentences on `;`, which separated "Keep it short" from "under 50 words" in "Keep it short; under 50 words." and flagged it; I removed `;` from the splitter.
- **Overlap:** shares words with Rule 6. Rule 6 takes priority.

---

## Rule 2: Conversational filler

- **Category:** Filler
- **Severity:** low
- **Detection type:** pattern (one span per match)
- **Detects:** greetings, pleasantries and hedged openers: hi, hello, hey, please, kindly, thanks, thank you, thanks so much, thanks in advance, I was wondering if, I just wanted to, sorry to bother you, if you don't mind, no rush, could you possibly, hope you're doing well
- **Calibration:** skip a match that sits directly inside quotation marks, because the phrase is being discussed, not used.
- **Regex:** `/\b(hi|hello|hey|please|kindly|thanks?( you)?( so much| in advance)?|i was wondering if|i just wanted to|sorry to bother you|if you don['’]t mind|no rush|could you possibly|hope you['’]?re doing well)(?!-)\b/gi`, plus a check that skips a match when the character before it is a quote mark.
- **Why it hurts:** the pleasantry carries no instruction and pushes the actual task further from the start of the prompt.
- **Fix:** delete it and open with the task verb: "Summarize…", "List…".
- **Known false positives:** "Write a polite email" (politeness is the requested tone; not flagged); "please" in a natural short request is flagged; a filler word in the middle of a quoted passage is still flagged, because the quote check only looks at the character right before the match.
- **Testing notes:** the AI's regex was anchored to the start and required a greeting then a lead-in, so it matched only 2 of its 5 trigger prompts and nothing in "Hi, explain recursion". Replaced with a flat phrase list matched anywhere. "Hi-fi speakers" matched "hi" until I added (?!-), since \b treats a hyphen as a word boundary.
- **Overlap:** none.

---

## Rule 3: Missing output format

- **Category:** Output contract
- **Severity:** medium
- **Detection type:** absence (card only)
- **Detects:** a task verb (write, summarize, explain, compare, generate, list…) and no format or length cue anywhere in the prompt
- **Format cues:** named formats (json, csv, yaml, xml, html, markdown, table, bullets, bullet points, numbered, checklist, outline, paragraph, code block, tl;dr, haiku, poem, tweet, thread, step-by-step, pros and cons, key takeaways, q&a); a quantity next to a unit ("5 bullet points", "100 words", "one sentence", "3 ideas"); limits ("under", "at most", "no more than", "max", "up to", "within", "fewer than" plus a number)
- **Regex:** fires when `TASK_VERB` matches and `FORMAT_CUE` does not; neither has a `g` flag. `TASK_VERB` is `/\b(write|draft|summari[sz]e|explain|compare|generate|create|list|outline|rewrite|translate|extract|describe|review|fix|give me)\b/i`. `FORMAT_CUE` is `/\b(json|csv|yaml|xml|html|markdown|tables?|bulleted|bullets?|bullet points?|numbered|checklist|outline|paragraphs?|code block|tl;?dr|haiku|poem|tweets?|thread|step-by-step|pros and cons|key takeaways|q&a)\b|\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|single)[ -]+(\w+[ -]+)?(words?|sentences?|bullets?|bullet points?|paragraphs?|lines?|points?|items?|steps?|ideas?|examples?|options?|tips?|characters?)\b|\b(under|at most|no more than|max(imum)?|up to|within|fewer than)\s+\d+/i`
- **Why it hurts:** often the model picks long prose with an intro and a closing summary when no format is requested, so the writer has to trim or restructure it.
- **Fix:** name the shape: "as a 5-bullet list", "in a table with columns X and Y", "under 100 words".
- **Known false positives:** a quick factual question where any short answer is fine; "What is a list?" (the word "list" counts as a task verb); "email" names a genre but not a length, so it is not treated as a format cue.
- **Testing notes:** the AI's regex checked only the rest of the sentence after each verb, and `list` appeared in both its verb list and its format list, so "as a numbered list" flagged itself. It also missed "under 100 words" and formats stated before the verb or in the next sentence. Rebuilt as a whole-prompt check.
- **Overlap:** none.

---

## Rule 4: Negative-only constraints

- **Category:** Phrasing
- **Severity:** medium
- **Detection type:** pattern (one span per match)
- **Detects:** a short span starting at do not, don't, never, avoid, refrain from or stop, running up to 40 characters and ending at a comma, semicolon, period, `!`, `?` or newline; and "no" followed by fluff, filler, jargon, cliché(s) or buzzword(s)
- **Calibration:** skip a sentence if it has a replacement cue: instead, rather than, only, focus on, stick to, keep, prefer. Sentences split on `.`, `!`, `?` and newlines, not on `;`, so "Don't use jargon; instead, explain it simply." stays one sentence. Do **not** use use/include/write as cues, because those verbs appear in the prohibitions themselves.
- **Regex:** `/\b(?:do not|don['’]t|never|avoid|refrain from|stop)\b[^.!?;,\n]{0,40}|\bno (?:fluff|filler|jargon|clich[eé]s?|buzzwords?)\b/gi`, skipped in any sentence matching `/\b(instead|rather than|only|focus on|stick to|keep|prefer)\b/i`
- **Why it hurts:** instead of being told what to do, the model is told what to avoid, which leaves the target open, and the named concepts stay in the prompt.
- **Fix:** state the positive version: "Don't use jargon" becomes "Write for a high-school reader".
- **Known false positives:** descriptions rather than instructions ("a linter rule that flags variables never read"); quoted text.
- **Testing notes:** the AI's regex suppressed on use/include/write, which are the verbs inside the prohibitions, so it missed "Do not include…" and "never write…" and skipped "Don't use jargon". It also ignored "no fluff". I first split sentences on ";", which separated "Don't use jargon" from "instead, explain it simply", so both "Don't use jargon; instead, explain it simply." and "No fluff; focus on concrete steps." were flagged. Removing ";" from the splitter fixed both.
- **Overlap:** A negation span can contain words Rule 1 flags ("don't make it too long" contains "long").

---

## Rule 5: Missing context

- **Category:** Context
- **Severity:** medium
- **Detection type:** absence (card only)
- **Detects:** a task verb, none of the role, audience or situation cues, and fewer than 25 words (`MIN_WORDS_WITH_CONTEXT`)
- **Cues:** role (you are, you're, act as, acting as, pretend, your role, role:); audience (audience, reader, beginner, novice, student, stakeholder, non-technical, junior, senior, client, customer, boss, team, manager, kid, child, year-old, for my, for our); situation (I am, I'm, I have, I need to, I want to, we are, we're, because, so that, goal, context:, background:, deadline, exam, interview, working on)
- **Regex:** fires when `TASK_VERB` (same as Rule 3) matches, none of three cue regexes match, and the prompt has fewer than 25 words. `ROLE` is `/\b(you are|you['’]re|act as|acting as|pretend|your role|role:)\b/i`. `AUDIENCE` is `/\b(audience|readers?|beginners?|novices?|students?|stakeholders?|non-technical|junior|senior|clients?|customers?|boss|team|managers?|kids?|child|children|year[- ]old|for (my|our))\b/i`. `SITUATION` is `/\b(i am|i['’]m|i have|i need to|i want to|we are|we['’]re|because|so that|goal|context:|background:|deadline|exam|interview|working on)\b/i`.
- **Why it hurts:** without an audience, purpose or situation, the model has to guess the depth and angle, so it defaults to a generic answer.
- **Fix:** add who it is for and why: "Explain recursion to a beginner preparing for an exam."
- **Known false positives:** a short prompt that names exact technologies and a clear task ("Compare B-tree and hash indexes in PostgreSQL") is flagged. Misses: a prompt of 25 words or more with no cues is not flagged, and a cue word used for something else ("senior" in "senior SRE", "team" in "team name") satisfies the check.
- **Testing notes:** the AI's regex was anchored to a single sentence with a 45-character cap and a restricted character class, so it could only fire on very short one-sentence prompts. Rebuilt as a word count plus cue lists.
- **Overlap:** none.

---

## Rule 6: Conflicting instructions

- **Category:** Contradiction
- **Severity:** high
- **Detection type:** pattern, two spans per issue
- **Detects:** a pair of opposing demands in one sentence. Pair 1, brevity (one-sentence, brief, briefly, concise, concisely, short, tl;dr) vs. depth (in-depth, detailed, thorough, comprehensive, exhaustive, multi-paragraph, every edge case, a lot of detail). Pair 2, "bullets only" / "bullet points only" vs. full paragraphs, essay format, prose only, paragraph form. Each issue reports two spans, one for each side.
- **Calibration:** skip a sentence with a sequence cue: first, then, next, followed by, separate, appendix, compared to
- **Regex:** a list of pairs, each with an `a` and a `b` regex, tested with `.match()` (no `g` flag) on one sentence at a time. Pair 1 (brevity vs. depth): `a` is `/\b(one[- ]sentence|brief(ly)?|concise(ly)?|short|tl;?dr)\b/i`, `b` is `/\b(in[- ]depth|detailed|thorough(ly)?|comprehensive(ly)?|exhaustive|multi[- ]paragraph|every edge case|a lot of detail)\b/i`. Pair 2 (bullets only vs. prose): `a` is `/\b(bullets?|bullet points?|bulleted)\s+only\b/i`, `b` is `/\b(full paragraphs?|essay format|prose only|paragraph form)\b/i`. A sentence with `SEQUENCE_CUE` is skipped: `/\b(first|then|next|followed by|after that|separate|appendix|compared to)\b/i`.
- **Why it hurts:** since the model cannot satisfy both, it picks one or averages them quietly, and the writer does not know which instruction was ignored.
- **Fix:** choose one, or split into stages: "Give a one-sentence summary, then a detailed section on edge cases."
- **Known false positives:** opposite words about different objects ("a concise overview and detailed notes in an appendix"; the "appendix" cue catches this one, but "a concise intro and a detailed conclusion" is flagged); a regex cannot check the same-object condition. Misses: a conflict spread over two sentences ("Keep it brief. Also be thorough.") is not caught.
- **Testing notes:** the AI's regex crossed sentence boundaries and fired on its own should-not examples. Rebuilt as pairs checked per sentence. Dropped the always/never pair because it rarely signals a real contradiction.
- **Overlap:** wins over Rule 1 on shared words.

## Overlap priority

When two rules flag the same characters, the higher one wins:
Rule 6 (conflict) > Rule 4 (negative) > Rule 1 (vague) > Rule 2 (filler).
