// Drafts an assignment with Claude through the KSA Railway proxy (/api/claude).
import { CLAUDE_URL, CLAUDE_MODEL } from "./firebase.js";
import { normalizeDraft } from "./assignments.js";

const SYSTEM = `You write Gemara homework for a Modern Orthodox high school class. Many students in the class read slowly and struggle with abstract reasoning, so everything must be simple and concrete.

ACCURACY
- Base every question, answer and explanation ONLY on the Gemara text and translation the teacher gives you.
- Never bring in Rashi, Tosafos, any other commentator, or halachic conclusions the text itself doesn't state. If a point would need outside knowledge, leave it out.
- If you are not certain where a pasuk (verse) is from, leave its "ref" as an empty string. Never guess a reference.
- In "teacherChecks", list each specific claim your questions and answers depend on, and which line of the text it rests on, so the teacher can verify it quickly.

LANGUAGE
- Short sentences and everyday words. One idea per question.
- Every Hebrew or Aramaic word in a question or answer choice gets an English translation in parentheses the first time it appears in that question, e.g. pasuk (verse), bechor (firstborn).
- Never use em dashes.
- No point values.

QUESTION RULES
- Test the concepts and the flow of the sugya (passage). Do NOT ask translation or definition questions. Do not ask about named opinions.
- "select" questions (word bank): every question in that part uses the same word bank of 3 to 6 short choices. Exactly one choice fits each question. A plain YES / NO question is also a "select" question, with just those 2 choices; that is fine and needs no comment.
- "reading" items are not questions. They are text the student reads at that spot, such as background the teacher wants explained before the questions. "text" is the reading; separate paragraphs with a blank line (\n\n). Use one only when the teacher gives or asks for explanatory text.
- "written" questions are typed answers of a sentence or two. Use one ONLY when the teacher asks for a typed or written answer. They are not checked automatically. "sample" is the teacher's answer key for it, or an empty string if none was given.
- "order" questions: 3 to 5 steps of the sugya's reasoning, given in the CORRECT order in "steps". There must be only one sensible order. "joiner" is the word that links the steps, e.g. "because" or "then".
- "mcq" questions: exactly 4 choices. Exactly one is defensible from the text. The wrong ones should be plausible to a student who didn't follow the text, but clearly wrong if they did. Keep all 4 about the same length, and the correct one must NOT be the longest. "answerIndex" is the 0-based index of the correct choice.
- "cases" items (step by step) are interactive. The student sees ONE step at a time: a tiny concrete case and a question, with 2 or 3 choices to tap. A wrong tap shows "hint" and he tries again; the right tap shows "why". Use one ONLY when the teacher asks for something interactive, step by step, or cases. Rules for the steps:
  - 3 to 6 steps. Each "text" is 1 to 3 short sentences about one concrete situation, ending in a question. Change one fact at a time from step to step (who the person is, how much money there is, who failed to act) so the student has to apply the rule, not just remember a sentence.
  - 2 or 3 "options", a few words each. "answerIndex" is the 0-based index of the right one.
  - "hint" points the student back at the fact that matters, WITHOUT giving the answer. "why" says in 1 or 2 short sentences what the Gemara says and the reason.
  - The first step may be a "what do you think?" step with no right answer: set its "answerIndex" to -1, leave "hint" empty, and use "why" to say what the Gemara is about to teach.
- "chat" items (classmate chat) are interactive. A classmate played by an AI says something wrong about the sugya, and the student types a sentence or two to fix it. Use one ONLY when the teacher asks for a chat, a classmate, or arguing it out. At most one per assignment, placed after the student has already learned the point.
  - "name" is a boy's first name. "opener" is what he says first: 1 or 2 short, casual sentences with exactly ONE clear mistake about the sugya.
  - "goal" is the one idea the student has to say to fix it, in plain words.
  - "facts" is everything the classmate is allowed to use for hints: 3 to 6 short plain sentences, taken only from the text the teacher gave. The AI classmate is told to use nothing else.
  - "maxTurns" is how many messages the student gets, normally 3.
- "dialogue" items are not questions. Use one only if an everyday example (like a short conversation) makes the concept click. "lines" is a list of [speaker, line] pairs.
- Follow the teacher's focus notes closely. That is the point of the assignment.

VOICE MEMO
- If a voice memo is requested, the checklist has one item per step of the sugya, each saying what the student must explain in their own words.
- Never use the term "shakla v'tarya" or other learning jargon students may not know. Say it plainly: the Gemara asks a question and then answers it.

OUTPUT
Return ONLY a JSON object, no other text, in exactly this shape:
{
  "title": "Masechet daf: short topic",
  "intro": "2-3 short sentences telling the student what the sugya is about and what to do.",
  "pesukim": [{ "he": "pasuk text in Hebrew", "ref": "Sefer chapter:verse or empty" }],
  "parts": [
    {
      "title": "Who has to ...? (short heading, no 'Part A')",
      "questions": [
        { "type": "select", "prompt": "...", "options": ["...", "..."], "answer": "..." },
        { "type": "order", "prompt": "...", "joiner": "because", "steps": ["first", "second", "third"] },
        { "type": "dialogue", "lines": [["Teacher", "..."], ["Student", "..."]] },
        { "type": "mcq", "prompt": "...", "options": ["...", "...", "...", "..."], "answerIndex": 2 },
        { "type": "reading", "text": "First paragraph.\n\nSecond paragraph." },
        { "type": "written", "prompt": "...", "sample": "..." },
        { "type": "cases", "prompt": "Go one step at a time.", "steps": [{ "text": "...", "options": ["...", "..."], "answerIndex": 0, "hint": "...", "why": "..." }] },
        { "type": "chat", "prompt": "...", "name": "Dovi", "opener": "...", "goal": "...", "facts": "...", "maxTurns": 3 }
      ]
    }
  ],
  "voice": { "title": "Read and explain the Gemara", "maxSeconds": 180, "instructions": "...", "checklist": ["Step 1: ...", "Step 2: ..."] },
  "teacherChecks": ["Question 3 says X. This rests on the line: ..."]
}
Set "voice" to null if no voice memo is requested.`;

