// Each assignment is one entry. To add a new sugya, copy an entry, give it a new id,
// and change the text and questions. Students open: /?a=<id>
// The first assignment in the list is the one shown when no ?a= is given.

export const ASSIGNMENTS = [
  {
    id: "kiddushin-29a-pidyon",
    title: "Kiddushin 29a: Pidyon HaBen",
    intro:
      "This sugya (passage) is about pidyon haben (redeeming a firstborn son). First, record yourself reading and explaining the Gemara. Then answer the questions.",
    gemara: [
      "לִפְדּוֹתוֹ. מְנָלַן? דִּכְתִיב: ״כׇּל בְּכוֹר בָּנֶיךָ תִּפְדֶּה״. וְהֵיכָא דְּלָא פַּרְקֵיהּ אֲבוּהּ מִיחַיַּיב אִיהוּ לְמִפְרְקֵיהּ דִּכְתִיב: (פָּדֹה) ״תִּפָּדֶה״.",
      "וְאִיהִי מְנָלַן דְּלָא מִיפַּקְדָה? דִּכְתִיב: ״תִּיפָּדֶה״ – ״תִּפְדֶּה״, כֹּל שֶׁמְּצֻוֶּוה לִפְדּוֹת אֶת עַצְמוֹ – מְצֻוֶּוה לִפְדּוֹת אֶת אֲחֵרִים, וְכֹל שֶׁאֵינוֹ מְצֻוֶּוה לִפְדּוֹת אֶת עַצְמוֹ – אֵינוֹ מְצֻוֶּוה לִפְדּוֹת אֲחֵרִים.",
      "וְאִיהִי מְנָלַן דְּלָא מִיחַיְּיבָא לְמִיפְרַק נַפְשַׁהּ? דִּכְתִיב: ״תִּפְדֶּה״ – ״תִּיפָּדֶה״, כֹּל שֶׁאֲחֵרִים מְצֻוִּוים לִפְדּוֹתוֹ – מְצֻוֶּוה לִפְדּוֹת אֶת עַצְמוֹ, וְכֹל שֶׁאֵין אֲחֵרִים מְצֻוִּוים לִפְדּוֹתוֹ – אֵין מְצֻוֶּוה לִפְדּוֹת אֶת עַצְמוֹ. וּמִנַּיִן שֶׁאֵין אֲחֵרִים מְצֻוִּוין לִפְדּוֹתָהּ? דְּאָמַר קְרָא: ״כׇּל בְּכוֹר בָּנֶיךָ תִּפְדֶּה״ – בָּנֶיךָ וְלֹא בְּנוֹתֶיךָ.",
    ],
    english: [
      "The baraita teaches that a father is obligated to redeem his son. The Gemara asks: From where do we derive this? The Gemara answers that this is as it is written: “All the firstborn of your sons you shall redeem” (Exodus 34:20). And in a case where one’s father does not redeem him he is obligated to redeem himself, as it is written: “You shall redeem [pado tifde]” (Numbers 18:15). The repetition of the verb indicates that a firstborn is required to be redeemed in any case, even if his father neglects to do so.",
      "And from where do we derive that a mother is not commanded to redeem her son? As it is written: “You shall redeem [tifde]” which can be read as: You shall be redeemed [tippadeh]. This indicates that whoever is commanded to redeem himself is commanded to redeem others, and whoever is not commanded to redeem himself is not commanded to redeem others. Since a woman is not commanded to redeem herself, she is not commanded to redeem her son either.",
      "The Gemara asks: And from where do we derive that she is not obligated to redeem herself? The Gemara answers that this is as it is written: “You shall redeem [tifde],” which can be read as: You shall be redeemed [tippadeh]. This indicates that any person whom others are commanded to redeem is commanded to redeem himself, and any person whom others are not commanded to redeem is not commanded to redeem himself. Since there is no mitzva for a parent to redeem his daughter, there is similarly no mitzva for a daughter to redeem herself. And from where is it derived that others are not commanded to redeem a daughter? As the verse states: “All the firstborn of your sons you shall redeem” (Exodus 34:20), i.e., your sons and not your daughters.",
    ],
    pesukim: [
      { he: "כֹּל בְּכוֹר בָּנֶיךָ תִּפְדֶּה", ref: "Shemos 34:20" },
      { he: "אַךְ פָּדֹה תִפְדֶּה אֵת בְּכוֹר הָאָדָם", ref: "Bamidbar 18:15" },
    ],

    parts: [
      {
        title: "Part A: Who has to redeem?",
        questions: [
          { id: "q1", type: "select", prompt: "Who has to redeem a firstborn son first?",
            options: ["the father", "the son himself", "yes", "no"], answer: "the father" },
          { id: "q2", type: "select", prompt: "If he doesn't, who has to?",
            options: ["the father", "the son himself", "yes", "no"], answer: "the son himself" },
          { id: "q3", type: "select", prompt: "Does a mother have to redeem her son?",
            options: ["the father", "the son himself", "yes", "no"], answer: "no" },
          { id: "q4", type: "select", prompt: "Does a daughter have to redeem herself?",
            options: ["the father", "the son himself", "yes", "no"], answer: "no" },
        ],
      },
      {
        title: "Part B: The chain",
        questions: [
          {
            id: "q5", type: "order",
            prompt: "Put the three reasons in order. A mother doesn't have to redeem her son, because:",
            joiner: "because",
            options: [
              "Others don't have to redeem her",
              "The pasuk says ״בָּנֶיךָ וְלֹא בְּנוֹתֶיךָ״ (your sons, not your daughters)",
              "She doesn't have to redeem herself",
            ],
            answer: [
              "She doesn't have to redeem herself",
              "Others don't have to redeem her",
              "The pasuk says ״בָּנֶיךָ וְלֹא בְּנוֹתֶיךָ״ (your sons, not your daughters)",
            ],
          },
          {
            type: "dialogue",
            lines: [
              ["Teacher", "Why can Josh leave class early?"],
              ["Josh", "Because I'm on the early dismissal list."],
              ["Teacher", "Why are you on the list?"],
              ["Josh", "Because I can leave class early."],
            ],
          },
          {
            id: "q6", type: "mcq",
            prompt:
              "Josh's two answers only prove each other. The Gemara's two rules could have the same problem. Why does the Gemara need ״בָּנֶיךָ וְלֹא בְּנוֹתֶיךָ״ (your sons, not your daughters) at the end?",
            options: [
              "To show that a father has to redeem his firstborn son",
              "To teach that a mother must redeem a firstborn daughter",
              "To teach that a son redeems himself if his father didn't",
              "To prove one step without leaning on the other steps",
            ],
            answer: 3,
          },
        ],
      },
    ],

    voiceFirst: true,
    voice: {
      title: "Read and explain the Gemara",
      maxSeconds: 240,
      instructions:
        "Read the Gemara out loud one piece at a time, and explain each piece in your own words. In each piece, the Gemara asks a question and then answers it. Say what the question is and what the answer is.",
      checklist: [
        "Piece 1: The Gemara asks how we know a father has to redeem his son. What pasuk (verse) answers it? And who has to do it if the father doesn't?",
        "Piece 2: The Gemara asks how we know a mother doesn't have to redeem her son. What rule does it use to answer?",
        "Piece 3: The Gemara asks how we know a woman doesn't have to redeem herself. What rule does it use, and what does the last line, ״בָּנֶיךָ וְלֹא בְּנוֹתֶיךָ״ (your sons, not your daughters), add?",
      ],
    },
  },
];

