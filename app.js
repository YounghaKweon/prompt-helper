(function () {
  "use strict";

  const PRESETS = {
    weak: "Hi! Could you please write something good about databases? Make it short but also very detailed. Don't use jargon, and don't be boring.",
    strong: "You are a database tutor. Explain how B-tree indexes speed up lookups to a first-year computer science student preparing for an exam. Use 5 bullet points, under 100 words in total, and finish with one example query.",
    conflict: "Give me a one-sentence summary of this paper, and make sure it is an exhaustive, multi-paragraph analysis. Format the answer in bullet points only, using essay format with full paragraphs.",
  };

  const SEVERITY_LABEL = { high: "High", medium: "Medium", low: "Low" };
  const SEVERITY_TIP = {
    high: "High: the prompt can't be followed as written.",
    medium: "Medium: the model has to guess, so answers vary.",
    low: "Low: extra words with a small effect.",
  };

  const DEBOUNCE_MS = 250;

  const $ = (id) => document.getElementById(id);
  const input = $("prompt");
  const backdrop = $("backdrop");
  const notesEl = $("notes");
  const notesCount = $("notes-count");
  const liveStatus = $("live-status");

  let issues = [];
  let labels = [];

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function debounce(fn, ms) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  }

  const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* The textarea grows with its text, so the backdrop (absolutely positioned
     over the same box) never needs scroll syncing. */
  function fit() {
    input.style.height = "auto";
    input.style.height = input.scrollHeight + "px";
  }

  function renderHighlights(text) {
    const spans = [];
    issues.forEach((issue, i) => {
      issue.spans.forEach((sp, j) => spans.push({ start: sp.start, end: sp.end, i, first: j === 0 }));
    });
    spans.sort((a, b) => a.start - b.start);

    let html = "";
    let cursor = 0;
    for (const sp of spans) {
      if (sp.start < cursor) continue;
      html += escapeHtml(text.slice(cursor, sp.start));
      const first = sp.first ? " hl-first" : "";
      html += `<mark class="hl hl-${issues[sp.i].severity}${first}" data-issue="${sp.i}" data-n="${labels[sp.i]}">${escapeHtml(text.slice(sp.start, sp.end))}</mark>`;
      cursor = sp.end;
    }
    // The zero-width space keeps a trailing newline from collapsing, so the
    // backdrop has the same height as the textarea.
    backdrop.innerHTML = html + escapeHtml(text.slice(cursor)) + "\u200b";
  }

  function noteHtml(issue, i) {
    const where = issue.spans.length ? "Highlighted in your prompt" : "Applies to the whole prompt";
    const found = issue.spans.length
      ? `<p class="note-found"><span class="note-label">Found</span><code>${escapeHtml(issue.match)}</code></p>`
      : "";
    return `
      <article class="note note-${issue.severity}" data-issue="${i}" tabindex="0" aria-label="Note ${escapeHtml(labels[i])}: ${escapeHtml(issue.name)}">
        <div class="card-body">
          <div class="d-flex align-items-start gap-2 mb-3">
            <span class="note-n" aria-hidden="true">${escapeHtml(labels[i])}</span>
            <div class="flex-grow-1">
              <h3 class="note-title">${escapeHtml(issue.name)}</h3>
              <div class="note-meta">${escapeHtml(issue.category)} &middot; ${where}</div>
            </div>
            <span class="badge sev-badge sev-${issue.severity}" data-bs-toggle="tooltip" data-bs-placement="left" title="${escapeHtml(SEVERITY_TIP[issue.severity])}">${SEVERITY_LABEL[issue.severity]}</span>
          </div>
          ${found}
          <p><span class="note-label">Why it matters</span>${escapeHtml(issue.why)}</p>
          <p><span class="note-label">Try this</span>${escapeHtml(issue.suggestion)}</p>
        </div>
      </article>`;
  }

  function initTooltips(root) {
    if (!window.bootstrap) return;
    root.querySelectorAll('[data-bs-toggle="tooltip"]').forEach((el) => {
      const old = bootstrap.Tooltip.getInstance(el);
      if (old) old.dispose();
      new bootstrap.Tooltip(el);
    });
  }

  function renderNotes(hasText) {
    if (window.bootstrap) {
      notesEl.querySelectorAll('[data-bs-toggle="tooltip"]').forEach((el) => {
        const t = bootstrap.Tooltip.getInstance(el);
        if (t) t.dispose();
      });
    }

    if (!hasText) {
      notesEl.innerHTML = `
        <div class="notes-empty">
          <h3>Nothing to check yet</h3>
          <p class="mb-0 small">Write or paste a prompt, or load one of the examples. Notes appear here, numbered to match the marks in your text.</p>
        </div>`;
      return;
    }
    if (issues.length === 0) {
      notesEl.innerHTML = `
        <div class="notes-empty notes-clean">
          <h3>No problems found</h3>
          <p class="mb-0 small">None of the six checks fired. That doesn't guarantee a good answer, but nothing here works against you.</p>
        </div>`;
      return;
    }
    notesEl.innerHTML = issues.map(noteHtml).join("");
    initTooltips(notesEl);
  }

  function verdictFor(score) {
    if (score === 100) return { text: "No problems found", cls: "score-good" };
    if (score >= 85) return { text: "Minor issues", cls: "score-good" };
    if (score >= 60) return { text: "Needs work", cls: "score-fair" };
    return { text: "Weak prompt", cls: "score-poor" };
  }

  function renderMetrics(m) {
    $("m-words").textContent = m.words;
    $("m-tokens").textContent = m.estimatedTokens;
    $("m-flags").textContent = m.flags;
    notesCount.textContent = m.flags;

    const sev = m.bySeverity;
    $("m-severity").textContent = m.flags === 0
      ? "None"
      : `${sev.high} high · ${sev.medium} medium · ${sev.low} low`;

    const box = $("metrics");
    box.classList.remove("score-good", "score-fair", "score-poor");
    if (m.score === null) {
      $("score-number").textContent = "–";
      $("score-verdict").innerHTML = "&nbsp;";
      $("score-bar").style.width = "0%";
      $("score-progress").setAttribute("aria-valuenow", "0");
      return;
    }
    const verdict = verdictFor(m.score);
    box.classList.add(verdict.cls);
    $("score-number").textContent = m.score;
    $("score-verdict").textContent = verdict.text;
    $("score-bar").style.width = `${m.score}%`;
    $("score-progress").setAttribute("aria-valuenow", String(m.score));
  }

  function showError(err) {
    console.error(err);
    notesEl.innerHTML = `
      <div class="alert alert-danger mb-0" role="alert">
        The analysis failed, so these notes may be out of date. Reload the page and try again; the console has the details.
      </div>`;
  }

  function analyzeNow() {
    const text = input.value;
    try {
      const result = analyze(text);
      issues = result.issues;
      let n = 0;
      labels = issues.map((issue) => (issue.spans.length ? String(++n) : "¶"));
      renderHighlights(text);
      renderNotes(text.trim().length > 0);
      renderMetrics(result.metrics);
      liveStatus.textContent = text.trim()
        ? `${result.metrics.flags} notes. Score ${result.metrics.score} out of 100.`
        : "";
    } catch (err) {
      showError(err);
    }
  }

  const analyzeSoon = debounce(analyzeNow, DEBOUNCE_MS);

  function setText(text) {
    input.value = text;
    fit();
    analyzeNow();
    input.focus();
  }

  /* Linking marks and notes */

  function marksFor(i) {
    return backdrop.querySelectorAll(`.hl[data-issue="${i}"]`);
  }

  function setActive(i, on) {
    marksFor(i).forEach((m) => m.classList.toggle("is-active", on));
    const card = notesEl.querySelector(`.note[data-issue="${i}"]`);
    if (card) card.classList.toggle("is-active", on);
  }

  function jumpToMark(i) {
    const marks = marksFor(i);
    if (!marks.length) return;
    marks[0].scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    marks.forEach((m) => {
      m.classList.remove("pulse");
      void m.offsetWidth;
      m.classList.add("pulse");
    });
  }

  function focusNoteAtCaret() {
    if (input.selectionStart !== input.selectionEnd) return;
    const pos = input.selectionStart;
    const idx = issues.findIndex((issue) => issue.spans.some((sp) => pos >= sp.start && pos <= sp.end));
    notesEl.querySelectorAll(".note.is-focused").forEach((c) => c.classList.remove("is-focused"));
    if (idx === -1) return;
    const card = notesEl.querySelector(`.note[data-issue="${idx}"]`);
    if (!card) return;
    card.classList.add("is-focused");
    card.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }

  function cardIndex(target) {
    const card = target.closest(".note");
    return card ? Number(card.dataset.issue) : -1;
  }

  /* Offcanvas: built from RULES so it can't drift from the engine */

  function renderCheckList() {
    const typeText = { pattern: "Highlights the words", absence: "Looks at the whole prompt" };
    $("check-list").innerHTML = RULES.map((rule) => `
      <li>
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <span class="check-name">${escapeHtml(rule.name)}</span>
          <span class="badge sev-badge sev-${rule.severity}">${SEVERITY_LABEL[rule.severity]}</span>
        </div>
        <div class="note-meta mb-1">${escapeHtml(rule.category)} &middot; ${typeText[rule.type]}</div>
        <div class="small">${escapeHtml(rule.why)}</div>
      </li>`).join("");
  }

  /* Wiring */

  input.addEventListener("input", () => {
    fit();
    analyzeSoon();
  });
  input.addEventListener("click", focusNoteAtCaret);
  input.addEventListener("keyup", (e) => {
    if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End") focusNoteAtCaret();
  });
  window.addEventListener("resize", debounce(fit, 100));

  $("analyze").addEventListener("click", analyzeNow);
  $("clear").addEventListener("click", () => setText(""));
  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => setText(PRESETS[btn.dataset.preset]));
  });

  notesEl.addEventListener("mouseover", (e) => {
    const i = cardIndex(e.target);
    if (i >= 0) setActive(i, true);
  });
  notesEl.addEventListener("mouseout", (e) => {
    const i = cardIndex(e.target);
    if (i >= 0) setActive(i, false);
  });
  notesEl.addEventListener("focusin", (e) => {
    const i = cardIndex(e.target);
    if (i >= 0) setActive(i, true);
  });
  notesEl.addEventListener("focusout", (e) => {
    const i = cardIndex(e.target);
    if (i >= 0) setActive(i, false);
  });
  notesEl.addEventListener("click", (e) => {
    if (e.target.closest(".sev-badge")) return;
    const i = cardIndex(e.target);
    if (i >= 0) jumpToMark(i);
  });
  notesEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.target.dataset.issue === undefined) return;
    jumpToMark(Number(e.target.dataset.issue));
  });

  renderCheckList();
  initTooltips(document);
  fit();
  analyzeNow();
})();