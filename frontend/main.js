import { $, el, nice, today, facts, request, connect, model } from './lib.js';
import { speak, hush, setVoice, voiceOn, microphone } from './voice.js';
import * as store from './store.js';
import { createStage } from './stage.js';
import { createClassroom, simulate, missedOf, manyRuns, STATES, DEADLINES } from './classroom.js';
import { figure, legend, bars, lines, ranges, columns } from './charts.js';
import { PARTS, partOf, COMPONENTS, STYLES, EXAMPLES, QUESTIONS, TOUR } from './content.js';

const pages = ['start', 'architecture', 'agents', 'performance', 'class', 'plan'];
const stage = createStage(id => { showPart(partOf(id)); });
let F = { dataset: [], rules: [], llm: [] }, room;

// ---------- pages
function go(page) {
  for (const p of pages) $(p).hidden = p !== page;
  document.querySelectorAll('.top nav [data-go]').forEach(b => b.dataset.go === page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const slot = $(page).querySelector('[data-stage]'); if (slot) stage.mount(slot);
  if (page === 'class' && !room) { room = createClassroom($('class-stage')); simSetup(); }
  document.body.scrollTop = document.documentElement.scrollTop = 0;
}
document.addEventListener('click', e => { const p = e.target.closest('[data-go]')?.dataset.go; if (p) go(p); });
$('voice').onclick = () => { setVoice(!voiceOn()); $('voice').textContent = voiceOn() ? 'Voice on' : 'Voice off'; $('voice').setAttribute('aria-pressed', voiceOn()); };

// ---------- start: the word kal
function kal(verb) {
  document.querySelectorAll('[data-verb]').forEach(b => b.setAttribute('aria-pressed', b.dataset.verb === verb));
  $('kal-verb').textContent = verb;
  const hit = { hoga: ['1'], tha: ['-1'], '': ['1', '-1'] }[verb];
  document.querySelectorAll('#kal-days span').forEach(s => (s.className = hit.includes(s.dataset.d) ? (verb ? 'hit' : 'maybe') : ''));
  $('kal-say').textContent = { hoga: 'Future verb: the quiz is tomorrow, so the date can be saved.', tha: 'Past verb: the quiz is over, so there is nothing to save.', '': 'No verb: it could be either day, so the student is asked.' }[verb];
}
$('kal').addEventListener('click', e => { if (e.target.dataset.verb != null) kal(e.target.dataset.verb); }); kal('hoga');

// ---------- architecture
function showPart(id) {
  const [name, type, facts] = PARTS[id];
  document.querySelectorAll('#parts button').forEach(b => b.setAttribute('aria-pressed', b.dataset.part === id));
  $('detail').replaceChildren(el('h3', {}, name), el('span', { class: 'note' }, type), el('dl', {}, Object.entries(facts).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])));
  stage.stop(); stage.highlight(id);
}
$('parts').append(...Object.entries(PARTS).map(([id, [name]]) => el('button', { data: { part: id }, 'aria-pressed': 'false', onclick: () => showPart(id) }, name)));
$('components').append(el('tr', {}, el('th', {}, 'Component'), el('th', {}, 'In DeadlineCatcher')), ...COMPONENTS.map(([a, b]) => el('tr', {}, el('td', {}, el('b', {}, a)), el('td', {}, b))));
$('styles').append(el('tr', {}, el('th', {}, 'Architecture'), el('th', {}, 'Decision'), el('th', {}, 'Reason')), ...STYLES.map(([a, b, c, pick]) => el('tr', { class: pick && 'pick' }, el('td', {}, el('b', {}, a)), el('td', {}, b), el('td', {}, c))));
$('play-demo').onclick = () => stage.play([
  { to: 'message', text: 'A class message arrives: "quiz Friday 21 January ko hoga".', hold: 1700 }, { from: 'message', to: 'orchestrator', text: 'The orchestrator sees a class message and calls the deadline crew.', hold: 1700 },
  { from: 'orchestrator', to: 'reader', text: 'The Reader quotes the date words: Friday 21 January. Verb: hoga, so it is in the future.', hold: 2300 }, { from: 'reader', to: 'calendar', text: 'The Calendar Resolver gets the report. It may not count days itself.', hold: 1900 },
  { from: 'calendar', to: 'tool', text: 'It calls resolve_date with "friday 21-1".', hold: 1500 }, { from: 'tool', to: 'calendar', text: 'The tool answers: ambiguous. 21 January 2027 is a Thursday.', color: 0xf0c36d, hold: 2300 },
  { from: 'calendar', to: 'verifier', text: 'The Verifier compares the message with both reports. In a real run it wanted to save the date anyway.', hold: 2600 }, { from: 'verifier', to: 'reader', text: 'It can send the work back once, with feedback.', color: 0xf0c36d, hold: 1900 },
  { from: 'verifier', to: 'gate', text: 'The evidence gate looks for a date the tool marked ok. There is none.', gate: 'shut', hold: 2300 }, { from: 'gate', to: 'ask', text: 'So nothing is saved, and the student is asked which day is right.', color: 0xf0c36d, hold: 2600 },
]);
const askSteps = [{ from: 'message', to: 'orchestrator', text: 'A question arrives, typed or spoken.', hold: 1500 }, { from: 'orchestrator', to: 'explainer', text: 'The orchestrator sends it to the Explainer agent.', hold: 1500 }, { from: 'explainer', to: 'notes', text: 'The Explainer searches the project notes with its tool.', hold: 1600 }, { from: 'notes', to: 'explainer', text: 'The matching notes come back. It may use nothing else.', hold: 1700 }, { from: 'explainer', to: 'answer', text: 'The answer is shown and read aloud.', hold: 1700 }];
$('play-ask').onclick = () => stage.play(askSteps);

