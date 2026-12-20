// 3D-Betrachter für Mixamo-Figuren mit aufgezeichneten Boxbewegungen (three.js r160).
// mount(el, cfg, onTime) baut in `el` eine Ring-Szene und spielt den Clip `cfg.file` auf der Figur `cfg.character` ab.
// cfg: { character, file, mirror, speed, inPlace, yaw, pitch, dist, loop: [start, end] in Sekunden }
import * as THREE from 'three';
import { FBXLoader } from './lib/three/examples/jsm/loaders/FBXLoader.js';
import * as SkeletonUtils from './lib/three/examples/jsm/utils/SkeletonUtils.js';
import { GLTFLoader } from './lib/three/examples/jsm/loaders/GLTFLoader.js';

const loader = new FBXLoader();
const cache = new Map();
const load = url => {
  if (!cache.has(url)) cache.set(url, loader.loadAsync(encodeURI(url)));
  return cache.get(url);
};
const VIEWS = { schraeg: [-35, 12], seite: [-90, 6], vorne: [0, 8], hinten: [180, 12], oben: [-35, 78] };

function buildRing(scene) {
  const sides = []; // Seile und Ecken, die ausgeblendet werden, wenn sie zwischen Kamera und Figur liegen
  const std = (color, rough = 0.8, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const add = (geo, mat, x, y, z, shadow) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    if (shadow) m.castShadow = true;
    scene.add(m);
    return m;
  };
  // Hallenboden und Ringpodest mit blauem Ringboden
  add(new THREE.PlaneGeometry(60, 60), std(0x07090e, 1), 0, -0.9, 0).rotation.x = -Math.PI / 2;
  add(new THREE.BoxGeometry(7, 0.9, 7), std(0x10131a, 0.9), 0, -0.46, 0);
  add(new THREE.BoxGeometry(6.4, 0.04, 6.4), std(0x15398f, 0.9), 0, -0.02, 0);
  const logo = add(new THREE.RingGeometry(1.15, 1.22, 64), std(0xffffff, 0.9), 0, 0.003, 0);
  logo.rotation.x = -Math.PI / 2;
  logo.material.transparent = true;
  logo.material.opacity = 0.35;
  // Ecken mit Polstern, vier Seile pro Seite
  const c = 2.95;
  [[-c, -c, 0xc8202c], [c, c, 0x2a4fc0], [-c, c, 0xe8e8e8], [c, -c, 0xe8e8e8]].forEach(([x, z, col]) => {
    const n = new THREE.Vector2(x, z).normalize();
    [add(new THREE.CylinderGeometry(0.06, 0.06, 1.55, 16), std(0x8a9099, 0.4, 0.7), x, 0.77, z, true),
      add(new THREE.BoxGeometry(0.28, 1.2, 0.28), std(col, 0.6), x * 0.975, 0.85, z * 0.975, true)].forEach(m => sides.push({ m, n, lim: 0.55 }));
  });
  [[0.45, 0xc8202c], [0.75, 0xe8e8e8], [1.05, 0x2a4fc0], [1.35, 0xc8202c]].forEach(([h, col]) => {
    const g = new THREE.CylinderGeometry(0.022, 0.022, c * 2, 10);
    [[0, -c, true], [0, c, true], [-c, 0, false], [c, 0, false]].forEach(([x, z, alongX]) => {
      const r = add(g, std(col, 0.6), x, h, z);
      if (alongX) r.rotation.z = Math.PI / 2; else r.rotation.x = Math.PI / 2;
      sides.push({ m: r, n: new THREE.Vector2(x, z).normalize(), lim: 0.2 });
    });
  });
  // Publikum als unscharfe Lichtpunkte im Dunkeln
  const n = 420, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = 11 + Math.random() * 9;
    pos[i * 3] = Math.cos(a) * d; pos[i * 3 + 1] = 0.3 + Math.random() * 5.5; pos[i * 3 + 2] = Math.sin(a) * d;
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x9fb4ff, size: 0.16, transparent: true, opacity: 0.55, fog: false })));
  // Licht: Scheinwerfer von oben, blaues Gegenlicht, weiches Grundlicht
  scene.add(new THREE.HemisphereLight(0xaebcff, 0x0a0c12, 1.1));
  const spot = new THREE.SpotLight(0xffffff, 300, 30, 0.55, 0.6, 2);
  spot.position.set(1.2, 7.5, 2.2);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.bias = -0.0004;
  scene.add(spot, spot.target);
  const rim = new THREE.DirectionalLight(0x5f8cff, 1.6);
  rim.position.set(-3, 3.5, -4);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffe2c4, 0.7);
  fill.position.set(-4, 2.5, 4);
  scene.add(fill);
  return sides;
}

export function mount(el, cfg, onTime) {
  cfg = cfg || {};
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const cv = renderer.domElement;
  cv.style.cssText = 'display:block;width:100%;height:auto;border-radius:10px;touch-action:pan-y;cursor:grab';
  el.appendChild(cv);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070c);
  scene.fog = new THREE.Fog(0x05070c, 10, 26);
  const sides = buildRing(scene);
  const cam = new THREE.PerspectiveCamera(30, 1.6, 0.1, 80);
  const v = {
    el, yaw: cfg.yaw ?? VIEWS.schraeg[0], pitch: cfg.pitch ?? VIEWS.schraeg[1], dist: cfg.dist || 5.4,
    playing: true, slow: true, dur: 0, ready: false, error: null, mixer: null, action: null,
    view(name) { const p = VIEWS[name]; if (p) { v.yaw = p[0]; v.pitch = p[1]; } },
    seek(frac) { if (v.action) { v.action.time = lo + (hi - lo) * Math.max(0, Math.min(1, frac)); v.mixer.update(0); } },
    dispose() { dead = true; renderer.dispose(); cv.remove(); }
  };
  let dead = false, lo = 0, hi = 0, drag = null, w = 0, last = performance.now();
  const target = new THREE.Vector3(0, 1.0, 0);

  if (cfg.character && cfg.file) {
    Promise.all([load(cfg.character), load(cfg.file)]).then(([chr, clipSrc]) => {
      if (dead) return;
      const model = SkeletonUtils.clone(chr);
      model.scale.setScalar(0.01); // Mixamo liefert Zentimeter
      if (cfg.mirror) model.scale.x *= -1;
      model.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.frustumCulled = false;
        if (cfg.mirror) [].concat(o.material).forEach(m => { m.side = THREE.DoubleSide; });
      });
      scene.add(model);
      let clip = (clipSrc.animations || [])[0] || (chr.animations || [])[0];
      if (!clip) throw new Error('Datei enthält keine Bewegung');
      clip = clip.clone();
      if (cfg.inPlace) clip.tracks.forEach(t => { // Figur an Ort halten: seitliche Bewegung der Hüfte einfrieren
        if (!/Hips\.position$/.test(t.name)) return;
        for (let i = 3; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
      });
      v.dur = clip.duration;
      lo = cfg.loop ? cfg.loop[0] : 0;
      hi = cfg.loop ? Math.min(cfg.loop[1], clip.duration) : clip.duration;
      v.mixer = new THREE.AnimationMixer(model);
      v.action = v.mixer.clipAction(clip);
      v.action.play();
      v.action.time = lo;
      v.ready = true;
    }).catch(e => { v.error = String(e && e.message || e); console.warn('3D-Modell konnte nicht geladen werden:', e); });
  }

  cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    v.yaw -= (e.clientX - drag[0]) * 0.45;
    if (e.pointerType === 'mouse') v.pitch = Math.max(2, Math.min(85, v.pitch + (e.clientY - drag[1]) * 0.3));
    drag = [e.clientX, e.clientY];
  });
  ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, () => { drag = null; }));

  function frame(now) {
    if (dead) return;
    if (!el.isConnected) { v.dispose(); return; }
    requestAnimationFrame(frame);
    const cw = el.clientWidth;
    if (cw && cw !== w) { w = cw; renderer.setSize(w, Math.round(w / 1.6), false); }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (v.ready) {
      if (v.playing) {
        v.mixer.update(dt * (v.slow ? 0.3 : 1) * (cfg.speed || 1));
        if (v.action.time >= hi - 0.001 || v.action.time < lo) { v.action.time = lo; v.mixer.update(0); }
      }
      if (onTime && hi > lo) onTime((v.action.time - lo) / (hi - lo));
    }
    const y = v.yaw * Math.PI / 180, p = v.pitch * Math.PI / 180;
    cam.position.set(target.x + v.dist * Math.sin(y) * Math.cos(p), target.y + v.dist * Math.sin(p), target.z + v.dist * Math.cos(y) * Math.cos(p));
    cam.lookAt(target);
    const cd = new THREE.Vector2(Math.sin(y), Math.cos(y));
    sides.forEach(o => { o.m.visible = o.n.dot(cd) < o.lim; });
    renderer.render(scene, cam);
  }
  requestAnimationFrame(frame);
  return v;
}

