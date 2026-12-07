function run(name, hits, shouldTrigger, shouldNot) {
  console.log(`\n== ${name}`);
  let fails = 0;
  for (const t of shouldTrigger) {
    const ok = hits(t).length > 0;
    if (!ok) fails++;
    console.log(ok ? "PASS" : "FAIL", "(should trigger)", t);
  }
  for (const t of shouldNot) {
    const ok = hits(t).length === 0;
    if (!ok) fails++;
    console.log(ok ? "PASS" : "FAIL", "(should not)", t);
  }
  console.log(fails === 0 ? "all pass" : `${fails} failing`);
  return fails;
}

// Splitting on ";" would separate a vague word or a negation from the
// measure or replacement that follows it, so only . ! ? and newlines split.
function splitSentences(text) {
  const out = [];
  for (const m of text.matchAll(/[^.!?\n]+[.!?\n]*/g)) {
    out.push({ text: m[0], start: m.index });
  }
  return out;
}

// Shared by Rules 3 and 5. No "g" flag: .test() on a global regex keeps
// lastIndex between calls and returns alternating results.
const TASK_VERB = /\b(write|draft|summari[sz]e|explain|compare|generate|create|list|outline|rewrite|translate|extract|describe|review|fix|give me)\b/i;

let totalFails = 0;

/* Rule 1: vague modifiers */

const VAGUE = /\b(good|nice|better|best|short|long|brief|detailed|concise|punchy|professional|simple|clear)\b/gi;
const CALIBRATION = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|single)\b/i;

function vagueHits(text) {
  const hits = [];
  for (const s of splitSentences(text)) {
    if (CALIBRATION.test(s.text)) continue;
    for (const m of s.text.matchAll(VAGUE)) {
      hits.push({ word: m[0], start: s.start + m.index });
    }
  }
  return hits;
}

totalFails += run("Rule 1: vague modifiers", vagueHits,
  [
    "Write a short story.",
    "Give me a good summary.",
    "Make it better.",
    "Explain it in a clear, simple way.",
    "Write a long paragraph.",
    "Keep it brief. Then write a detailed summary in 3 bullet points.",
  ],
  [
    "Keep it short, under 50 words.",
    "Keep it short; under 50 words.",
    "Write a summary in 3 bullet points.",
    "Summarize in at most 20 words, keep it concise.",
  ]
);

/* Rule 2: conversational filler */

const FILLER = /\b(hi|hello|hey|please|kindly|thanks?( you)?( so much| in advance)?|i was wondering if|i just wanted to|sorry to bother you|if you don['’]t mind|no rush|could you possibly|hope you['’]?re doing well)(?!-)\b/gi;

function fillerHits(text) {
  const hits = [];
  for (const m of text.matchAll(FILLER)) {
    const before = text[m.index - 1];
    if (['"', "'", '“', '‘'].includes(before)) continue;
    hits.push({ word: m[0], start: m.index });
  }
  return hits;
}

totalFails += run("Rule 2: filler", fillerHits,
  [
    "Hi, explain recursion.",
    "Hey there! Hope you're doing well, I just wanted to ask how DNS works.",
    "Could you possibly explain recursion if you don't mind?",
    "Thanks so much in advance!",
  ],
  [
    "Write a polite email declining a meeting.",
    "How do I say 'thanks so much in advance' in a cover letter?",
    "Hi-fi speakers are expensive; compare two models.",
  ]
);

/* Rule 3: missing output format (absence) */

const COUNT = "\\d+|one|two|three|four|five|six|seven|eight|nine|ten|single";
const UNIT = "words?|sentences?|bullets?|bullet points?|paragraphs?|lines?|points?|items?|steps?|ideas?|examples?|options?|tips?|characters?";
const FORMAT_CUE = new RegExp(
  [
    "\\b(json|csv|yaml|xml|html|markdown|tables?|bulleted|bullets?|bullet points?|numbered|checklist|outline|paragraphs?|code block|tl;?dr|haiku|poem|tweets?|thread|step-by-step|pros and cons|key takeaways|q&a)\\b",
    `\\b(${COUNT})[ -]+(\\w+[ -]+)?(${UNIT})\\b`,
    "\\b(under|at most|no more than|max(imum)?|up to|within|fewer than)\\s+\\d+",
  ].join("|"),
  "i"
);

