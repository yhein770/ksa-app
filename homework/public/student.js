import {
  auth, db, storage, signIn, signOut, onAuthStateChanged,
  doc, getDoc, setDoc, updateDoc, serverTimestamp, ref, uploadBytes,
  SUBMISSIONS, submissionId, audioPath, transcribe, esc, heb,
} from "./firebase.js";
import { loadAssignment } from "./store.js";
import { bareTitle, hasAnswer, casesResult } from "./assignments.js";
import { classmateReply, MAX_REPLY_CHARS } from "./tutor.js";
import { boldHtml } from "./sefaria.js";

const params = new URLSearchParams(location.search);
const app = document.getElementById("app");
let A = null;

let user = null;
let showEnglish = true;
let answers = {};
let existing = null;          // submission already handed in (null while it's only in progress)
let cloud = { timer: null, state: "", busy: false, again: false };   // saving progress to the server
let recording = null;         // { blob, ext, type, seconds, url } for a new, unsaved recording
let recorder = null, chunks = [], timerId = null, startedAt = 0;
const ui = {};                // per-question screen state that isn't saved (tries on this step, chat errors)

// ---------- drafts (per student, per assignment, this browser only) ----------
// Work in progress is kept in two places: this browser (instantly), and the server
// (a few seconds later), so a student can stop and pick it up later, on any device.
const draftKey = () => `hw-draft:${A.id}:${user?.email}`;
function saveDraft() {
  try { localStorage.setItem(draftKey(), JSON.stringify({ t: Date.now(), answers })); } catch {}
  updateProgress();
  clearTimeout(cloud.timer);
  cloud.timer = setTimeout(saveProgress, 2500);
}
// Returns { t, answers } or null. Drafts saved before progress-saving existed were the bare answers.
function loadDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey()) || "null");
    if (!d) return null;
    return d.answers && typeof d.t === "number" ? d : { t: 0, answers: d };
  } catch { return null; }
}
function clearDraft() { try { localStorage.removeItem(draftKey()); } catch {} }

async function saveProgress() {
  clearTimeout(cloud.timer);
  if (!user || !A) return;
  if (cloud.busy) { cloud.again = true; return; }
  cloud.busy = true;
  try {
    await setDoc(doc(db, SUBMISSIONS, submissionId(A.id, user.email)), {
      assignmentId: A.id,
      email: user.email.toLowerCase(),
      name: user.displayName || user.email,
      uid: user.uid,
      draft: JSON.parse(JSON.stringify(answers)),   // drops anything the database can't store
      draftAt: serverTimestamp(),
      draftDone: doneCount(),
    }, { merge: true });
    cloud.state = "saved";
  } catch (e) {
    console.error(e);
    cloud.state = "local";   // still safe in this browser
  }
  cloud.busy = false;
  updateProgress();
  if (cloud.again) { cloud.again = false; saveProgress(); }
}
document.addEventListener("visibilitychange", () => { if (document.hidden && cloud.timer) saveProgress(); });

// ---------- auth ----------
onAuthStateChanged(auth, async (u) => {
  user = u;
  if (!u) return renderSignIn();
  app.innerHTML = `<p class="muted">Loading your work…</p>`;
  A = await loadAssignment(params.get("a"));
  if (!A) return renderMessage("This assignment doesn't exist. Check the link your teacher posted.");
  if (A.status !== "published") {
    let isTeacher = false;
    try { isTeacher = (await getDoc(doc(db, "teachers", u.email))).exists(); } catch {}
    if (!isTeacher) return renderMessage("This assignment isn't open yet. Check with your teacher.");
  }
  document.title = A.title;
  let saved = null;
  try {
    const snap = await getDoc(doc(db, SUBMISSIONS, submissionId(A.id, u.email)));
    saved = snap.exists() ? snap.data() : null;
  } catch (e) {
    console.error(e);
  }
  existing = saved?.submittedAt ? saved : null;
  // Start from whichever copy of the work is newest: this browser's, the server's, or what was handed in.
  const ms = (t) => (t?.toMillis ? t.toMillis() : 0);
  const local = loadDraft();
  const picks = [
    local && { t: local.t, answers: local.answers },
    saved?.draft && { t: ms(saved.draftAt), answers: saved.draft },
    existing?.answers && { t: ms(existing.submittedAt), answers: existing.answers },
  ].filter(Boolean).sort((a, b) => b.t - a.t);
  answers = picks.length ? structuredClone(picks[0].answers) : {};
  if (saved?.draft) cloud.state = "saved";
  render();
});