/* ===================================================================================================
   Eigene 3D-Figur: wird aus den Gelenkpunkten der App (Pixel-Einheiten, x vorne, y oben, z rechts)
   jedes Bild neu aufgebaut. Rumpf und Hose sind verformbare Hüllen, die sich mit Hüfte und Schultern verdrehen.
   =================================================================================================== */
const K = 1 / 145, UP = new THREE.Vector3(0, 1, 0);
const V3 = p => new THREE.Vector3((p[0] - 268) * K, p[1] * K, p[2] * K);

function stripeTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 16;
  const g = c.getContext('2d'); g.fillStyle = '#f6f6f6'; g.fillRect(0, 0, 256, 16);
  g.fillStyle = '#d2262b'; for (let i = 0; i < 8; i++) g.fillRect(i * 32, 0, 16, 16);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
function shortsTex(red) { // schwarze Hose mit seitlichem Streifen
  const c = document.createElement('canvas'); c.width = 256; c.height = 16;
  const g = c.getContext('2d'); g.fillStyle = '#151618'; g.fillRect(0, 0, 256, 16); g.fillStyle = red ? '#d2262b' : '#e8e8e8'; g.fillRect(58, 0, 12, 16); g.fillRect(186, 0, 12, 16);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
function starTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 48;
  const g = c.getContext('2d'); g.fillStyle = '#1c3f9e'; g.fillRect(0, 0, 512, 48); g.fillStyle = '#ffffff';
  for (let i = 0; i < 12; i++) { const x = 21 + i * 42.7, y = 24; g.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 4 : 10, a = k * Math.PI / 5 - Math.PI / 2; g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

const gA = (th, c, w) => { const d = Math.atan2(Math.sin(th - c), Math.cos(th - c)); return Math.exp(-(d * d) / (w * w)); };
const HP = Math.PI / 2;
const muscle = (th, m) => 1 + m[0] * gA(th, HP, 0.11) + m[1] * (gA(th, HP - 0.52, 0.34) + gA(th, HP + 0.52, 0.34)) + m[2] * gA(th, -HP, 0.11) + m[3] * (gA(th, -HP - 0.78, 0.45) + gA(th, -HP + 0.78, 0.45)) + m[4] * (gA(th, 0, 0.5) + gA(th, Math.PI, 0.5));
// Hülle aus elliptischen Ringen (Rumpf, Hose): jeder Ring hat Mittelpunkt c, Querachse u, Halbachsen a (Breite) und b (Tiefe)
function makeLoft(nr, mat, N = 32) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(nr * (N + 1) * 3), uv = new Float32Array(nr * (N + 1) * 2), idx = [];
  for (let r = 0; r < nr; r++) for (let s = 0; s <= N; s++) { uv[(r * (N + 1) + s) * 2] = s / N; uv[(r * (N + 1) + s) * 2 + 1] = r / (nr - 1); }
  for (let r = 0; r < nr - 1; r++) for (let s = 0; s < N; s++) { const a = r * (N + 1) + s, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  const f = new THREE.Vector3();
  mesh.setRings = rings => {
    rings.forEach((R, r) => {
      if (R.f) f.copy(R.f); else f.crossVectors(UP, R.u).normalize();
      for (let s = 0; s <= N; s++) {
        const th = s / N * Math.PI * 2 - Math.PI / 2, mu = R.m ? muscle(th, R.m) : 1, cx = Math.cos(th) * R.a * K * mu, sz = Math.sin(th) * (Math.sin(th) > 0 ? R.b : (R.bb || R.b)) * K * mu, o = (r * (N + 1) + s) * 3;
        pos[o] = R.c.x + R.u.x * cx + f.x * sz; pos[o + 1] = R.c.y + R.u.y * cx + f.y * sz; pos[o + 2] = R.c.z + R.u.z * cx + f.z * sz;
      }
    });
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    // Naht glätten: erste und letzte Spalte teilen sich die Normale
    const n = geo.attributes.normal.array;
    for (let r = 0; r < nr; r++) { const a = r * (N + 1) * 3, b = (r * (N + 1) + N) * 3; for (let k = 0; k < 3; k++) { const m = (n[a + k] + n[b + k]) / 2; n[a + k] = n[b + k] = m; } }
  };
  return mesh;
}

function makeFighter(scene, style) {
  const g = new THREE.Group(); scene.add(g);
  const ups = [], shadow = style !== 'ghost';
  const mat = (c, r = 0.6, x) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r }, x));
  let m, one = null;
  if (style === 'me') m = {
    skin: mat(0xc98a64, 0.55), shorts: mat(0xffffff, 0.85, { map: stripeTex(), side: THREE.DoubleSide }), band: mat(0xffffff, 0.7, { map: starTex(), side: THREE.DoubleSide }),
    boot: mat(0xf3f3f3, 0.45), trim: mat(0xc8202c, 0.5), hair: mat(0x15100d, 0.95), gl: mat(0xd6281c, 0.28), gr: mat(0x2776d8, 0.28), cuff: mat(0xf4f4f4, 0.6), dark: mat(0x1b140f, 0.8), torso: mat(0xc98a64, 0.55, { side: THREE.DoubleSide })
  }; else {
    one = mat(style === 'opp' ? 0x4d576b : 0x9aa6c0, 0.75, { transparent: true, opacity: style === 'opp' ? 1 : 0.2, depthWrite: style === 'opp', side: THREE.DoubleSide });
    m = { skin: one, shorts: one, band: one, boot: one, trim: one, hair: one, gl: one, gr: one, cuff: one, dark: one, torso: one };
  }
  const add = (geo, mt) => { const x = new THREE.Mesh(geo, mt); x.castShadow = shadow; x.frustumCulled = false; g.add(x); return x; };
  const J = n => q => q[n], M = (a, b, t) => q => q[a].clone().lerp(q[b], t);
  const dir = new THREE.Vector3();
  const place = (x, A, B) => { dir.subVectors(B, A); const L = dir.length() || 1e-4; x.position.copy(A).addScaledVector(dir, 0.5); x.scale.set(1, L, 1); x.quaternion.setFromUnitVectors(UP, dir.multiplyScalar(1 / L)); };
  const limb = (a, b, r1, r2, mt) => { const x = add(new THREE.CylinderGeometry(r2 * K, r1 * K, 1, 32, 1, true), mt); ups.push(q => place(x, a(q), b(q))); };
  // Glied mit weichem Dickenverlauf (Profil: [Anteil der Länge, Radius]) – eine einzige glatte Fläche
  const prof = (a, b, pts, mt) => { const c = new THREE.SplineCurve(pts.map(q => new THREE.Vector2(q[1] * K, q[0]))), lp = c.getPoints(22).map(v => new THREE.Vector2(Math.max(v.x, 0.001), v.y - 0.5));
    const x = add(new THREE.LatheGeometry(lp, 32), mt); ups.push(q => place(x, a(q), b(q))); };
  const sph = (p, r, mt, sc) => { const x = add(new THREE.SphereGeometry(r * K, 32, 22), mt); if (sc) x.scale.set(sc[0], sc[1], sc[2]); ups.push(q => x.position.copy(p(q))); return x; };
  // Muskelbauch: längliches Ellipsoid entlang eines Gliedes
  const ell = (a, b, t, r, lenFrac, mt, off) => { const x = add(new THREE.SphereGeometry(1, 18, 12), mt); ups.push(q => { const A = a(q), B = b(q); dir.subVectors(B, A); const L = dir.length() || 1e-4; x.position.copy(A).addScaledVector(dir, t); if (off) x.position.add(off(q)); x.quaternion.setFromUnitVectors(UP, dir.clone().multiplyScalar(1 / L)); x.scale.set(r * K, L * lenFrac, r * K); }); };
  const sk = m.skin;
  // Beine
  [['LP', 'LK', 'LF', 'LT'], ['RP', 'RK', 'RF', 'RT']].forEach(([h, k, f, t]) => {
    prof(J(h), J(k), [[0, 16.6], [0.25, 18], [0.5, 16.4], [0.8, 12.9], [1, 11.1]], sk); sph(J(k), 11.1, sk);
    prof(J(k), J(f), [[0, 11.1], [0.2, 13], [0.42, 12], [0.72, 8.8], [1, 7.5]], sk);
    limb(M(k, f, 0.6), J(f), 10.2, 8.8, m.boot); limb(M(k, f, 0.565), M(k, f, 0.61), 10.7, 10.7, m.trim);
    sph(J(f), 8.8, m.boot); limb(J(f), J(t), 8.8, 7.6, m.boot); sph(J(t), 7.6, m.boot, [1, 0.85, 1]);
    limb(J(h), M(h, k, 0.56), 19.8, 18.8, m.shorts);
  });
  // Rumpf und Hose als verformbare Hüllen
  const SUB = 4, torso = makeLoft(6 * SUB + 1, m.torso, 40), pants = makeLoft(2 * SUB + 1, m.shorts, 40), band = makeLoft(2, m.band, 40);
  const smooth = rings => { const out = [], cr = (a, b, c, d, t) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
    for (let i = 0; i < rings.length - 1; i++) { const A = rings[Math.max(0, i - 1)], B = rings[i], C = rings[i + 1], D = rings[Math.min(rings.length - 1, i + 2)];
      for (let k = 0; k < SUB; k++) { const t = k / SUB; out.push({ c: new THREE.Vector3(cr(A.c.x, B.c.x, C.c.x, D.c.x, t), cr(A.c.y, B.c.y, C.c.y, D.c.y, t), cr(A.c.z, B.c.z, C.c.z, D.c.z, t)), u: B.u.clone().lerp(C.u, t).normalize(), a: cr(A.a, B.a, C.a, D.a, t), b: cr(A.b, B.b, C.b, D.b, t), bb: cr(A.bb || A.b, B.bb || B.b, C.bb || C.b, D.bb || D.b, t) }); } }
    out.push(rings[rings.length - 1]); return out; };
  [torso, pants, band].forEach(x => { x.castShadow = shadow; g.add(x); });
  ups.push(q => {
    const hipC = q.LP.clone().lerp(q.RP, 0.5), uH = q.RP.clone().sub(q.LP).normalize().multiplyScalar(q.sg), wC = q.LW.clone().lerp(q.RW, 0.5), uW = q.RW.clone().sub(q.LW).normalize().multiplyScalar(q.sg);
    const shC = q.LS.clone().lerp(q.RS, 0.5), uS = q.RS.clone().sub(q.LS).normalize().multiplyScalar(q.sg), up = (c, d) => c.clone().addScaledVector(UP, d * K), mixU = t => uW.clone().lerp(uS, t).normalize();
    torso.setRings(smooth([
      { c: up(hipC, 6), u: uH, a: 24.5, b: 14.5, bb: 16.5 }, { c: wC, u: uW, a: 22, b: 13.8, bb: 13.8 }, { c: wC.clone().lerp(shC, 0.4), u: mixU(0.45), a: 30, b: 16.8, bb: 16.5 },
      { c: wC.clone().lerp(shC, 0.72), u: mixU(0.9), a: 39, b: 21.5, bb: 18.5 }, { c: up(shC, -4), u: uS, a: 40, b: 17.5, bb: 17 }, { c: up(shC, 9), u: uS, a: 30, b: 13, bb: 15 }, { c: q.N.clone().lerp(shC, 0.2), u: uS, a: 13.5, b: 11.5 }]));
    pants.setRings(smooth([{ c: up(hipC, 15), u: uH, a: 25.5, b: 15.5, bb: 16.5 }, { c: up(hipC, 0), u: uH, a: 28, b: 16.5, bb: 18 }, { c: up(hipC, -17), u: uH, a: 28, b: 15.5, bb: 16.5 }]));
    band.setRings([{ c: up(hipC, 21), u: uH, a: 25.5, b: 15.2, bb: 16 }, { c: up(hipC, 9), u: uH, a: 26.8, b: 16.4, bb: 17.4 }]);
  });
  sph(J('LS'), 15, sk, [1, 1.08, 1.12]); sph(J('RS'), 15, sk, [1, 1.08, 1.12]);
  // Arme mit Bizeps, Handschuh und Manschette
  [['LS', 'LE', 'LH', m.gl], ['RS', 'RE', 'RH', m.gr]].forEach(([s, e, h, gm]) => {
    prof(J(s), J(e), [[0, 13.6], [0.3, 14.9], [0.55, 13.6], [0.85, 10.3], [1, 9.7]], sk); sph(J(e), 9.7, sk);
    prof(J(e), J(h), [[0, 9.7], [0.2, 11.6], [0.5, 10.3], [0.85, 8.1], [1, 7.6]], sk);
    limb(M(e, h, 0.66), M(e, h, 0.88), 9.2, 10.6, m.cuff);
    const gl = add(new THREE.SphereGeometry(15.5 * K, 32, 22), gm);
    ups.push(q => { dir.subVectors(q[h], q[e]).normalize(); gl.position.copy(q[h]).addScaledVector(dir, 5 * K); gl.quaternion.setFromUnitVectors(UP, dir); gl.scale.set(1, 1.28, 1.08); });
  });
  // Hals und Kopf (schaut in Richtung Nase)
  limb(J('N'), J('H'), 11.4, 10, sk);
  const head = new THREE.Group(); g.add(head);
  const hd = (geo, mt, x, y, z, sc) => { const o = new THREE.Mesh(geo, mt); o.position.set(x * K, y * K, z * K); if (sc) o.scale.set(sc[0], sc[1], sc[2]); o.castShadow = shadow; head.add(o); return o; };
  hd(new THREE.SphereGeometry(19.5 * K, 40, 28), sk, 0, 0, 0, [0.93, 1.1, 1]);
  hd(new THREE.SphereGeometry(14.5 * K, 28, 20), sk, 0, -8, 3.5, [0.98, 0.9, 0.98]); // Kiefer, weich in den Kopf übergehend
  hd(new THREE.SphereGeometry(4.6 * K, 12, 10), sk, 0, -3, 19.5, [0.9, 1.2, 1]); // Nase
  [-1, 1].forEach(sx => { hd(new THREE.SphereGeometry(4.2 * K, 10, 8), sk, sx * 18.2, -1, -1, [0.5, 1.2, 0.9]); hd(new THREE.SphereGeometry(2.1 * K, 10, 8), m.dark, sx * 7, 3.5, 17.2); hd(new THREE.BoxGeometry(7.5 * K, 1.8 * K, 2.5 * K), m.dark, sx * 7, 7.6, 17.4).rotation.z = -sx * 0.18; });
  hd(new THREE.SphereGeometry(20.6 * K, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.6), m.hair, 0, 1.5, -1.5, [0.95, 1.1, 1.02]).rotation.x = -0.42;
  ups.push(q => { head.position.copy(q.H); head.lookAt(q.H.clone().add(q.NO.clone().sub(q.H).setY(-0.012))); });
  return {
    group: g,
    update(j, mir) { const q = {}; for (const n in j) q[n] = V3(j[n]); q.sg = mir ? -1 : 1; ups.forEach(u => u(q)); }, // mir: gespiegelte Figur (Rechtsausleger)
    fade(o) { if (one) { one.opacity = o; one.depthWrite = o >= 1; } }
  };
}

