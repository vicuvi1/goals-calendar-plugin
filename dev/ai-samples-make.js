const fs = require('fs'); const S = {}, E = {};
const add = (name, text, exp) => { S[name] = text; E[name] = exp; };
const base = ['PLAN v2 new-goal', 'GOAL: Pass the ALGA exam | deadline 2027-01-25 | 7 h a week | priority high | category Study', 'WHY: I need it to keep my scholarship.', 'MEASURE: hours 50',
  'SUB: 2027-01-05 | 20 h | Matrices and determinants | done means every exercise type solved once', 'SUB: 2027-01-15 | 18 h | Vector spaces | done means seminar sheets 4 to 7 done', 'SUB: 2027-01-23 | 12 h | Mock exams | done means 2 past papers in exam time',
  'TASK: 2026-12-14 | 30 min | Sort the course notes by chapter | Matrices and determinants', 'TASK: 2026-12-15 | 60 min | Matrices: exercises 1-10 | Matrices and determinants', 'TASK: 2026-12-16 | 45 min | Determinants: properties sheet | Matrices and determinants',
  'TASK: - | 90 min | Past paper 2024, timed | Mock exams', 'REPEAT: 3x week | 50 min | ALGA study block', 'END PLAN'];
const B = { kind: 'new-goal', goal: 'Pass the ALGA exam', subs: 3, tasks: 4, changes: 0, repeats: 1, t0: { title: 'Sort the course notes by chapter', minutes: 30, day: '2026-12-14' } };
// ChatGPT: markdown, code fence, talk around
add('chatgpt-fenced.txt', 'Great — here is your final plan! 🎯\n\n### Summary\n- 50 hours in total, about 7 h a week\n- 3 sub-goals\n\n```text\n' + base.join('\n') + '\n```\n\nGood luck, you can do this! Let me know if you want changes.', B);
add('chatgpt-plaintext-fence.txt', '```plaintext\n' + base.join('\n') + '\n```', B);
// Gemini: bold keywords and bullets, rendered copy (fences lost)
add('gemini-bold-bullets.txt', 'Here is the plan in the format your app needs:\n\n' + base.map(l => '* **' + l.replace(/^([A-Z ]+?):/, '$1:**')).join('\n').replace('* **PLAN v2 new-goal', '**PLAN v2 new-goal**').replace('* **END PLAN', '**END PLAN**') + '\n\nI hope this helps!', B);
add('gemini-numbered.txt', base.map((l, i) => (i + 1) + '. ' + l).join('\n'), B);
// Copilot: lots of extra talk before and after, quote marks
add('copilot-talky.txt', 'Absolutely! Planning an exam is a great idea, and I am happy to help you with it. Below you will find the plan, written exactly in the format you asked for. Remember that consistency matters more than intensity.\n\n' + base.join('\n') + '\n\nIf you want, I can also make a revision timetable or flashcards. Just ask! Would you like me to adjust the hours?', B);
add('copilot-quote-block.txt', base.map(l => '> ' + l).join('\n'), B);
// DeepSeek: thinking preamble that mentions the keywords in prose
add('deepseek-thinking.txt', 'Thinking...\nOkay, the user wants a plan for ALGA. The deadline is January 25. They can give about 7 hours a week. Let me compute: 6 weeks x 7 h = 42 h, minus 20% buffer = 34 h. Hmm, the goal needs 50 h. Wait, they said they can do more in the holidays. The task list should start on 14 December. Sub-goals should be in date order.\nDone thinking.\n\n**Final answer:**\n\n```\n' + base.join('\n') + '\n```', B);
add('deepseek-two-blocks.txt', 'Draft (before your changes):\n```\nPLAN v2 new-goal\nGOAL: ALGA | deadline 2027-02-01 | 5 h a week | priority medium | category Study\nSUB: 2027-01-20 | 10 h | Everything | done means done\nTASK: 2026-12-14 | 30 min | Start | Everything\nEND PLAN\n```\n\nFinal version:\n```\n' + base.join('\n') + '\n```', B);
// Le Chat: terse, lowercase keywords, "-" after keyword
add('lechat-terse.txt', base.map(l => l.replace(/^([A-Z][A-Z ]+?):/, (m, k) => k.toLowerCase() + ' -')).join('\n').replace('plan v2', 'plan v2'), B);
add('lechat-nospaces.txt', base.map(l => l.replace(/ \| /g, '|')).join('\n'), B);
// Claude: clean, a short sentence before
add('claude-clean.txt', 'Here is your plan:\n\n```\n' + base.join('\n') + '\n```', B);
// Romanian answers: Romanian dates, durations, keywords
add('ro-romanian-keywords.txt', 'Iată planul final:\n\n```\nPLAN v2 new-goal\nOBIECTIV: Promovez examenul de ALGA | termen 25 ianuarie 2027 | 7 ore pe săptămână | prioritate mare | categorie Studiu\nDE CE: Am nevoie de bursă.\nMĂSURĂ: ore 50\nETAPĂ: 5 ianuarie 2027 | 20 ore | Matrice și determinanți | gata când rezolv fiecare tip de exercițiu\nSUBOBIECTIV: 15.01.2027 | 18 ore | Spații vectoriale | gata când termin seminarele 4-7\nSARCINĂ: 14.12.2026 | 30 de minute | Sortez notițele de curs | Matrice și determinanți\nSARCINĂ: 15.12.2026 | 1 oră | Matrice: exercițiile 1-10 | Matrice și determinanți\nSARCINĂ: fără zi | 1,5 ore | Subiect 2024 cronometrat | Spații vectoriale\nSFÂRȘIT PLAN\n```\n\nSucces!',
  { kind: 'new-goal', goal: 'Promovez examenul de ALGA', subs: 2, tasks: 3, changes: 0, repeats: 0, t0: { title: 'Sortez notițele de curs', minutes: 30, day: '2026-12-14' }, deadline: '2027-01-25', t2: { minutes: 90, day: '' } });
