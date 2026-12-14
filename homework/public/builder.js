// Teacher-side assignment builder: paste a Gemara, Claude drafts it, you edit and publish.
import { esc, heb } from "./firebase.js";
import { renumber, checkAssignment, questionCount, isInfo } from "./assignments.js";
import { draftAssignment, reviseAssignment, draftFromPrompt } from "./generator.js";
import { saveAssignment, deleteAssignment, newId } from "./store.js";
import { loadSefaria, bareHebrew, isLineRef } from "./sefaria.js";

const BLANK_STEP = () => ({ text: "", options: ["", ""], answer: -1, hint: "", why: "" });
const BLANK_Q = {
  select: () => ({ type: "select", prompt: "", options: ["", ""], answer: "" }),
  order: () => ({ type: "order", prompt: "", joiner: "because", answer: ["", "", ""], options: [] }),
  mcq: () => ({ type: "mcq", prompt: "", options: ["", "", "", ""], answer: -1 }),
  dialogue: () => ({ type: "dialogue", lines: [["Teacher", ""], ["Student", ""]] }),
  reading: () => ({ type: "reading", text: "" }),
  written: () => ({ type: "written", prompt: "", sample: "" }),
  cases: () => ({ type: "cases", prompt: "", steps: [BLANK_STEP()] }),
  chat: () => ({ type: "chat", prompt: "", name: "Dovi", opener: "", goal: "", facts: "", maxTurns: 3 }),
};
const TYPE_NAMES = { select: "Word bank", order: "Put in order", mcq: "Multiple choice", written: "Typed answer", reading: "Reading", dialogue: "Everyday example", cases: "Step by step", chat: "Classmate chat" };

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const lines = (s) => String(s || "").split("\n").map((x) => x.trim()).filter(Boolean);
const paras = (s) => String(s || "").split(/\n\s*\n/).map((x) => x.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);