function missingFormat(text) {
  return TASK_VERB.test(text) && !FORMAT_CUE.test(text) ? [{ rule: "format" }] : [];
}

totalFails += run("Rule 3: missing output format", missingFormat,
  [
    "Summarize this article about supply chain bottlenecks.",
    "Explain how B-tree indexes work in databases.",
    "Write a product launch announcement for our new task tracker.",
    "Compare PostgreSQL and MySQL for a web backend.",
    "Generate ideas for a Q1 marketing campaign.",
    "Draft an email to my boss.",
  ],
  [
    "Summarize this article in 5 bullet points.",
    "Write a JSON object representing a user profile.",
    "Compare PostgreSQL and MySQL in a markdown table.",
    "Extract the action items from these notes as a numbered list.",
    "Explain recursion in under 100 words.",
    "Summarize this article. Use 3 bullets.",
    "Use a table to compare Postgres and MySQL.",
    "What is recursion?",
  ]
);

/* Rule 4: negative-only constraints */

const NEGATION = /\b(?:do not|don['’]t|never|avoid|refrain from|stop)\b[^.!?;,\n]{0,40}|\bno (?:fluff|filler|jargon|clich[eé]s?|buzzwords?)\b/gi;
// "use", "include" and "write" are not cues: the prohibitions use those verbs too.
const REPLACEMENT = /\b(instead|rather than|only|focus on|stick to|keep|prefer)\b/i;

function negativeHits(text) {
  const hits = [];
  for (const s of splitSentences(text)) {
    if (REPLACEMENT.test(s.text)) continue;
    for (const m of s.text.matchAll(NEGATION)) {
      hits.push({ word: m[0], start: s.start + m.index });
    }
  }
  return hits;
}

totalFails += run("Rule 4: negative-only constraints", negativeHits,
  [
    "Don't use jargon, don't be boring, and don't make it too long.",
    "Do not include code comments.",
    "Stop using passive voice.",
    "No fluff.",
    "Never mention competitors.",
    "Avoid sounding like an AI, no fluff, and no filler phrases.",
  ],
  [
    "Don't use jargon; instead, explain it in plain language.",
    "Avoid passive voice and keep it active.",
    "No fluff; focus on concrete steps and measurable outcomes.",
    "Never guess; only use values from the text.",
  ]
);

/* Rule 5: missing context (absence) */

const ROLE = /\b(you are|you['’]re|act as|acting as|pretend|your role|role:)\b/i;
const AUDIENCE = /\b(audience|readers?|beginners?|novices?|students?|stakeholders?|non-technical|junior|senior|clients?|customers?|boss|team|managers?|kids?|child|children|year[- ]old|for (my|our))\b/i;
const SITUATION = /\b(i am|i['’]m|i have|i need to|i want to|we are|we['’]re|because|so that|goal|context:|background:|deadline|exam|interview|working on)\b/i;
const MIN_WORDS_WITH_CONTEXT = 25;

function missingContext(text) {
  const words = text.trim().split(/\s+/).length;
  const hasCue = ROLE.test(text) || AUDIENCE.test(text) || SITUATION.test(text);
  return TASK_VERB.test(text) && !hasCue && words < MIN_WORDS_WITH_CONTEXT
    ? [{ rule: "context" }]
    : [];
}

totalFails += run("Rule 5: missing context", missingContext,
  [
    "Explain how caching works.",
    "Review this SQL query and suggest improvements.",
    "Write a follow-up email after a meeting.",
    "Give me some ideas to improve retention.",
    "Summarize the main takeaways from this.",
    "Fix my code.",
    "Write a cover letter.",
    "Explain how caching works in web applications when the server is under heavy load and many users request the same data at once.",
  ],
  [
    "Explain how caching works for a junior backend engineer preparing for a system design interview.",
    "Act as a senior SRE and review this Terraform plan.",
    "Context: I met with a prospective B2B client to scope a pilot. Write a concise follow-up email confirming next steps.",
    "Create a 5-bullet executive brief for non-technical stakeholders based on this incident postmortem.",
    "Explain recursion to a 10 year old, I am her tutor.",
    "Explain recursion. I have a CS exam tomorrow and I'm a beginner.",
    "What is recursion?",
  ]
);

/* Rule 6: conflicting instructions */

const CONFLICT_PAIRS = [
  {
    label: "brevity vs. depth",
    a: /\b(one[- ]sentence|brief(ly)?|concise(ly)?|short|tl;?dr)\b/i,
    b: /\b(in[- ]depth|detailed|thorough(ly)?|comprehensive(ly)?|exhaustive|multi[- ]paragraph|every edge case|a lot of detail)\b/i,
  },
  {
    label: "bullets only vs. prose",
    a: /\b(bullets?|bullet points?|bulleted)\s+only\b/i,
    b: /\b(full paragraphs?|essay format|prose only|paragraph form)\b/i,
  },
];
const SEQUENCE_CUE = /\b(first|then|next|followed by|after that|separate|appendix|compared to)\b/i;

function conflictHits(text) {
  const hits = [];
  for (const s of splitSentences(text)) {
    if (SEQUENCE_CUE.test(s.text)) continue;
    for (const pair of CONFLICT_PAIRS) {
      const a = s.text.match(pair.a);
      const b = s.text.match(pair.b);
      if (!a || !b) continue;
      hits.push({
        label: pair.label,
        spans: [
          { start: s.start + a.index, end: s.start + a.index + a[0].length },
          { start: s.start + b.index, end: s.start + b.index + b[0].length },
        ],
      });
    }
  }
  return hits;
}

totalFails += run("Rule 6: conflicting instructions", conflictHits,
  [
    "Be concise but also comprehensive.",
    "Write a short, detailed explanation.",
    "Keep it brief and cover every edge case in thorough, in-depth detail.",
    "Give me a one-sentence summary of this paper, and make sure it is an exhaustive, multi-paragraph analysis.",
    "Format the entire response in bullet points only, using essay format with full paragraphs.",
    "Explain in one sentence, with a lot of detail.",
  ],
  [
    "Give me a short summary first, followed by a detailed breakdown for deeper study.",
    "Explain why short prompts often fail compared to long, detailed prompts.",
    "Keep it brief. Next, give a detailed breakdown of the architecture.",
    "Summarize the main argument concisely, and include specific metrics to support each point.",
    "Always use clean variable names. Never guess when a schema is missing.",
  ]
);

/* Offsets must point into the original text, for the highlight overlay. */

function spansOk(text, hits, getSpans) {
  return hits.length > 0 && hits.every((h) => getSpans(h).every((sp) => sp.end > sp.start && sp.start >= 0 && sp.end <= text.length));
}

const checks = [
  ["Rule 1", vagueHits("Keep it short. Make it good."), "Keep it short. Make it good.",
    (h) => [{ start: h.start, end: h.start + h.word.length }]],
  ["Rule 2", fillerHits("Hi there. Thanks so much."), "Hi there. Thanks so much.",
    (h) => [{ start: h.start, end: h.start + h.word.length }]],
  ["Rule 4", negativeHits("Don't use jargon. Never guess."), "Don't use jargon. Never guess.",
    (h) => [{ start: h.start, end: h.start + h.word.length }]],
  ["Rule 6", conflictHits("Be concise but comprehensive."), "Be concise but comprehensive.",
    (h) => h.spans],
];
console.log("\n== Offsets");
for (const [name, hits, text, getSpans] of checks) {
  const ok = spansOk(text, hits, getSpans);
  if (!ok) totalFails++;
  console.log(ok ? "PASS" : "FAIL", name, "spans point into the original text");
}
const sample = "Keep it short. Make it good.";
const sliceOk = vagueHits(sample).every((h) => sample.slice(h.start, h.start + h.word.length) === h.word);
if (!sliceOk) totalFails++;
console.log(sliceOk ? "PASS" : "FAIL", "Rule 1 sliced text equals the matched word");

console.log(totalFails === 0 ? "\nALL RULES PASS" : `\n${totalFails} FAILING`);
process.exitCode = totalFails === 0 ? 0 : 1;