// Dunkles Studio wie im Lehrvideo: schwarzer Raum, glänzender Boden, hartes Licht von vorne oben, Gegenlicht
function buildStudio(scene) {
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64), new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.32, metalness: 0.35 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(2.6, 64), new THREE.MeshBasicMaterial({ color: 0x1a1c21, transparent: true, opacity: 0.4 }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.002; scene.add(pool);
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x050506, 0.4));
  const key = new THREE.SpotLight(0xffffff, 230, 30, 0.6, 0.55, 2); key.position.set(-1.5, 6.5, -3.2); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xffffff, 1.5); rim.position.set(2.5, 3.5, 4.5); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xb9c8ff, 0.5); fill.position.set(4, 1.5, -3); scene.add(fill);
  return [];
}

// Standdummy (Torso auf Fuss) mit Trefferzonen, die beim Schlag rot aufleuchten
function makeDummy(scene) {
  const g = new THREE.Group(); scene.add(g);
  const blk = new THREE.MeshStandardMaterial({ color: 0x1a1b1f, roughness: 0.45, metalness: 0.1 });
  const zone = () => new THREE.MeshStandardMaterial({ color: 0x8e1414, roughness: 0.5, emissive: 0xff2a1a, emissiveIntensity: 0.25 });
  const zm = { head: zone(), chest: zone(), body: zone() };
  const add = (geo, mt, x, y, z, sc) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); if (sc) o.scale.set(sc[0], sc[1], sc[2]); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  add(new THREE.CylinderGeometry(0.3, 0.34, 0.3, 40), blk, 0, 0.15, 0);
  add(new THREE.TorusGeometry(0.325, 0.014, 10, 48), zm.chest, 0, 0.2, 0).rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.045, 0.045, 0.75, 16), new THREE.MeshStandardMaterial({ color: 0x55585f, roughness: 0.35, metalness: 0.8 }), 0, 0.62, 0);
  const prof = [[0.02, 0], [0.15, 0.02], [0.17, 0.14], [0.16, 0.3], [0.19, 0.46], [0.215, 0.56], [0.2, 0.64], [0.11, 0.7], [0.065, 0.74], [0.06, 0.8]].map(q => new THREE.Vector2(q[0], q[1]));
  add(new THREE.LatheGeometry(prof, 40), blk, 0, 0.92, 0, [0.82, 1, 1.25]);
  add(new THREE.SphereGeometry(0.11, 32, 22), blk, 0, 1.585, 0, [0.9, 1.12, 1.06]);
  [-1, 1].forEach(sd => add(new THREE.SphereGeometry(0.085, 20, 14), blk, 0, 1.47, sd * 0.25, [1, 0.9, 1.1]));
  // Zonen auf der Vorderseite (zeigt nach -x, zum Boxer)
  add(new THREE.SphereGeometry(0.075, 24, 16), zm.head, -0.062, 1.575, 0, [0.5, 1.05, 0.95]);
  add(new THREE.SphereGeometry(0.13, 28, 18), zm.chest, -0.115, 1.385, 0, [0.42, 0.62, 1.25]);
  add(new THREE.SphereGeometry(0.12, 28, 18), zm.body, -0.105, 1.16, 0, [0.4, 1.25, 0.72]);
  g.position.set(0.56, 0, 0);
  return { group: g, hit(h) { for (const n in zm) zm[n].emissiveIntensity = h && (h.zone === n || (h.zone === 'head' && n === 'chest' && h.low)) ? 0.25 + 3.2 * h.amt : 0.25; } };
}

