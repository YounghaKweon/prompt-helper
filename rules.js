function splitSentences(text) {
  const out = [];
  for (const m of text.matchAll(/[^.!?\n]+[.!?\n]*/g)) {
    out.push({ text: m[0], start: m.index });
  }
  return out;
}

// Shared by the two absence rules. No "g" flag: .test() on a global regex
// keeps lastIndex between calls and returns alternating results.
const TASK_VERB = /\b(write|draft|summari[sz]e|explain|compare|generate|create|list|outline|rewrite|translate|extract|describe|review|fix|give me)\b/i;

/* Rule 1: vague modifiers */

const VAGUE = /\b(good|nice|better|best|short|long|brief|detailed|concise|punchy|professional|simple|clear)\b/gi;
const CALIBRATION = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|single)\b/i;

function detectVague(text) {
  const issues = [];
  for (const s of splitSentences(text)) {
    if (CALIBRATION.test(s.text)) continue;
    for (const m of s.text.matchAll(VAGUE)) {
      const start = s.start + m.index;
      issues.push({ ruleId: "vague", match: m[0], spans: [{ start, end: start + m[0].length }] });
    }
  }
  return issues;
}

/* Rule 2: conversational filler */

const FILLER = /\b(hi|hello|hey|please|kindly|thanks?( you)?( so much| in advance)?|i was wondering if|i just wanted to|sorry to bother you|if you don['’]t mind|no rush|could you possibly|hope you['’]?re doing well)(?!-)\b/gi;

function detectFiller(text) {
  const issues = [];
  for (const m of text.matchAll(FILLER)) {
    if (['"', "'", "“", "‘"].includes(text[m.index - 1])) continue;
    issues.push({ ruleId: "filler", match: m[0], spans: [{ start: m.index, end: m.index + m[0].length }] });
  }
  return issues;
}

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

function detectFormat(text) {
  return TASK_VERB.test(text) && !FORMAT_CUE.test(text)
    ? [{ ruleId: "format", match: "", spans: [] }]
    : [];
}

/* Rule 4: negative-only constraints */