add('ro-english-keywords.txt', 'Perfect! Mai jos este planul (cuvintele cheie rămân în engleză, cum ai cerut):\n\nPLAN v2 new-goal\nGOAL: Spaniolă B1 | deadline 2027-06-15 | 4 h a week | priority medium | category Limbi\nWHY: Vreau să vorbesc cu familia prietenei mele.\nMEASURE: hours 80\nSUB: 2027-02-28 | 30 h | Gramatica de bază (A2) | done means toate unitățile 1-8\nSUB: 2027-04-30 | 30 h | Conversație | done means 10 sesiuni cu un tutore\nSUB: 2027-06-10 | 20 h | Examen simulat | done means un test B1 complet\nTASK: 2026-12-14 | 20 min | Test de plasare online | Gramatica de bază (A2)\nTASK: 2026-12-16 | 45 min | Unitatea 1: verbe regulate | Gramatica de bază (A2)\nEND PLAN\n\nSpor la învățat! 💪',
  { kind: 'new-goal', goal: 'Spaniolă B1', subs: 3, tasks: 2, changes: 0, repeats: 0, t0: { title: 'Test de plasare online', minutes: 20 } });
add('ro-weekdays.txt', 'PLAN v2 week\nTASK: luni | 45 min | Vocabular unitatea 3 | Spanish B1\nTASK: marți | 1h | Subiect 2023 partea 1 | Maths exam\nTASK: mâine | 30 min | Alergare ușoară | Running\nTASK: azi | 25 min | Recapitulare formule | Maths exam\nEND PLAN',
  { kind: 'week', subs: 0, tasks: 4, changes: 0, repeats: 0, t1: { minutes: 60 }, weekGoals: ['Spanish B1', 'Maths exam', 'Running', 'Maths exam'] });