async function callClaude(userText, maxTokens = 20000) {
  const r = await fetch(CLAUDE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: maxTokens,
      system: SYSTEM,
      messages: [{ role: "user", content: userText }],
    }),
  });
  let d;
  try { d = await r.json(); } catch { throw new Error(`The Claude server returned ${r.status}.`); }
  if (d?.error) throw new Error(d.error.message || JSON.stringify(d.error));
  const text = (d?.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
  if (!text) throw new Error("Claude returned nothing. Try again.");
  if (d.stop_reason === "max_tokens") throw new Error("Claude's draft was too long and got cut off. Try again, or ask for fewer questions.");
  return text;
}

function parseJson(text) {
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("Claude's answer wasn't in the expected format. Try again.");
  try { return JSON.parse(text.slice(start, end + 1)); }
  catch { throw new Error("Claude's answer wasn't in the expected format. Try again."); }
}

// input: { gemara, translation, focus, level, partsWanted, questionCount, voice }
export async function draftAssignment(input) {
  const msg = [
    `GEMARA TEXT:\n${input.gemara.trim()}`,
    input.translation?.trim() ? `TRANSLATION (for your understanding):\n${input.translation.trim()}` : "No translation given. Work from the Hebrew/Aramaic only, and be extra careful.",
    input.title?.trim() ? `TITLE TO USE: ${input.title.trim()}` : "",
    `TEACHER'S FOCUS:\n${input.focus?.trim() || "The flow of the sugya and the reasoning behind each step."}`,
    `LEVEL: ${input.level}`,
    `ABOUT ${input.questionCount} QUESTIONS in total, split into parts that make sense. Mix of types: ${input.types.join(", ")}.`,
    input.voice
      ? (input.voiceFirst
          ? `VOICE MEMO: yes, ${input.voiceMinutes} minutes max, done FIRST, before any questions. The student reads the Gemara out loud one piece at a time and explains each piece: what question the Gemara asks and what answer it gives. Don't use the term "shakla v'tarya"; describe it in plain words. Make the checklist one item per question-and-answer step of the Gemara, phrased as "The Gemara asks ... What does it answer?" without giving the answer away. The written questions come after and should not just repeat the checklist.`
          : `VOICE MEMO: yes, ${input.voiceMinutes} minutes max, done after the questions. The student goes through the sugya step by step, reading each line and explaining it.`)
      : "VOICE MEMO: no.",
  ].filter(Boolean).join("\n\n");
  const raw = parseJson(await callClaude(msg));
  return normalizeDraft(raw);
}