const NEGATION = /\b(?:do not|don['’]t|never|avoid|refrain from|stop)\b[^.!?;,\n]{0,40}|\bno (?:fluff|filler|jargon|clich[eé]s?|buzzwords?)\b/gi;
// "use", "include" and "write" are not cues: the prohibitions use those verbs too.
const REPLACEMENT = /\b(instead|rather than|only|focus on|stick to|keep|prefer)\b/i;

function detectNegative(text) {
  const issues = [];
  for (const s of splitSentences(text)) {
    if (REPLACEMENT.test(s.text)) continue;
    for (const m of s.text.matchAll(NEGATION)) {
      const start = s.start + m.index;
      issues.push({ ruleId: "negative", match: m[0], spans: [{ start, end: start + m[0].length }] });
    }
  }
  return issues;
}

/* Rule 5: missing context (absence) */

const ROLE = /\b(you are|you['’]re|act as|acting as|pretend|your role|role:)\b/i;
const AUDIENCE = /\b(audience|readers?|beginners?|novices?|students?|stakeholders?|non-technical|junior|senior|clients?|customers?|boss|team|managers?|kids?|child|children|year[- ]old|for (my|our))\b/i;
const SITUATION = /\b(i am|i['’]m|i have|i need to|i want to|we are|we['’]re|because|so that|goal|context:|background:|deadline|exam|interview|working on)\b/i;
const MIN_WORDS_WITH_CONTEXT = 25;

function detectContext(text) {
  const words = text.trim().split(/\s+/).length;
  const hasCue = ROLE.test(text) || AUDIENCE.test(text) || SITUATION.test(text);
  return TASK_VERB.test(text) && !hasCue && words < MIN_WORDS_WITH_CONTEXT
    ? [{ ruleId: "context", match: "", spans: [] }]
    : [];
}

/* Rule 6: conflicting instructions */

const CONFLICT_PAIRS = [
  {
    a: /\b(one[- ]sentence|brief(ly)?|concise(ly)?|short|tl;?dr)\b/i,
    b: /\b(in[- ]depth|detailed|thorough(ly)?|comprehensive(ly)?|exhaustive|multi[- ]paragraph|every edge case|a lot of detail)\b/i,
  },
  {
    a: /\b(bullets?|bullet points?|bulleted)\s+only\b/i,
    b: /\b(full paragraphs?|essay format|prose only|paragraph form)\b/i,
  },
];
const SEQUENCE_CUE = /\b(first|then|next|followed by|after that|separate|appendix|compared to)\b/i;

function detectConflict(text) {
  const issues = [];
  for (const s of splitSentences(text)) {
    if (SEQUENCE_CUE.test(s.text)) continue;
    for (const pair of CONFLICT_PAIRS) {
      const a = s.text.match(pair.a);
      const b = s.text.match(pair.b);
      if (!a || !b) continue;
      issues.push({
        ruleId: "conflict",
        match: `${a[0]} / ${b[0]}`,
        spans: [
          { start: s.start + a.index, end: s.start + a.index + a[0].length },
          { start: s.start + b.index, end: s.start + b.index + b[0].length },
        ],
      });
    }
  }
  return issues;
}

/* Rule table. Order is priority, highest first (Rule 6 > 4 > 1 > 2); when two
   issues cover the same characters, the earlier rule wins. */

const RULES = [
  {
    id: "conflict",
    name: "Conflicting instructions",
    category: "Contradiction",
    severity: "high",
    type: "pattern",
    why: "The model cannot satisfy both requests, so it quietly picks one or averages them, and you won't know which instruction was ignored.",
    suggest: (issue) => `These two ask for opposite things: ${issue.match}. Choose one, or split it into steps, for example "Give a one-sentence summary, then a detailed section on edge cases."`,
    detect: detectConflict,
  },
  {
    id: "negative",
    name: "Negative-only constraint",
    category: "Phrasing",
    severity: "medium",
    type: "pattern",
    why: "The model is told what to avoid but not what to produce, so the target stays open and the banned words are still in your prompt.",
    suggest: (issue) => `Say what to do instead of "${issue.match}". For example, "Don't use jargon" becomes "Write for a high-school reader".`,
    detect: detectNegative,
  },
  {
    id: "vague",
    name: "Vague modifier",
    category: "Ambiguity",
    severity: "medium",
    type: "pattern",
    why: "The model has to guess what this word means, so each run uses a different standard and the answer rarely matches what you wanted.",
    suggest: (issue) => `Replace "${issue.match}" with something measurable, such as "under 100 words" or "3 bullet points".`,
    detect: detectVague,
  },
  {
    id: "filler",
    name: "Conversational filler",
    category: "Filler",
    severity: "low",
    type: "pattern",
    why: "The greeting or pleasantry gives the model no instruction and pushes the actual task further from the start of the prompt.",
    suggest: (issue) => `Delete "${issue.match}" and open with the task verb, for example "Summarize…" or "List…".`,
    detect: detectFiller,
  },
  {
    id: "format",
    name: "Missing output format",
    category: "Output contract",
    severity: "medium",
    type: "absence",
    why: "Without a requested format the model picks its own, often long prose with an intro and a closing summary, so you have to trim or restructure it.",
    suggest: () => 'Name the shape of the answer: "as a 5-bullet list", "in a table with columns X and Y", or "under 100 words".',
    detect: detectFormat,
  },
  {
    id: "context",
    name: "Missing context",
    category: "Context",
    severity: "medium",
    type: "absence",
    why: "Without an audience, purpose or situation, the model has to guess the depth and angle, so it defaults to a generic answer.",
    suggest: () => 'Add who it is for and why: "Explain recursion to a beginner preparing for an exam."',
    detect: detectContext,
  },
];

/* Engine */

function overlaps(a, b) {
  return a.start < b.end && b.start < a.end;
}

// Keeps the highest-priority issue wherever spans collide. Absence issues have
// no spans, so they never collide.
function resolveOverlaps(issues) {
  const rank = new Map(RULES.map((rule, i) => [rule.id, i]));
  const byPriority = [...issues].sort((x, y) => rank.get(x.ruleId) - rank.get(y.ruleId));
  const kept = [];
  for (const issue of byPriority) {
    const clashes = issue.spans.some((sp) =>
      kept.some((k) => k.spans.some((ks) => overlaps(sp, ks)))
    );
    if (!clashes) kept.push(issue);
  }
  return kept;
}

function byPosition(x, y) {
  const xs = x.spans.length ? x.spans[0].start : Infinity;
  const ys = y.spans.length ? y.spans[0].start : Infinity;
  return xs - ys;
}

const SEVERITY_PENALTY = { high: 15, medium: 8, low: 3 };

function computeMetrics(text, issues) {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const bySeverity = { high: 0, medium: 0, low: 0 };
  let penalty = 0;
  for (const issue of issues) {
    bySeverity[issue.severity]++;
    penalty += SEVERITY_PENALTY[issue.severity];
  }
  return {
    words,
    characters: text.length,
    estimatedTokens: words === 0 ? 0 : Math.ceil(text.length / 4),
    flags: issues.length,
    bySeverity,
    score: words === 0 ? null : Math.max(0, 100 - penalty),
  };
}

function analyze(text) {
  const rawIssues = RULES.flatMap((rule) => rule.detect(text));
  const issues = resolveOverlaps(rawIssues)
    .map((issue) => {
      const rule = RULES.find((r) => r.id === issue.ruleId);
      return {
        ...issue,
        name: rule.name,
        category: rule.category,
        severity: rule.severity,
        type: rule.type,
        why: rule.why,
        suggestion: rule.suggest(issue),
      };
    })
    .sort(byPosition);
  return { issues, metrics: computeMetrics(text, issues) };
}

if (typeof module !== "undefined") module.exports = { RULES, analyze, splitSentences };