// Plain SVG charts with hover tips.
import { el, $ } from './lib.js';
const NS = 'http://www.w3.org/2000/svg', INK = '#14241e', SOFT = '#52635b', LINE = '#d5dfd9';
const s = (tag, a = {}, text) => { const n = document.createElementNS(NS, tag); for (const k in a) n.setAttribute(k, a[k]); if (text != null) n.textContent = text; return n; };
document.addEventListener('pointermove', e => {
  const t = e.target.closest?.('[data-tip]'), tip = $('tip'); tip.hidden = !t; if (!t) return;
  tip.textContent = t.dataset.tip; tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = Math.max(6, e.clientY - tip.offsetHeight - 10) + 'px';
});
export function figure(title, sub, svg, extra, full) { return el('figure', { class: 'chart' + (full ? ' full' : '') }, el('h3', {}, title), sub && el('p', {}, sub), svg, extra); }
export const legend = items => el('div', { class: 'legend' }, items.map(([c, t]) => el('span', {}, el('i', { style: `background:${c}` }), t)));
const bar = (x, y, w, h, fill, round = true) => s('path', { d: round && w > 5 ? `M${x} ${y}h${w - 4}q4 0 4 4v${h - 8}q0 4 -4 4h${4 - w}z` : `M${x} ${y}h${w}v${h}h${-w}z`, fill });
const ticks = max => { const p = 10 ** Math.floor(Math.log10(max)), step = [.2, .5, 1, 2, 5].map(k => k * p).find(k => max / k <= 5); const out = []; for (let t = 0; t <= max * 1.0001; t += step) out.push(+t.toFixed(6)); return out; };

