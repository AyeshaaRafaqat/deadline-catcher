// The 3D view of the system. Messages travel along the same steps that the agents really took.
import * as T from './vendor/three.js';
import { el, wait, calm } from './lib.js';

const GREEN = 0x5cc79a, AMBER = 0xf0c36d, GREY = 0x8aa39a, BLUE = 0x7fb6e8;
// id: [x, z, kind, colour, label]
const NODES = {
  message: [-8.2, 0, 'card', 0xd9f0e4, 'Message or question'], orchestrator: [-5.4, 0, 'hub', AMBER, 'Orchestrator'],
  reader: [-2.6, 0, 'robot', GREEN, 'Reader'], calendar: [.4, 0, 'robot', GREEN, 'Calendar Resolver'], verifier: [3.4, 0, 'robot', GREEN, 'Verifier'],
  tool: [.4, 3.5, 'tool', BLUE, 'Calendar tool'], gate: [6.2, 0, 'gate', AMBER, 'Evidence gate'],
  save: [9, -2, 'disc', GREEN, 'Save'], ask: [9, 0, 'disc', AMBER, 'Ask'], ignore: [9, 2, 'disc', GREY, 'Ignore'],
  assistant: [-1.2, -5, 'robot', BLUE, 'Assistant'], notes: [2.2, -5, 'shelf', BLUE, 'Notes and deadlines'], answer: [5.4, -5, 'disc', BLUE, 'Answer'],
  planner: [-3.6, 3.5, 'tool', AMBER, 'Study planner'],
};
const LINKS = ['message orchestrator', 'orchestrator reader', 'reader calendar', 'calendar tool', 'calendar verifier', 'verifier gate', 'gate save', 'gate ask', 'gate ignore', 'orchestrator assistant', 'assistant notes', 'assistant answer', 'orchestrator planner', 'verifier reader loop'];

const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .45, metalness: .1, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const n = new T.Mesh(g, m); n.position.set(x, y, z); n.castShadow = true; return n; };
function build(kind, color) {
  const g = new T.Group(), main = mat(color, { emissive: color, emissiveIntensity: .06 });
  if (kind === 'robot') {
    g.add(mesh(new T.CapsuleGeometry(.42, .5, 6, 20), main, 0, .85), mesh(new T.SphereGeometry(.38, 28, 20), mat(0xeef6f2), 0, 1.75));
    g.add(mesh(new T.BoxGeometry(.5, .2, .16), mat(0x0c1f19, { roughness: .2 }), 0, 1.78, .3));
    for (const s of [-.11, .11]) g.add(mesh(new T.SphereGeometry(.045, 10, 8), new T.MeshBasicMaterial({ color }), s, 1.78, .39));
    g.add(mesh(new T.CylinderGeometry(.02, .02, .25), mat(0xeef6f2), 0, 2.2), mesh(new T.SphereGeometry(.07, 12, 10), main, 0, 2.35));
  } else if (kind === 'hub') {
    const o = mesh(new T.OctahedronGeometry(.68), main, 0, 1.15); o.userData.spin = .5; g.add(o, mesh(new T.CylinderGeometry(.5, .62, .25, 32), mat(0x2c493d), 0, .12));
  } else if (kind === 'gate') {
    for (const z of [-.75, .75]) g.add(mesh(new T.BoxGeometry(.28, 2.1, .28), main, 0, 1.05, z));
    g.add(mesh(new T.BoxGeometry(.34, .3, 1.9), main, 0, 2.2)); const bar = mesh(new T.BoxGeometry(.1, .12, 1.3), mat(AMBER, { emissive: AMBER, emissiveIntensity: .3 }), 0, .9); g.add(bar); g.userData.bar = bar;
  } else if (kind === 'tool') {
    g.add(mesh(new T.BoxGeometry(1.05, .85, .18), mat(0xeef6f2), 0, .85), mesh(new T.BoxGeometry(1.05, .22, .2), main, 0, 1.2, .01));
    for (let i = 0; i < 8; i++) g.add(mesh(new T.BoxGeometry(.13, .11, .04), mat(i === 5 ? color : 0xa9bbb2), -.33 + (i % 4) * .22, .9 - Math.floor(i / 4) * .22, .11));
    g.add(mesh(new T.CylinderGeometry(.4, .5, .3, 32), mat(0x2c493d), 0, .15));
  } else if (kind === 'shelf') {
    for (let i = 0; i < 5; i++) g.add(mesh(new T.BoxGeometry(.17, .75 + (i % 3) * .13, .55), mat([0xeef6f2, color, 0xd9f0e4, 0x4f86b8, 0xeef6f2][i]), -.42 + i * .21, .68 + (i % 3) * .065));
    g.add(mesh(new T.BoxGeometry(1.25, .2, .75), mat(0x2c493d), 0, .2));
  } else if (kind === 'card') g.add(mesh(new T.BoxGeometry(1.1, .75, .1), main, 0, 1), mesh(new T.ConeGeometry(.16, .3, 4), main, -.35, .52), mesh(new T.BoxGeometry(.7, .07, .02), mat(0x1b6249), 0, 1.12, .07), mesh(new T.BoxGeometry(.5, .07, .02), mat(0x1b6249), -.1, .92, .07));
  else g.add(mesh(new T.CylinderGeometry(.55, .62, .22, 40), main, 0, .11));
  g.userData.main = main;
  return g;
}