export function getAssignment(id) {
  return ASSIGNMENTS.find((a) => a.id === id) || ASSIGNMENTS[0];
}

// Steps of a "cases" item that have a right answer ("what do you think?" steps have none).
export const hasAnswer = (step) => Number.isInteger(step?.answer) && step.answer >= 0;
// Typed answers and classmate chats are read by the teacher, not auto-checked.
export const isManual = (q) => q.type === "written" || q.type === "chat";

// How a student did on one step-by-step item: right on the first tap counts as correct.
export function casesResult(q, a) {
  let got = 0, n = 0;
  const steps = (q.steps || []).map((st, i) => {
    const first = a?.first?.[i];
    const scored = hasAnswer(st);
    const ok = scored && first === st.answer;
    if (scored) { n++; if (ok) got++; }
    return { scored, ok, first: first ?? null, wrong: a?.wrong?.[i] || 0 };
  });
  return { got, n, steps, done: !!a?.done };
}

// Returns { correct, total, perQuestion: { id: true/false }, cases: { id: { got, n } } }
// for the auto-checked questions. Each step of a step-by-step item counts as one question.
export function scoreAnswers(assignment, answers) {
  let correct = 0, total = 0;
  const perQuestion = {}, cases = {};
  for (const part of assignment.parts) {
    for (const q of part.questions) {
      if (!q.id || isManual(q)) continue;
      const a = answers?.[q.id];
      if (q.type === "cases") {
        const r = casesResult(q, a);
        cases[q.id] = { got: r.got, n: r.n };
        total += r.n; correct += r.got;
        perQuestion[q.id] = r.n > 0 && r.got === r.n;
        continue;
      }
      total++;
      let ok = false;
      if (q.type === "order") ok = Array.isArray(a) && q.answer.every((v, i) => a[i] === v);
      else ok = a === q.answer;
      perQuestion[q.id] = ok;
      if (ok) correct++;
    }
  }
  return { correct, total, perQuestion, cases };
}