function makeArrow(scene) {
  const mt = new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.95, depthTest: false });
  const g = new THREE.Group(), shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 10), mt), tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 14), mt);
  g.add(shaft, tip); g.renderOrder = 5; shaft.renderOrder = 5; tip.renderOrder = 5; scene.add(g);
  const d = new THREE.Vector3();
  return { g, set(a, b) { d.subVectors(b, a); const L = d.length(); if (L < 0.12) { g.visible = false; return; } g.visible = true; d.multiplyScalar(1 / L); const s = 0.06, e = L - 0.1; g.position.copy(a); g.quaternion.setFromUnitVectors(UP, d); shaft.position.set(0, (s + e - 0.1) / 2, 0); shaft.scale.set(1, Math.max(0.01, e - 0.1 - s), 1); tip.position.set(0, e - 0.055, 0); } };
}

// Betrachter für die eigene Figur: die App liefert pro Bild den Zustand (Gelenke, Gegner, Pfeile, Markierungen)
export function mountPose(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  const cv = renderer.domElement, ov = document.createElement('canvas');
  el.style.position = 'relative';
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;border-radius:10px';
  ov.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;border-radius:10px;touch-action:pan-y;cursor:grab';
  el.append(cv, ov);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070c); scene.fog = new THREE.Fog(0x05070c, 10, 26);
  const sides = buildRing(scene), cam = new THREE.PerspectiveCamera(30, 1.6, 0.1, 80), dummy = makeDummy(scene);
  const me = makeFighter2(scene, 'me'), opp = makeFighter2(scene, 'opp'), ghost = makeFighter2(scene, 'ghost'), kbell = makeKettlebell(scene);
  let rig = null; // fertig modellierte Figur, wird erst bei Bedarf geladen
  const arrows = [0, 1, 2, 3, 4].map(() => makeArrow(scene));
  const tapeM = new THREE.MeshStandardMaterial({ color: 0xe6c200, roughness: 0.6 }), tape = new THREE.Group();
  tape.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.006, 0.05), tapeM), new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 1.1), tapeM)); scene.add(tape);
  let w = 0, h = 0, dead = false;
  const T = new THREE.Vector3(), tmp = new THREE.Vector3();
  const proj = p => { tmp.copy(p).project(cam); return [(tmp.x + 1) / 2 * w, (1 - tmp.y) / 2 * h]; };
  return {
    render(st, c) {
      if (dead) return;
      const cw = el.clientWidth, ch = el.clientHeight || Math.round(cw / 1.6);
      if (cw && (cw !== w || ch !== h)) { w = cw; h = ch; renderer.setSize(w, h, false); const dpr = Math.min(window.devicePixelRatio || 1, 2); ov.width = w * dpr; ov.height = h * dpr; cam.aspect = w / h; cam.updateProjectionMatrix(); }
      if (!w) return;
      if (st.rig && !rig) rig = makeRigFighter(scene, typeof st.rig === 'string' ? st.rig : undefined);
      const useRig = !!(st.rig && rig && rig.ready);
      me.group.visible = !useRig; if (rig) rig.group.visible = useRig;
      (useRig ? rig : me).update(st.me, st.mir);
      kbell.g.visible = !!st.kb; if (st.kb) kbell.set(V3(st.kb.c), V3(st.kb.h));
      opp.group.visible = !!st.op && !st.dummy; if (st.op && !st.dummy) { opp.update(st.op, st.mir); opp.fade(st.front ? 0.12 : 1); }
      dummy.group.visible = !!st.dummy; if (st.dummy) dummy.hit(st.hit);
      ghost.group.visible = !!st.ghost; if (st.ghost) ghost.update(st.ghost, st.mir);
      arrows.forEach((a, i) => { const q = st.arrows[i]; if (q) a.set(V3(q[0]), V3(q[1])); else a.g.visible = false; });
      tape.visible = !!st.tape; if (st.tape) tape.position.set((st.tape[0] - 268) * K, 0.006, st.tape[1] * K);
      const y = c.yaw * Math.PI / 180, p = Math.min(86, c.pitch + (st.top ? 38 : 0)) * Math.PI / 180, dist = st.top ? 5.2 : 4.15;
      T.set(st.tx != null ? st.tx : st.top ? -0.3 : 0.02, st.ty != null ? st.ty : st.top ? 0.5 : 0.95, 0);
      cam.position.set(T.x - dist * Math.sin(y) * Math.cos(p), T.y + dist * Math.sin(p), T.z - dist * Math.cos(y) * Math.cos(p)); cam.lookAt(T);
      const cd = new THREE.Vector2(cam.position.x, cam.position.z).normalize(); sides.forEach(o => { o.m.visible = o.n.dot(cd) < o.lim; });
      renderer.render(scene, cam);
      // Beschriftungen und Markierungen über dem Bild
      const g = ov.getContext('2d'), s = ov.width / w; g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, w, h);
      const fs = Math.max(11, Math.min(17, w / 42)), rr = Math.max(9, w / 46) * (1 + 0.12 * Math.sin(st.now / 160));
      g.lineWidth = Math.max(2, w / 260); g.strokeStyle = '#ffb020';
      st.rings.forEach(q => { const a = proj(V3(q)); g.beginPath(); g.arc(a[0], a[1], rr, 0, 7); g.stroke(); });
      g.font = `700 ${fs}px -apple-system,Segoe UI,Roboto,sans-serif`; g.textBaseline = 'middle';
      st.marks.forEach((q, n) => { const a = proj(V3(q.p)); g.strokeStyle = '#ffb020'; g.lineWidth = Math.max(2, w / 260); g.beginPath(); g.arc(a[0], a[1], rr, 0, 7); g.stroke();
        const tx = a[0] + (q.left ? -1 : 1) * (rr + 8), ty = a[1] + (n % 2 ? fs * 0.9 : -fs * 0.5); g.textAlign = q.left ? 'right' : 'left'; g.lineWidth = fs * 0.32; g.strokeStyle = 'rgba(5,7,12,.92)'; g.lineJoin = 'round'; g.strokeText(q.text, tx, ty); g.fillStyle = '#ffb020'; g.fillText(q.text, tx, ty); });
      if (w > 380) { g.font = `500 ${fs * 0.8}px -apple-system,Segoe UI,Roboto,sans-serif`; g.textAlign = 'left'; let lx = 12; const ly = h - 14;
        (st.legend || []).forEach(q => { g.fillStyle = q[0]; g.beginPath(); g.arc(lx + 5, ly, 5, 0, 7); g.fill(); g.fillStyle = '#d5dae3'; g.fillText(q[1], lx + 15, ly + 1); lx += 30 + g.measureText(q[1]).width; });
        g.textAlign = 'right'; g.fillStyle = '#8a94a6'; g.fillText('Ziehen = Ansicht drehen', w - 12, ly + 1); }
    },
    dispose() { dead = true; renderer.dispose(); renderer.forceContextLoss(); cv.remove(); ov.remove(); }
  };
}