/** rows: {name, strong, parts: [{value, color, name}], tip?, label} */
export function bars(rows, { max, unit = '', left = 172 }) {
  const W = 520, step = 38, H = rows.length * step + 30, X = v => left + v / max * (W - left - 48), svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': rows.map(r => `${r.name}: ${r.label}`).join('. ') });
  for (const t of ticks(max)) svg.append(s('line', { x1: X(t), x2: X(t), y1: 0, y2: H - 26, stroke: LINE }), s('text', { x: X(t), y: H - 8, 'text-anchor': 'middle', 'font-size': 12, fill: SOFT }, t.toLocaleString('en') + unit));
  rows.forEach((r, i) => {
    const y = i * step + 8; let sum = 0; const live = r.parts.filter(p => p.value > 0);
    svg.append(s('text', { x: 0, y: y + 15, 'font-size': 13.5, fill: INK, 'font-weight': r.strong ? 700 : 450 }, r.name));
    live.forEach((p, k) => {
      const x = X(sum), w = X(sum + p.value) - x - (k < live.length - 1 ? 2 : 0), g = s('g', { 'data-tip': `${r.name}. ${p.name ? p.name + ': ' : ''}${p.text ?? p.value + unit}` });
      g.append(s('rect', { x, y: y - 8, width: Math.max(w, 2), height: step, fill: 'transparent' }), bar(x, y, Math.max(w, 2), 21, p.color, k === live.length - 1)); svg.append(g); sum += p.value;
    });
    svg.append(s('text', { x: X(sum) + 7, y: y + 15, 'font-size': 13, fill: INK, 'font-weight': 650 }, r.label));
  });
  return svg;
}
/** series: [{name, color, values}] over the same steps */
export function lines(series, { total, xName }) {
  const W = 520, H = 250, L = 40, R = 110, B = 34, max = Math.max(10, ...series.flatMap(x => x.values)), tk = ticks(max), top = Math.max(max, tk.at(-1)), X = i => L + i / total * (W - L - R), Y = v => 10 + (1 - v / top) * (H - B - 10);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': series.map(x => `${x.name}: ${x.values.at(-1)}`).join('. ') });
  for (const t of tk) svg.append(s('line', { x1: L, x2: W - R, y1: Y(t), y2: Y(t), stroke: LINE }), s('text', { x: L - 6, y: Y(t) + 4, 'text-anchor': 'end', 'font-size': 12, fill: SOFT }, t));
  for (const i of [1, 5, 10]) svg.append(s('text', { x: X(i), y: H - 15, 'text-anchor': 'middle', 'font-size': 12, fill: SOFT }, i));
  svg.append(s('text', { x: X(5), y: H, 'text-anchor': 'middle', 'font-size': 12, fill: SOFT }, xName));
  const ends = series.map(x => Y(x.values.at(-1))); if (ends.length === 2 && Math.abs(ends[0] - ends[1]) < 32) { const m = (ends[0] + ends[1]) / 2, up = ends[0] <= ends[1] ? 0 : 1; ends[up] = m - 16; ends[1 - up] = m + 16; }
  series.forEach((x, k) => {
    const pts = [0, ...x.values], i = x.values.length;
    svg.append(s('path', { d: pts.map((v, j) => `${j ? 'L' : 'M'}${X(j)} ${Y(v)}`).join(''), fill: 'none', stroke: x.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }), s('circle', { cx: X(i), cy: Y(pts[i]), r: 5, fill: x.color, stroke: '#fff', 'stroke-width': 2 }));
    svg.append(s('text', { x: X(i) + 10, y: ends[k] - 1, 'font-size': 13, 'font-weight': 700, fill: INK }, pts[i]), s('text', { x: X(i) + 10, y: ends[k] + 13, 'font-size': 12, fill: SOFT }, x.name));
  });
  for (let i = 1; i <= series[0].values.length; i++) svg.append(s('rect', { x: X(i - .5), y: 0, width: X(1) - X(0), height: H - B, fill: 'transparent', 'data-tip': `Deadline ${i}. ` + series.map(x => `${x.name}: ${x.values[i - 1]}`).join(', ') }));
  return svg;
}
/** rows: {name, color, mean, low, high} in percent */
export function ranges(rows) {
  const W = 520, H = 150, L = 118, max = Math.max(10, Math.ceil(Math.max(...rows.map(r => r.high)) / 10) * 10), X = v => L + v / max * (W - L - 24), svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': rows.map(r => `${r.name}: mean ${r.mean.toFixed(0)} percent`).join('. ') });
  for (const t of ticks(max)) svg.append(s('line', { x1: X(t), x2: X(t), y1: 0, y2: H - 28, stroke: LINE }), s('text', { x: X(t), y: H - 10, 'text-anchor': 'middle', 'font-size': 12, fill: SOFT }, t + '%'));
  rows.forEach((r, i) => {
    const y = 40 + i * 52, g = s('g', { 'data-tip': `${r.name}. Average ${r.mean.toFixed(1)}%. Nine in ten classes fall between ${r.low.toFixed(0)}% and ${r.high.toFixed(0)}%.` });
    g.append(s('rect', { x: L, y: y - 24, width: W - L, height: 48, fill: 'transparent' }), s('line', { x1: X(r.low), x2: X(r.high), y1: y, y2: y, stroke: r.color, 'stroke-width': 7, 'stroke-linecap': 'round', opacity: .35 }), s('circle', { cx: X(r.mean), cy: y, r: 7, fill: r.color, stroke: '#fff', 'stroke-width': 2 }), s('text', { x: X(r.mean), y: y - 13, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: INK }, r.mean.toFixed(0) + '%'));
    svg.append(s('text', { x: 0, y: y + 5, 'font-size': 13.5, fill: INK }, r.name), g);
  });
  return svg;
}
/** days: [{name, tip, parts:[{name,h}], }], cap */
export function columns(days, cap, unit = 'h', label = 'Planned study hours for each day', W = 760) {
  const H = 200, L = 34, n = Math.max(days.length, 7), slot = (W - L) / n, Y = v => 14 + (1 - v / Math.max(cap, 1)) * (H - 46), svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
  for (const t of ticks(cap)) svg.append(s('line', { x1: L, x2: W, y1: Y(t), y2: Y(t), stroke: LINE }), s('text', { x: L - 8, y: Y(t) + 4, 'text-anchor': 'end', 'font-size': 12, fill: SOFT }, t));
  days.forEach((d, i) => {
    const x = L + i * slot + slot / 2, w = Math.min(24, slot * .6); let sum = 0;
    d.parts.forEach((p, k) => { const a = Y(sum), b = Y(sum + p.h), g = s('g', { 'data-tip': `${d.tip}. ${p.name}: ${p.h} ${unit}` }), last = k === d.parts.length - 1; g.append(s('rect', { x: x - slot / 2, y: b, width: slot, height: a - b, fill: 'transparent' }), s('path', { d: last ? `M${x - w / 2} ${a}V${b + 4}q0 -4 4 -4h${w - 8}q4 0 4 4V${a}z` : `M${x - w / 2} ${a}V${b + 2}h${w}V${a}z`, fill: '#1b6249' })); svg.append(g); sum += p.h; });
    svg.append(s('text', { x, y: H - 12, 'text-anchor': 'middle', 'font-size': 12, fill: SOFT }, d.name));
  });
  return svg;
}
