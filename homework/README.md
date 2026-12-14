# KSA Homework site

A separate website for Gemara homework. Students sign in with Google, answer the questions, record a voice memo, and submit. The recording is saved and transcribed with your existing Whisper proxy. You see everything on the teacher page.

- Teacher page: `https://ksa-homework.web.app/teacher` (make assignments, see submissions)
- Student links look like `https://ksa-homework.web.app/?a=<assignment id>`. The teacher page gives you each one.

It uses the same Firebase project as the KSA app (`kitzur-app1`), so it shares sign-in, your `teachers` record, and your class rosters. It doesn't change any KSA app code.

## One-time setup

Run these in Terminal from inside this folder (`cd`, a space, then drag the folder in, then Enter).

### 1. Create the new site

```
firebase hosting:sites:create ksa-homework --project kitzur-app1
```

If it says the name is taken, pick another name (like `rasg-homework`). Then put that name in `firebase.json` (the `"site"` line) and `cors.json`.

### 2. Allow audio uploads

Go to the Firebase console, open **kitzur-app1**, then **Storage**, then the **Rules** tab. Paste the block from `storage-rule-to-add.txt` inside the existing `match /b/{bucket}/o { ... }` block, next to the `class-files` rule. Don't remove anything. Click **Publish**. If it asks to let Storage rules read Firestore, say yes. That's how it knows you're a teacher.

### 3. Allow Google sign-in on the new address

In the same project: **Authentication**, then **Settings**, then **Authorized domains**. Click **Add domain** and add `ksa-homework.web.app`.

### 4. Proxy changes (already done)

`server.js` in the ksa-app repo passes each recording's real format to Whisper, so iPhone recordings transcribe. It also has a `/api/whisper-from-url` route that the teacher page's **Try again** button uses. Railway deploys these automatically from GitHub.

### 5. Put the site online

```
firebase deploy --only hosting
```

### 6. Test it

Open the teacher page, sign in, and press **Copy student link** on the Kiddushin 29a assignment. Open that link, answer, record 10 seconds, and submit. Back on the teacher page, under **Submissions**, you should see your submission with the audio and transcript. Then try **New assignment** with a short piece of Gemara.

## Making an assignment

1. Open the teacher page and go to **Assignments**, then **New assignment**.
2. Type the daf (like `Kiddushin 29a`) and press **Get text from Sefaria**, then tick the pieces you want. This brings in the Hebrew and the English, with the literal translation in bold and the explanation in plain text, the way students see it. You can also paste text in yourself.
3. Say what it should focus on (for example "reading, the concept, the circular logic in the answer"), pick the level and question types, and press **Draft it with Claude**. It takes 30 to 60 seconds.
4. Read every question. Edit anything directly, or type a change into **Ask Claude to change something**. The yellow box flags problems like a correct answer that's the longest choice. The blue box lists the claims Claude says to check against the text.
Or use **Write my own prompt** at the top of the New assignment page: type what you want the way you'd ask Claude, or paste an assignment you already wrote (in a Claude chat or a document), and it builds the online version from that.

5. **Preview as a student** opens it the way students see it. Students can't open it until you publish.
6. **Publish**, then **Copy student link** and post that one link in Google Classroom.

Besides the checked question types (word bank, put in order, multiple choice), a part can hold a **Reading** (text students read at that spot, such as background you want explained before the questions) and a **Typed answer** (students type a sentence or two; it isn't checked automatically, and your answer key shows next to each student's answer on the Submissions tab). A word bank can be just YES and NO. The Gemara text is optional, for assignments that explain everything themselves.

There are also two interactive items, added from the same **Add:** row:

- **Step by step.** Students see one short case at a time and tap an answer. A wrong tap shows your hint and lets them try again. The right tap shows your explanation, then **Next**. Each step counts as one question and is marked right only if the first tap was right. A step can also be a "what do you think?" step with no right answer.
- **Classmate chat.** A classmate played by Claude says something wrong, and the student types a sentence or two to set him straight. Claude gives hints, uses only the facts you write in the editor, and after the last message says the right answer plainly. It isn't graded automatically. You read the whole chat on the Submissions tab, with a tag for whether the student explained it or needed the answer. Each student message is one small call to your Claude account.

To have Claude draft them, ask for them in **Write my own prompt** ("make it step by step", "add a classmate chat"), or tick them in the form.

**Saved progress.** Students don't have to finish in one sitting. Their work saves by itself a few seconds after each answer, and a bar at the top shows how many questions are done. They can come back later on any device and carry on. On the Submissions tab, students who started but haven't handed it in are listed under **Started, not handed in**, with how far they got. A voice memo isn't saved until they submit.

Every assignment, including the built-in Kiddushin one, has an **Edit** button. In the editor, the voice memo section has a checkbox for whether students do it first (read and explain the Gemara, then the questions) or last.

Assignments live in the database, so you never touch code to add one. Multiple-choice answers are shuffled automatically so the correct letter is random. You can edit a published assignment any time. **Unpublish** hides it again.

Drafting uses the `/api/claude` route on your Railway proxy. The model is set in `public/firebase.js` (`CLAUDE_MODEL`).

## Seeing submissions

**Submissions** tab: pick the assignment and, optionally, a class to see who hasn't submitted. Click a student to see their answers (auto-checked), play the recording, and read the transcript. **Download CSV** gives you scores and transcripts for everyone.

## Classes and the PDF report

**Classes** tab: make a class by pasting your students' emails, one per line ("Name, email" also works, or two columns copied from a spreadsheet). Students don't need to do anything.

On **Submissions**, pick the assignment and the class, then **Download PDF**. The PDF downloads straight to your computer. It lists every student in the class (who submitted, when, their score on each question, the voice memo length, and your grade and note), with students who didn't submit marked in red. Tick **include transcripts** to add each student's voice memo transcript on the pages after.

To grade a voice memo, open a student on the Submissions tab and fill in **Your grade** and **Note**. They save as you type and show on the PDF.

## Where things are stored

- Classes: Firestore collection `homeworkClasses`.
- Assignments: Firestore collection `homeworkAssignments`. The original Kiddushin 29a assignment is built into `public/assignments.js`.
- Answers and transcripts: Firestore collection `homeworkSubmissions`, one document per student per assignment.
- Recordings: Storage folder `homework-audio/<assignment id>/<student email>`.
- If a student submits again, the new submission replaces the old one.

## If something goes wrong

- **"Couldn't draft it"**: open `https://ksa-app-production.up.railway.app` to check the proxy is up. If the error mentions the model, change `CLAUDE_MODEL` in `public/firebase.js` to the model your KSA app uses and deploy again.
- **"Sign-in didn't work"**: step 3 wasn't done, or the browser blocked the pop-up.
- **Upload fails with `storage/unauthorized`**: step 2 wasn't done, or the rules weren't published.
- **`firebase` command can't find kitzur-app1**: run `firebase projects:list` to see which projects your login can deploy to. If only `kitzur-app` shows, you can host on that instead (change `.firebaserc` to `kitzur-app` and use `--project kitzur-app` in step 1). Steps 2 and 3 still go in **kitzur-app1**, because that's where sign-in and storage live.
