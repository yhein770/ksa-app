// Builds a class report and downloads it as a PDF, made right in the browser.
import { esc, heb } from "./firebase.js";
import { scoreAnswers, scoredCount, isManual } from "./assignments.js";

const fmtDate = (t) =>
  t?.toDate ? t.toDate().toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
const fmtLen = (s) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "");

// opts: { assignment, className, roster: [{email, name}] | null, subs, includeTranscripts }
function buildReport({ assignment: A, className, roster, subs, includeTranscripts }) {
  const byEmail = new Map(subs.map((s) => [s.email, s]));
  // With a class: every student on the roster, submitted or not. Without: everyone who submitted.
  let rows = roster
    ? roster.map((r) => ({ email: r.email, name: byEmail.get(r.email)?.name || r.name || r.email, sub: byEmail.get(r.email) || null }))
    : subs.map((s) => ({ email: s.email, name: s.name || s.email, sub: s }));
  rows.sort((a, b) => a.name.localeCompare(b.name));

  // Auto-checked questions get a column each. Typed answers are listed with the transcripts instead.
  const qs = [], qNum = {}, typed = [];
  let qn = 0;
  for (const p of A.parts || []) for (const q of p.questions || []) {
    if (!q.id) continue;
    qNum[q.id] = ++qn;
    if (isManual(q)) typed.push(q); else qs.push(q.id);
  }
  const total = scoredCount(A);
  const showQs = qs.length > 0 && qs.length <= 12;
  const done = rows.filter((r) => r.sub);
  const scores = done.map((r) => scoreAnswers(A, r.sub.answers).correct);
  const avg = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : "–";

  const tableRows = rows.map((r, i) => {
    if (!r.sub) {
      return `<tr class="missing"><td>${i + 1}</td><td><b>${esc(r.name)}</b><div class="em">${esc(r.email)}</div></td>
        <td class="no">Not submitted</td><td></td>${showQs ? qs.map(() => "<td></td>").join("") : ""}<td></td><td></td><td></td></tr>`;
    }
    const sc = scoreAnswers(A, r.sub.answers);
    const memo = r.sub.audioPath ? `${fmtLen(r.sub.audioSeconds)}${r.sub.transcriptStatus === "done" ? "" : " (no transcript)"}` : (A.voice ? "None" : "");
    return `<tr><td>${i + 1}</td><td><b>${esc(r.name)}</b><div class="em">${esc(r.email)}</div></td>
      <td>${esc(fmtDate(r.sub.submittedAt))}</td>
      <td class="c"><b>${sc.correct}/${sc.total}</b></td>
      ${showQs ? qs.map((id) => `<td class="c ${sc.perQuestion[id] ? "ok" : "x"}">${sc.cases[id] ? `${sc.cases[id].got}/${sc.cases[id].n}` : sc.perQuestion[id] ? "✓" : "✗"}</td>`).join("") : ""}
      <td class="c">${esc(memo)}</td>
      <td class="c"><b>${esc(r.sub.teacherGrade || "")}</b></td>
      <td>${esc(r.sub.teacherNote || "")}</td></tr>`;
  }).join("");

  const typedHtml = (r) => typed.map((q) => {
    const a = r.sub.answers?.[q.id];
    if (q.type === "chat") {
      const name = q.name || "Dovi";
      const turns = a?.turns || [];
      const how = !a?.done ? "didn't finish" : a.gotIt ? "explained it" : "needed the answer";
      return `<p><b>Q${qNum[q.id]} (chat with ${esc(name)}, ${how}):</b> ${esc(name)}: ${heb(q.opener)}${turns.map((t) => `\n${t.who === "me" ? "Student" : esc(name)}: ${heb(t.text)}`).join("")}</p>`;
    }
    return `<p><b>Q${qNum[q.id]} (typed):</b> ${a ? heb(String(a)) : "<i>No answer.</i>"}</p>`;
  }).join("");
  const memoHtml = (r) => (A.voice ? `<p>${r.sub.transcriptStatus === "done" ? heb(r.sub.transcript) : "<i>No transcript.</i>"}</p>` : "");
  const transcripts = includeTranscripts
    ? `<h2 class="pb">${typed.length ? (A.voice ? "Typed answers, chats and voice memo transcripts" : "Typed answers and chats") : "Voice memo transcripts"}</h2>${done.map((r) => `
        <div class="tr"><h3>${esc(r.name)} <span class="em">${esc(fmtLen(r.sub.audioSeconds))}</span></h3>
        ${typedHtml(r)}${memoHtml(r)}</div>`).join("") || "<p>No submissions.</p>"}`
    : "";

  const title = `${A.title}${className ? ` - ${className}` : ""}`;
  const css = `
    .rpt { width: 980px; padding: 4px; background: #fff; font: 11px/1.4 -apple-system, system-ui, "Segoe UI", Arial, sans-serif; color: #1d1d1b; }
    .rpt h1 { font-size: 18px; margin: 0 0 2px; }
    .rpt .rsub { color: #6b6a66; margin-bottom: 10px; }
    .rpt .stats { display: flex; gap: 22px; margin: 8px 0 12px; }
    .rpt .stats b { font-size: 16px; display: block; }
    .rpt table { width: 100%; border-collapse: collapse; font-size: inherit; }
    .rpt th, .rpt td { border-bottom: 1px solid #ddd; padding: 5px 6px; text-align: left; vertical-align: top; }
    .rpt th { background: #f3f1ec; font-weight: 600; font-size: 10px; }
    .rpt .c { text-align: center; }
    .rpt .em { color: #6b6a66; font-size: 9.5px; font-weight: normal; }
    .rpt .ok { color: #2e7d4f; } .rpt .x { color: #b3261e; }
    .rpt .no { color: #b3261e; font-weight: 600; }
    .rpt tr.missing td { background: #fbf3f3; }
    .rpt .pb { page-break-before: always; font-size: 15px; padding-top: 4px; }
    .rpt .tr { margin-bottom: 12px; }
    .rpt .tr h3 { font-size: 12px; margin: 0 0 3px; }
    .rpt .tr p { margin: 0; white-space: pre-wrap; }
    .rpt .he { font-family: "Frank Ruhl Libre", "Times New Roman", serif; }`;
  const body = `
    <h1>${esc(A.title)}</h1>
    <div class="rsub">${className ? `Class: ${esc(className)} · ` : ""}Report made ${esc(new Date().toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }))}</div>
    <div class="stats">
      <div><b>${done.length}${roster ? ` of ${rows.length}` : ""}</b>submitted</div>
      ${roster ? `<div><b>${rows.length - done.length}</b>not submitted</div>` : ""}
      <div><b>${avg}${scores.length ? ` / ${total}` : ""}</b>average on the questions</div>
    </div>
    <table>
      <thead><tr><th>#</th><th>Student</th><th>Submitted</th><th class="c">Score</th>
        ${showQs ? qs.map((id) => `<th class="c">Q${qNum[id]}</th>`).join("") : ""}
        <th class="c">Voice memo</th><th class="c">Grade</th><th>Note</th></tr></thead>
      <tbody>${tableRows || `<tr><td colspan="8">No students.</td></tr>`}</tbody>
    </table>
    ${transcripts}`;
  return { title, css, body };
}