// ---------- live agents
$('sent').value = EXAMPLES[0][2];
const fill = (text, sent) => { $('msg').value = text; $('sent').value = sent; $('run-note').textContent = ''; };
$('examples').append(...EXAMPLES.map(([name, text, sent]) => el('button', { onclick: () => fill(text, sent) }, name)));
$('msg').oninput = e => { if (e.isTrusted && !e.target.value.trim()) $('sent').value = today(); };
microphone($('mic'), text => { $('msg').value = text; $('sent').value = today(); $('run-note').textContent = 'Check the words and the sent date, then press Run the agents.'; }, t => ($('run-note').textContent = t));

const join = (...a) => a.filter(Boolean).join(' ');
const callText = c => `${c.kind} = ${c.value}. The tool says ${c.status}${c.dates.length ? ': ' + c.dates.join(' or ') : ''}.`;
function describe(r) {
  // One entry per hand-over, in the order it happened.
  const out = [], rounds = Math.max(1, Math.floor(r.steps.length / 3));
  for (let i = 0; i < rounds; i++) {
    const [a, b, c] = r.steps.slice(i * 3, i * 3 + 3), last = i === rounds - 1;
    out.push({ who: 'Reader', to: 'Calendar Resolver', at: 'reader', from: i ? 'verifier' : 'orchestrator', text: a.text || (a.coursework ? join(`Coursework: ${a.task || 'yes'}.`, a.date_words ? `Date words: ${a.date_words}.` : 'No date words.', a.verb && `Verb: ${a.verb}.`, a.tense && `Tense: ${a.tense}.`, a.doubt && `Doubt: ${a.doubt}`) : join('No coursework deadline.', a.doubt || a.why)) });
    out.push({ who: 'Calendar Resolver', to: 'Verifier', at: 'calendar', from: 'reader', calls: last ? r.calls : [], text: join(...(last ? r.calls.map(callText) : []), b.text || `Draft: ${b.action || 'none'}${b.date ? ' ' + b.date : ''}.`) });
    out.push({ who: 'Verifier', to: c.verdict === 'revise' && !last ? 'Reader, sent back' : 'Evidence gate', at: 'verifier', from: 'calendar', stop: c.verdict === 'revise' && !last, text: c.text || join(`Decision: ${c.action}${c.date ? ' ' + c.date : ''}.`, c.feedback && `Feedback: ${c.feedback}`) });
  }
  out.push({ who: 'Evidence gate', to: 'Student', at: 'gate', from: 'verifier', stop: r.gated, text: r.gated ? `Stopped the save, because ${r.gate_reason}.` : r.out.action === 'save' ? 'Passed. The calendar tool returned exactly this date.' : 'Not needed, because no date was going to be saved.' });
  return out;
}
const LABEL = { save: 'Saved', ask: 'Which day is it?', ignore: 'Nothing to save' };
const taskName = r => (r.out.task || r.steps.at(-3)?.task || 'Coursework').trim();
function dayForm(r, box, said) {
  const input = el('input', { type: 'date', value: r.sent, 'aria-label': 'Pick the right day' });
  const keep = d => { store.addTask(taskName(r), d, +$('need').value || 3, r.text); box.replaceChildren(el('p', {}, `${said} Saved for ${nice(d)}.`)); };
  const options = [...new Set(r.calls.filter(c => c.status === 'ambiguous').flatMap(c => c.dates.map(d => d.slice(0, 10))))].sort();
  box.append(...options.map(d => el('button', { onclick: () => keep(d) }, nice(d))), input, el('button', { onclick: () => input.value && keep(input.value) }, 'Save this day'));
}
function resultView(r) {
  const act = r.out.action, extra = el('div', { class: 'row' }), list = el('ol', { class: 'talk' }), items = describe(r).map(d => ({ ...d, node: el('li', { class: d.stop && 'stop', hidden: true }, el('div', {}, el('b', {}, d.who), el('span', { class: 'to' }, 'to ' + d.to)), el('span', {}, d.text)) }));
  list.append(...items.map(i => i.node));
  if (act === 'ask') dayForm(r, extra, 'Thank you.');
  if (act === 'ignore') extra.append(el('button', { onclick: () => { extra.replaceChildren(); dayForm(r, extra, 'Done.'); } }, 'Save it anyway'));
  const one = el('button', {}, 'What would one agent say?'), oneOut = el('div');
  one.onclick = async () => { one.disabled = true; oneOut.replaceChildren(el('p', { class: 'note busy' }, 'Asking one agent and the full system')); const c = await request({ type: 'compare', text: r.text, sent: r.sent, systems: ['single', 'proposed'] }); oneOut.replaceChildren(compareView(c)); one.disabled = false; };
  const gold = r.gold && ({ ask: 'ask the student', none: 'save nothing' }[r.gold] || `save ${nice(r.gold)}`);
  const verdict = el('div', { class: `verdict ${act}`, hidden: true }, el('h2', {}, act === 'save' ? `Saved for ${nice(r.out.date)}` : LABEL[act]), el('p', {}, r.out.reply || ''), extra);
  const view = el('article', {}, el('p', { class: 'message-title' }, r.text), verdict, list,
    el('p', { class: 'note' }, r.mode === 'agents' ? `${model}, ${r.llm_calls} model calls, ${r.tokens.toLocaleString('en')} tokens, ${r.seconds.toFixed(1)} seconds.${r.cached ? ' This is the saved answer from an earlier run of the same message.' : ''}` : `Backup mode: plain rules, not a language model. ${r.reason}`, gold && ` Expected answer in our test set: ${gold}.`),
    r.mode === 'agents' && el('div', {}, el('div', { class: 'row' }, one, r.cached && el('button', { onclick: () => { fill(r.text, r.sent); runAgents(true); } }, 'Run again with Gemini')), oneOut));
  const steps = [{ from: 'message', to: 'orchestrator', text: 'The orchestrator calls the deadline crew.', hold: 500 }];
  for (const i of items) {
    steps.push({ from: i.from, to: i.at, text: `${i.who}: ${i.text}`, show: () => (i.node.hidden = false), gate: i.at === 'gate' ? (act === 'save' ? 'open' : r.gated ? 'shut' : undefined) : undefined, color: i.from === 'verifier' && i.at === 'reader' ? 0xf0c36d : undefined, hold: 1300 });
    if (i.calls?.length) steps.push({ from: 'calendar', to: 'tool', text: callText(i.calls[0]), hold: 1000 }, { from: 'tool', to: 'calendar', text: callText(i.calls[0]), hold: 300 });
  }
  steps.push({ from: 'gate', to: act, text: act === 'save' ? `Saved for ${nice(r.out.date)}.` : LABEL[act], show: () => (verdict.hidden = false), hold: 600 });
  return { view, steps, say: join(act === 'save' ? `Saved for ${nice(r.out.date)}.` : '', r.gated ? 'The evidence gate stopped a date that was not confirmed.' : '', act === 'save' ? '' : r.out.reply) };
}
$('run').onclick = () => runAgents(false);
async function runAgents(fresh) {
  const texts = $('msg').value.split('\n').map(t => t.trim()).filter(Boolean).slice(0, 5), sent = $('sent').value, note = $('run-note');
  if (!texts.length || !sent) return void (note.textContent = 'Type a message and choose the day it was sent.');
  $('run').disabled = true; hush(); $('results').replaceChildren(); let stopped = false;
  for (const [i, text] of texts.entries()) {
    note.className = 'note busy'; note.textContent = texts.length > 1 ? `The agents are reading message ${i + 1} of ${texts.length}` : 'The agents are working on it'; stage.say('The agents are working on it.');
    const slow = setTimeout(() => (note.textContent = 'Gemini is slow at the moment. If it takes too long, the page switches to backup rules.'), 9000);
    const r = await request({ type: 'message', text, sent, fresh }); clearTimeout(slow);
    note.className = 'note';
    if (r.error) { note.textContent = r.error; stage.say(r.error); stopped = true; break; }
    const { view, steps, say } = resultView(r); $('results').append(view);
    note.replaceChildren('Showing the steps the agents took. ', el('button', { onclick: () => { stage.stop(); } }, 'Skip'));
    await stage.play(steps);
    if (r.out.action === 'save') store.addTask(taskName(r), r.out.date, +$('need').value || 3, r.text);
    if (texts.length === 1) { speak(say); view.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }
  if (!stopped) note.textContent = '';
  $('run').disabled = false;
}

// ---------- deadlines and plan
const gapTo = d => Math.round((new Date(d + 'T00:00') - new Date(today() + 'T00:00')) / 864e5);
function drawTasks() {
  const all = store.tasks(), open = all.filter(t => store.left(t)), q = $('find').value.toLowerCase();
  $('stats').replaceChildren(...[[open.length, 'to do'], [open.filter(t => t.due && gapTo(t.due) <= 2).length, 'due within 2 days'], [all.length - open.length, 'done']].map(([n, t]) => el('div', {}, el('b', {}, String(n)), t)));
  const rows = all.filter(t => t.name.toLowerCase().includes(q)).map(t => {
    const g = t.due && gapTo(t.due), done = !store.left(t);
    return el('div', { class: `task ${done ? 'done' : g <= 2 ? 'urgent' : ''}` }, el('div', {}, el('b', {}, t.name), el('small', {}, `${nice(t.due)}, ${g < 0 ? 'overdue' : g === 0 ? 'today' : g === 1 ? 'tomorrow' : `in ${g} days`}. ${t.spent} of ${t.hours} hours done.`)),
      el('div', { class: 'acts' }, el('button', { onclick: () => store.toggleDone(t) }, done ? 'Undo' : 'Done'), el('input', { type: 'date', value: t.due, 'aria-label': `Due date of ${t.name}`, onchange: e => e.target.value && store.edit(t.id, { due: e.target.value }) }), el('button', { onclick: () => store.remove(t.id) }, 'Remove')));
  });
  $('list').replaceChildren(...(rows.length ? rows : [el('p', { class: 'note' }, all.length ? 'No deadline matches your search.' : 'No deadlines yet. Run the agents on a message to add one.')]));
  drawPlan();
}
function drawPlan() {
  $('hours').value = store.freeHours();
  const { days, late } = store.plan(), keys = Object.keys(days).sort(), name = k => k === today() ? 'Today' : nice(k);
  $('plan-chart').replaceChildren(...(keys.length ? [figure('Planned hours', `Up to ${store.freeHours()} hours a day`, columns(keys.slice(0, 14).map(k => ({ name: k === today() ? 'Today' : new Date(k + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }), tip: name(k), parts: days[k] })), store.freeHours()))] : []));
  const node = [...late.map(t => el('p', { class: 'warn' }, t)), ...store.doneToday().map(x => el('div', { class: 'task done' }, el('b', {}, `${x.name}: ${x.h} h`), el('button', { onclick: () => store.undo(x.key) }, 'Undo')))];
  for (const k of keys.slice(0, 30)) node.push(el('h2', {}, name(k)), ...days[k].map(x => el('div', { class: 'task' }, el('span', {}, el('b', {}, x.name), `: ${x.h} h`), el('button', { onclick: () => store.studied(x.id, x.h) }, 'Done'))));
  $('days').replaceChildren(...(node.length ? node : [el('p', {}, 'Nothing to plan yet. Save a deadline first.'), el('button', { class: 'solid', 'data-go': 'agents' }, 'Go to the agents')]));
}
store.onChange(drawTasks); $('find').oninput = drawTasks; $('hours').onchange = e => store.setHours(+e.target.value);
$('read-plan').onclick = () => { const p = store.plan().days[today()]; speak(p ? 'Today, study ' + p.map(x => `${x.name} for ${x.h} ${x.h === 1 ? 'hour' : 'hours'}`).join(', and ') + '.' : 'There is nothing planned for today.', true); };
$('ics').onclick = () => {
  if (!store.tasks().some(t => t.due && store.left(t))) return void ($('run-note').textContent = 'Save a deadline first.');
  const a = el('a', { href: URL.createObjectURL(new Blob([store.calendarFile()], { type: 'text/calendar' })), download: 'deadlines.ics' }); document.body.append(a); a.click(); a.remove();
};