// rendered copy, smart quotes, nbsp, table
add('rendered-copy-no-fence.txt', 'PLAN v2 new-goal\n' + base.slice(1).join('\n'), B);
add('smart-quotes.txt', base.join('\n').replace('Pass the ALGA exam', '“Pass the ALGA exam”').replace('Sort the course notes by chapter', '“Sort the course notes by chapter”').replace(/ \| /g, ' | '), B);
add('markdown-table.txt', 'PLAN v2 next-2-weeks\n\n| TASK: 2026-12-14 | 45 min | Read chapter 4 | Chapters 1-5 read |\n| TASK: 2026-12-15 | 30 min | Exercises 4.1-4.6 | Chapters 1-5 read |\n| TASK: 2026-12-17 | 60 min | Summary of chapters 1-5 | Chapters 1-5 read |\n\nEND PLAN',
  { kind: 'next-2-weeks', subs: 0, tasks: 3, changes: 0, repeats: 0, t0: { title: 'Read chapter 4', minutes: 45, day: '2026-12-14' } });
add('wrapped-lines.txt', 'PLAN v2 new-goal\nGOAL: Pass the ALGA exam | deadline 2027-01-25 | 7 h a week | priority high | category\nStudy\nMEASURE: hours 50\nSUB: 2027-01-05 | 20 h | Matrices and determinants | done means every exercise type\nsolved once\nTASK: 2026-12-14 | 30 min | Sort the course notes by\nchapter | Matrices and determinants\nTASK: 2026-12-15 | 60\nmin | Matrices: exercises 1-10 | Matrices and determinants\nEND PLAN',
  { kind: 'new-goal', goal: 'Pass the ALGA exam', subs: 1, tasks: 2, changes: 0, repeats: 0, t0: { title: 'Sort the course notes by chapter', minutes: 30 }, t1: { minutes: 60 } });
add('date-formats.txt', 'PLAN v2 subgoal-tasks\nTASK: 14.12 | 30 min | Dates with day.month | Unit 3\nTASK: 15/12 | 1h30 | Dates with slashes | Unit 3\nTASK: 16 Dec | 1,5 ore | Short month name | Unit 3\nTASK: December 17 | 1:15 | Month first | Unit 3\nTASK: 18 decembrie 2026 | 45m | Romanian month | Unit 3\nTASK: Monday, 2026-12-21 | 20 min | Weekday and ISO | Unit 3\nTASK: - | 40 min | No day | Unit 3\nEND PLAN',
  { kind: 'subgoal-tasks', subs: 0, tasks: 7, changes: 0, repeats: 0, t1: { minutes: 90, day: '2026-12-15' }, t2: { minutes: 90, day: '2026-12-16' }, t3: { minutes: 75, day: '2026-12-17' }, t4: { minutes: 45, day: '2026-12-18' }, t5: { day: '2026-12-21' }, t6: { day: '' } });
add('fields-swapped.txt', 'PLAN v2 next-2-weeks\nTASK: Read chapter 4 | 45 min | 2026-12-14 | Chapters 1-5 read\nTASK: 30 min | 2026-12-15 | Exercises 4.1-4.6 | Chapters 1-5 read\nEND PLAN',
  { kind: 'next-2-weeks', subs: 0, tasks: 2, changes: 0, repeats: 0, t0: { title: 'Read chapter 4', minutes: 45, day: '2026-12-14' }, t1: { title: 'Exercises 4.1-4.6', minutes: 30 } });
add('semicolons.txt', 'PLAN v2 next-2-weeks\nTASK: 2026-12-14; 45 min; Read chapter 4; Chapters 1-5 read\nTASK: 2026-12-15; 30 min; Exercises 4.1-4.6; Chapters 1-5 read\nEND PLAN',
  { kind: 'next-2-weeks', subs: 0, tasks: 2, changes: 0, repeats: 0, t0: { title: 'Read chapter 4', minutes: 45 } });