/* ===================================================================================================
   Anatomische Figur: Rumpf mit Brust-, Bauch- und Rückenmuskulatur, Arme und Beine mit unsymmetrischem
   Querschnitt (Bizeps vorne, Wade hinten, Oberschenkel vorne), geformter Kopf mit Gesicht.
   =================================================================================================== */
// Glied als Hülle mit Querschnitt je Abschnitt: keys = [Anteil, halbe Breite, Tiefe vorne, Tiefe hinten]
function makeTube(keys, mat, R = 18, N = 32) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(R * (N + 1) * 3), idx = [], sec = [];
  for (let r = 0; r < R; r++) { const t = r / (R - 1); let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const A = keys[i], B = keys[i + 1], u = Math.min(1, Math.max(0, (t - A[0]) / (B[0] - A[0]))), w = (1 - Math.cos(u * Math.PI)) / 2; sec.push([1, 2, 3].map(k => A[k] + (B[k] - A[k]) * w)); }
  for (let r = 0; r < R - 1; r++) for (let s = 0; s < N; s++) { const a = r * (N + 1) + s, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.castShadow = true;
  const d = new THREE.Vector3(), rt = new THREE.Vector3(), fr = new THREE.Vector3();
  mesh.set = (A, B, front) => {
    d.subVectors(B, A); const L = d.length() || 1e-4, dn = d.clone().multiplyScalar(1 / L);
    rt.crossVectors(dn, front); if (rt.lengthSq() < 1e-6) rt.crossVectors(dn, UP); if (rt.lengthSq() < 1e-6) rt.set(0, 0, 1); rt.normalize(); fr.crossVectors(rt, dn).normalize();
    for (let r = 0; r < R; r++) { const t = r / (R - 1), q = sec[r], cx = A.x + d.x * t, cy = A.y + d.y * t, cz = A.z + d.z * t;
      for (let s2 = 0; s2 <= N; s2++) { const th = s2 / N * Math.PI * 2, x = Math.cos(th) * q[0] * K, sn = Math.sin(th), z = sn * (sn > 0 ? q[1] : q[2]) * K, o = (r * (N + 1) + s2) * 3;
        pos[o] = cx + rt.x * x + fr.x * z; pos[o + 1] = cy + rt.y * x + fr.y * z; pos[o + 2] = cz + rt.z * x + fr.z * z; } }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    const n = geo.attributes.normal.array; for (let r = 0; r < R; r++) { const a = r * (N + 1) * 3, b = (r * (N + 1) + N) * 3; for (let k = 0; k < 3; k++) { const m2 = (n[a + k] + n[b + k]) / 2; n[a + k] = n[b + k] = m2; } }
  };
  return mesh;
}