// ---------- performance
const SYS = [['keyword', 'Keyword rules'], ['rule_agent', 'Rule-based agent'], ['single', 'One agent'], ['single_tool', 'One agent and tool'], ['two_agent', 'Two agents'], ['proposed', 'Three agents and gate']], SYSNAME = Object.fromEntries(SYS);
const COL = { good: '#2f9e6e', meh: '#eab04a', bad: '#c9372c', base: '#9db0a7', ours: '#1b6249' }, isDate = x => /^20/.test(x);
const verdictOf = (label, gold) => label === gold ? 'good' : isDate(label) ? 'bad' : 'meh';
const VERDICT = { good: 'Correct', meh: 'Other mistake', bad: 'Wrong date saved' }, KIND = { clear: 'Clear deadline', unclear: 'Should ask', not_deadline: 'No deadline' };
let filter = '';
function compareView(c) {
  if (c.error) return el('p', { class: 'warn' }, c.error);
  const g = c.gold && ({ ask: 'Ask', none: 'Save nothing' }[c.gold] || `Save ${c.gold}`), say = l => ({ ask: 'Ask', none: 'Save nothing', error: 'Unusable answer' }[l] || `Save ${l}`);
  return el('div', { class: 'scroll' }, c.gold && el('p', {}, el('b', {}, 'Correct answer: '), g), el('table', {}, el('tr', {}, ...['System', 'Decision', c.gold && 'Result', 'Seconds', 'Model calls', 'Tokens'].filter(Boolean).map(h => el('th', {}, h))),
    ...c.rows.map(r => { const v = c.gold && verdictOf(r.label, c.gold); return el('tr', { class: r.system === 'proposed' && 'pick' }, el('td', {}, SYSNAME[r.system]), el('td', {}, say(r.label), r.gated && el('small', { class: 'note' }, ' (stopped by the gate)')), v && el('td', {}, el('span', { class: 'cell ' + { good: 'good', meh: 'meh', bad: 'badd' }[v] }, VERDICT[v])), el('td', {}, r.seconds.toFixed(1)), el('td', {}, String(r.llm_calls)), el('td', {}, (r.tokens_in + r.tokens_out).toLocaleString('en'))); })));
}
function drawPerformance() {
  const byId = Object.fromEntries(F.dataset.map(d => [d.id, d])), ids = [...new Set(F.llm.map(r => r.id))].sort((a, b) => a - b), shown = ids.filter(i => !filter || byId[i].category === filter);
  const items = F.dataset.filter(d => d.judge === '1');
  $('cmp-pick').replaceChildren(...items.map(d => el('option', { value: d.id }, `${KIND[d.category]}: ${d.message.slice(0, 70)}`)));
  if (!ids.length) { $('perf-intro').textContent = 'The language-model experiment has not been run yet, so there are no charts. You can run single messages below.'; return; }
  const all = [...F.rules, ...F.llm].filter(r => shown.includes(r.id)), of = s => all.filter(r => r.system === s), n = shown.length;
  $('perf-intro').textContent = `Measured results, not estimates. Every system answered the same ${ids.length} test messages. The four agent systems used ${F.llm[0].model} with the same instructions, on ${new Date(F.llm[0].when).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`;
  $('perf-filter').replaceChildren(...[['', 'All messages'], ...Object.entries(KIND)].map(([k, t]) => el('button', { 'aria-pressed': String(filter === k), onclick: () => { filter = k; drawPerformance(); } }, t)));
  const outcome = SYS.map(([s, name]) => { const c = { good: 0, bad: 0, meh: 0 }; of(s).forEach(r => c[verdictOf(r.label, byId[r.id].gold)]++); return { name, strong: s === 'proposed', label: `${c.good}/${n}`, parts: ['good', 'meh', 'bad'].map(k => ({ value: c[k], color: COL[k], name: VERDICT[k], text: `${c[k]} of ${n}` })) }; });
  const mean = (s, f) => { const r = of(s); return r.reduce((t, x) => t + f(x), 0) / r.length; }, llm = SYS.slice(2);
  const median = (s, f) => { const v = of(s).map(f).sort((a, b) => a - b), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  const simple = (f, fmt, avg = mean) => { const v = llm.map(([s, name]) => [s, name, avg(s, f)]); return { rows: v.map(([s, name, x]) => ({ name, strong: s === 'proposed', label: fmt(x), parts: [{ value: x, color: s === 'proposed' ? COL.ours : COL.base, text: fmt(x) }] })), max: Math.max(...v.map(x => x[2])) * 1.05 }; };
  const time = simple(r => +r.seconds, x => x.toFixed(1) + ' s', median), tok = simple(r => +r.tokens_in + +r.tokens_out, x => Math.round(x).toLocaleString('en')), judged = F.llm.every(r => r.score), sc = judged && simple(r => +r.score, x => x.toFixed(1));
  $('charts').replaceChildren(
    figure('Decisions by system', `Correct answers out of ${n}. A wrong date saved is the harmful mistake.`, bars(outcome, { max: n }), legend([[COL.good, VERDICT.good], [COL.meh, 'Other mistake, such as a needless question'], [COL.bad, VERDICT.bad]])),
    figure('Time per message', 'Median seconds. Gemini was busy during the test and a few replies were very slow, so the median is fairer than the average.', bars(time.rows, { max: time.max })), figure('Tokens per message', 'Average tokens in and out. Fewer is cheaper.', bars(tok.rows, { max: tok.max })),
    ...(sc ? [figure('Judge score', 'Average grade from 1 to 5, given by a separate Gemini call that does not see which system answered.', bars(sc.rows, { max: 5 }))] : []));
  const cell = (s, id) => { const r = all.find(x => x.system === s && x.id === id); if (!r) return ''; const v = verdictOf(r.label, byId[id].gold); return el('span', { class: 'cell ' + { good: 'good', meh: 'meh', bad: 'badd' }[v], 'data-tip': `${SYSNAME[s]}: ${VERDICT[v]}` }, isDate(r.label) ? r.label.slice(5) : r.label === 'none' ? 'ignore' : r.label); };
  $('perf-more').replaceChildren(el('details', { open: true }, el('summary', {}, el('b', {}, 'Every answer, message by message')), el('div', { class: 'scroll' }, el('table', { class: 'grid' }, el('tr', {}, el('th', {}, 'Message'), el('th', {}, 'Correct'), ...SYS.map(([, t]) => el('th', {}, t))), ...shown.map(id => el('tr', {}, el('td', {}, byId[id].message), el('td', {}, isDate(byId[id].gold) ? byId[id].gold.slice(5) : byId[id].gold === 'none' ? 'ignore' : byId[id].gold), ...SYS.map(([s]) => el('td', {}, cell(s, id)))))))),
    el('p', { class: 'note' }, `Limits: ${ids.length} messages is a small sample, so small differences can be chance. The messages were drafted with an AI assistant, not collected from students. "kal OOP viva" was seen failing before the verb rule was added, so it is not an unseen test for the gate. The rule-based agent was written by the same assistant that helped draft the messages.`));
}
$('cmp-run').onclick = async () => {
  const d = F.dataset.find(x => x.id === $('cmp-pick').value), note = $('cmp-note'); $('cmp-run').disabled = true; note.className = 'note busy'; note.textContent = 'Four systems are answering, one after another'; $('cmp-out').replaceChildren();
  const c = await request({ type: 'compare', text: d.message, sent: d.sent, systems: ['single', 'single_tool', 'two_agent', 'proposed'] });
  note.className = 'note'; note.textContent = ''; $('cmp-out').replaceChildren(compareView(c)); $('cmp-run').disabled = false;
};

// ---------- class simulation
let seed = 1, simRun = 0;
const simP = () => ({ n: +$('s-n').value, use: $('s-use').value / 100, see: $('s-see').value / 100, app: $('s-app').value / 100 });
function simSetup() { simRun++; const p = simP(); $('o-n').textContent = p.n; for (const k of ['use', 'see', 'app']) $(`o-${k}`).textContent = Math.round(p[k] * 100) + '%'; room?.setup(p.n); $('sim-say').textContent = ''; $('sim-charts').replaceChildren(); $('sim-run').disabled = false; }
for (const k of ['n', 'use', 'see', 'app']) $(`s-${k}`).oninput = simSetup;
$('sim-legend').append(...legend(Object.values(STATES)).childNodes);
$('sim-run').onclick = async () => {
  simSetup(); const mine = simRun, p = simP(), rounds = simulate(p, seed++ * 7919), total = [[], []]; $('sim-run').disabled = true;
  const chart = () => figure('Missed deadlines so far', 'All students added together, one simulated class', lines([{ name: 'Without app', color: '#8a5a00', values: total[0] }, { name: 'With app', color: '#257de0', values: total[1] }], { total: DEADLINES, xName: 'Deadline' }));
  for (const [i, r] of rounds.entries()) {
    await room.round(r, `Deadline ${i + 1} of ${DEADLINES}`, 1100); if (mine !== simRun) return;
    missedOf(r).forEach((m, g) => total[g].push((total[g].at(-1) || 0) + m)); $('sim-charts').replaceChildren(chart());
  }
  const [a, b] = manyRuns(p), t = total.map(x => x.at(-1));
  $('sim-charts').replaceChildren(chart(), figure('The same settings in 200 simulated classes', 'Share of deadlines missed. The dot is the average, and nine in ten classes fall on the bar.', ranges([{ name: 'Without app', color: '#8a5a00', ...a }, { name: 'With app', color: '#257de0', ...b }])));
  $('sim-say').textContent = `This class missed ${t[0]} deadlines without the app and ${t[1]} with it. Across 200 simulated classes, the average fell from ${a.mean.toFixed(0)}% to ${b.mean.toFixed(0)}%.`;
  room.say('Finished. The charts below show the result.'); $('sim-run').disabled = false; if (!touring()) speak($('sim-say').textContent);
};

// ---------- ask the project
async function ask(text) {
  text = text.trim(); if (!text) return;
  $('ask-text').value = ''; const a = el('div', { class: 'a' }, el('span', { class: 'busy' }, 'Searching the notes')); $('chat').append(el('div', { class: 'q' }, text), a); a.scrollIntoView({ block: 'end' });
  if (!$('architecture').hidden) stage.play(askSteps);
  const r = await request({ type: 'question', text, tasks: store.tasks().filter(t => store.left(t)).map(t => ({ name: t.name, due: t.due })) });
  if (r.error) a.replaceChildren(r.error);
  else a.replaceChildren(r.answer, el('small', {}, join(r.sources?.length && `From: ${r.sources.join(', ')}.`, r.mode === 'backup' && `Read directly from the notes, without the agent. ${r.reason}`)), el('button', { onclick: () => speak(r.answer, true) }, 'Play'), ' ', el('button', { onclick: hush }, 'Stop'));
  a.scrollIntoView({ block: 'nearest' }); if (r.answer) speak(r.answer);
}
$('chips').append(...QUESTIONS.map(q => el('button', { onclick: () => ask(q) }, q)));
$('ask-open').onclick = () => { $('ask').hidden = false; $('ask-text').focus(); }; $('ask-close').onclick = () => { $('ask').hidden = true; hush(); };
$('ask-form').onsubmit = e => { e.preventDefault(); ask($('ask-text').value); };
let hint; microphone($('ask-mic'), ask, t => { hint?.remove(); if (t) $('chat').append(hint = el('p', { class: 'note' }, t)); });

// ---------- presenter mode
let step = -1, began = 0, clockT; const touring = () => step >= 0, mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function showStep(i) {
  hush(); step = i; const [, page, title, text, action] = TOUR[i], until = TOUR.slice(0, i + 1).reduce((s, x) => s + x[0], 0);
  go(page); $('tour-title').textContent = `${i + 1} of ${TOUR.length}. ${title}`; $('tour-text').textContent = text; $('tour-time').dataset.until = until; $('tour-back').disabled = !i; $('tour-next').textContent = i === TOUR.length - 1 ? 'Finish' : 'Next'; tick();
  if (page === 'agents') fill(EXAMPLES[0][1], EXAMPLES[0][2]);
  if (page === 'start') requestAnimationFrame(() => title === 'Research gap' && document.querySelector('.two').scrollIntoView({ block: 'center' }));
  if (page === 'architecture' && !action) showPart('reader');
  if (action) $(action).click();
}
const tick = () => { $('tour-time').textContent = `${mmss((Date.now() - began) / 1000)} (finish this by ${$('tour-time').dataset.until}:00)`; };
function endTour() { step = -1; clearInterval(clockT); hush(); $('tour').hidden = true; document.body.classList.remove('touring'); }
$('present').onclick = () => { began = Date.now(); $('tour').hidden = false; document.body.classList.add('touring'); new ResizeObserver(() => document.body.style.setProperty('--tour', $('tour').offsetHeight + 'px')).observe($('tour')); clearInterval(clockT); clockT = setInterval(tick, 1000); showStep(0); };
$('tour-next').onclick = () => step < TOUR.length - 1 ? showStep(step + 1) : endTour(); $('tour-back').onclick = () => showStep(Math.max(0, step - 1)); $('tour-end').onclick = endTour; $('tour-read').onclick = () => speak(TOUR[step][3], true);

// ---------- go
drawTasks(); go('start'); connect();
function drawFound() {
  // The two numbers that answer the research question, straight from the log.
  const byId = Object.fromEntries(F.dataset.map(d => [d.id, d])), n = new Set(F.llm.map(r => r.id)).size; if (!n) return;
  const sum = s => { const r = F.llm.filter(x => x.system === s); return { right: r.filter(x => x.label === byId[x.id].gold).length, wrong: r.filter(x => verdictOf(x.label, byId[x.id].gold) === 'bad').length, tokens: r.reduce((t, x) => t + +x.tokens_in + +x.tokens_out, 0) / r.length }; };
  const one = sum('single'), all = sum('proposed');
  $('found').replaceChildren(el('h2', {}, `What we measured on ${n} test messages`), el('div', { class: 'found' }, el('div', {}, el('b', {}, `${one.wrong} vs ${all.wrong}`), 'wrong dates saved, one agent against three agents with the gate'), el('div', {}, el('b', {}, `${one.right} vs ${all.right}`), `correct decisions out of ${n}`), el('div', {}, el('b', {}, `${(all.tokens / one.tokens).toFixed(1)} times`), 'the tokens, which is the cost of using three agents'), el('button', { 'data-go': 'performance' }, 'See the charts')));
}
facts.then(f => {
  F = f; drawPerformance(); drawFound();
  const clear = new Set(F.dataset.filter(d => d.category === 'clear').map(d => d.id)), r = F.llm.filter(x => x.system === 'proposed' && clear.has(x.id));
  if (r.length) { const good = r.filter(x => x.label === F.dataset.find(d => d.id === x.id).gold).length; $('app-source').textContent = `In our test, the agents saved the right date for ${good} of ${r.length} clear messages.`; }
  else $('app-source').textContent = '90% is an assumption.';
});
