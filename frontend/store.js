// The student's deadlines and the study planner. Kept in this browser only.
import { iso, plus, today } from './lib.js';

const KEY = 'deadlinecatcher';
let S = { tasks: [], log: [], hours: 2 };
try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* first visit, or storage is blocked */ }
const listeners = [];
export const onChange = f => listeners.push(f);
const changed = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* keep working without storage */ } listeners.forEach(f => f()); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const tasks = () => [...S.tasks].sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
export const left = t => Math.max(0, t.hours - t.spent);
export const freeHours = () => S.hours;
export function setHours(h) { S.hours = Math.min(12, Math.max(1, h || 1)); changed(); }
export function addTask(name, due, hours, message = '') {
  const same = S.tasks.find(t => t.name.toLowerCase() === name.toLowerCase() && t.due === due);
  if (same) return same;
  const t = { id: uid(), name, due, hours, spent: 0, message }; S.tasks.push(t); changed(); return t;
}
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
