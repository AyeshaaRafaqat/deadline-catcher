// The class simulation: an agent-based model, and its 3D view.
import * as T from './vendor/three.js';
import { el, wait, calm } from './lib.js';

export const DEADLINES = 10;
export const STATES = { self: ['#9fd8bd', 'Remembered alone'], app: ['#338ced', 'Reminded by the app'], friend: ['#f2b632', 'Reminded by a friend'], missed: ['#e0503f', 'Missed the deadline'] };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

/** Both classes get the same students, the same friends and the same luck. Only the app differs. */
export function simulate({ n, use, see, app }, seed) {
  const r = rng(seed); for (let i = 0; i < 5; i++) r();
  const order = [...Array(n).keys()].map(i => [r(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const users = new Set(order.slice(0, Math.round(n * use)));
  const students = [...Array(n)].map((_, i) => ({ care: .4 + .5 * r(), user: users.has(i), friends: [0, 0, 0].map(() => Math.floor(r() * n)) }));
  return [...Array(DEADLINES)].map(() => {
    const luck = students.map(() => ({ saw: r(), mem: r(), app: r(), tell: [r(), r(), r()] }));
    return [false, true].map(withApp => {
      const alone = students.map((s, i) => luck[i].saw >= see ? null : luck[i].mem < s.care ? 'self' : withApp && s.user && luck[i].app < app ? 'app' : null);
      const links = [];
      const state = alone.map((a, i) => {
        if (a) return a;
        const j = students[i].friends.findIndex((f, k) => f !== i && alone[f] && luck[i].tell[k] < .25);
        if (j < 0) return 'missed';
        links.push([students[i].friends[j], i]); return 'friend';
      });
      return { state, links };
    });
  });
}
export const missedOf = round => round.map(c => c.state.filter(s => s === 'missed').length);
/** The same settings with many different classes, because one run can be luck. */
export function manyRuns(p, count = 200) {
  const totals = [[], []];
  for (let i = 1; i <= count; i++) { const t = [0, 0]; for (const round of simulate(p, i * 7919)) missedOf(round).forEach((m, g) => (t[g] += m)); t.forEach((x, g) => totals[g].push(x / (p.n * DEADLINES) * 100)); }
  return totals.map(a => { a.sort((x, y) => x - y); return { mean: a.reduce((s, x) => s + x, 0) / count, low: a[Math.floor(count * .05)], high: a[Math.floor(count * .95)] }; });
}

export function createClassroom(slot) {
  const tags = ['Without the app', 'With the app'].map(t => el('span', { class: 'tag' }, t)), caption = el('p', { class: 'caption' }, 'Press Run ten deadlines.');
  let r;
  try { r = new T.WebGLRenderer({ antialias: true }); } catch {
    slot.append(el('p', { class: 'fallback' }, 'This browser cannot show 3D. The charts below still show the result.'), caption);
    return { setup() {}, async round(_, text) { caption.textContent = text; await wait(150); }, say: t => (caption.textContent = t) };
  }
  r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.2;
  slot.append(r.domElement, ...tags, caption);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(36, 1.6, .1, 100); scene.background = new T.Color(0x0c1f19);
  scene.add(new T.HemisphereLight(0xe4f5ec, 0x1a3329, 2));
  const sun = new T.DirectionalLight(0xfff2d8, 2.2); sun.position.set(-4, 14, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 10, bottom: -10 }); scene.add(sun);
  const M = (c, o) => new T.MeshStandardMaterial({ color: c, roughness: .6, ...o });
  const X = [-5.1, 5.1], waves = [], arcs = new T.Group(); scene.add(arcs);
  for (const x of X) {
    const room = new T.Mesh(new T.BoxGeometry(9.3, .2, 10.6), M(0x1d3b31)); room.position.set(x, -.1, .3); room.receiveShadow = true;
    const board = new T.Mesh(new T.BoxGeometry(4.6, 1.7, .12), M(0x2f5c4c)); board.position.set(x, 1.4, -4.8);
    const teacher = new T.Mesh(new T.CapsuleGeometry(.26, .62, 6, 16), M(0xf2ede0)); teacher.position.set(x, .6, -4.05); teacher.castShadow = true;
    const head = new T.Mesh(new T.SphereGeometry(.24, 20, 16), M(0xd9a679)); head.position.set(x, 1.36, -4.05);
    const wave = new T.Mesh(new T.RingGeometry(.94, 1, 72), new T.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, side: T.DoubleSide })); wave.rotation.x = -Math.PI / 2; wave.position.set(x, .06, -4.05);
    waves.push(wave); scene.add(room, board, teacher, head, wave);
  }
  let N = 0, spots = [], bodies = [], heads = [], jump = [], seat = 1;
  const dummy = new T.Object3D(), col = new T.Color(), v = new T.Vector3();
  function place(g, i, y = 0) {
    const [x, z] = spots[i], s = seat;
    dummy.scale.setScalar(s); dummy.position.set(X[g] + x, .42 * s + y, z); dummy.updateMatrix(); bodies[g].setMatrixAt(i, dummy.matrix);
    dummy.position.y = 1.02 * s + y; dummy.updateMatrix(); heads[g].setMatrixAt(i, dummy.matrix);
  }
  function setup(n) {
    for (const m of [...bodies, ...heads]) { scene.remove(m); m.dispose(); }
    arcs.clear(); N = n; const cols = n > 60 ? 10 : 8, rows = Math.ceil(n / cols), dx = 8.2 / cols, dz = Math.min(8 / rows, 1.25); seat = Math.min(1, dx * 1.05, dz * 1.1);
    spots = [...Array(n)].map((_, i) => [(i % cols - (cols - 1) / 2) * dx, -2.6 + Math.floor(i / cols) * dz]);
    const make = (geo, c) => X.map(() => { const m = new T.InstancedMesh(geo, M(c), n); m.castShadow = true; scene.add(m); return m; });
    bodies = make(new T.CapsuleGeometry(.2, .36, 5, 14), 0xffffff); heads = make(new T.SphereGeometry(.19, 18, 14), 0xd9a679);
    jump = X.map(() => new Float32Array(n));
    X.forEach((_, g) => { for (let i = 0; i < n; i++) { place(g, i); bodies[g].setColorAt(i, col.set(0x90a79c)); } bodies[g].instanceMatrix.needsUpdate = heads[g].instanceMatrix.needsUpdate = bodies[g].instanceColor.needsUpdate = true; });
  }
  const controls = new T.OrbitControls(cam, r.domElement);
  Object.assign(controls, { enableDamping: true, enableZoom: false, enablePan: false, minPolarAngle: .2, maxPolarAngle: 1.3 }); controls.target.set(0, 0, .2);
  let W = 0, H = 0;
  const size = () => { W = slot.clientWidth; H = slot.clientHeight; if (!W || !H) return; r.setSize(W, H); cam.aspect = W / H; const d = Math.max(18.5, 33 / cam.aspect); cam.position.set(0, d * .72, d * .74); cam.updateProjectionMatrix(); };
  new ResizeObserver(size).observe(slot);
  let waveT = 9; const clock = new T.Clock();
  (function frame() {
    requestAnimationFrame(frame); const dt = Math.min(clock.getDelta(), .05);
    if (!W || !slot.offsetParent) return;
    controls.update(); waveT += dt;
    for (const w of waves) { const k = Math.min(waveT / .8, 1); w.scale.setScalar(1 + k * 8.5); w.material.opacity = calm ? 0 : (1 - k) * .8; }
    X.forEach((_, g) => { let moved = false; for (let i = 0; i < N; i++) if (jump[g][i] > 0) { jump[g][i] = Math.max(0, jump[g][i] - dt * 2.4); place(g, i, calm ? 0 : Math.sin(jump[g][i] * Math.PI) * .45); moved = true; } if (moved) bodies[g].instanceMatrix.needsUpdate = heads[g].instanceMatrix.needsUpdate = true; });
    tags.forEach((t, g) => { v.set(X[g], 2.9, -4.8).project(cam); t.style.transform = `translate(${(v.x + 1) / 2 * W}px,${(1 - v.y) / 2 * H}px) translate(-50%,-50%)`; });
    r.render(scene, cam);
  })();
  async function round(classes, text, ms) {
    caption.textContent = text; waveT = 0; arcs.clear(); await wait(calm ? 0 : ms * .35);
    classes.forEach(({ state, links }, g) => {
      state.forEach((s, i) => { bodies[g].setColorAt(i, col.set(STATES[s][0])); if (s !== 'missed') jump[g][i] = 1; }); bodies[g].instanceColor.needsUpdate = true;
      for (const [a, b] of links) {
        const p = new T.Vector3(X[g] + spots[a][0], 1.1 * seat, spots[a][1]), q = new T.Vector3(X[g] + spots[b][0], 1.1 * seat, spots[b][1]), m = p.clone().lerp(q, .5); m.y += .6 + p.distanceTo(q) * .22;
        arcs.add(new T.Line(new T.BufferGeometry().setFromPoints(new T.QuadraticBezierCurve3(p, m, q).getPoints(20)), new T.LineBasicMaterial({ color: STATES.friend[0], transparent: true, opacity: .8 })));
      }
    });
    await wait(calm ? 120 : ms * .65);
  }
  return { setup, round, say: t => (caption.textContent = t) };
}