// opts: { root, user, assignment (existing or null), onExit }
export function openBuilder(opts) {
  const { root, user, onExit } = opts;
  // Plain copy without the Firestore timestamps (they aren't edited and don't copy cleanly).
  let a = null;
  if (opts.assignment) {
    const { createdAt, updatedAt, ...rest } = opts.assignment;
    a = JSON.parse(JSON.stringify(rest));
  }
  let form = {
    title: "", gemara: "", translation: "", focus: "",
    mode: "form", prompt: "",
    level: "easy", questionCount: 6, types: ["select", "order", "mcq", "dialogue"], // typed answers and readings are opt-in voice: true, voiceFirst: true, voiceMinutes: 4,
  };
  let busy = "", message = null, dirty = false;
  let picker = { ref: "", busy: false, error: "", segs: null };

  // ---------- Sefaria picker (used on both screens) ----------
  function pickerHtml() {
    return `
      <div class="picker">
        <div class="row">
          <input data-pk="ref" value="${esc(picker.ref)}" placeholder="Kiddushin 29b:2-4, a whole daf, or a Sefaria link" style="max-width:360px">
          <button class="btn secondary tiny" data-act="sload" ${picker.busy ? "disabled" : ""}>${picker.busy ? "Loading…" : "Get text from Sefaria"}</button>
          <span class="muted small">Brings in the Hebrew and the English, with the literal translation in bold. For just a few lines, add them after a colon or paste the link from Sefaria.</span>
        </div>
        ${picker.error ? `<div class="notice bad">${esc(picker.error)}</div>` : ""}
        ${picker.segs ? `
          <p class="small muted" style="margin:10px 0 4px">Tick the pieces this assignment covers, in order. You can trim any piece in the text boxes afterward.</p>
          <div class="segs">${picker.segs.map((sg, i) => `
            <label class="seg"><input type="checkbox" data-seg="${i}" ${sg.checked ? "checked" : ""}>
              <span><span class="he">${esc(sg.he.slice(0, 90))}${sg.he.length > 90 ? "…" : ""}</span><br>
              <span class="muted small">${esc(sg.en.replace(/\*\*/g, "").slice(0, 120))}…</span></span></label>`).join("")}</div>
          <div class="row"><button class="btn tiny" data-act="suse">Use the ticked pieces</button>
          <span class="muted small">This replaces the Hebrew and English below.</span></div>` : ""}
      </div>`;
  }

  async function loadPicker() {
    picker.busy = true; picker.error = ""; render();
    try {
      const segs = await loadSefaria(picker.ref);
      // Pre-tick pieces that match Hebrew already in this assignment.
      const have = (a?.gemara || []).map(bareHebrew).filter(Boolean);
      const lines = isLineRef(picker.ref); // specific lines asked for: tick them all
      picker.segs = segs.map((sg) => {
        const b = bareHebrew(sg.he);
        return { ...sg, checked: lines || (!!b && have.some((h) => h.includes(b) || b.includes(h))) };
      });
    } catch (e) {
      picker.error = e.message; picker.segs = null;
    }
    picker.busy = false; render();
  }

  function usePicker() {
    const chosen = (picker.segs || []).filter((sg) => sg.checked);
    if (!chosen.length) { picker.error = "Tick at least one piece."; return render(); }
    const he = chosen.map((sg) => sg.he), en = chosen.map((sg) => sg.en);
    if (a) {
      a.gemara = he; a.english = en;
      a.sourceText = he.join("\n\n"); a.translation = en.join("\n\n");
      dirty = true;
    } else {
      form.gemara = he.join("\n\n"); form.translation = en.join("\n\n");
    }
    picker.segs = null; picker.error = "";
    message = { kind: "good", text: `Brought in ${chosen.length} piece${chosen.length > 1 ? "s" : ""} from Sefaria.${a ? " Save to keep it." : ""}` };
    render();
  }

  // ---------- step 1: the request form ----------
  function promptFormHtml() {
    return `
      <div class="card">
        <label class="field"><span>Your prompt</span>
          <textarea data-f="prompt" rows="12" placeholder="Write it the way you'd ask Claude. For example: a short homework for 10th grade on Kiddushin 29a about pidyon haben, voice memo first where they read and explain each line, then 6 easy questions on who has to redeem and why the last line isn't circular.

Or paste an assignment you already have, from a Claude chat or a document, and it will be turned into an online one.">${esc(form.prompt)}</textarea></label>
        <div class="field"><span>The Gemara text <span class="muted small">(optional here; you can also add it after)</span></span>${pickerHtml()}</div>
        <details ${form.gemara || form.translation ? "open" : ""}><summary class="small muted" style="cursor:pointer">Paste the text yourself</summary>
          <label class="field"><span>Hebrew (blank line between pieces)</span>
            <textarea data-f="gemara" rows="6" dir="rtl" class="he-input">${esc(form.gemara)}</textarea></label>
          <label class="field"><span>English (blank line between pieces)</span>
            <textarea data-f="translation" rows="5">${esc(form.translation)}</textarea></label>
        </details>
        ${message ? `<div class="notice ${message.kind}">${esc(message.text)}</div>` : ""}
        <div class="row" style="margin-top:12px">
          <button class="btn" data-act="pdraft" ${busy ? "disabled" : ""}>${busy || "Make it with Claude"}</button>
        </div>
        ${busy ? `<p class="muted small">This usually takes 30 to 90 seconds.</p>` : ""}
      </div>`;
  }

  function renderForm() {
    root.innerHTML = `
      <header class="top">
        <h1>New assignment</h1>
        <div class="who"><button class="btn ghost" data-act="exit">Back to assignments</button></div>
      </header>
      <nav class="tabs">
        <button data-act="mode" data-m="form" class="${form.mode === "form" ? "on" : ""}">Fill in a form</button>
        <button data-act="mode" data-m="prompt" class="${form.mode === "prompt" ? "on" : ""}">Write my own prompt</button>
      </nav>
      ${form.mode === "prompt" ? promptFormHtml() : `
      <div class="card">
        <label class="field"><span>Title <span class="muted small">(optional, Claude will suggest one)</span></span>
          <input data-f="title" value="${esc(form.title)}" placeholder="Kiddushin 29a: Pidyon HaBen"></label>
        <div class="field"><span>Get the text from Sefaria, or paste it below</span>${pickerHtml()}</div>
        <label class="field"><span>Gemara text <span class="muted small">(leave a blank line between pieces)</span></span>
          <textarea data-f="gemara" rows="8" dir="rtl" class="he-input">${esc(form.gemara)}</textarea></label>
        <label class="field"><span>English translation <span class="muted small">(optional; shown under each piece for students, and makes Claude more accurate). Blank line between pieces, matching the Hebrew.</span></span>
          <textarea data-f="translation" rows="5">${esc(form.translation)}</textarea></label>
        <label class="field"><span>What should it focus on?</span>
          <textarea data-f="focus" rows="3" placeholder="e.g. reading the text, the concept, the circular logic in the answer">${esc(form.focus)}</textarea></label>
        <div class="grid2">
          <label class="field"><span>Level</span>
            <select data-f="level">
              <option value="easy" ${form.level === "easy" ? "selected" : ""}>Easy: word banks, dropdowns, very simple wording</option>
              <option value="standard" ${form.level === "standard" ? "selected" : ""}>Standard</option>
              <option value="challenging" ${form.level === "challenging" ? "selected" : ""}>Challenging</option>
            </select></label>
          <label class="field"><span>About how many questions?</span>
            <input data-f="questionCount" type="number" min="2" max="15" value="${form.questionCount}"></label>
          <label class="field"><span>Voice memo</span>
            <select data-f="voice">
              <option value="first" ${form.voice && form.voiceFirst ? "selected" : ""}>Yes, first: read and explain the Gemara, then the questions</option>
              <option value="last" ${form.voice && !form.voiceFirst ? "selected" : ""}>Yes, after the questions</option>
              <option value="no" ${!form.voice ? "selected" : ""}>No</option>
            </select></label>
        </div>
        ${form.voice ? `<label class="field"><span>Voice memo length (minutes)</span>
          <input data-f="voiceMinutes" type="number" min="1" max="10" value="${form.voiceMinutes}"></label>` : ""}
        <div class="field"><span>Question types to use</span>
          <div class="row">${Object.entries(TYPE_NAMES).map(([k, v]) => `
            <label class="check"><input type="checkbox" data-type="${k}" ${form.types.includes(k) ? "checked" : ""}> ${v}</label>`).join("")}</div>
        </div>
        ${message ? `<div class="notice ${message.kind}">${esc(message.text)}</div>` : ""}
        <div class="row" style="margin-top:12px">
          <button class="btn" data-act="draft" ${busy ? "disabled" : ""}>${busy || "Draft it with Claude"}</button>
          <button class="btn ghost" data-act="scratch" ${busy ? "disabled" : ""}>Start from scratch instead</button>
        </div>
        ${busy ? `<p class="muted small">This usually takes 30 to 60 seconds.</p>` : ""}
      </div>`}`;
  }

  // ---------- step 2: the editor ----------
  function qEditor(q, pi, qi, n) {
    const ctrl = `
      <div class="qctrl">
        <span class="pill plain">${TYPE_NAMES[q.type]}</span>
        <button class="btn ghost tiny" data-act="qup" data-p="${pi}" data-q="${qi}" title="Move up">↑</button>
        <button class="btn ghost tiny" data-act="qdown" data-p="${pi}" data-q="${qi}" title="Move down">↓</button>
        <button class="btn ghost tiny" data-act="qdel" data-p="${pi}" data-q="${qi}">Remove</button>
      </div>`;
    const P = `data-p="${pi}" data-q="${qi}"`;
    if (q.type === "dialogue") {
      return `<div class="qedit">${ctrl}
        <label class="field"><span>Example (one line each, "Speaker: what they say")</span>
          <textarea ${P} data-k="lines" rows="4">${esc(q.lines.map(([w, t]) => `${w}: ${t}`).join("\n"))}</textarea></label></div>`;
    }
    if (q.type === "reading") {
      return `<div class="qedit">${ctrl}
        <label class="field"><span>Text students read here (not a question). Leave a blank line between paragraphs.</span>
          <textarea ${P} data-k="text" rows="${Math.min(14, Math.max(4, Math.ceil((q.text || "").length / 90)))}">${esc(q.text)}</textarea></label></div>`;
    }
    if (q.type === "cases") {
      return `<div class="qedit">${ctrl}
        <label class="field"><span><b>${n}.</b> Instruction above the steps <span class="muted small">(optional)</span></span>
          <input ${P} data-k="prompt" value="${esc(q.prompt)}" placeholder="Go one step at a time."></label>
        <p class="muted small" style="margin:6px 0 0">Students see one step at a time. A wrong tap shows the hint and lets them try again. The right tap shows the explanation. Each step with a correct choice counts as one question, and it's marked right only if they got it on the first tap.</p>
        ${q.steps.map((st, si) => `
          <div class="stepedit">
            <div class="row"><b>Step ${si + 1}</b>
              <span><button class="btn ghost tiny" data-act="stepup" ${P} data-s="${si}" title="Move up">↑</button>
              <button class="btn ghost tiny" data-act="stepdown" ${P} data-s="${si}" title="Move down">↓</button>
              <button class="btn ghost tiny" data-act="stepdel" ${P} data-s="${si}">Remove step</button></span></div>
            <label class="field"><span>The case and the question (keep it to 1 to 3 short sentences)</span>
              <textarea ${P} data-s="${si}" data-k="stext" rows="2">${esc(st.text)}</textarea></label>
            <label class="field"><span>Choices, one per line (2 or 3 is best)</span>
              <textarea ${P} data-s="${si}" data-k="sopts" rows="${Math.max(2, st.options.length)}">${esc(st.options.join("\n"))}</textarea></label>
            <label class="field"><span>Correct choice</span>
              <select ${P} data-s="${si}" data-k="sanswer">
                <option value="-1" ${st.answer < 0 ? "selected" : ""}>No right answer (a "what do you think?" step)</option>
                ${st.options.map((o, i) => (o.trim() ? `<option value="${i}" ${st.answer === i ? "selected" : ""}>${esc(o)}</option>` : "")).join("")}
              </select></label>
            <label class="field"><span>Hint after a wrong tap <span class="muted small">(don't give the answer away)</span></span>
              <input ${P} data-s="${si}" data-k="shint" value="${esc(st.hint)}"></label>
            <label class="field"><span>Shown after the answer: what the Gemara says and why</span>
              <textarea ${P} data-s="${si}" data-k="swhy" rows="2">${esc(st.why)}</textarea></label>
          </div>`).join("")}
        <div class="row" style="margin-top:8px"><button class="btn ghost tiny" data-act="stepadd" ${P}>Add a step</button></div></div>`;
    }
    if (q.type === "chat") {
      return `<div class="qedit">${ctrl}
        <p class="muted small" style="margin:8px 0 0"><b>${n}.</b> A classmate, played by Claude, says something wrong. The student has to set him straight in a few short messages. Claude gives hints if he's stuck and only uses the facts you write below. It isn't graded automatically: you read the chat on the Submissions tab.</p>
        <div class="grid2">
          <label class="field"><span>Classmate's name</span><input ${P} data-k="name" value="${esc(q.name)}"></label>
          <label class="field"><span>Messages the student gets</span>
            <input ${P} data-k="maxTurns" type="number" min="1" max="5" value="${q.maxTurns}"></label>
        </div>
        <label class="field"><span>Instruction to the student <span class="muted small">(optional)</span></span>
          <input ${P} data-k="prompt" value="${esc(q.prompt)}" placeholder="${esc(q.name || "Dovi")} is in your class. He got something wrong. Help him fix it."></label>
        <label class="field"><span>What the classmate says first, with the mistake in it</span>
          <textarea ${P} data-k="opener" rows="2">${esc(q.opener)}</textarea></label>
        <label class="field"><span>What the student needs to say <span class="muted small">(only you and Claude see this)</span></span>
          <textarea ${P} data-k="goal" rows="2">${esc(q.goal)}</textarea></label>
        <label class="field"><span>The facts the classmate may use, in plain words <span class="muted small">(Claude is told to use nothing else, so put in everything a hint would need)</span></span>
          <textarea ${P} data-k="facts" rows="4">${esc(q.facts)}</textarea></label></div>`;
    }
    let body = `<label class="field"><span><b>${n}.</b> Question</span><textarea ${P} data-k="prompt" rows="2">${esc(q.prompt)}</textarea></label>`;
    if (q.type === "select") {
      body += `
        <label class="field"><span>Word bank (one choice per line)</span>
          <textarea ${P} data-k="options" rows="${Math.max(3, q.options.length)}">${esc(q.options.join("\n"))}</textarea></label>
        <label class="field"><span>Correct answer</span>
          <select ${P} data-k="answer">
            <option value="">Choose…</option>
            ${q.options.filter(Boolean).map((o) => `<option ${o === q.answer ? "selected" : ""}>${esc(o)}</option>`).join("")}
          </select></label>`;
    } else if (q.type === "order") {
      body += `
        <label class="field"><span>Steps in the CORRECT order (one per line). Students get them mixed up.</span>
          <textarea ${P} data-k="steps" rows="${Math.max(3, q.answer.length)}">${esc(q.answer.join("\n"))}</textarea></label>
        <label class="field narrow"><span>Word between steps</span><input ${P} data-k="joiner" value="${esc(q.joiner)}"></label>`;
    } else if (q.type === "written") {
      body += `
        <label class="field"><span>Your answer key <span class="muted small">(optional; only you see it, next to each student's answer. Typed answers aren't checked automatically.)</span></span>
          <textarea ${P} data-k="sample" rows="2">${esc(q.sample || "")}</textarea></label>`;
    } else if (q.type === "mcq") {
      body += `<div class="field"><span>Choices (pick the correct one)</span>
        ${q.options.map((o, i) => `
          <div class="mcqedit">
            <input type="radio" name="right-${pi}-${qi}" ${P} data-k="right" value="${i}" ${q.answer === i ? "checked" : ""}>
            <b>${"abcd"[i]}.</b>
            <input ${P} data-k="opt" data-i="${i}" value="${esc(o)}">
          </div>`).join("")}</div>`;
    }
    return `<div class="qedit">${ctrl}${body}</div>`;
  }

  function checksHtml(errors, warnings) {
    return `${errors.length ? `<div class="notice bad"><b>Fix before publishing:</b><ul>${errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></div>` : ""}
      ${warnings.length ? `<div class="notice warn"><b>Worth a look:</b><ul>${warnings.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></div>` : ""}`;
  }

  // Updates the problem list, Publish button and "unsaved" note without redrawing the page,
  // so a click on a button right after editing a field isn't lost.
  function updateChecks() {
    if (!a) return;
    renumber(a);
    const { errors, warnings } = checkAssignment(a);
    const box = root.querySelector("#checks");
    if (box) box.innerHTML = checksHtml(errors, warnings);
    const pub = root.querySelector('[data-act="publish"]');
    if (pub) pub.disabled = !!busy || errors.length > 0;
    const d = root.querySelector("#dirty");
    if (d) d.textContent = dirty ? "Unsaved changes" : "";
  }

  function renderEditor() {
    renumber(a);
    const { errors, warnings } = checkAssignment(a);
    let n = 0;
    const published = a.status === "published";
    const link = a.id ? `${location.origin}/?a=${encodeURIComponent(a.id)}` : "";
    root.innerHTML = `
      <header class="top">
        <h1>${esc(a.title || "Untitled assignment")} ${published ? `<span class="pill good">Published</span>` : `<span class="pill warn">Draft</span>`}</h1>
        <div class="who"><button class="btn ghost" data-act="exit">Back to assignments</button></div>
      </header>

      ${message ? `<div class="notice ${message.kind}">${esc(message.text)}</div>` : ""}
      <div id="checks">${checksHtml(errors, warnings)}</div>
      ${a.teacherChecks?.length ? `<div class="notice info"><b>Check these against the text before publishing:</b><ul>${a.teacherChecks.map((e) => `<li>${heb(e)}</li>`).join("")}</ul></div>` : ""}

      <div class="card">
        <h2>Ask Claude to change something</h2>
        <textarea data-f="revise" rows="2" placeholder="e.g. make question 3 easier, add a word bank question about the mother, cut the dialogue">${esc(form.revise || "")}</textarea>
        <div class="row" style="margin-top:8px"><button class="btn secondary" data-act="revise" ${busy ? "disabled" : ""}>${busy === "Revising…" ? busy : "Revise with Claude"}</button>
        <span class="muted small">Claude rewrites the whole draft. Edits you made by hand are kept unless you ask to change them.</span></div>
      </div>

      <div class="card">
        <h2>Basics</h2>
        <div class="field"><span>Replace the text from Sefaria</span>${pickerHtml()}</div>
        <label class="field"><span>Title</span><input data-a="title" value="${esc(a.title)}"></label>
        <label class="field"><span>Instructions students see at the top</span><textarea data-a="intro" rows="3">${esc(a.intro)}</textarea></label>
        <label class="field"><span>Gemara text (blank line between pieces). <span class="muted small">Optional: leave it empty if the assignment explains everything itself.</span></span>
          <textarea data-a="gemara" rows="8" dir="rtl" class="he-input">${esc((a.gemara || []).join("\n\n"))}</textarea></label>
        <label class="field"><span>English under each piece (blank line between pieces, same order as the Hebrew). Put **double asterisks** around words to bold them.</span>
          <textarea data-a="english" rows="8">${esc((a.english || []).join("\n\n"))}</textarea></label>
        <div class="field"><span>Pesukim (verses) shown under the text</span>
          ${(a.pesukim || []).map((p, i) => `
            <div class="pasuk">
              <input data-pasuk="${i}" data-k="he" dir="rtl" class="he-input" value="${esc(p.he)}" placeholder="pasuk">
              <input data-pasuk="${i}" data-k="ref" value="${esc(p.ref)}" placeholder="Shemos 34:20">
              <button class="btn ghost tiny" data-act="pdel" data-i="${i}">Remove</button>
            </div>`).join("")}
          <button class="btn ghost tiny" data-act="padd">Add pasuk</button>
        </div>
      </div>

      ${a.parts.map((part, pi) => `
        <div class="card">
          <div class="row" style="justify-content:space-between">
            <input class="parttitle" data-part="${pi}" value="${esc(part.title)}">
            <button class="btn ghost tiny" data-act="partdel" data-p="${pi}">Remove part</button>
          </div>
          ${part.questions.map((q, qi) => qEditor(q, pi, qi, isInfo(q) ? 0 : ++n)).join("")}
          <div class="row addq">
            <span class="muted small">Add:</span>
            ${Object.entries(TYPE_NAMES).map(([k, v]) => `<button class="btn ghost tiny" data-act="qadd" data-p="${pi}" data-t="${k}">${v}</button>`).join("")}
          </div>
        </div>`).join("")}
      <button class="btn ghost" data-act="partadd" style="margin-bottom:16px">Add a part</button>

      <div class="card">
        <h2>Voice memo</h2>
        <label class="check"><input type="checkbox" data-act="voicetoggle" ${a.voice ? "checked" : ""}> Include a voice memo</label>
        ${a.voice ? `<label class="check"><input type="checkbox" data-act="voicefirst" ${a.voiceFirst ? "checked" : ""}> Students do it first, before the questions</label>`: ""}
        ${a.voice ? `
          <label class="field"><span>Heading</span><input data-v="title" value="${esc(a.voice.title)}"></label>
          <label class="field narrow"><span>Max minutes</span><input data-v="minutes" type="number" min="1" max="10" step="0.5" value="${+(a.voice.maxSeconds / 60).toFixed(1)}"></label>
          <label class="field"><span>Instructions</span><textarea data-v="instructions" rows="3">${esc(a.voice.instructions)}</textarea></label>
          <label class="field"><span>Checklist (one per line)</span><textarea data-v="checklist" rows="4">${esc(a.voice.checklist.join("\n"))}</textarea></label>` : ""}
      </div>

      <div class="savebar">
        <button class="btn secondary" data-act="save" ${busy ? "disabled" : ""}>${busy === "Saving…" ? busy : "Save draft"}</button>
        ${published
          ? `<button class="btn ghost" data-act="unpublish" ${busy ? "disabled" : ""}>Unpublish</button>`
          : `<button class="btn" data-act="publish" ${busy || errors.length ? "disabled" : ""}>Publish</button>`}
        <button class="btn ghost" data-act="preview" ${busy ? "disabled" : ""}>Preview as a student</button>
        ${published ? `<button class="btn ghost" data-act="copy">Copy student link</button>` : ""}
        ${a.createdBy ? `<button class="btn ghost danger" data-act="delete" ${busy ? "disabled" : ""}>Delete</button>` : ""}
        <span class="muted small" id="dirty">${dirty ? "Unsaved changes" : ""}</span>
        ${published ? `<span class="muted small">${esc(link)}</span>` : ""}
      </div>`;
  }

  function render() {
    const y = window.scrollY;
    a ? renderEditor() : renderForm();
    window.scrollTo(0, y);
  }

  // ---------- events ----------
  function onInput(e) {
    const t = e.target;
    if (t.dataset.pk) { picker.ref = t.value; return; }
    if (t.dataset.seg !== undefined) { picker.segs[+t.dataset.seg].checked = t.checked; return; }
    if (t.dataset.f) {
      const k = t.dataset.f;
      if (k === "voice") { form.voice = t.value !== "no"; form.voiceFirst = t.value === "first"; render(); return; }
      form[k] = t.type === "number" ? +t.value : t.value;
      return;
    }
    if (t.dataset.type) {
      const k = t.dataset.type;
      form.types = t.checked ? [...new Set([...form.types, k])] : form.types.filter((x) => x !== k);
      return;
    }
    if (!a) return;
    dirty = true;
    if (t.dataset.a) {
      const k = t.dataset.a;
      a[k] = k === "gemara" || k === "english" ? paras(t.value) : t.value;
      return;
    }
    if (t.dataset.pasuk !== undefined) { a.pesukim[+t.dataset.pasuk][t.dataset.k] = t.value; return; }
    if (t.dataset.part !== undefined) { a.parts[+t.dataset.part].title = t.value; return; }
    if (t.dataset.v) {
      const k = t.dataset.v;
      if (k === "minutes") a.voice.maxSeconds = Math.round(Math.max(1, +t.value || 3) * 60);
      else if (k === "checklist") a.voice.checklist = lines(t.value);
      else a.voice[k] = t.value;
      return;
    }
    if (t.dataset.k && t.dataset.q !== undefined) {
      const q = a.parts[+t.dataset.p].questions[+t.dataset.q];
      const k = t.dataset.k;
      if (t.dataset.s !== undefined) {
        const st = q.steps[+t.dataset.s];
        if (k === "stext") st.text = t.value;
        else if (k === "shint") st.hint = t.value;
        else if (k === "swhy") st.why = t.value;
        else if (k === "sanswer") st.answer = +t.value;
        else if (k === "sopts") {
          const right = st.answer >= 0 ? st.options[st.answer] : null;
          st.options = lines(t.value);
          st.answer = right === null ? -1 : st.options.indexOf(right); // follows the choice if lines move
        }
        return;
      }
      if (k === "maxTurns") { q.maxTurns = Math.min(5, Math.max(1, Math.round(+t.value || 3))); return; }
      if (["prompt", "joiner", "text", "sample", "name", "opener", "goal", "facts"].includes(k)) q[k] = t.value;
      else if (k === "answer") q.answer = t.value;
      else if (k === "opt") q.options[+t.dataset.i] = t.value;
      else if (k === "right") q.answer = +t.value;
      else if (k === "options") { q.options = lines(t.value); if (!q.options.includes(q.answer)) q.answer = ""; }
      else if (k === "steps") q.answer = lines(t.value);
      else if (k === "lines") q.lines = lines(t.value).map((l) => { const i = l.indexOf(":"); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : ["", l]; });
    }
  }

  // Re-render after edits that change what other fields should show (answer dropdowns, warnings).
  function onChange(e) {
    onInput(e);
    const t = e.target;
    if (!a || t.dataset.f) return;
    if (t.dataset.k === "options") {
      // Refresh the "correct answer" dropdown for this word-bank question in place.
      const q = a.parts[+t.dataset.p].questions[+t.dataset.q];
      const sel = root.querySelector(`select[data-p="${t.dataset.p}"][data-q="${t.dataset.q}"][data-k="answer"]`);
      if (sel) sel.innerHTML = `<option value="">Choose…</option>` +
        q.options.map((o) => `<option ${o === q.answer ? "selected" : ""}>${esc(o)}</option>`).join("");
    }
    if (t.dataset.k === "sopts") {
      const st = a.parts[+t.dataset.p].questions[+t.dataset.q].steps[+t.dataset.s];
      const sel = root.querySelector(`select[data-p="${t.dataset.p}"][data-q="${t.dataset.q}"][data-s="${t.dataset.s}"][data-k="sanswer"]`);
      if (sel) sel.innerHTML = `<option value="-1" ${st.answer < 0 ? "selected" : ""}>No right answer (a "what do you think?" step)</option>` +
        st.options.map((o, i) => `<option value="${i}" ${st.answer === i ? "selected" : ""}>${esc(o)}</option>`).join("");
    }
    updateChecks();
  }

  async function onClick(e) {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    const P = +b.dataset.p, Q = +b.dataset.q;
    if (act === "sload") return loadPicker();
    if (act === "suse") return usePicker();
    if (act === "exit") {
      if (dirty && !confirm("You have unsaved changes. Leave anyway?")) return;
      return onExit();
    }
    if (act === "scratch") {
      a = { title: form.title, intro: "", gemara: paras(form.gemara), english: paras(form.translation), pesukim: [],
            parts: [{ title: "Part A", questions: [] }], voice: null, status: "draft",
            sourceText: form.gemara, translation: form.translation, focus: form.focus };
      dirty = true; message = null; return render();
    }
    if (act === "mode") { form.mode = b.dataset.m; message = null; return render(); }
    if (act === "pdraft") {
      if (!form.prompt.trim()) { message = { kind: "warn", text: "Write your prompt first." }; return render(); }
      busy = "Claude is making it…"; message = null; render();
      try {
        const d = await draftFromPrompt({ prompt: form.prompt, gemara: form.gemara, translation: form.translation });
        a = { ...d, status: "draft", focus: form.prompt,
              gemara: form.gemara.trim() ? paras(form.gemara) : (d.gemara || []),
              english: form.translation.trim() ? paras(form.translation) : (d.english || []) };
        a.sourceText = a.gemara.join("\n\n"); a.translation = a.english.join("\n\n");
        dirty = true;
        message = { kind: "good", text: a.gemara.length
          ? "Here's the draft. Read every question, fix anything, then save or publish."
          : "Here's the draft. Read every question, fix anything, then save or publish. No Gemara text is shown to students; add it under Basics if you want it." };
      } catch (err) {
        console.error(err);
        message = { kind: "bad", text: `Couldn't make it: ${err.message}` };
      }
      busy = ""; return render();
    }
    if (act === "draft") {
      if (!form.gemara.trim()) { message = { kind: "warn", text: "Paste the Gemara text first." }; return render(); }
      if (!form.types.length) { message = { kind: "warn", text: "Pick at least one question type." }; return render(); }
      busy = "Claude is drafting…"; message = null; render();
      try {
        const d = await draftAssignment({
          ...form,
          types: form.types.map((t) => TYPE_NAMES[t] + ` ("${t}")`),
          level: { easy: "Easy. Students struggle: use word banks and dropdowns, very short sentences, concrete examples.",
                   standard: "Standard high school level.", challenging: "Challenging: more reasoning, fewer hints." }[form.level],
        });
        a = { ...d, title: form.title.trim() || d.title, gemara: paras(form.gemara), english: paras(form.translation), status: "draft", voiceFirst: form.voice && form.voiceFirst,
              sourceText: form.gemara, translation: form.translation, focus: form.focus };
        dirty = true;
        message = { kind: "good", text: "Here's Claude's draft. Read every question, fix anything, then save or publish." };
      } catch (err) {
        console.error(err);
        message = { kind: "bad", text: `Couldn't draft it: ${err.message}` };
      }
      busy = ""; return render();
    }
    if (!a) return;
    if (act === "revise") {
      if (!form.revise?.trim()) { message = { kind: "warn", text: "Type what you want changed first." }; return render(); }
      busy = "Revising…"; message = null; render();
      try {
        const d = await reviseAssignment(a, a.sourceText || a.gemara.join("\n\n"), form.revise);
        const keep = { id: a.id, status: a.status, createdBy: a.createdBy, voiceFirst: a.voiceFirst,
                       gemara: a.gemara, english: a.english, sourceText: a.sourceText, translation: a.translation, focus: a.focus };
        a = { ...d, ...keep };
        form.revise = ""; dirty = true;
        message = { kind: "good", text: "Revised. Check the changes, then save." };
      } catch (err) {
        console.error(err);
        message = { kind: "bad", text: `Couldn't revise it: ${err.message}` };
      }
      busy = ""; return render();
    }
    const qs = (p) => a.parts[p].questions;
    if (act === "qadd") { qs(P).push(BLANK_Q[b.dataset.t]()); dirty = true; return render(); }
    if (act === "qdel") { qs(P).splice(Q, 1); dirty = true; return render(); }
    if (act === "qup" && Q > 0) { const l = qs(P); [l[Q - 1], l[Q]] = [l[Q], l[Q - 1]]; dirty = true; return render(); }
    if (act === "qdown" && Q < qs(P).length - 1) { const l = qs(P); [l[Q + 1], l[Q]] = [l[Q], l[Q + 1]]; dirty = true; return render(); }
    if (act.startsWith("step")) {
      const st = qs(P)[Q].steps, S = +b.dataset.s;
      if (act === "stepadd") st.push(BLANK_STEP());
      else if (act === "stepdel") st.splice(S, 1);
      else if (act === "stepup" && S > 0) [st[S - 1], st[S]] = [st[S], st[S - 1]];
      else if (act === "stepdown" && S < st.length - 1) [st[S + 1], st[S]] = [st[S], st[S + 1]];
      dirty = true; return render();
    }
    if (act === "partadd") { a.parts.push({ title: `Part ${"ABCDEFG"[a.parts.length] || a.parts.length + 1}`, questions: [] }); dirty = true; return render(); }
    if (act === "partdel") { if (confirm("Remove this whole part?")) { a.parts.splice(P, 1); dirty = true; } return render(); }
    if (act === "padd") { (a.pesukim ||= []).push({ he: "", ref: "" }); dirty = true; return render(); }
    if (act === "pdel") { a.pesukim.splice(+b.dataset.i, 1); dirty = true; return render(); }
    if (act === "voicetoggle") {
      a.voice = b.checked ? { title: "Voice memo", maxSeconds: 180, instructions: "Record yourself going through the Gemara step by step. Read each line, then explain it in your own words.", checklist: [] } : null;
      dirty = true; return render();
    }
    if (act === "voicefirst") { a.voiceFirst = b.checked; dirty = true; return render(); }
    if (act === "save") return save(a.status || "draft");
    if (act === "publish") return save("published");
    if (act === "unpublish") return save("draft");
    if (act === "preview") {
      if (!(await save(a.status || "draft"))) return;
      window.open(`/?a=${encodeURIComponent(a.id)}`, "_blank");
      return;
    }
    if (act === "copy") {
      const link = `${location.origin}/?a=${encodeURIComponent(a.id)}`;
      try { await navigator.clipboard.writeText(link); b.textContent = "Link copied"; } catch { prompt("Copy this link:", link); }
      return;
    }
    if (act === "delete") {
      if (!confirm("Delete this assignment? Student submissions for it are kept, but students can no longer open it.")) return;
      try { await deleteAssignment(a.id); dirty = false; onExit(); }
      catch (err) { message = { kind: "bad", text: `Couldn't delete: ${err.message}` }; render(); }
    }
  }

  async function save(status) {
    renumber(a);
    for (const p of a.parts) for (const q of p.questions) {
      if (q.type === "order") {
        const same = q.options?.length === q.answer.length && q.answer.every((s) => q.options.includes(s));
        if (!same) q.options = shuffle(q.answer);
      }
    }
    if (status === "published" && checkAssignment(a).errors.length) {
      message = { kind: "bad", text: "Fix the problems listed at the top before publishing." };
      render(); return false;
    }
    a.id ||= newId(a.title);
    a.status = status;
    busy = "Saving…"; render();
    try {
      await saveAssignment(a, user.email);
      a.createdBy ||= user.email;
      dirty = false;
      message = { kind: "good", text: status === "published" ? "Published. Copy the student link and post it." : "Saved as a draft. Students can't open it until you publish." };
      busy = ""; render(); return true;
    } catch (err) {
      console.error(err);
      message = { kind: "bad", text: `Couldn't save: ${err.message}` };
      busy = ""; render(); return false;
    }
  }

  root.oninput = onInput;
  root.onchange = onChange;
  root.onclick = onClick;
  render();
}