function renderMessage(text) {
  app.innerHTML = `
    <div class="card signin">
      <p>${esc(text)}</p>
      <button class="btn ghost" id="signout">Sign out</button>
    </div>`;
  app.querySelector("#signout").onclick = () => signOut(auth);
}

function renderSignIn() {
  app.innerHTML = `
    <div class="card signin">
      <h1>Gemara homework</h1>
      <p class="muted">Sign in with your school Google account to start.</p>
      <button class="btn" id="signin">Sign in with Google</button>
      <p class="notice bad" id="err" hidden></p>
    </div>`;
  app.querySelector("#signin").onclick = async () => {
    try { await signIn(); }
    catch (e) {
      const el = app.querySelector("#err");
      el.hidden = false;
      el.textContent = "Sign-in didn't work. Allow pop-ups for this site and try again.";
      console.error(e);
    }
  };
}

// ---------- main render ----------
function render() {
  let n = 0;
  // Sections are lettered in the order students see them (voice memo first or last).
  const order = [];
  if (A.voice && A.voiceFirst) order.push("voice");
  A.parts.forEach((_, i) => order.push(i));
  if (A.voice && !A.voiceFirst) order.push("voice");
  const letter = (key) => "ABCDEFGHIJ"[order.indexOf(key)];
  const voiceSection = A.voice ? `<section class="card" id="voice">${voiceHtml(letter("voice"))}</section>` : "";
  const partsHtml = A.parts.map((part, pi) => `
    <section class="card">
      <h2>Part ${letter(pi)}: ${esc(bareTitle(part.title))} <span class="partdone" data-part="${pi}"></span></h2>
      ${part.questions.map((q) => {
        if (q.type === "dialogue") {
          return `<div class="dialogue">${q.lines.map(([who, line]) => `<p><b>${esc(who)}:</b> ${esc(line)}</p>`).join("")}</div>`;
        }
        if (q.type === "reading") {
          return `<div class="reading">${String(q.text || "").split(/\n\s*\n/).filter((t) => t.trim()).map((t) => `<p>${heb(t.trim()).replace(/\n/g, "<br>")}</p>`).join("")}</div>`;
        }
        n++;
        return `<div class="q" data-q="${q.id}">${questionHtml(q, n)}</div>`;
      }).join("")}
    </section>`).join("");

  app.innerHTML = `
    <header class="top">
      <h1>${esc(A.title)}</h1>
      <div class="who">${esc(user.displayName || user.email)}<button class="btn ghost" id="signout">Sign out</button></div>
    </header>
    ${A.status !== "published" ? `<div class="notice warn">Preview. Students can't see this until you publish it.</div>` : ""}
    ${existing ? submittedBanner() : ""}
    <div class="progress" id="progress"></div>
    <section class="card">
      ${A.intro ? String(A.intro).split(/\n\s*\n/).filter((t) => t.trim()).map((t, i) => `<p${i ? "" : ' style="margin-top:0"'}>${heb(t.trim()).replace(/\n/g, "<br>")}</p>`).join("") : ""}
      ${A.english?.some(Boolean) ? `<div class="row" style="justify-content:flex-end;margin-bottom:6px"><button class="btn ghost tiny" id="toggleEn">${showEnglish ? "Hide English" : "Show English"}</button></div>` : ""}
      <div class="gemara">${(A.gemara || []).map((p, i) => `
        <div class="piece">
          <p>${esc(p)}</p>
          ${showEnglish && A.english?.[i] ? `<p class="en">${boldHtml(A.english[i], esc)}</p>` : ""}
        </div>`).join("")}</div>
      <div class="pesukim">${(A.pesukim || []).map((p) => `<div><span class="muted small">${esc(p.ref)}:</span> <bdi class="he">${esc(p.he)}</bdi></div>`).join("")}</div>
    </section>
    ${A.voiceFirst ? voiceSection : ""}
    ${partsHtml}
    ${A.voiceFirst ? "" : voiceSection}
    <div class="row">
      <button class="btn" id="submit">${existing ? "Submit again" : "Submit homework"}</button>
      <span class="muted small" id="submitHint"></span>
    </div>
    <div id="status"></div>`;

  app.querySelector("#signout").onclick = () => signOut(auth);
  const tg = app.querySelector("#toggleEn");
  if (tg) tg.onclick = () => { showEnglish = !showEnglish; saveDraft(); render(); };
  wireQuestions();
  if (A.voice) wireVoice();
  app.querySelector("#submit").onclick = submit;
  updateProgress();
}

// ---------- progress ----------
function isDone(q) {
  const a = answers[q.id];
  if (q.type === "cases" || q.type === "chat") return !!a?.done;
  if (q.type === "order") return Array.isArray(a) && q.answer.every((_, i) => a[i]);
  return a !== undefined && a !== null && String(a).trim() !== "";
}
const realQuestions = (part) => part.questions.filter((q) => q.id);
function doneCount() { return A.parts.reduce((t, p) => t + realQuestions(p).filter(isDone).length, 0); }

// The bar under the title, and the check mark next to each finished part.
function updateProgress() {
  const box = app.querySelector("#progress");
  if (!box || !A) return;
  const total = A.parts.reduce((t, p) => t + realQuestions(p).length, 0);
  if (!total) { box.innerHTML = ""; return; }
  const done = doneCount();
  const note = cloud.state === "saved" ? "Your work is saved. You can stop and come back later."
    : cloud.state === "local" ? "Saved on this device. Use this same device to finish."
    : "Your work saves by itself. You can stop and come back later.";
  box.innerHTML = `
    <div class="bar"><i style="width:${Math.round((done / total) * 100)}%"></i></div>
    <div class="small"><b>${done} of ${total} done.</b> <span class="muted">${note}</span></div>`;
  A.parts.forEach((p, pi) => {
    const el = app.querySelector(`.partdone[data-part="${pi}"]`);
    const qs = realQuestions(p);
    if (el) el.textContent = qs.length && qs.every(isDone) ? "✓ done" : "";
  });
}

function submittedBanner() {
  const when = existing.submittedAt?.toDate ? existing.submittedAt.toDate().toLocaleString() : "";
  return `<div class="notice good">You submitted this ${esc(when)}. You can change your answers or re-record and submit again. Your last submission is what your teacher sees.</div>`;
}

function questionHtml(q, n) {
  const a = answers[q.id];
  if (q.type === "select") {
    return `
      <label class="prompt" for="${q.id}"><span class="num">${n}.</span>${heb(q.prompt)}</label>
      <select id="${q.id}">
        <option value="">Choose…</option>
        ${q.options.map((o) => `<option ${a === o ? "selected" : ""}>${esc(o)}</option>`).join("")}
      </select>`;
  }
  if (q.type === "order") {
    const cur = Array.isArray(a) ? a : [];
    return `
      <label class="prompt"><span class="num">${n}.</span>${heb(q.prompt)}</label>
      <div class="chain">
        ${q.answer.map((_, i) => `
          <div class="step">
            <span class="because">${i === 0 ? "1st reason" : esc(q.joiner || "then")}</span>
            <select data-slot="${i}">
              <option value="">Choose…</option>
              ${q.options.map((o) => `<option ${cur[i] === o ? "selected" : ""}>${esc(o)}</option>`).join("")}
            </select>
          </div>`).join("")}
      </div>`;
  }
  if (q.type === "written") {
    return `
      <label class="prompt" for="${q.id}"><span class="num">${n}.</span>${heb(q.prompt)}</label>
      <textarea id="${q.id}" class="written" rows="3" placeholder="Type your answer here">${esc(typeof a === "string" ? a : "")}</textarea>`;
  }
  if (q.type === "cases") return casesHtml(q, n);
  if (q.type === "chat") return chatHtml(q, n);
  if (q.type === "mcq") {
    return `
      <p class="prompt"><span class="num">${n}.</span>${heb(q.prompt)}</p>
      <div class="mcq">
        ${q.options.map((o, i) => `
          <label><input type="radio" name="${q.id}" value="${i}" ${a === i ? "checked" : ""}>
          <span><b>${"abcd"[i]}.</b> ${heb(o)}</span></label>`).join("")}
      </div>`;
  }
  return "";
}

// ---------- step by step ----------
// One short case at a time. A wrong tap gives a hint and another try; the right one explains why.
function casesState(q) {
  const a = answers[q.id];
  const n = (q.steps || []).length;
  if (a && Array.isArray(a.first) && a.first.length === n) return a;
  return (answers[q.id] = { step: 0, first: Array(n).fill(null), wrong: Array(n).fill(0), done: false });
}

function casesHtml(q, n) {
  const st = casesState(q);
  const steps = q.steps || [];
  const head = `<p class="prompt"><span class="num">${n}.</span>${heb(q.prompt || "Go one step at a time.")}</p>`;
  const dots = `<div class="dots">${steps.map((_, i) => `<i class="${st.done || i < st.step ? "on" : i === st.step ? "now" : ""}"></i>`).join("")}</div>`;
  if (st.done) {
    const r = casesResult(q, st);
    return `${head}${dots}
      <div class="notice good">Done.${r.n ? ` You got ${r.got} of ${r.n} on the first try.` : ""}</div>
      <div class="recap">${steps.map((s, i) => `
        <div class="recapstep">
          <p class="case">${heb(s.text)}</p>
          <p class="because2"><b>${heb(s.options[hasAnswer(s) ? s.answer : st.first[i]] ?? "")}</b>${s.why ? `. ${heb(s.why)}` : ""}</p>
        </div>`).join("")}</div>
      <button class="btn ghost tiny" data-c="redo">Do it again</button>`;
  }
  const s = steps[st.step];
  const u = (ui[q.id] ||= { tried: [], solved: false, picked: null });
  const open = !hasAnswer(s); // "what do you think?" step: any choice moves on
  return `${head}${dots}
    <div class="casebox">
      <div class="muted small">Step ${st.step + 1} of ${steps.length}</div>
      <p class="case">${heb(s.text)}</p>
      <div class="choices">
        ${s.options.map((o, i) => {
          const wrong = u.tried.includes(i);
          const right = u.solved && i === (open ? u.picked : s.answer);
          return `<button class="choice ${wrong ? "wrong" : ""} ${right ? "right" : ""}" data-c="pick" data-i="${i}" ${wrong || u.solved ? "disabled" : ""}>${heb(o)}</button>`;
        }).join("")}
      </div>
      ${!u.solved && u.tried.length ? `<div class="notice warn" role="status"><b>Not yet.</b> ${heb(s.hint || "Read it again slowly and try another answer.")}</div>` : ""}
      ${u.solved ? `<div class="notice ${open ? "info" : "good"}" role="status">${open ? "" : "<b>Right.</b> "}${heb(s.why || "")}</div>
        <button class="btn" data-c="next">${st.step === steps.length - 1 ? "Finish" : "Next"}</button>` : ""}
    </div>`;
}

function wireCases(q, box, n) {
  const redraw = () => { box.innerHTML = casesHtml(q, n); wireCases(q, box, n); saveDraft(); };
  box.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => {
    const st = casesState(q);
    const s = q.steps[st.step];
    const u = (ui[q.id] ||= { tried: [], solved: false, picked: null });
    if (b.dataset.c === "pick") {
      const i = +b.dataset.i;
      if (st.first[st.step] === null) st.first[st.step] = i;
      if (!hasAnswer(s) || i === s.answer) { u.solved = true; u.picked = i; }
      else { u.tried.push(i); st.wrong[st.step]++; }
    } else if (b.dataset.c === "next") {
      delete ui[q.id];
      if (st.step >= q.steps.length - 1) st.done = true; else st.step++;
    } else if (b.dataset.c === "redo") {
      // Practice only: the first-try record stays, so the score doesn't change.
      delete ui[q.id];
      st.done = false; st.step = 0;
      ui[q.id] = { tried: [], solved: false, picked: null };
    }
    redraw();
  }));
}

// ---------- classmate chat ----------
// A classmate (played by Claude) says something wrong. The student fixes it in a few short messages.
function chatState(q) {
  const a = answers[q.id];
  if (a && Array.isArray(a.turns)) return a;
  return (answers[q.id] = { turns: [], done: false, gotIt: false });
}

function chatHtml(q, n) {
  const st = chatState(q);
  const u = (ui[q.id] ||= { busy: false, error: "", draft: "" });
  const name = q.name || "Dovi";
  const used = st.turns.filter((t) => t.who === "me").length;
  const left = Math.max(0, (q.maxTurns || 3) - used);
  const bubble = (who, text) => `<div class="bubble ${who}"><span class="by">${who === "me" ? "You" : esc(name)}</span>${heb(text)}</div>`;
  return `
    <p class="prompt"><span class="num">${n}.</span>${heb(q.prompt || `${name} is in your class. He got something wrong. Help him fix it.`)}</p>
    <div class="chat">
      ${bubble("ai", q.opener)}
      ${st.turns.map((t) => bubble(t.who, t.text)).join("")}
      ${u.busy ? `<div class="bubble ai typing"><span class="by">${esc(name)}</span>…</div>` : ""}
    </div>
    ${st.done
      ? `<div class="notice good">${st.gotIt ? "Nice. You explained it." : "This chat is finished. Read the last message again so you know it."}</div>`
      : `
      ${u.error ? `<div class="notice bad">${esc(u.error)}</div>` : ""}
      <label class="small muted" for="chat-${q.id}">Tell ${esc(name)} what he got wrong. One or two sentences is enough.</label>
      <textarea id="chat-${q.id}" class="written" rows="2" maxlength="${MAX_REPLY_CHARS}" placeholder="Type here" ${u.busy ? "disabled" : ""}>${esc(u.draft)}</textarea>
      <div class="row" style="margin-top:8px">
        <button class="btn" data-ch="send" ${u.busy ? "disabled" : ""}>Send</button>
        <button class="btn ghost" data-ch="stuck" ${u.busy ? "disabled" : ""}>I'm stuck</button>
        <span class="muted small">${left} ${left === 1 ? "message" : "messages"} left</span>
        ${u.failed >= 2 ? `<button class="btn ghost tiny" data-ch="skip">Finish without ${esc(name)}</button>` : ""}
      </div>`}`;
}

function wireChat(q, box, n) {
  const redraw = () => { box.innerHTML = chatHtml(q, n); wireChat(q, box, n); saveDraft(); };
  const st = chatState(q);
  const u = (ui[q.id] ||= { busy: false, error: "", draft: "" });
  const ta = box.querySelector("textarea");
  if (ta) ta.oninput = () => { u.draft = ta.value; };

  async function send(text) {
    text = String(text || "").trim().slice(0, MAX_REPLY_CHARS);
    if (!text) { u.error = "Type something first."; return redraw(); }
    // A message that never got an answer is replaced, so the chat never has two in a row.
    if (st.turns.at(-1)?.who === "me") st.turns.pop();
    st.turns.push({ who: "me", text });
    u.busy = true; u.error = ""; u.draft = "";
    redraw();
    try {
      const r = await classmateReply(q, st.turns);
      st.turns.push({ who: "ai", text: r.say });
      if (r.gotIt) st.gotIt = true;
      if (r.done) st.done = true;
      u.failed = 0;
    } catch (e) {
      console.error(e);
      u.failed = (u.failed || 0) + 1;
      u.draft = text;
      u.error = "That didn't send. Check your internet and press Send again.";
    }
    u.busy = false;
    redraw();
  }

  box.querySelectorAll("[data-ch]").forEach((b) => (b.onclick = () => {
    const act = b.dataset.ch;
    if (act === "send") return send(ta.value);
    if (act === "stuck") return send("I'm not sure. Can you give me a hint?");
    if (act === "skip") {
      // The server couldn't be reached twice. Keep what he wrote and let him hand it in.
      if (st.turns.at(-1)?.who !== "me" && u.draft.trim()) st.turns.push({ who: "me", text: u.draft.trim().slice(0, MAX_REPLY_CHARS) });
      st.done = true; st.noReply = true; u.error = "";
      redraw();
    }
  }));
}

function wireQuestions() {
  let n = 0;
  for (const part of A.parts) for (const q of part.questions) {
    if (!q.id) continue;
    n++;
    const box = app.querySelector(`[data-q="${q.id}"]`);
    if (q.type === "cases") { wireCases(q, box, n); continue; }
    if (q.type === "chat") { wireChat(q, box, n); continue; }
    if (q.type === "written") {
      box.querySelector("textarea").oninput = (e) => { answers[q.id] = e.target.value; saveDraft(); };
    } else if (q.type === "select") {
      box.querySelector("select").onchange = (e) => { answers[q.id] = e.target.value || undefined; saveDraft(); };
    } else if (q.type === "order") {
      box.querySelectorAll("select").forEach((s) => {
        s.onchange = () => {
          const arr = Array.isArray(answers[q.id]) ? answers[q.id] : [];
          arr[+s.dataset.slot] = s.value || null;
          answers[q.id] = arr;
          saveDraft();
        };
      });
    } else if (q.type === "mcq") {
      box.querySelectorAll("input").forEach((r) => { r.onchange = () => { answers[q.id] = +r.value; saveDraft(); }; });
    }
  }
}

// ---------- recording ----------
let voiceLetter = "";
function voiceHtml(l) {
  if (l) voiceLetter = l;
  const V = A.voice;
  const hasSaved = existing?.audioPath && !recording;
  return `
    <h2>Part ${voiceLetter}: ${esc(bareTitle(V.title))} <span class="muted small">(${+(V.maxSeconds / 60).toFixed(1)} minutes max)</span></h2>
    <p style="margin-top:0">${heb(V.instructions)}</p>
    <ul class="checklist">${V.checklist.map((c) => `<li>${heb(c)}</li>`).join("")}</ul>
    <div class="row" id="recControls">
      <button class="btn record" id="recBtn">${recording || hasSaved ? "Record again" : "Start recording"}</button>
      <span id="recState" class="muted small">${
        recording ? `New recording ready (${fmt(recording.seconds)}). It will be sent when you submit.`
        : hasSaved ? "Your submitted recording is saved." : ""}</span>
    </div>
    ${recording ? `<audio controls src="${recording.url}"></audio>` : ""}
    <div id="micErr"></div>`;
}

function wireVoice() {
  const btn = app.querySelector("#recBtn");
  btn.onclick = () => (recorder && recorder.state === "recording" ? stopRec() : startRec());
}

function pickType() {
  const prefs = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return prefs.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || "";
}
function extFor(type) {
  if (type.includes("mp4")) return "m4a";
  if (type.includes("ogg")) return "ogg";
  return "webm";
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

async function startRec() {
  const errBox = app.querySelector("#micErr");
  errBox.innerHTML = "";
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    errBox.innerHTML = `<div class="notice bad">This browser can't record audio. Use Chrome, or Safari on an iPhone or iPad.</div>`;
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    errBox.innerHTML = `<div class="notice bad">The microphone is blocked. Allow microphone access for this site in your browser settings, then try again.</div>`;
    return;
  }
  const type = pickType();
  recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  chunks = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    clearInterval(timerId);
    const realType = (recorder.mimeType || type || "audio/webm").split(";")[0];
    const blob = new Blob(chunks, { type: realType });
    const seconds = Math.round((Date.now() - startedAt) / 1000);
    if (recording?.url) URL.revokeObjectURL(recording.url);
    if (seconds < 3 || blob.size < 1000) {
      recording = null;
      app.querySelector("#voice").innerHTML = voiceHtml();
      wireVoice();
      app.querySelector("#micErr").innerHTML = `<div class="notice warn">That recording was too short. Try again.</div>`;
      return;
    }
    recording = { blob, type: realType, ext: extFor(realType), seconds, url: URL.createObjectURL(blob) };
    setStatus("");
    app.querySelector("#voice").innerHTML = voiceHtml();
    wireVoice();
  };
  recorder.start(1000);
  startedAt = Date.now();
  const btn = app.querySelector("#recBtn");
  const state = app.querySelector("#recState");
  btn.textContent = "Stop recording";
  const max = A.voice.maxSeconds;
  const tick = () => {
    const s = (Date.now() - startedAt) / 1000;
    state.innerHTML = `<span class="recdot"></span> <span class="timer">${fmt(s)}</span> / ${fmt(max)}`;
    if (s >= max) stopRec();
  };
  tick();
  timerId = setInterval(tick, 250);
}