export function createStage(onPick) {
  const box = el('div', { style: 'position:absolute;inset:0' }), caption = el('p', { class: 'caption' }, 'Ready.');
  let r;
  try { r = new T.WebGLRenderer({ antialias: true }); } catch {
    box.append(el('p', { class: 'fallback' }, 'This browser cannot show 3D. The steps still appear as text.'), caption);
    return { box, mount: s => s.append(box), highlight() {}, async play(steps) { for (const s of steps) { caption.textContent = s.text; s.show?.(); await wait(900); } }, stop() {}, active: () => {} };
  }
  r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
  box.append(r.domElement);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(34, 2, .1, 100);
  scene.background = new T.Color(0x0b2019); scene.fog = new T.Fog(0x0b2019, 26, 48);
  scene.add(new T.HemisphereLight(0xdff5ea, 0x14281f, 1.7));
  const sun = new T.DirectionalLight(0xfff2d8, 2.4); sun.position.set(-5, 12, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 9, bottom: -9 }); scene.add(sun);
  const floor = new T.Mesh(new T.CircleGeometry(40, 64), mat(0x10342a, { roughness: .95 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const crew = new T.Mesh(new T.PlaneGeometry(8.2, 2.6), new T.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: .09 })); crew.rotation.x = -Math.PI / 2; crew.position.set(.4, .012, 0); scene.add(crew);

  const nodes = {}, tags = {}, paths = {};
  for (const [id, [x, z, kind, color, label]] of Object.entries(NODES)) {
    const g = build(kind, color); g.position.set(x, 0, z); g.userData.id = id; scene.add(g); nodes[id] = g;
    tags[id] = el('span', { class: 'tag' }, label); box.append(tags[id]);
  }
  for (const l of LINKS) {
    const [a, b, loop] = l.split(' '), p = nodes[a].position, q = nodes[b].position, mid = p.clone().lerp(q, .5);
    if (loop) mid.z += 2.1; else mid.y = 0;
    const curve = new T.QuadraticBezierCurve3(p.clone().setY(.03), mid.setY(.03), q.clone().setY(.03));
    const line = new T.Line(new T.BufferGeometry().setFromPoints(curve.getPoints(40)), loop ? new T.LineDashedMaterial({ color: 0xf0c36d, dashSize: .22, gapSize: .14, transparent: true, opacity: .8 }) : new T.LineBasicMaterial({ color: 0x7fa796, transparent: true, opacity: .75 }));
    if (loop) line.computeLineDistances();
    scene.add(line); paths[`${a} ${b}`] = curve;
  }
  const packet = mesh(new T.BoxGeometry(.42, .28, .06), new T.MeshBasicMaterial({ color: 0xffffff })); packet.visible = false; scene.add(packet);
  const glow = new T.PointLight(0xffe2a0, 0, 6); scene.add(glow);
  scene.traverse(n => { if (n.isMesh && n !== floor && n !== crew && n !== packet) n.receiveShadow = true; });

  const controls = new T.OrbitControls(cam, r.domElement);
  Object.assign(controls, { enableDamping: true, enableZoom: false, enablePan: false, minPolarAngle: .35, maxPolarAngle: 1.35 });
  controls.target.set(.4, .5, -.5);
  let W = 0, H = 0, alive = true, lit = null, run = 0;
  function size() {
    W = box.clientWidth; H = box.clientHeight; if (!W || !H) return;
    r.setSize(W, H); cam.aspect = W / H;
    if (cam.aspect < 1) controls.target.x = -.6;
    const dist = cam.aspect < 1 ? 30 : Math.max(17.5, 36 / cam.aspect + 1), dir = cam.position.clone().sub(controls.target);
    if (dir.length() < 2) dir.set(...(cam.aspect < 1 ? [-1, 1.25, .1] : [-.05, .95, 1])); else dir.normalize();
    cam.position.copy(controls.target).addScaledVector(dir.normalize(), dist); scene.fog.near = dist + 8; scene.fog.far = dist + 32; cam.updateProjectionMatrix();
  }
  cam.position.copy(controls.target);
  new ResizeObserver(size).observe(box);
  const v = new T.Vector3(), clock = new T.Clock();
  function frame() {
    requestAnimationFrame(frame);
    if (!alive || !W || !box.offsetParent) return;
    const t = clock.getElapsedTime(); controls.update();
    for (const [id, g] of Object.entries(nodes)) {
      const on = id === lit, m = g.userData.main;
      m.emissiveIntensity += ((on ? .55 : .06) - m.emissiveIntensity) * .12;
      if (!calm) { g.position.y = on ? Math.abs(Math.sin(t * 5)) * .16 : 0; g.children.forEach(c => { if (c.userData.spin) c.rotation.y = t * c.userData.spin; }); }
      const tall = { robot: 2.65, gate: 2.7, hub: 2.1 }[NODES[id][2]] || 1.7;
      v.set(g.position.x, NODES[id][2] === 'disc' ? .75 : tall, g.position.z).project(cam);
      const side = W < 500 && id === 'gate' ? 1 : 0;      // on a phone the gate's label would sit under Save, Ask and Ignore
      tags[id].style.transform = `translate(${(v.x + 1) / 2 * W + side * 66}px,${(1 - v.y) / 2 * H + side * 28 - (id === 'gate' && W >= 500 && W < 800 ? 16 : 0)}px) translate(-50%,-50%)`;
    }
    r.render(scene, cam);
  }
  frame();
  let down;
  r.domElement.addEventListener('pointerdown', e => (down = [e.clientX, e.clientY]));
  r.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const b = r.domElement.getBoundingClientRect(), ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam);
    let n = ray.intersectObjects(Object.values(nodes), true)[0]?.object;
    while (n && !n.userData.id) n = n.parent;
    if (n) onPick(n.userData.id);
  });
  const highlight = id => { lit = id; for (const k in tags) tags[k].classList.toggle('on', k === id); };
  function gate(state) {
    const bar = nodes.gate.userData.bar, c = { open: GREEN, shut: 0xe5584c }[state] || AMBER;
    bar.material.color.set(c); bar.material.emissive.set(c); bar.position.y = state === 'open' ? 1.95 : .9;
  }
  async function travel(from, to, mine, color = 0xffffff) {
    const back = !paths[`${from} ${to}`], c = paths[`${from} ${to}`] || paths[`${to} ${from}`]; if (!c) return;
    packet.material.color.set(color); packet.visible = true; glow.intensity = 14;
    const ms = calm ? 1 : 750, t0 = performance.now();
    for (let k = 0; k < 1 && mine === run;) {
      k = Math.min(1, (performance.now() - t0) / ms); const e = k * k * (3 - 2 * k);
      c.getPoint(back ? 1 - e : e, packet.position); packet.position.y = .95 + Math.sin(e * Math.PI) * .7; packet.rotation.y = e * Math.PI * 2; glow.position.copy(packet.position);
      await new Promise(f => document.hidden ? setTimeout(f, 16) : requestAnimationFrame(f));
    }
    packet.visible = false; glow.intensity = 0;
  }
  /** steps: {from?, to, text, gate?, color?, hold?, show?}. Returns false if another play took over. */
  async function play(steps) {
    const mine = ++run; gate();
    for (const s of steps) {
      if (s.from) await travel(s.from, s.to, mine, s.color);
      if (mine !== run) { s.show?.(); continue; }
      highlight(s.to); if (s.gate) gate(s.gate); caption.textContent = s.text; s.show?.();
      await wait(calm ? 250 : s.hold || 1000);
    }
    if (mine === run) highlight(null);
    return mine === run;
  }
  box.append(caption);
  return { box, mount: s => { if (box.parentNode !== s) s.append(box); size(); }, highlight, play, say: t => (caption.textContent = t), stop: () => { run++; highlight(null); }, active: b => (alive = b) };
}