function makeFighter2(scene, style = 'me') {
  const g = new THREE.Group(); scene.add(g);
  const ups = [], DS = THREE.DoubleSide;
  let sk = new THREE.MeshPhysicalMaterial({ color: 0xc48a66, roughness: 0.5, sheen: 0.6, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xffc4a4), clearcoat: 0.14, clearcoatRoughness: 0.55, side: DS });
  const mat = (c, r, x) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r }, x));
  const m = { shorts: mat(0xffffff, 0.85, { map: stripeTex(), side: DS }), band: mat(0xffffff, 0.7, { map: starTex(), side: DS }), boot: mat(0xf3f3f3, 0.45), trim: mat(0xc8202c, 0.5), sole: mat(0x2a2a2e, 0.8),
    hair: mat(0x15100d, 0.95), gl: mat(0xd6281c, 0.28), gr: mat(0x2776d8, 0.28), cuff: mat(0xf4f4f4, 0.6), dark: mat(0x1b140f, 0.8), lip: mat(0x8c4c3e, 0.6) };
  let one = null; // Gegner und Vorher-Schatten: einfarbig
  if (style !== 'me') { one = new THREE.MeshStandardMaterial({ color: style === 'opp' ? 0x4d576b : 0x9aa6c0, roughness: 0.75, transparent: true, opacity: style === 'opp' ? 1 : 0.18, depthWrite: style === 'opp', side: DS }); sk = one; for (const n in m) m[n] = one; }
  const add = (geo, mt) => { const x = new THREE.Mesh(geo, mt); x.castShadow = true; x.frustumCulled = false; g.add(x); return x; };
  const J = n => q => q[n], M = (a, b, t) => q => q[a].clone().lerp(q[b], t), dir = new THREE.Vector3();
  const place = (x, A, B) => { dir.subVectors(B, A); const L = dir.length() || 1e-4; x.position.copy(A).addScaledVector(dir, 0.5); x.scale.set(1, L, 1); x.quaternion.setFromUnitVectors(UP, dir.multiplyScalar(1 / L)); };
  const limb = (a, b, r1, r2, mt) => { const x = add(new THREE.CylinderGeometry(r2 * K, r1 * K, 1, 32, 1, true), mt); ups.push(q => place(x, a(q), b(q))); };
  const sph = (p, r, mt, sc) => { const x = add(new THREE.SphereGeometry(r * K, 32, 22), mt); if (sc) x.scale.set(sc[0], sc[1], sc[2]); ups.push(q => x.position.copy(p(q))); return x; };
  const orth = (v, a, b) => { const dn = b.clone().sub(a).normalize(), o = v.clone().addScaledVector(dn, -v.dot(dn)); return o.lengthSq() < 1e-5 ? null : o.normalize(); };
  const tube = (keys, a, b, front) => { const x = makeTube(keys, sk); g.add(x); ups.push(q => x.set(a(q), b(q), front(q))); };
  // Beine: Oberschenkel mit Quadrizeps vorne, Unterschenkel mit Wade hinten
  [['LP', 'LK', 'LF', 'LT'], ['RP', 'RK', 'RF', 'RT']].forEach(([h, k, f, t]) => {
    tube([[0, 16.8, 17, 17], [0.28, 16.8, 19.4, 16.6], [0.6, 14.6, 16.6, 14.6], [0.88, 11.6, 12.4, 11.4], [1, 11, 11.8, 10.6]], J(h), J(k), q => q.fH);
    sph(J(k), 11, sk, [1, 1, 1.06]);
    tube([[0, 11, 11.8, 10.6], [0.24, 11.8, 10.6, 15], [0.5, 10.2, 9.6, 12.4], [0.8, 7.9, 8, 8.4], [1, 7.2, 7.5, 7.5]], J(k), J(f), q => q.fH);
    limb(M(k, f, 0.6), J(f), 10.2, 8.8, m.boot); limb(M(k, f, 0.565), M(k, f, 0.61), 10.7, 10.7, m.trim);
    sph(J(f), 8.8, m.boot); limb(J(f), J(t), 8.8, 7.8, m.boot); sph(J(t), 7.8, m.boot, [1, 0.8, 1.05]);
    limb(J(h), M(h, k, 0.56), 19.8, 18.8, m.shorts);
  });
  // Rumpf mit Muskelzeichnung, Hose, Bund
  const SUB = 4, torso = makeLoft(8 * SUB + 1, sk, 64), pants = makeLoft(2 * SUB + 1, m.shorts, 40), band = makeLoft(2, m.band, 40);
  [torso, pants, band].forEach(x => { x.castShadow = true; g.add(x); });
  const cr = (a, b, c, d, t) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  const smooth = rings => { const out = []; for (let i = 0; i < rings.length - 1; i++) { const A = rings[Math.max(0, i - 1)], B = rings[i], C = rings[i + 1], D = rings[Math.min(rings.length - 1, i + 2)];
      for (let k = 0; k < SUB; k++) { const t = k / SUB; out.push({ c: new THREE.Vector3(cr(A.c.x, B.c.x, C.c.x, D.c.x, t), cr(A.c.y, B.c.y, C.c.y, D.c.y, t), cr(A.c.z, B.c.z, C.c.z, D.c.z, t)), u: B.u.clone().lerp(C.u, t).normalize(), a: cr(A.a, B.a, C.a, D.a, t), b: cr(A.b, B.b, C.b, D.b, t), bb: cr(A.bb, B.bb, C.bb, D.bb, t), m: B.m ? B.m.map((v, n) => cr(A.m[n], v, C.m[n], D.m[n], t)) : null }); } }
    out.push(rings[rings.length - 1]); return out; };
  ups.push(q => {
    const hipC = q.LP.clone().lerp(q.RP, 0.5), uH = q.RP.clone().sub(q.LP).normalize().multiplyScalar(q.sg), wC = q.LW.clone().lerp(q.RW, 0.5), uW = q.RW.clone().sub(q.LW).normalize().multiplyScalar(q.sg);
    const shC = q.LS.clone().lerp(q.RS, 0.5), uS = q.RS.clone().sub(q.LS).normalize().multiplyScalar(q.sg), sp = shC.clone().sub(hipC).normalize(), up = (c, d) => c.clone().addScaledVector(sp, d * K), withF = rs => { rs.forEach(r => { r.f = new THREE.Vector3().crossVectors(sp, r.u).normalize(); }); return rs; }, mixU = t => uW.clone().lerp(uS, t).normalize(), at = t => wC.clone().lerp(shC, t);
    torso.setRings(withF(smooth([
      { c: up(hipC, 6), u: uH, a: 24.5, b: 14.5, bb: 16.5, m: [0, 0, 0, 0, 0] },
      { c: wC, u: uW, a: 22.5, b: 13.6, bb: 13.4, m: [-0.035, 0.03, -0.05, 0.03, -0.02] },
      { c: at(0.22), u: mixU(0.25), a: 25.5, b: 15, bb: 14.6, m: [-0.04, 0.04, -0.06, 0.04, 0] },
      { c: at(0.46), u: mixU(0.55), a: 31.5, b: 17.4, bb: 16.6, m: [-0.035, 0.03, -0.07, 0.06, 0.01] },
      { c: at(0.72), u: mixU(0.9), a: 38.5, b: 21.5, bb: 18.4, m: [-0.07, 0.1, -0.08, 0.08, 0] },
      { c: at(0.9), u: uS, a: 40.5, b: 19, bb: 17.6, m: [-0.035, 0.05, -0.06, 0.06, 0] },
      { c: up(shC, 3), u: uS, a: 37, b: 14.5, bb: 16.4, m: [0, 0, -0.03, 0.04, 0] },
      { c: up(shC, 11), u: uS, a: 24, b: 12, bb: 15, m: [0, 0, -0.02, 0.05, 0] },
      { c: q.N.clone().lerp(shC, 0.15), u: uS, a: 13, b: 11.6, bb: 12, m: [0, 0, 0, 0, 0] }])));
    const R0 = { m: null };
    pants.setRings(withF([{ c: up(hipC, 15), u: uH, a: 25.5, b: 15.5, bb: 17 }, { c: up(hipC, 11), u: uH, a: 26.4, b: 16, bb: 17.6 }, { c: up(hipC, 7), u: uH, a: 27.2, b: 16.3, bb: 18.2 }, { c: up(hipC, 3), u: uH, a: 27.8, b: 16.5, bb: 18.6 }, { c: up(hipC, 0), u: uH, a: 28, b: 16.5, bb: 18.6 },
      { c: up(hipC, -4), u: uH, a: 28, b: 16.4, bb: 18.4 }, { c: up(hipC, -9), u: uH, a: 28, b: 16.2, bb: 17.8 }, { c: up(hipC, -13), u: uH, a: 28, b: 15.8, bb: 17 }, { c: up(hipC, -17), u: uH, a: 28, b: 15.5, bb: 16.5 }]));
    band.setRings(withF([{ c: up(hipC, 21), u: uH, a: 25.5, b: 15.2, bb: 16.6 }, { c: up(hipC, 9), u: uH, a: 26.8, b: 16.4, bb: 18 }]));
  });
  // Arme: Deltamuskel, Bizeps vorne / Trizeps hinten, Unterarm zum Handgelenk schmal, Handschuh mit Daumen
  [['LS', 'LE', 'LH', m.gl], ['RS', 'RE', 'RH', m.gr]].forEach(([s2, e, h, gm]) => {
    const fUp = q => orth(q[h].clone().sub(q[e]), q[s2], q[e]) || orth(UP, q[s2], q[e]) || q.fS, fLo = q => orth(q[s2].clone().sub(q[e]), q[e], q[h]) || orth(UP, q[e], q[h]) || q.fS;
    const delt = add(new THREE.SphereGeometry(1, 28, 20), sk);
    ups.push(q => { dir.subVectors(q[e], q[s2]); const L = dir.length() || 1e-4; dir.multiplyScalar(1 / L); delt.position.copy(q[s2]).addScaledVector(dir, 0.13 * L); delt.quaternion.setFromUnitVectors(UP, dir); delt.scale.set(14.2 * K, 0.3 * L, 14.8 * K); });
    tube([[0, 12.6, 13.6, 13.8], [0.36, 12.2, 15.4, 14], [0.62, 11.6, 13.4, 12.8], [0.9, 9.8, 9.9, 10.2], [1, 9.6, 9.6, 10]], J(s2), J(e), fUp);
    sph(J(e), 9.7, sk);
    tube([[0, 10, 10.4, 10], [0.22, 12, 11.2, 11.2], [0.55, 10.2, 9.6, 9.6], [0.9, 7.9, 7.3, 7.3], [1, 7.6, 7.2, 7.2]], J(e), J(h), fLo);
    limb(M(e, h, 0.66), M(e, h, 0.88), 9.2, 10.6, m.cuff);
    const gl = add(new THREE.SphereGeometry(15.5 * K, 32, 22), gm), th = add(new THREE.SphereGeometry(6.6 * K, 20, 14), gm);
    ups.push(q => { dir.subVectors(q[h], q[e]).normalize(); gl.position.copy(q[h]).addScaledVector(dir, 5 * K); gl.quaternion.setFromUnitVectors(UP, dir); gl.scale.set(1, 1.28, 1.08);
      const f = fLo(q); th.position.copy(q[h]).addScaledVector(dir, 1 * K).addScaledVector(f, 12.5 * K); th.quaternion.copy(gl.quaternion); th.scale.set(1, 1.5, 1); });
  });
  // Hals und Kopf mit Gesicht
  limb(J('N'), J('H'), 11.6, 10.2, sk);
  const head = new THREE.Group(); g.add(head);
  const hd = (geo, mt, x, y, z, sc) => { const o = new THREE.Mesh(geo, mt); o.position.set(x * K, y * K, z * K); if (sc) o.scale.set(sc[0], sc[1], sc[2]); o.castShadow = true; head.add(o); return o; };
  const skull = [[0.1, -24.5], [7, -23], [11.6, -18.5], [14.6, -11.5], [17, -3.5], [18.6, 5], [18, 11], [14.5, 17], [9.5, 20.5], [4.5, 22.3], [0.1, 22.8]].map(p2 => new THREE.Vector2(p2[0] * K, p2[1] * K));
  hd(new THREE.LatheGeometry(new THREE.SplineCurve(skull).getPoints(40), 44), sk, 0, 0, 0, [0.9, 1, 1.06]);
  hd(new THREE.SphereGeometry(1, 20, 14), sk, 0, 6.2, 15.8, [12.5 * K, 3 * K, 4.6 * K]); // Brauenwulst
  hd(new THREE.SphereGeometry(1, 16, 12), sk, 0, -2.5, 19.2, [3.3 * K, 6.2 * K, 4.2 * K]); // Nase
  hd(new THREE.BoxGeometry(8.5 * K, 1.3 * K, 1.6 * K), m.lip, 0, -11.5, 16.6);
  [-1, 1].forEach(sx => { hd(new THREE.SphereGeometry(4.2 * K, 12, 10), sk, sx * 16.6, -1, -1, [0.5, 1.25, 0.9]); hd(new THREE.SphereGeometry(1.9 * K, 10, 8), m.dark, sx * 6.4, 2.6, 17.3); hd(new THREE.BoxGeometry(7.2 * K, 1.7 * K, 2.4 * K), m.dark, sx * 6.6, 7.4, 18.2).rotation.z = -sx * 0.16; });
  hd(new THREE.SphereGeometry(20.6 * K, 44, 26, 0, Math.PI * 2, 0, Math.PI * 0.5), m.hair, 0, 1.5, -0.6, [0.93, 1.2, 1.09]).rotation.x = -0.13;
  ups.push(q => { head.position.copy(q.H); head.lookAt(q.H.clone().add(q.NO.clone().sub(q.H).setY(-0.012))); });
  if (style === 'ghost') g.traverse(o => { o.castShadow = false; });
  return {
    group: g,
    update(j, mir) { const q = {}; for (const n in j) q[n] = V3(j[n]); q.sg = mir ? -1 : 1;
      q.fH = new THREE.Vector3().crossVectors(UP, q.RP.clone().sub(q.LP).multiplyScalar(q.sg)).normalize(); q.fS = new THREE.Vector3().crossVectors(UP, q.RS.clone().sub(q.LS).multiplyScalar(q.sg)).normalize();
      ups.forEach(u => u(q)); },
    fade(o) { if (one) { one.opacity = o; one.depthWrite = o >= 1; } }
  };
}