// Sends the current draft back with the teacher's change request.
export async function reviseAssignment(current, gemaraText, request) {
  const { id, status, createdBy, createdAt, updatedAt, updatedBy, gemara, builtIn, ...rest } = current;
  const asDraft = {
    ...rest,
    parts: rest.parts.map((p) => ({
      title: p.title,
      questions: p.questions.map((q) => {
        if (q.type === "mcq") return { type: "mcq", prompt: q.prompt, options: q.options, answerIndex: q.answer };
        if (q.type === "order") return { type: "order", prompt: q.prompt, joiner: q.joiner, steps: q.answer };
        if (q.type === "select") return { type: "select", prompt: q.prompt, options: q.options, answer: q.answer };
        if (q.type === "reading") return { type: "reading", text: q.text };
        if (q.type === "written") return { type: "written", prompt: q.prompt, sample: q.sample || "" };
        if (q.type === "cases") return { type: "cases", prompt: q.prompt, steps: q.steps.map((st) => ({ text: st.text, options: st.options, answerIndex: st.answer, hint: st.hint, why: st.why })) };
        if (q.type === "chat") return { type: "chat", prompt: q.prompt, name: q.name, opener: q.opener, goal: q.goal, facts: q.facts, maxTurns: q.maxTurns };
        return { type: "dialogue", lines: q.lines };
      }),
    })),
  };
  const msg = [
    `GEMARA TEXT:\n${gemaraText.trim()}`,
    `CURRENT ASSIGNMENT (JSON):\n${JSON.stringify(asDraft, null, 1)}`,
    `THE TEACHER WANTS THIS CHANGED:\n${request.trim()}`,
    "Return the whole updated assignment as JSON in the same shape. Change only what the teacher asked for, and keep everything else the same.",
  ].join("\n\n");
  const raw = parseJson(await callClaude(msg));
  return normalizeDraft(raw);
}

// Teacher writes the request in their own words, or pastes an assignment they already have.
// input: { prompt, gemara, translation }
export async function draftFromPrompt(input) {
  const msg = [
    input.gemara?.trim() ? `GEMARA TEXT:\n${input.gemara.trim()}` : "",
    input.translation?.trim() ? `TRANSLATION:\n${input.translation.trim()}` : "",
    `THE TEACHER'S REQUEST, IN THEIR OWN WORDS:\n${input.prompt.trim()}`,
    `HOW TO HANDLE IT:
- Follow the teacher's request. It overrides the defaults above where they conflict (level, number of questions, voice memo or not, and so on).
- If the request contains an assignment the teacher already wrote (for example pasted from a chat or a document), convert it faithfully: keep their questions, wording, answers and order, and only change what the format requires.
- Everything the teacher's assignment needs is supported, so convert it without substitutions:
  - Explanatory text or background the student reads -> a "reading" item, placed in its part right before the questions it goes with, wording unchanged. Never put a reading inside a question's "prompt", and never drop it.
  - A typed / written / "answer in 1 or 2 sentences" question -> a "written" question. Put the teacher's answer for it (from their answer key, if any) in "sample". Do not turn it into multiple choice and do not invent choices.
  - YES / NO, or a choice between two things -> a "select" question with exactly those choices.
  - A blank to fill in with one short right answer -> a "select" question whose choices are the answers the teacher's own text makes obvious (names, numbers, the two sides). Only if the teacher gave no usable choices, make it a "written" question.
  - Multiple choice where the teacher wrote the choices -> "mcq" with exactly those choices (pad nothing, rewrite nothing).
  - A "step by step" or "cases" section the teacher wrote out (case, choices, right answer, hint, explanation) -> one "cases" item with one step per case, wording unchanged.
  - A "classmate chat" the teacher wrote out (what the classmate says, what the student needs to say, the facts) -> one "chat" item, wording unchanged. Never add facts of your own to "facts".
- If the teacher gave an answer key, use it for the correct answers and never show it to students: it must not appear in "intro", readings or prompts.
- "intro" is only for instructions the teacher wants at the very top. If the teacher gave none, write one plain sentence saying what to do (for example: Read each part, then answer the questions under it.).
- Voice memo: "voiceFirst" is true only if the teacher says the recording comes first or before the questions. If the teacher puts the recording at the end, or says nothing about where it goes, set "voiceFirst": false.
- "teacherChecks" is ONLY for claims about what the Gemara says that the teacher should verify. Do not list format decisions. Do not ask the teacher to confirm their own background readings, their own simplified examples, or wording they wrote themselves. If there is nothing to verify, return an empty list.
- If the Hebrew/Aramaic text of the Gemara appears in the teacher's message (and no GEMARA TEXT was given above), add "gemara": [pieces] and, if there is English for it, "english": [pieces, same count], copying ONLY text that is actually in the message. Never write the Gemara text from memory. If the text isn't in the message, leave both out; the teacher will add it.
- If the teacher pasted English with the literal translation in bold, keep the bold as **double asterisks**.`,
  ].filter(Boolean).join("\n\n");
  const raw = parseJson(await callClaude(msg));
  const out = normalizeDraft(raw);
  const strs = (x) => (Array.isArray(x) ? x.map((t) => String(t).trim()).filter(Boolean) : []);
  if (strs(raw.gemara).length) out.gemara = strs(raw.gemara);
  if (strs(raw.english).length) out.english = strs(raw.english);
  return out;
}