add('no-header.txt', 'Here are the tasks for the next two weeks:\n\nTASK: 2026-12-14 | 45 min | Read chapter 4 | Chapters 1-5 read\nTASK: 2026-12-15 | 30 min | Exercises 4.1-4.6 | Chapters 1-5 read\nTASK: 2026-12-18 | 60 min | Summary | Chapters 1-5 read\n\nHave fun!',
  { kind: 'next-2-weeks', hint: 'next-2-weeks', subs: 0, tasks: 3, changes: 0, repeats: 0 });
// re-plan, week, sub-goal tasks, exam
add('replan-changes.txt', 'Here is the re-plan we agreed on:\n\n```\nPLAN v2 replan\nCHANGE SUB: Chapters 1-5 read | 2027-01-10 | 14 h\nCHANGE SUB: Mock exam | - | 6 h\nCHANGE SUB: Final review | 2027-02-20 | - | new name Final review and rest\nCHANGE WEEKLY: 5\nCHANGE DEADLINE: 2027-03-01\nCHANGE TOTAL: 45\nTASK: 2026-12-14 | 30 min | Restart: one short exercise set | Chapters 1-5 read\nEND PLAN\n```',
  { kind: 'replan', subs: 0, tasks: 1, changes: 6, repeats: 0, c0: { type: 'sub', name: 'Chapters 1-5 read', date: '2027-01-10', hours: 14 }, c1: { date: '', hours: 6 }, c2: { rename: 'Final review and rest' }, c3: { type: 'weekly', value: 5 }, c4: { type: 'deadline', value: '2027-03-01' } });
add('replan-ro.txt', 'PLAN v2 replan\nschimba sub: Capitolele 1-5 | 10.01.2027 | 14 ore\nschimba termen: 1 martie 2027\nEND PLAN', { kind: 'replan', subs: 0, tasks: 0, changes: 2, repeats: 0, c0: { date: '2027-01-10', hours: 14 }, c1: { value: '2027-03-01' } });
add('week-plan.txt', '**PLAN v2 week**\n- TASK: 2026-12-14 | 45 min | Unit 3 vocabulary | Spanish B2 | Unit 3 done\n- TASK: 2026-12-14 | 60 min | Past paper 2023 | Maths AM\n- TASK: 2026-12-15 | 30 min | Business email practice | English C1\n- TASK: 2026-12-16 | 50 min | Limits exercises | Maths AM | Atestare\n**END PLAN**',
  { kind: 'week', subs: 0, tasks: 4, changes: 0, repeats: 0, weekGoals: ['Spanish B2', 'Maths AM', 'English C1', 'Maths AM'], t0: { sub: 'Unit 3 done' } });
add('week-labels.txt', 'PLAN v2 week\nTASK: 2026-12-14 | 45 min | Unit 3 vocabulary | goal: Spanish B2\nTASK: 2026-12-15 | 30 min | Interview prep | goal: Second job\nEND PLAN', { kind: 'week', subs: 0, tasks: 2, changes: 0, repeats: 0, weekGoals: ['Spanish B2', 'Second job'] });
add('subgoal-tasks.txt', 'PLAN v2 subgoal-tasks\nTASK: 2026-12-14 | 25 min | List the 6 lessons | Atestare AM\nTASK: 2026-12-15 | 50 min | Lesson 1: limits | Atestare AM\nTASK: 2026-12-17 | 50 min | Lesson 2: continuity | Atestare AM\nTASK: - | 40 min | Formula sheet | Atestare AM\nEND PLAN',
  { kind: 'subgoal-tasks', subs: 0, tasks: 4, changes: 0, repeats: 0, t3: { day: '' } });
add('exam-plan.txt', 'PLAN v2 exam\nGOAL: Linear algebra exam | deadline 2027-01-28 | 8 h a week | priority high | category Study\nMEASURE: hours 40\nSUB: 2027-01-10 | 20 h | Learn: matrices, vector spaces | done means every exercise type once\nSUB: 2027-01-20 | 10 h | Revision round 1 | done means formula sheet\nSUB: 2027-01-26 | 8 h | Mock exams | done means 2 past papers timed\nTASK: 2026-12-14 | 30 min | Sort notes by topic | Learn: matrices, vector spaces\nTASK: 2027-01-24 | 120 min | Mock exam 1 | Mock exams\nEND PLAN',
  { kind: 'exam', goal: 'Linear algebra exam', subs: 3, tasks: 2, changes: 0, repeats: 0 });