// Kettlebell: Kugel mit Griff, der zur Hand zeigt
function makeKettlebell(scene) {
  const g = new THREE.Group(), iron = new THREE.MeshStandardMaterial({ color: 0x565b68, roughness: 0.4, metalness: 0.5 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 32, 22), iron); ball.scale.y = 0.93;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 12, 32), iron); handle.position.y = 0.112;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.0865, 0.007, 8, 40), new THREE.MeshStandardMaterial({ color: 0xd6281c, roughness: 0.5 })); band.rotation.x = Math.PI / 2;
  [ball, handle, band].forEach(o => { o.castShadow = true; g.add(o); }); scene.add(g);
  const d = new THREE.Vector3();
  return { g, set(c, h) { g.position.copy(c); d.subVectors(h, c); if (d.lengthSq() < 1e-6) d.copy(UP); g.quaternion.setFromUnitVectors(UP, d.normalize()); } };
}


/* ===================================================================================================
   Fertig modellierte Figur (Xbot aus den three.js-Beispielen, Mixamo-Skelett): das Skelett wird jedes
   Bild aus den Gelenkpunkten der App ausgerichtet. Rumpf und Kopf über volle Achsenkreuze, Arme und
   Beine über die Richtung zum nächsten Gelenk.
   =================================================================================================== */
// Rocky-Outfit auf eine fertige Figur malen: Unterkörper wird im Shader nach Höhe eingefärbt
// (Sternenbund, rot-weiss gestreifte Hose, nackte Beine, weisse Stiefel mit rotem Rand); Kopf, Arme und Oberteil behalten ihre Textur.
function rockyOutfit(root, restP) {
  const yUp = restP.LeftUpLeg.y, yKnee = restP.LeftLeg.y, yAnk = restP.LeftFoot.y, ySp = restP.Spine.y, tmp = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    o.skeleton.update();
    const geo = o.geometry, n = geo.attributes.position.count, rest = new Float32Array(n * 3), part = new Float32Array(n), si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, uv = geo.attributes.uv;
    const skinUV = [];
    for (let i = 0; i < n; i++) {
      o.getVertexPosition(i, tmp).applyMatrix4(o.matrixWorld); rest[i * 3] = tmp.x; rest[i * 3 + 1] = tmp.y; rest[i * 3 + 2] = tmp.z;
      let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
      const name = o.skeleton.bones[best].name;
      part[i] = /Hips|UpLeg|Leg|Foot|Toe|Spine$/.test(name) ? 1 : 0;
      if (/Neck$/.test(name) && uv && skinUV.length < 40) skinUV.push([uv.getX(i), uv.getY(i)]);
    }
    geo.setAttribute('aRest', new THREE.BufferAttribute(rest, 3)); geo.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
    // Hautfarbe aus der Textur am Hals ablesen
    const skin = new THREE.Color(0x8a5a3c), img = o.material.map && o.material.map.image;
    try { if (img && skinUV.length) { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 64, 64); let r = 0, gg = 0, b = 0;
        skinUV.forEach(q => { const d = g.getImageData(Math.min(63, Math.max(0, q[0] * 64 | 0)), Math.min(63, Math.max(0, q[1] * 64 | 0)), 1, 1).data; r += d[0]; gg += d[1]; b += d[2]; });
        skin.setRGB(r / skinUV.length / 255, gg / skinUV.length / 255, b / skinUV.length / 255, THREE.SRGBColorSpace); } } catch (e) { /* Standardfarbe bleibt */ }
    const U = { uY: { value: new THREE.Vector4(ySp + 0.03, ySp - 0.045, yKnee - 0.05, yKnee - 0.05) }, uLeg: { value: new THREE.Vector2(Math.abs(restP.LeftUpLeg.x), yUp - 0.06) }, uSkin: { value: skin } };
    o.material.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute vec3 aRest;\nattribute float aPart;\nvarying vec3 vRest;\nvarying float vPart;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = aRest; vPart = aPart;');
      sh.fragmentShader = 'uniform vec4 uY;\nuniform vec2 uLeg;\nuniform vec3 uSkin;\nvarying vec3 vRest;\nvarying float vPart;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float painted = 0.0;
        if (vPart > 0.5 && vRest.y < uY.x) { vec3 c; float y = vRest.y; painted = 1.0;
          if (y < uY.w) c = y > uY.w - 0.024 ? vec3(0.58, 0.02, 0.03) : vec3(0.88);
          else if (y < uY.z) c = uSkin;
          else if (y < uY.y) { float cx = y > uLeg.y ? 0.0 : sign(vRest.x) * uLeg.x; float a = atan(vRest.x - cx, vRest.z); c = fract(a * 7.0 / 6.2832 + 0.25) < 0.5 ? vec3(0.9) : vec3(0.6, 0.03, 0.04); }
          else { float a = atan(vRest.x, vRest.z); vec2 q = vec2(fract(a * 12.0 / 6.2832) - 0.5, (y - (uY.x + uY.y) * 0.5) / (uY.x - uY.y) * 1.6); c = length(q) < 0.2 ? vec3(0.9) : vec3(0.012, 0.05, 0.34); }
          diffuseColor.rgb = c; }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if (painted > 0.5) roughnessFactor = 0.7;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n if (painted > 0.5) metalnessFactor = 0.0;');
    };
    o.material.needsUpdate = true;
  });
}