// ---------- shared helpers for assignments made in the builder ----------

export function questionCount(a) {
  return (a.parts || []).reduce((t, p) => t + (p.questions || []).filter((q) => q.id).length, 0);
}

// How many auto-checked points an assignment has (each step of a step-by-step item is one).
export function scoredCount(a) {
  return (a.parts || []).reduce((t, p) => t + (p.questions || []).reduce((n, q) => {
    if (!q.id || isManual(q)) return n;
    return n + (q.type === "cases" ? (q.steps || []).filter(hasAnswer).length : 1);
  }, 0), 0);
}

// Items that are shown to the student but aren't questions.
export const isInfo = (q) => q.type === "dialogue" || q.type === "reading";

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const noDash = (s) => String(s ?? "").replace(/\s*—\s*/g, ", ").replace(/\s+–\s+/g, ", ").trim();

// Turns Claude's draft into the same shape as the built-in assignments:
// gives questions ids, shuffles MCQ options so the right letter is random,
// shuffles the order-question word bank, and strips em dashes.
export function normalizeDraft(raw) {
  const parts = (raw.parts || []).map((p) => ({
    title: noDash(p.title),
    questions: (p.questions || []).map((q) => {
      if (q.type === "dialogue") {
        return { type: "dialogue", lines: (q.lines || []).map(([w, t]) => [noDash(w), noDash(t)]) };
      }
      if (q.type === "reading") return { type: "reading", text: noDash(q.text) };
      if (q.type === "written") return { type: "written", prompt: noDash(q.prompt), sample: noDash(q.sample) };
      if (q.type === "cases") {
        return {
          type: "cases", prompt: noDash(q.prompt),
          steps: (q.steps || []).map((st) => {
            const options = (st.options || []).map(noDash).filter(Boolean);
            const idx = st.answerIndex ?? st.answer;
            return {
              text: noDash(st.text), options,
              answer: Number.isInteger(idx) && idx >= 0 && idx < options.length ? idx : -1,
              hint: noDash(st.hint), why: noDash(st.why),
            };
          }),
        };
      }
      if (q.type === "chat") {
        return {
          type: "chat", prompt: noDash(q.prompt), name: noDash(q.name) || "Dovi",
          opener: noDash(q.opener), goal: noDash(q.goal), facts: noDash(q.facts),
          maxTurns: Math.min(5, Math.max(1, Math.round(q.maxTurns || 3))),
        };
      }
      if (q.type === "mcq") {
        const opts = (q.options || []).map(noDash);
        const right = opts[q.answerIndex ?? q.answer ?? 0];
        const mixed = shuffle(opts);
        return { type: "mcq", prompt: noDash(q.prompt), options: mixed, answer: mixed.indexOf(right) };
      }
      if (q.type === "order") {
        const steps = (q.steps || q.answer || []).map(noDash);
        return { type: "order", prompt: noDash(q.prompt), joiner: noDash(q.joiner || "because"), answer: steps, options: shuffle(steps) };
      }
      // select (word bank)
      return { type: "select", prompt: noDash(q.prompt), options: (q.options || []).map(noDash), answer: noDash(q.answer) };
    }),
  }));
  return renumber({
    title: noDash(raw.title),
    intro: noDash(raw.intro),
    pesukim: (raw.pesukim || []).filter((p) => p && p.he).map((p) => ({ he: String(p.he).trim(), ref: noDash(p.ref) })),
    parts,
    voiceFirst: !!raw.voiceFirst,
    voice: raw.voice
      ? {
          title: noDash(raw.voice.title || "Voice memo"),
          maxSeconds: Math.min(600, Math.max(60, Math.round(raw.voice.maxSeconds || 180))),
          instructions: noDash(raw.voice.instructions),
          checklist: (raw.voice.checklist || []).map(noDash).filter(Boolean),
        }
      : null,
    teacherChecks: (raw.teacherChecks || []).map(noDash).filter(Boolean),
  });
}