function stopRec() {
  if (recorder && recorder.state === "recording") recorder.stop();
}

// ---------- submit ----------
function missingQuestions() {
  const missing = [];
  let n = 0;
  for (const part of A.parts) for (const q of part.questions) {
    if (!q.id) continue;
    n++;
    if (!isDone(q)) missing.push(n);
  }
  return missing;
}

function setStatus(html) { app.querySelector("#status").innerHTML = html; }

async function submit() {
  const btn = app.querySelector("#submit");
  if (recorder && recorder.state === "recording") {
    setStatus(`<div class="notice warn">Stop your recording first.</div>`);
    return;
  }
  const missing = missingQuestions();
  if (missing.length) {
    setStatus(`<div class="notice warn">Finish question${missing.length > 1 ? "s" : ""} ${missing.join(", ")} before you submit.</div>`);
    return;
  }
  if (A.voice && !recording && !existing?.audioPath) {
    setStatus(`<div class="notice warn">Record your voice memo before you submit.</div>`);
    return;
  }

  btn.disabled = true;
  clearTimeout(cloud.timer); cloud.timer = null;
  const id = submissionId(A.id, user.email);
  const docRef = doc(db, SUBMISSIONS, id);
  const base = {
    assignmentId: A.id,
    email: user.email.toLowerCase(),
    name: user.displayName || user.email,
    uid: user.uid,
    answers: JSON.parse(JSON.stringify(answers)),
    submittedAt: serverTimestamp(),
    draft: null, draftAt: null, draftDone: null,   // handed in: nothing in progress any more
  };

  try {
    if (recording) {
      setStatus(`<div class="notice info">Uploading your recording…</div>`);
      const path = audioPath(A.id, user.email, recording.ext);
      await uploadBytes(ref(storage, path), recording.blob, { contentType: recording.type });
      await setDoc(docRef, {
        ...base,
        audioPath: path,
        audioType: recording.type,
        audioSeconds: recording.seconds,
        transcript: "",
        transcriptStatus: "pending",
        transcriptError: "",
      }, { merge: true });
    } else {
      await setDoc(docRef, base, { merge: true });
    }
  } catch (e) {
    console.error(e);
    btn.disabled = false;
    setStatus(`<div class="notice bad">Your homework didn't save. Check your internet and press Submit again. (${esc(e.code || e.message)})</div>`);
    return;
  }

  clearDraft();

  if (recording) {
    setStatus(`<div class="notice info">Saved. Transcribing your recording…</div>`);
    try {
      const text = await transcribe(recording.blob, `memo.${recording.ext}`);
      await updateDoc(docRef, { transcript: text, transcriptStatus: "done", transcriptError: "" });
    } catch (e) {
      console.error(e);
      // The recording is saved either way. The teacher page can retry transcription.
      try { await updateDoc(docRef, { transcriptStatus: "failed", transcriptError: String(e.message || e) }); } catch {}
    }
  }

  const snap = await getDoc(docRef).catch(() => null);
  existing = snap?.exists() ? snap.data() : { ...base, submittedAt: null };
  if (recording?.url) URL.revokeObjectURL(recording.url);
  recording = null;
  render();
  setStatus(`<div class="notice good">Done. Your homework is submitted.</div>`);
  window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
}