add('count-measure.txt', 'PLAN v2 new-goal\nGOAL: Read 12 books | deadline 2027-12-31 | 25 pages a week | priority low | category Personal\nMEASURE: count 3000 pages\nTASK: - | 30 min | Pick the first book\nEND PLAN', { kind: 'new-goal', goal: 'Read 12 books', subs: 0, tasks: 1, changes: 0, repeats: 0, measure: { type: 'count', total: 3000, unit: 'pages' } });
// old formats still import
add('old-json.txt', 'COPY THIS INTO THE APP:\n```json\n{"title":"Half marathon","deadline":"2027-04-10","measure":{"type":"hours","total":60,"weekly":4},"milestones":[{"title":"10 km","date":"2027-02-01","hours":20},{"title":"Race","date":"2027-04-10"}],"tasks":[{"title":"Buy shoes","minutes":30,"day":"2026-12-14","milestone":"10 km"},{"title":"Long run","minutes":"1h 30m","day":"","milestone":"10 km"}]}\n```',
  { format: 'json', kind: 'new-goal', goal: 'Half marathon', subs: 2, tasks: 2, changes: 0, repeats: 0, t1: { minutes: 90 } });
add('old-json-smartquotes.txt', '{“title”: “Spaniolă”, "tasks": [{"title": "Unit 1", "duration": "45"}],}', { format: 'json', kind: 'new-goal', goal: 'Spaniolă', subs: 0, tasks: 1, changes: 0, repeats: 0, t0: { minutes: 45 } });
add('prose-only.txt', 'Goal: Run 5 km by 2027-02-15\nWeekly target: 3 hours a week\nPriority: low\nMilestones:\n1. 2 km without stopping (2027-01-10)\n2. 5 km (2027-02-15)\nTasks for the first two weeks:\n- Monday, 2026-12-14 (20 min): Walk and jog\n- 2026-12-16 – Easy run (30 min)\n',
  { format: 'prose', kind: 'new-goal', goal: 'Run 5 km', subs: 2, tasks: 2, changes: 0, repeats: 0 });
// cut off
add('cutoff-no-end.txt', base.slice(0, 9).join('\n'), { kind: 'new-goal', goal: 'Pass the ALGA exam', subs: 3, tasks: 2, changes: 0, repeats: 0, cut: true });
add('cutoff-half-line.txt', base.slice(0, 9).join('\n') + '\nTASK: 2026-12-16 | 45 m', { kind: 'new-goal', goal: 'Pass the ALGA exam', subs: 3, tasks: 2, changes: 0, repeats: 0, cut: true, half: true });
add('cutoff-continued.txt', base.slice(0, 9).join('\n') + '\nTASK: 2026-12-16 | 45 m\n\nSure, here is the rest:\n```\nPLAN v2 new-goal\nTASK: 2026-12-15 | 60 min | Matrices: exercises 1-10 | Matrices and determinants\n' + base.slice(9).join('\n') + '\n```', B);
// nothing to read
add('no-plan.txt', 'Hi! Before I make a plan, tell me: what is your deadline, and how many hours a week can you study?', { error: true });
add('empty-block.txt', 'PLAN v2 new-goal\nI will now write the plan.\nEND PLAN', { error: true });
add('json-cutoff.txt', 'COPY THIS INTO THE APP:\n```json\n{"title": "X", "tasks": [{"title": "a", "minutes": 3', { error: true, errorRe: 'damaged or cut off' });
for (const [k, v] of Object.entries(S)) fs.writeFileSync(k, v);
fs.writeFileSync('expected.json', JSON.stringify(E, null, 1));
console.log(Object.keys(S).length + ' samples');