// Gives every answerable question an id q1, q2, ... in reading order.
export function renumber(a) {
  let n = 0;
  for (const p of a.parts || []) for (const q of p.questions || []) {
    if (isInfo(q)) delete q.id;
    else q.id = `q${++n}`;
  }
  return a;
}

// Problems that should be fixed (errors) or looked at (warnings) before publishing.
export function checkAssignment(a) {
  const errors = [], warnings = [];
  if (!a.title?.trim()) errors.push("The assignment needs a title.");
  if (!questionCount(a) && !a.voice) errors.push("The assignment has no questions and no voice memo.");
  let n = 0;
  for (const p of a.parts || []) for (const q of p.questions || []) {
    if (q.type === "reading" && !q.text?.trim()) warnings.push("One of the readings is empty.");
    if (isInfo(q)) continue;
    n++;
    const label = `Question ${n}`;
    // The two interactive items have a built-in instruction, so theirs is optional.
    if (!q.prompt?.trim() && q.type !== "cases" && q.type !== "chat") errors.push(`${label} has no question text.`);
    if (q.type === "select") {
      if (!q.options?.includes(q.answer)) errors.push(`${label}: the correct answer isn't one of the choices.`);
      if ((q.options || []).length < 2) errors.push(`${label} needs at least two choices.`);
      if (new Set(q.options).size !== q.options?.length) warnings.push(`${label} has the same choice twice.`);
    }
    if (q.type === "mcq") {
      if ((q.options || []).some((o) => !o.trim())) errors.push(`${label} has an empty choice.`);
      if (!(q.answer >= 0 && q.answer < q.options.length)) errors.push(`${label} has no correct answer marked.`);
      else {
        const len = q.options.map((o) => o.length);
        const right = len[q.answer];
        if (right === Math.max(...len) && len.filter((l) => l === right).length === 1) {
          warnings.push(`${label}: the correct choice is the longest one. Shorten it or lengthen another.`);
        }
      }
    }
    if (q.type === "cases") {
      if (!(q.steps || []).length) errors.push(`${label} (step by step) has no steps.`);
      (q.steps || []).forEach((st, i) => {
        const at = `${label}, step ${i + 1}`;
        if (!st.text?.trim()) errors.push(`${at} has no text.`);
        if ((st.options || []).filter((o) => o.trim()).length < 2) errors.push(`${at} needs at least two choices.`);
        if (hasAnswer(st) && st.answer >= (st.options || []).length) errors.push(`${at}: the correct choice is missing.`);
        if (hasAnswer(st) && !st.hint?.trim()) warnings.push(`${at} has no hint for a wrong answer.`);
        if (!st.why?.trim()) warnings.push(`${at} has no explanation shown after the answer.`);
      });
    }
    if (q.type === "chat") {
      if (!q.opener?.trim()) errors.push(`${label} (classmate chat): write what the classmate says first.`);
      if (!q.goal?.trim()) errors.push(`${label} (classmate chat): write what the student needs to say.`);
      if (!q.facts?.trim()) warnings.push(`${label} (classmate chat) has no facts for the classmate to stick to. Add them so it can't make things up.`);
    }
    if (q.type === "order") {
      if ((q.answer || []).length < 2) errors.push(`${label} needs at least two steps.`);
      if ((q.answer || []).some((s) => !s.trim())) errors.push(`${label} has an empty step.`);
    }
  }
  if (a.voice && !a.voice.checklist?.length) warnings.push("The voice memo has no checklist.");
  if (a.english?.length && a.english.length !== a.gemara?.length) {
    warnings.push(`The Hebrew has ${a.gemara.length} pieces but the English has ${a.english.length}. Separate both with blank lines in the same places so each English piece sits under its Hebrew.`);
  }
  return { errors, warnings };
}

// Strips a leading "Part A:" so the page can letter sections in the order they appear.
export function bareTitle(t) {
  return String(t || "").replace(/^\s*part\s+[a-z0-9]+\s*[:.\-]\s*/i, "").trim();
}