let libPromise = null;
function loadLib() {
  if (window.html2pdf) return Promise.resolve();
  libPromise ||= new Promise((resolve, reject) => {
    const sc = document.createElement("script");
    sc.src = "vendor/html2pdf.bundle.min.js";
    sc.onload = resolve;
    sc.onerror = () => { libPromise = null; reject(new Error("Couldn't load the PDF maker. Check your internet and try again.")); };
    document.head.appendChild(sc);
  });
  return libPromise;
}

// Builds the report and downloads it as a PDF file.
export async function downloadReport(opts) {
  const { title, css, body } = buildReport(opts);
  await loadLib();
  const el = document.createElement("div");
  el.className = "rpt";
  el.innerHTML = `<style>${css}</style>${body}`;
  const filename = `${title.replace(/:/g, "").replace(/[\\/*?"<>|]+/g, "-").replace(/\s+/g, " ").trim()}.pdf`;
  await window.html2pdf().set({
    margin: [8, 8, 8, 8],
    filename,
    image: { type: "jpeg", quality: 0.95 },
    html2canvas: { scale: 2, backgroundColor: "#ffffff" },
    jsPDF: { unit: "mm", format: "letter", orientation: "landscape" },
    pagebreak: { mode: ["css", "legacy"], avoid: ["tr", ".tr", ".stats"] },
  }).from(el).save();
  return filename;
}
