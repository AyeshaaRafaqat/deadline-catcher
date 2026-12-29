// The student's deadlines and the study planner. Kept in this browser only.
import { iso, plus, today } from './lib.js';

const KEY = 'deadlinecatcher';
let S = { tasks: [], log: [], runs: [], tests: [], hours: 2 };
try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* first visit, or storage is blocked */ }
const listeners = [];
export const onChange = f => listeners.push(f);
const changed = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* keep working without storage */ } listeners.forEach(f => f()); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const tasks = () => [...S.tasks].sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
export const left = t => Math.max(0, t.hours - t.spent);
export const freeHours = () => S.hours;
export function setHours(h) { S.hours = Math.min(12, Math.max(1, h || 1)); changed(); }
const words = s => [...new Set(s.toLowerCase().match(/[a-z0-9]+/g) || [])].filter(w => !/^(ka|ki|ke|ko|the|a|an|of|for)$/.test(w));
const within = (a, b) => a.length > 0 && a.every(w => b.includes(w));
const MOVED = /\b(moved|postponed|extended|shifted|rescheduled|delayed|preponed|aage|agay)\b/i;
/** Saves a deadline. A message that says "postponed" moves the open task with the same name instead. Returns {task, was}. */
export function addTask(name, due, hours, message = '', extra = {}) {
  const w = words(name), open = S.tasks.filter(t => left(t)), same = open.filter(t => { const v = words(t.name); return within(w, v) && within(v, w); });
  const twin = S.tasks.find(t => t.due === due && t.name.toLowerCase() === name.toLowerCase()); if (twin) return { task: twin };
  let old = same.find(t => !t.due && due);
  if (!old && due && MOVED.test(message)) { const near = same.length ? same : open.filter(t => { const v = words(t.name); return within(w, v) || within(v, w); }); if (near.length === 1) old = near[0]; }
  if (old) { const was = old.due; Object.assign(old, { due, message }); changed(); return { task: old, was }; }
  const t = { id: uid(), name, due, hours, spent: 0, message, ...extra }; S.tasks.push(t); changed(); return { task: t };
}
export const openByName = name => S.tasks.find(t => left(t) && t.name.toLowerCase() === name.toLowerCase());
export const runs = () => S.runs;
export function addRun(r) { S.runs = [{ ...r, at: Date.now() }, ...S.runs].slice(0, 40); changed(); }
export const tests = () => S.tests;
export function addTest(r) { S.tests = [{ ...r, at: new Date().toISOString().slice(0, 19) }, ...S.tests].slice(0, 200); changed(); }
export const studyLog = () => S.log;
export const hasSample = () => S.tasks.some(t => t.sample);
export function removeSample() { const ids = S.tasks.filter(t => t.sample).map(t => t.id); S.tasks = S.tasks.filter(t => !t.sample); S.log = S.log.filter(l => !ids.includes(l.id)); changed(); }
export function addSample() {
  const on = n => iso(plus(new Date(), n));
  for (const [name, n, hours, spent] of [['CN quiz', 2, 3, 1], ['OS assignment', 5, 6, 2], ['DBMS lab report', 7, 4, 0], ['AI project', 12, 10, 3], ['SE presentation', 9, 3, 3]]) {
    const t = { id: uid(), name, due: on(n), hours, spent, message: '', sample: true }; S.tasks.push(t);
    for (let h = spent, d = -1; h > 0; h--, d--) S.log.push({ key: uid(), id: t.id, name, h: 1, date: on(d) });
  }
  changed();
}
export function clearAll() { S = { tasks: [], log: [], runs: [], tests: [], hours: 2 }; changed(); }
export function edit(id, change) { Object.assign(S.tasks.find(t => t.id === id), change); changed(); }
export function remove(id) { S.tasks = S.tasks.filter(t => t.id !== id); S.log = S.log.filter(l => l.id !== id); changed(); }
export function toggleDone(t) { edit(t.id, { spent: left(t) ? t.hours : 0 }); }
export function studied(id, h) { const t = S.tasks.find(t => t.id === id); t.spent += h; S.log.push({ key: uid(), id, name: t.name, h, date: today() }); changed(); }
export function undo(key) { const x = S.log.find(l => l.key === key), t = S.tasks.find(t => t.id === x.id); t.spent = Math.max(0, t.spent - x.h); S.log = S.log.filter(l => l !== x); changed(); }
export const doneToday = () => S.log.filter(x => x.date === today());

/** Earliest deadline first: fill the free hours of each day before the due date. */
export function plan() {
  const days = {}, late = [], used = doneToday().reduce((s, x) => s + x.h, 0), now = new Date();
  for (const t of tasks().filter(t => t.due && left(t) > 0)) {
    let need = left(t);
    for (let d = now; need > 0 && iso(d) < t.due; d = plus(d, 1)) {
      const k = iso(d), busy = (days[k] || []).reduce((s, x) => s + x.h, k === today() ? used : 0), n = Math.min(need, S.hours - busy);
      if (n > 0) { (days[k] ||= []).push({ id: t.id, name: t.name, h: n }); need -= n; }
    }
    if (need > 0) late.push(`${t.name}: ${need} ${need === 1 ? 'hour does' : 'hours do'} not fit before the deadline`);
  }
  return { days, late };
}
export function calendarFile() {
  const esc = s => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n'), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DeadlineCatcher//EN', ...tasks().filter(t => t.due && left(t)).flatMap(t => ['BEGIN:VEVENT', `UID:${t.id}@deadlinecatcher`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${t.due.replace(/-/g, '')}`, `SUMMARY:${esc(t.name)} due`, `DESCRIPTION:${esc(t.message || '')}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Due tomorrow', 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n');
}