const rigSrc = {};
function makeRigFighter(scene, file = 'Xbot.glb') {
  const xbot = /Xbot/.test(file);
  const api = { group: new THREE.Group(), ready: false, error: null, update() {}, fade() {} };
  api.group.visible = false; scene.add(api.group);
  rigSrc[file] = rigSrc[file] || new GLTFLoader().loadAsync('modelle/' + file);
  rigSrc[file].then(gltf => {
    const root = SkeletonUtils.clone(gltf.scene), B = {}; api.group.add(root);
    root.traverse(o => {
      if (o.isBone) B[o.name.replace(/^mixamorig:?/, '')] = o;
      if (o.isMesh && !xbot) { o.castShadow = true; o.frustumCulled = false; o.material = o.material.clone(); }
      if (o.isMesh && xbot) { o.castShadow = true; o.frustumCulled = false; const joints = /Joints/i.test(o.material.name || ''); o.material = new THREE.MeshPhysicalMaterial({ color: joints ? 0x8a5a40 : 0xc48a66, roughness: 0.52, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffc4a4) }); }
    });
    const tp = (gltf.animations || []).find(a => /t.?pose/i.test(a.name)); // neutrale Ausgangshaltung herstellen
    if (tp) { const mx = new THREE.AnimationMixer(root); mx.clipAction(tp).play(); mx.update(0); } // Mixer bleibt bestehen, sonst würde die Haltung zurückgesetzt
    root.updateMatrixWorld(true);
    const wp = n => B[n].getWorldPosition(new THREE.Vector3());
    const leg = wp('LeftUpLeg').distanceTo(wp('LeftLeg')) + wp('LeftLeg').distanceTo(wp('LeftFoot'));
    root.scale.setScalar(126 * K / leg); root.updateMatrixWorld(true); // Beinlänge an die Posen der App angleichen
    const restQ = {}, restP = {}, restDir = {};
    for (const n in B) { restQ[n] = B[n].getWorldQuaternion(new THREE.Quaternion()); restP[n] = wp(n); }
    const CH = { LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot', RightFoot: 'RightToeBase' };
    for (const n in CH) restDir[n] = restP[CH[n]].clone().sub(restP[n]).normalize();
    const hipOff = restP.Hips.clone().sub(restP.LeftUpLeg.clone().lerp(restP.RightUpLeg, 0.5));
    const hipParent = B.Hips.parent, hipParentQ = hipParent.getWorldQuaternion(new THREE.Quaternion());
    // Handschuhe an den Handknochen
    const glove = (side, col) => { const h = B[side + 'Hand'], ws = h.getWorldScale(new THREE.Vector3()).x, r = 0.098 / ws, m = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 22), new THREE.MeshStandardMaterial({ color: col, roughness: 0.28 }));
      const mid = B[side + 'HandMiddle1']; m.position.copy(mid ? mid.position : new THREE.Vector3(0, 0.08 / ws, 0)).multiplyScalar(0.85); m.scale.set(r, r * 1.22, r); m.castShadow = true; h.add(m); return m; };
    const gL = glove('Left', 0xd6281c), gR = glove('Right', 0x2776d8);
    // kräftigerer Boxer-Körperbau: Brustkorb, Arme und Beine etwas breiter (Knochen quer zur Länge skaliert)
    if (xbot) { B.Spine2.scale.set(1.16, 1, 1.14); ['LeftUpLeg', 'RightUpLeg'].forEach(n => B[n].scale.set(1.12, 1, 1.12)); B.Neck.scale.set(1.08, 1, 1.08); }
    api.B = B; api.root = root; api.restP = restP;
    if (!xbot) rockyOutfit(root, restP);
    const curW = new Map(), m4 = new THREE.Matrix4();
    const basis = (X, Yr) => { const Z = new THREE.Vector3().crossVectors(X, Yr).normalize(), Y = new THREE.Vector3().crossVectors(Z, X).normalize(); return new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(X.clone().normalize(), Y, Z)); };
    const set = (n, D) => { const b = B[n], w = D.clone().multiply(restQ[n]), pw = curW.get(b.parent) || hipParentQ; b.quaternion.copy(pw.clone().invert().multiply(w)); curW.set(b, w); return D; };
    const aim = (n, from, to, Dp) => { const t = to.clone().sub(from); if (t.lengthSq() < 1e-8) return set(n, Dp); const v = restDir[n].clone().applyQuaternion(Dp); return set(n, new THREE.Quaternion().setFromUnitVectors(v, t.normalize()).multiply(Dp)); };
    api.update = (j, mir) => {
      const L = mir ? 'R' : 'L', R = mir ? 'L' : 'R', q = n => V3(j[n]);
      const LP = q(L + 'P'), RP = q(R + 'P'), LW = q(L + 'W'), RW = q(R + 'W'), LS = q(L + 'S'), RS = q(R + 'S'), H = q('H'), N = q('N'), NO = q('NO');
      const hipC = LP.clone().lerp(RP, 0.5), wC = LW.clone().lerp(RW, 0.5), shC = LS.clone().lerp(RS, 0.5);
      curW.clear();
      const Dh = basis(LP.clone().sub(RP), wC.clone().sub(hipC)), Dc = basis(LS.clone().sub(RS), shC.clone().sub(wC));
      const up = H.clone().sub(N).normalize().lerp(UP, 0.5).normalize(), fw = NO.clone().sub(H).normalize(), Dhead = basis(new THREE.Vector3().crossVectors(up, fw), up);
      B.Hips.position.copy(hipParent.worldToLocal(hipC.clone().add(hipOff.clone().applyQuaternion(Dh))));
      set('Hips', Dh); set('Spine', Dh.clone().slerp(Dc, 0.33)); set('Spine1', Dh.clone().slerp(Dc, 0.66)); set('Spine2', Dc);
      set('Neck', Dc.clone().slerp(Dhead, 0.5)); set('Head', Dhead);
      [['Left', L], ['Right', R]].forEach(([bn, s2]) => {
        set(bn + 'Shoulder', Dc);
        const Da = aim(bn + 'Arm', q(s2 + 'S'), q(s2 + 'E'), Dc), Df = aim(bn + 'ForeArm', q(s2 + 'E'), q(s2 + 'H'), Da); set(bn + 'Hand', Df);
        const Du = aim(bn + 'UpLeg', q(s2 + 'P'), q(s2 + 'K'), Dh), Dl = aim(bn + 'Leg', q(s2 + 'K'), q(s2 + 'F'), Du), Dft = aim(bn + 'Foot', q(s2 + 'F'), q(s2 + 'T'), Dl); set(bn + 'ToeBase', Dft);
      });
      gL.material.color.set(mir ? 0x2776d8 : 0xd6281c); gR.material.color.set(mir ? 0xd6281c : 0x2776d8);
    };
    api.ready = true;
  }).catch(e => { api.error = e; console.warn('Figur konnte nicht geladen werden:', e); });
  return api;
}
