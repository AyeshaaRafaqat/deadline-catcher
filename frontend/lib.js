// Small shared helpers, and the link to the Python side.
export const $ = id => document.getElementById(id);
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (k === 'data') Object.assign(n.dataset, v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter(k => k != null && k !== false));   // strings become text, never HTML
  return n;
}
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const nice = s => day(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const short = s => day(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const today = () => iso(new Date());

// ---- Streamlit component protocol. One request at a time, because a new value would interrupt a running script.
const send = (type, data = {}) => parent.postMessage({ isStreamlitMessage: true, type, ...data }, '*');
let waiting = null, queue = Promise.resolve(), ready;
export const facts = new Promise(r => (ready = r));
export let model = '';
addEventListener('message', e => {
  if (e.source !== parent || e.data?.type !== 'streamlit:render') return;
  const a = e.data.args;
  model = a.model; ready(a.experiments);
  if (waiting && a.reply?.id === waiting.id) { const w = waiting; waiting = null; w.done(a.reply); }
});
export function request(job) {
  const run = async () => { await facts; return new Promise(done => {
    const id = crypto.randomUUID?.() || String(Math.random());
    const timer = setTimeout(() => { waiting = null; done({ error: 'The server did not answer in time. Please try again.' }); }, 170000);
    waiting = { id, done: r => { clearTimeout(timer); done(r); } };
    send('streamlit:setComponentValue', { value: { id, ...job }, dataType: 'json' });
  }); };
  return (queue = queue.then(run));
}
export function connect() {
  send('streamlit:componentReady', { apiVersion: 1 });
  send('streamlit:setFrameHeight', { height: 800 });
}
