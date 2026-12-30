// Speaking and listening. Listening: the browser records, Gemini writes it down, and the browser's own words are the backup. Speaking: the browser's own voices.
import { request } from './lib.js';

let on = true, turn = 0;
export const voiceOn = () => on;
export function setVoice(v) { on = v; if (!v) hush(); }
export function hush() { turn++; window.speechSynthesis?.cancel(); }

const URDU = /\b(hai|hain|hoga|hogi|kya|karta|karti|karte|nahi|aur|mein|yeh|agar|liye|tareekh|kal)\b/gi;
function pickVoice(text) {
  const all = speechSynthesis.getVoices(), urdu = (text.match(URDU) || []).length >= 3;
  const order = urdu ? [/^ur/i, /^en.IN/i, /^hi/i] : [/^en.GB/i, /^en.US/i, /^en/i];
  for (const lang of order) {
    const some = all.filter(v => lang.test(v.lang));
    if (some.length) return some.find(v => /natural|neural|google|premium|enhanced/i.test(v.name)) || some[0];
  }
  return null;
}
/** Resolves when the speech ends or is stopped. `force` is for buttons that ask for sound directly. */
export async function speak(text, force = false) {
  if (!window.speechSynthesis || (!on && !force) || !text) return;
  hush();
  const mine = turn, voice = pickVoice(text);
  // Chrome stops long speeches after about 15 seconds, so speak sentence by sentence.
  for (const part of text.match(/[^.!?]+[.!?]*/g) || [text]) {
    if (mine !== turn) return;
    await new Promise(done => {
      const u = new SpeechSynthesisUtterance(part.trim());
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.onend = u.onerror = done;
      setTimeout(done, 4000 + part.length * 130);
      speechSynthesis.speak(u);
    });
  }
}
window.speechSynthesis?.getVoices();

function wav(samples, rate) {
  const b = new DataView(new ArrayBuffer(44 + samples.length * 2)), str = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); b.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); str(36, 'data'); b.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return new Uint8Array(b.buffer);
}
async function toWav(blob) {
  const ctx = new AudioContext(), src = await ctx.decodeAudioData(await blob.arrayBuffer());
  ctx.close();
  const off = new OfflineAudioContext(1, Math.ceil(src.duration * 16000), 16000), node = off.createBufferSource();
  node.buffer = src; node.connect(off.destination); node.start();
  const bytes = wav((await off.startRendering()).getChannelData(0), 16000);
  let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}

// The same language choice stands beside every Speak button.
const picks = document.querySelectorAll('.mic-lang');
let lang = 'en'; try { lang = localStorage.getItem('dc-voice') === 'ur' ? 'ur' : 'en'; } catch { /* storage is blocked */ }
const setLang = v => { lang = v; picks.forEach(p => (p.value = v)); try { localStorage.setItem('dc-voice', v); } catch { /* keep working without storage */ } };
picks.forEach(p => (p.onchange = () => setLang(p.value))); setLang(lang);

/** Turns a button into a Speak and Stop button. `got` receives the words, `say` shows a status line. */
export function microphone(button, got, say) {
  let rec = null, busy = false;
  button.onclick = async () => {
    if (rec) return rec.stop();
    if (busy) return;
    hush();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) {
      return say(e.name === 'NotFoundError' ? 'No microphone was found.' : 'The microphone is blocked. Allow it from the icon beside the address bar, then try again.');
    }
    // Chrome and Edge can show the words live. Gemini writes the final text, and these words are used when it cannot.
    let heard = '', live = null, ended = null; const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (R && !/android|iphone|ipad/i.test(navigator.userAgent)) try {
      live = new R(); live.lang = lang === 'ur' ? 'ur-PK' : 'en-IN'; live.interimResults = live.continuous = true; live.onerror = () => {};
      live.onresult = e => { heard = [...e.results].map(x => x[0].transcript).join(' ').trim(); if (rec) say(heard); }; ended = new Promise(done => (live.onend = done)); live.start();
    } catch { live = null; }
    picks.forEach(p => (p.disabled = true));
    const said = lang, parts = [], timer = setTimeout(() => rec?.stop(), 45000);
    rec = new MediaRecorder(stream);
    rec.ondataavailable = e => parts.push(e.data);
    rec.onstop = async () => {
      clearTimeout(timer); try { live?.stop(); } catch { /* already stopped */ } stream.getTracks().forEach(t => t.stop());
      const type = rec.mimeType; rec = null; busy = true; button.disabled = true;
      button.classList.remove('live'); button.textContent = 'Speak'; say('Writing down what you said');
      try {
        const audio = await toWav(new Blob(parts, { type }));
        if (live) await Promise.race([ended, new Promise(done => setTimeout(done, 1500))]);     // the last words can arrive late
        const r = await request({ type: 'speech', audio, lang: said, heard }), text = r.text || heard; say(text ? '' : r.error); if (text) got(text);
      } catch { say('That recording could not be read. Please try again.'); }
      busy = false; button.disabled = false; picks.forEach(p => (p.disabled = false));
    };
    rec.start(); button.classList.add('live'); button.textContent = 'Stop'; say('Listening. Press Stop when you finish.');
  };
}
