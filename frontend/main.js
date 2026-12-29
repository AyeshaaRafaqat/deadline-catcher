import { $, el, nice, short, iso, plus, day, today, facts, request, connect, model } from './lib.js';
import { speak, hush, setVoice, voiceOn, microphone } from './voice.js';
import * as store from './store.js';
import { createStage } from './stage.js';
import { createClassroom, simulate, missedOf, manyRuns, STATES, DEADLINES } from './classroom.js';
import { figure, legend, bars, lines, ranges, columns } from './charts.js';
import { PARTS, partOf, EXAMPLES, QUESTIONS, ICONS } from './content.js';

const PAGES = { inbox: 'Inbox', deadlines: 'Deadlines', plan: 'Study plan', insights: 'Insights', agents: 'Agents', tests: 'Experiments', lab: 'Class lab' };
const COL = { good: '#2f9e6e', meh: '#eab04a', grey: '#9db0a7', bad: '#c9372c', ours: '#1b6249' };
const stage = createStage(id => { if (!$('agents').hidden) showPart(partOf(id)); });
let room;
const icon = (name, text) => { const s = el('span', { class: 'ico' }); s.innerHTML = ICONS[name]; return [s, el('span', {}, text)]; };   // fixed drawings from content.js

// ---------- pages
$('nav').append(...Object.entries(PAGES).map(([id, name]) => el('button', { 'data-go': id }, icon(id, name))));
function go(page) {
  for (const p in PAGES) $(p).hidden = p !== page;
  document.querySelectorAll('#nav [data-go]').forEach(b => b.dataset.go === page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const slot = $(page).querySelector('[data-stage]'); if (slot) stage.mount(slot);
  if (page === 'lab' && !room) { room = createClassroom($('class-stage')); simSetup(); }
  scrollTo(0, 0); document.body.scrollTop = 0;
}
document.addEventListener('click', e => { const p = e.target.closest('[data-go]')?.dataset.go; if (p) go(p); });
const drawVoice = () => { $('voice').replaceChildren(...icon(voiceOn() ? 'sound' : 'mute', voiceOn() ? 'Voice on' : 'Voice off')); $('voice').setAttribute('aria-pressed', voiceOn()); };
$('voice').onclick = () => { setVoice(!voiceOn()); drawVoice(); }; drawVoice();

// ---------- inbox
$('sent').value = today();
const fill = (text, sent) => { $('msg').value = text; $('sent').value = sent || today(); $('run-note').textContent = ''; };
$('examples').append(...EXAMPLES.map(([name, text, sent]) => el('button', { onclick: () => fill(text, sent) }, name)));
$('msg').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !$('run').disabled) runAgents(false); };
microphone($('mic'), text => { const old = $('msg').value.trim(); $('msg').value = old ? `${old}\n${text}` : text; $('run-note').textContent = 'Check the words, then press Find deadlines.'; }, t => ($('run-note').textContent = t));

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
  out.push({ who: 'Evidence gate', to: 'you', at: 'gate', from: 'verifier', stop: r.gated, text: r.gated ? `Stopped the save, because ${r.gate_reason}.` : r.out.action === 'save' ? 'Passed. The calendar tool returned exactly this date.' : 'Not needed, because no date was going to be saved.' });
  return out;
}
const LABEL = { save: 'Saved', ask: 'Which day is it?', ignore: 'Nothing to save' };
const taskName = r => (r.out.task || r.steps.at(-3)?.task || 'Coursework').trim();
const hoursNeeded = () => Math.min(60, Math.max(.5, +$('need').value || 3));
/** Puts the result in the list. An uncertain one is kept without a date, so that it is not forgotten. */
function keepResult(r) {
  const act = r.out.action; if (act === 'ignore') return {};
  return store.addTask(taskName(r), act === 'save' ? r.out.date : '', hoursNeeded(), r.text);
}
function dayForm(r, box, task) {
  const input = el('input', { type: 'date', value: task?.due || r.sent, 'aria-label': 'Pick the right day' });
  const keep = d => { if (task && store.tasks().includes(task)) store.edit(task.id, { due: d }); else store.addTask(taskName(r), d, hoursNeeded(), r.text); box.replaceChildren(el('p', {}, `Saved for ${nice(d)}.`)); };
  const options = [...new Set(r.calls.filter(c => c.status === 'ambiguous' || c.status === 'ok').flatMap(c => c.dates.map(d => d.slice(0, 10))))].sort().slice(0, 4);
  box.append(...options.map(d => el('button', { onclick: () => keep(d) }, short(d))), input, el('button', { class: 'solid', onclick: () => input.value && keep(input.value) }, 'Save this day'));
}
const runFacts = r => r.mode === 'agents' ? `${model}, ${r.llm_calls} model calls, ${r.tokens.toLocaleString('en')} tokens, ${r.seconds.toFixed(1)} s${r.cached ? ', saved answer' : ''}` : `Backup rules, no model calls. ${r.reason}`;
/** The steps of one run for the 3D view. `show` reveals the matching line of text. */
function stageSteps(r, items) {
  const act = r.out.action, steps = [{ from: 'message', to: 'orchestrator', text: r.text, hold: 500 }];
  for (const i of items) {
    steps.push({ from: i.from, to: i.at, text: `${i.who}: ${i.text}`, show: () => i.node && (i.node.hidden = false), gate: i.at === 'gate' ? (act === 'save' ? 'open' : r.gated ? 'shut' : undefined) : undefined, color: i.from === 'verifier' && i.at === 'reader' ? 0xf0c36d : undefined, hold: 1100 });
    if (i.calls?.length) steps.push({ from: 'calendar', to: 'tool', text: callText(i.calls[0]), hold: 900 }, { from: 'tool', to: 'calendar', text: callText(i.calls[0]), hold: 300 });
  }
  return steps;
}
const ending = r => r.out.action === 'save' ? `Saved for ${nice(r.out.date)}.` : LABEL[r.out.action];
function resultView(r) {
  const act = r.out.action, extra = el('div', { class: 'row' }), title = el('h2', {}, act === 'save' ? `Saved for ${nice(r.out.date)}` : LABEL[act]);
  const items = describe(r).map(d => ({ ...d, node: el('li', { class: d.stop && 'stop', hidden: true }, el('div', {}, el('b', {}, d.who), el('span', { class: 'to' }, 'to ' + d.to)), el('span', {}, d.text)) }));
  const verdict = el('div', { class: `verdict ${act}`, hidden: true }, title, el('p', {}, r.out.reply || ''), extra);
  const view = el('article', {}, el('p', { class: 'message-title' }, r.text), verdict, el('details', { open: true }, el('summary', {}, 'How the agents decided'), el('ol', { class: 'talk' }, items.map(i => i.node)),
    el('div', { class: 'row' }, el('span', { class: 'note' }, runFacts(r)), r.cached && el('button', { onclick: () => { fill(r.text, r.sent); runAgents(true); } }, 'Run again'))));
  const finish = () => {
    const { task, was } = keepResult(r); verdict.hidden = false;
    if (was) title.textContent = `Moved from ${short(was)} to ${nice(r.out.date)}`;
    if (act === 'ask') { dayForm(r, extra, task); verdict.append(el('p', { class: 'small' }, 'It is in your deadlines without a date until you choose one.')); }
    if (act === 'ignore') extra.append(el('button', { onclick: () => { extra.replaceChildren(); dayForm(r, extra); } }, 'Add it anyway'));
  };
  const steps = [...stageSteps(r, items), { from: 'gate', to: act, text: ending(r), show: finish, hold: 500 }];
  return { view, steps, say: join(act === 'save' ? `${taskName(r)} saved for ${nice(r.out.date)}.` : '', act === 'save' ? '' : r.out.reply) };
}
$('run').onclick = () => runAgents(false);
async function runAgents(fresh) {
  const texts = $('msg').value.split('\n').map(t => t.trim()).filter(Boolean).slice(0, 5), sent = $('sent').value, note = $('run-note'), said = [];
  if (!texts.length || !sent) return void (note.textContent = 'Type a message and choose the day it was sent.');
  $('run').disabled = true; hush(); $('results').replaceChildren(); let problem = '';
  for (const [i, text] of texts.entries()) {
    note.className = 'note busy'; note.textContent = texts.length > 1 ? `Reading message ${i + 1} of ${texts.length}` : 'Reading the message'; stage.say('The agents are working.');
    const slow = setTimeout(() => (note.textContent = 'Gemini is slow at the moment. Backup rules take over if it does not answer.'), 9000);
    const r = await request({ type: 'message', text, sent, fresh }); clearTimeout(slow); note.className = 'note';
    if (r.error) { problem = r.error; stage.say(r.error); break; }
    const { view, steps, say } = resultView(r); $('results').append(view); said.push(say);
    if (!r.cached) store.addRun({ text: r.text, sent: r.sent, out: r.out, steps: r.steps, calls: r.calls, rounds: r.rounds, gated: r.gated, gate_reason: r.gate_reason, mode: r.mode, reason: r.reason, seconds: r.seconds, tokens: r.tokens, llm_calls: r.llm_calls });
    note.replaceChildren(el('button', { onclick: stage.stop }, 'Skip animation'));
    await stage.play(steps);
    if (texts.length > 1) view.querySelector('details').open = false; else view.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  note.textContent = problem; if (!problem) $('msg').value = '';
  $('run').disabled = false; if (said.length) speak(said.join(' '));
}

// ---------- deadlines
const gapTo = d => Math.round((day(d) - day(today())) / 864e5);
const when = t => { if (!t.due) return 'Choose a date'; const g = gapTo(t.due); return `${nice(t.due)}, ${g < 0 ? 'overdue' : g === 0 ? 'today' : g === 1 ? 'tomorrow' : `in ${g} days`}`; };
const soon = t => store.left(t) > 0 && !!t.due && gapTo(t.due) <= 2;
const tile = ([n, t]) => el('div', {}, el('b', {}, String(n)), t);
const taskRow = (t, acts) => el('div', { class: `task ${!store.left(t) ? 'done' : soon(t) ? 'urgent' : t.due ? '' : 'undated'}` }, el('div', {}, el('b', {}, t.name), el('small', {}, `${when(t)}. ${t.spent} of ${t.hours} hours done.`), el('span', { class: 'meter' }, el('i', { style: `width:${Math.min(100, t.spent / t.hours * 100)}%` }))), acts);
let view = 'list', month = new Date();
function drawTasks() {
  const all = store.tasks(), open = all.filter(store.left), q = $('find').value.toLowerCase(), shown = all.filter(t => t.name.toLowerCase().includes(q));
  $('stats').replaceChildren(...[[open.length, 'to do'], [open.filter(soon).length, 'due soon'], [open.filter(t => !t.due).length, 'need a date'], [all.length - open.length, 'done']].map(tile));
  $('list').replaceChildren(...(view === 'month' ? [monthView(shown)] : shown.length ? shown.map(t => taskRow(t, el('div', { class: 'acts' }, el('button', { onclick: () => store.toggleDone(t) }, store.left(t) ? 'Done' : 'Undo'),
    el('input', { type: 'date', value: t.due, 'aria-label': `Due date of ${t.name}`, onchange: e => e.target.value && store.edit(t.id, { due: e.target.value }) }),
    el('input', { type: 'number', class: 'hrs', min: .5, max: 60, step: .5, value: t.hours, title: 'Study hours', 'aria-label': `Study hours for ${t.name}`, onchange: e => +e.target.value > 0 && store.edit(t.id, { hours: +e.target.value }) }), el('button', { onclick: () => store.remove(t.id) }, 'Remove')))) : [empty(all.length ? 'Nothing matches your search.' : 'No deadlines yet.', !all.length)]));
  $('next').replaceChildren(...(open.length ? open.slice(0, 3).map(t => taskRow(t)) : [empty('Nothing due. Paste a class message above.')]));
  $('sample').textContent = store.hasSample() ? 'Remove sample data' : 'Load sample data';
  drawPlan(); drawInsights(); drawRuns();
}
const empty = (text, offer) => el('div', { class: 'empty' }, el('p', {}, text), offer && el('div', { class: 'row' }, el('button', { class: 'solid', 'data-go': 'inbox' }, 'Add a message'), el('button', { onclick: store.addSample }, 'Load sample data')));
function monthView(list) {
  const y = month.getFullYear(), m = month.getMonth(), start = plus(new Date(y, m, 1), -((new Date(y, m, 1).getDay() + 6) % 7)), move = n => { month = new Date(y, m + n, 1); drawTasks(); };
  const cells = [...Array(42)].map((_, i) => plus(start, i)).slice(0, (new Date(y, m + 1, 0) - start) / 864e5 >= 34.5 ? 42 : 35);
  return el('div', { class: 'month' }, el('div', { class: 'row' }, el('button', { onclick: () => move(-1), 'aria-label': 'Previous month' }, '‹'), el('h2', {}, month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })), el('button', { onclick: () => move(1), 'aria-label': 'Next month' }, '›')),
    el('div', { class: 'grid7' }, ...['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => el('span', { class: 'dow' }, d)), ...cells.map(d => { const k = iso(d); return el('button', { class: `cellday ${d.getMonth() === m ? '' : 'out'} ${k === today() ? 'now' : ''}`, 'aria-label': `Add a deadline on ${nice(k)}`, onclick: () => openAdd(k) }, el('span', {}, String(d.getDate())), ...list.filter(t => t.due === k).map(t => el('em', { class: !store.left(t) ? 'done' : soon(t) ? 'urgent' : '' }, t.name))); })));
}
document.querySelectorAll('[data-view]').forEach(b => (b.onclick = () => { view = b.dataset.view; document.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-pressed', x === b)); drawTasks(); }));
function openAdd(due = '') { $('add').hidden = false; $('add-due').value = due; $('add-name').focus(); }
$('add-open').onclick = () => openAdd(today()); $('add-close').onclick = () => ($('add').hidden = true);
$('add').onsubmit = e => { e.preventDefault(); const name = $('add-name').value.trim(); if (!name) return; store.addTask(name, $('add-due').value, +$('add-hours').value || 3); $('add').reset(); $('add').hidden = true; };
$('ics').onclick = () => {
  if (!store.tasks().some(t => t.due && store.left(t))) return void ($('list-note').textContent = 'Add a deadline with a date first.');
  $('list-note').textContent = ''; save('deadlines.ics', 'text/calendar', store.calendarFile());
};

// ---------- study plan
function drawPlan() {
  $('hours').value = store.freeHours();
  const { days, late } = store.plan(), keys = Object.keys(days).sort(), name = k => k === today() ? 'Today' : nice(k), few = innerWidth < 700, next = [...Array(few ? 7 : 14)].map((_, i) => iso(plus(new Date(), i)));
  $('plan-chart').replaceChildren(...(keys.length ? [figure(`Next ${next.length} days`, 'Hours', columns(next.map((k, i) => ({ name: i ? day(k).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }) : 'Today', tip: name(k), parts: days[k] || [] })), store.freeHours(), 'h', undefined, few ? 420 : 760))] : []));
  const node = [...late.map(t => el('p', { class: 'warn' }, t)), ...store.doneToday().map(x => el('div', { class: 'task done' }, el('b', {}, `${x.name}: ${x.h} h`), el('button', { onclick: () => store.undo(x.key) }, 'Undo')))];
  for (const k of keys.slice(0, 30)) node.push(el('h2', {}, name(k)), ...days[k].map(x => el('div', { class: 'task' }, el('span', {}, el('b', {}, x.name), `: ${x.h} h`), el('button', { onclick: () => store.studied(x.id, x.h) }, 'Done'))));
  $('days').replaceChildren(...(node.length ? node : [empty('Nothing to plan yet.', !store.tasks().length)]));
}
store.onChange(drawTasks); $('find').oninput = drawTasks; $('hours').onchange = e => store.setHours(+e.target.value);
$('read-plan').onclick = () => { const p = store.plan().days[today()]; speak(p ? 'Today, study ' + p.map(x => `${x.name} for ${x.h} ${x.h === 1 ? 'hour' : 'hours'}`).join(', and ') + '.' : 'There is nothing planned for today.', true); };

// ---------- insights
function drawInsights() {
  const open = store.tasks().filter(store.left), runs = store.runs(), log = store.studyLog(), sum = a => a.reduce((s, x) => s + x, 0), H = x => `${+x.toFixed(1)} h`;
  const week = [...Array(7)].map((_, i) => iso(plus(new Date(), i - 6))), times = runs.filter(r => r.mode === 'agents').map(r => r.seconds).sort((a, b) => a - b);
  $('in-stats').replaceChildren(...[[H(sum(open.map(store.left))), 'study left'], [H(sum(log.filter(l => week.includes(l.date)).map(l => l.h))), 'studied in 7 days'], [runs.length, 'messages read'], [runs.filter(r => r.gated).length, 'unconfirmed dates stopped'], [times.length ? times[times.length >> 1].toFixed(1) + ' s' : '0 s', 'typical response']].map(tile));
  const charts = [];
  if (open.length) { const top = open.slice(0, 8); charts.push(figure('Progress by deadline', 'Hours', bars(top.map(t => ({ name: t.name.length > 22 ? t.name.slice(0, 21) + '…' : t.name, label: `${t.spent}/${t.hours}`, parts: [{ value: t.spent, color: COL.ours, name: 'Done', text: H(t.spent) }, { value: store.left(t), color: COL.grey, name: 'Left', text: H(store.left(t)) }] })), { max: Math.max(...top.map(t => t.hours)) }), legend([[COL.ours, 'Done'], [COL.grey, 'Left']]))); }
  if (log.length) { const per = week.map(k => ({ name: k === today() ? 'Today' : day(k).toLocaleDateString('en-GB', { weekday: 'short' }), tip: nice(k), parts: log.filter(l => l.date === k) })); charts.push(figure('Studied in the last 7 days', 'Hours', columns(per, Math.max(2, ...per.map(d => sum(d.parts.map(p => p.h)))), 'h', 'Hours studied on each of the last 7 days', 520))); }
  if (runs.length) {
    const count = a => runs.filter(r => r.out.action === a).length, rows = [['Saved', count('save'), COL.good], ['Asked you', count('ask'), COL.meh], ['Not a deadline', count('ignore'), COL.grey]], last = runs.slice(0, 12).reverse();
    charts.push(figure('Agent decisions', 'Messages', bars(rows.map(([name, n, color]) => ({ name, label: String(n), parts: [{ value: n, color }] })), { max: Math.max(4, ...rows.map(r => r[1])) })));
    charts.push(figure('Response time', 'Seconds, last 12 messages', columns(last.map((r, i) => ({ name: String(i + 1), tip: r.text.slice(0, 60), parts: [{ name: 'Time', h: +r.seconds.toFixed(1) }] })), Math.max(2, ...last.map(r => r.seconds)), 's', 'Seconds for each of the last messages', 520)));
  }
  $('in-charts').replaceChildren(...(charts.length ? charts : [empty('Charts appear once you have deadlines.', true)]));
}

// ---------- agents
function showPart(id) {
  const [name, type, about] = PARTS[id];
  document.querySelectorAll('#parts button').forEach(b => b.setAttribute('aria-pressed', b.dataset.part === id));
  $('detail').replaceChildren(el('h3', {}, name), el('span', { class: 'note' }, type), el('dl', {}, Object.entries(about).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])));
  stage.stop(); stage.highlight(id);
}
$('parts').append(...Object.entries(PARTS).map(([id, [name]]) => el('button', { data: { part: id }, 'aria-pressed': 'false', onclick: () => showPart(id) }, name)));
const replay = r => { scrollTo({ top: 0, behavior: 'smooth' }); stage.play([...stageSteps(r, describe(r)), { from: 'gate', to: r.out.action, text: ending(r), hold: 900 }]); };
$('replay').onclick = () => replay(store.runs()[0]);
function drawRuns() {
  const runs = store.runs(); $('replay').disabled = !runs.length;
  $('runs').replaceChildren(runs.length ? el('table', {}, el('tr', {}, ...['Message', 'Decision', 'Steps', 'Tokens', 'Time', ''].map(h => el('th', {}, h))), ...runs.slice(0, 15).map(r => el('tr', {}, el('td', {}, r.text), el('td', {}, el('span', { class: 'cell ' + r.out.action }, r.out.action === 'save' ? short(r.out.date) : r.gated ? 'Stopped, asked' : r.out.action === 'ask' ? 'Asked' : 'Ignored')), el('td', {}, r.mode === 'agents' ? `${r.llm_calls} calls` : 'Backup rules'), el('td', {}, r.tokens.toLocaleString('en')), el('td', {}, `${r.seconds.toFixed(1)} s`), el('td', {}, el('button', { onclick: () => replay(r) }, 'Replay'))))) : empty('No runs yet. Paste a class message in the Inbox.'));
}
const askSteps = [{ from: 'message', to: 'orchestrator', text: 'Question received.', hold: 600 }, { from: 'orchestrator', to: 'assistant', text: 'The Assistant takes it.', hold: 700 }, { from: 'assistant', to: 'notes', text: 'Looking it up.', hold: 900 }, { from: 'notes', to: 'assistant', text: 'Found.', hold: 600 }, { from: 'assistant', to: 'answer', text: 'Answered.', hold: 700 }];

// ---------- experiments
const SYS = [['single', 'One agent'], ['single_tool', 'One agent and tool'], ['two_agent', 'Two agents'], ['proposed', 'Three agents and gate']], SYSNAME = Object.fromEntries(SYS);
const KIND = { '': 'All', clear: 'Clear', unclear: 'Should ask', not_deadline: 'No deadline' }, isDate = x => /^20/.test(x);
const grade = (label, gold) => label === gold ? 'good' : isDate(label) ? 'bad' : 'meh', GRADE = { good: 'Correct', meh: 'Other mistake', bad: 'Wrong date' };
const answerText = l => ({ ask: 'Ask', none: 'Ignore', error: 'No usable answer' }[l] || short(l));
const badge = (label, gold) => el('span', { class: `cell ${gold ? 'g-' + grade(label, gold) : ''}`, 'data-tip': gold && GRADE[grade(label, gold)] }, answerText(label));
const table = (head, rows) => el('table', {}, el('tr', {}, head.map(h => el('th', {}, h))), rows.map(r => el('tr', { class: r.pick && 'pick' }, r.cells.map(c => el('td', {}, c)))));
let bench = { tests: [], results: [] }, kind = '';
function pickTest() {
  const t = bench.tests.find(x => x.id === $('t-pick').value); $('t-msg').value = t ? t.message : ''; $('t-sent').value = t ? t.sent : today();
  $('t-gold').value = !t ? '' : isDate(t.gold) ? 'date' : t.gold; $('t-date').value = t && isDate(t.gold) ? t.gold : ''; $('t-date-box').hidden = $('t-gold').value !== 'date';
}
$('t-pick').onchange = pickTest; $('t-gold').onchange = () => ($('t-date-box').hidden = $('t-gold').value !== 'date');
function drawRun(rows, gold) {
  $('t-out').replaceChildren(...(gold ? [el('p', {}, el('b', {}, 'Right answer: '), answerText(gold))] : []), table(['System', 'Answer', gold && 'Judge', 'Time', 'Tokens'].filter(Boolean), SYS.map(([s, name]) => {
    const r = rows.find(x => x.system === s), wait = r === rows.at(-1) && !r?.label ? el('span', { class: 'busy' }, r?.error || 'Running') : r?.error || '';
    return { pick: s === 'proposed' && r?.label, cells: r?.label ? [name, el('span', {}, badge(r.label, gold), r.gated && el('small', { class: 'note' }, ' stopped by the gate')), ...(gold ? [r.score ? `${r.score}/5` : '']  : []), `${r.seconds.toFixed(1)} s`, (r.tokens_in + r.tokens_out).toLocaleString('en')] : [name, wait, ...(gold ? [''] : []), '', ''] };
  })));
}
$('test-form').onsubmit = async e => {
  e.preventDefault(); const text = $('t-msg').value.trim(), sent = $('t-sent').value, gold = $('t-gold').value === 'date' ? $('t-date').value : $('t-gold').value, rows = []; if (!text) return;
  if ($('t-gold').value === 'date' && !gold) return void ($('t-note').textContent = 'Choose the right date.');
  $('t-run').disabled = true; $('t-note').textContent = '';
  for (const [system] of SYS) {
    rows.push({ system }); drawRun(rows, gold);
    let r = await request({ type: 'experiment', text, sent, gold, system }); if (r.error && !/used|need/.test(r.error)) r = await request({ type: 'experiment', text, sent, gold, system });   // Gemini sometimes fails once
    rows[rows.length - 1] = { ...r, system }; drawRun(rows, gold);
    if (r.error) { $('t-note').textContent = r.error; if (/used|need/.test(r.error)) break; } else store.addTest({ message: text, sent, model, ...r });
  }
  $('t-run').disabled = false;
};
function drawBench() {
  const byId = Object.fromEntries(bench.tests.map(t => [t.id, t])), all = bench.results.map(r => ({ ...r, gold: byId[r.id].gold, kind: byId[r.id].category })).filter(r => !kind || r.kind === kind); if (!all.length) return;
  const of = s => all.filter(r => r.system === s), n = of('proposed').length, share = (r, f) => `${Math.round(r.filter(f).length / r.length * 100)}%`, mean = (r, f) => r.reduce((t, x) => t + f(x), 0) / r.length, mid = v => { v.sort((a, b) => a - b); return v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2; };
  const tokens = r => mean(r, x => +x.tokens_in + +x.tokens_out), secs = r => mid(r.map(x => +x.seconds)), judge = r => mean(r, x => +x.score);
  $('t-about').textContent = `${n} test messages, one run for each system, ${bench.results[0].model}, ${nice(bench.results[0].when.slice(0, 10))}. A small sample.`;
  $('t-filter').replaceChildren(...Object.entries(KIND).map(([k, t]) => el('button', { 'aria-pressed': String(kind === k), onclick: () => { kind = k; drawBench(); } }, t)));
  $('t-table').replaceChildren(table(['System', 'Judge score', 'Pass rate, 4 or 5', 'Correct', 'Wrong dates saved', 'Median time', 'Tokens per message'], SYS.map(([s, name]) => { const r = of(s); return { pick: s === 'proposed', cells: [name, judge(r).toFixed(1), share(r, x => +x.score >= 4), `${r.filter(x => x.label === x.gold).length} of ${n}`, share(r, x => grade(x.label, x.gold) === 'bad'), `${secs(r).toFixed(1)} s`, Math.round(tokens(r)).toLocaleString('en')] }; })));
  const one = (f, fmt) => { const v = SYS.map(([s, name]) => [s, name, f(of(s))]); return bars(v.map(([s, name, x]) => ({ name, strong: s === 'proposed', label: fmt(x), parts: [{ value: x, color: s === 'proposed' ? COL.ours : COL.grey, text: fmt(x) }] })), { max: Math.max(...v.map(x => x[2])) * 1.05 }); };
  $('t-charts').replaceChildren(
    figure('Decisions', `Out of ${n}`, bars(SYS.map(([s, name]) => { const c = { good: 0, meh: 0, bad: 0 }; of(s).forEach(r => c[grade(r.label, r.gold)]++); return { name, strong: s === 'proposed', label: `${c.good}/${n}`, parts: Object.keys(c).map(k => ({ value: c[k], color: COL[k], name: GRADE[k], text: `${c[k]} of ${n}` })) }; }), { max: n }), legend(Object.keys(GRADE).map(k => [COL[k], GRADE[k]]))),
    figure('Judge score', '1 to 5', bars(SYS.map(([s, name]) => { const x = judge(of(s)); return { name, strong: s === 'proposed', label: x.toFixed(1), parts: [{ value: x, color: s === 'proposed' ? COL.ours : COL.grey, text: x.toFixed(1) }] }; }), { max: 5 })),
    figure('Response time', 'Median seconds', one(secs, x => `${x.toFixed(1)} s`)), figure('Tokens', 'Per message', one(tokens, x => Math.round(x).toLocaleString('en'))));
  $('t-all').replaceChildren(table(['Message', 'Right answer', ...SYS.map(x => x[1])], bench.tests.filter(t => !kind || t.category === kind).map(t => ({ cells: [t.message, answerText(t.gold), ...SYS.map(([s]) => { const r = of(s).find(x => x.id === t.id); return r ? badge(r.label, t.gold) : ''; })] }))));
}
const save = (name, type, text) => { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); };
$('csv').onclick = () => {
  const F = ['source', 'message', 'sent', 'gold', 'system', 'label', 'score', 'seconds', 'tokens_in', 'tokens_out', 'model', 'when'], byId = Object.fromEntries(bench.tests.map(t => [t.id, t]));
  const rows = [...bench.results.map(r => ({ ...r, source: 'test set', message: byId[r.id].message, sent: byId[r.id].sent, gold: byId[r.id].gold })), ...store.tests().map(r => ({ ...r, source: 'my run', when: r.at }))];
  const cell = v => { v = String(v ?? ''); if (/^[=+@-]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  save('experiment-results.csv', 'text/csv', '\ufeff' + [F, ...rows.map(r => F.map(k => r[k]))].map(r => r.map(cell).join(',')).join('\r\n'));
};
facts.then(x => {
  if (x) bench = x;
  $('t-pick').append(...bench.tests.map(t => el('option', { value: t.id }, `${KIND[t.category]}: ${t.message.slice(0, 60)}`)), el('option', { value: '' }, 'My own message'));
  pickTest(); drawRun([], ''); drawBench(); $('t-run').disabled = false;
});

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
  room.say('Finished. '); $('sim-run').disabled = false; speak($('sim-say').textContent);
};

// ---------- assistant
const talk = [];
const CHANGE = { add: c => `Add ${c.task} on ${short(c.date)}`, move: c => `Move ${c.task} to ${short(c.date)}`, done: c => `Mark ${c.task} as done`, remove: c => `Remove ${c.task}` };
function apply(c) {
  if (c.action === 'add') return store.addTask(c.task, c.date, 3), true;
  const t = store.openByName(c.task); if (!t) return false;
  if (c.action === 'move') store.edit(t.id, { due: c.date }); else if (c.action === 'done') store.toggleDone(t); else store.remove(t.id);
  return true;
}
function changeButton(c) { const b = el('button', { class: 'solid' }, CHANGE[c.action](c)); b.onclick = () => { b.replaceWith(el('b', { class: 'ok' }, apply(c) ? 'Done.' : 'That deadline is no longer in your list.')); }; return b; }
async function ask(text) {
  text = text.trim(); if (!text) return;
  $('ask-text').value = ''; const a = el('div', { class: 'a' }, el('span', { class: 'busy' }, 'Thinking')); $('chat').append(el('div', { class: 'q' }, text), a); a.scrollIntoView({ block: 'end' });
  if (!$('agents').hidden) stage.play(askSteps);
  const days = store.plan().days, plan = Object.fromEntries(Object.keys(days).sort().slice(0, 10).map(k => [k, days[k].map(({ name, h }) => ({ name, h }))]));
  const r = await request({ type: 'question', text, today: today(), history: talk.slice(-6), plan, tasks: store.tasks().filter(store.left).slice(0, 30).map(t => ({ name: t.name, due: t.due, left: store.left(t) })) });
  if (r.error) a.replaceChildren(r.error);
  else {
    talk.push({ who: 's', text }, { who: 'a', text: r.answer });
    a.replaceChildren(el('p', {}, r.answer), ...(r.change ? [changeButton(r.change), ' '] : []), el('button', { onclick: () => speak(r.answer, true) }, 'Play'), ' ', el('button', { onclick: hush }, 'Stop'), el('small', {}, join(r.sources?.length && `From: ${r.sources.join(', ')}.`, r.mode === 'backup' && `Answered without the agent. ${r.reason}`)));
    speak(r.answer);
  }
  a.scrollIntoView({ block: 'nearest' });
}
$('chips').append(...QUESTIONS.map(q => el('button', { onclick: () => ask(q) }, q)));
$('ask-open').onclick = () => { $('ask').hidden = false; $('ask-open').hidden = true; $('ask-text').focus(); }; $('ask-close').onclick = () => { $('ask').hidden = true; $('ask-open').hidden = false; hush(); };
$('ask-form').onsubmit = e => { e.preventDefault(); ask($('ask-text').value); };
let hint; microphone($('ask-mic'), ask, t => { hint?.remove(); if (t) { $('chat').append(hint = el('p', { class: 'note' }, t)); hint.scrollIntoView({ block: 'end' }); } });

// ---------- data
$('sample').onclick = () => { store.hasSample() ? store.removeSample() : store.addSample(); };
let sure; $('clear').onclick = e => { if (!sure) { e.target.textContent = 'Press again to delete everything'; sure = setTimeout(() => { sure = 0; e.target.textContent = 'Delete all my data'; }, 4000); return; } clearTimeout(sure); sure = 0; e.target.textContent = 'Delete all my data'; store.clearAll(); };

drawTasks(); showPart('reader'); go('inbox'); connect(); $('run').disabled = false;
