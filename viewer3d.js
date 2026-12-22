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
const LITE = typeof navigator !== 'undefined' && (/iPad|iPhone|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))); // Tablets und Handys: kleinere Schattenkarte, geringere Auflösung
const VIEWS = { schraeg: [-35, 12], seite: [-90, 6], vorne: [0, 8], hinten: [180, 12], oben: [-35, 78] };

// Texturen, die im Browser gezeichnet werden (keine zusätzlichen Dateien)
function canvasTex() { // Ringboden: blaues Segeltuch mit Gewebestruktur, Mittelkreis und Gebrauchsspuren
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  const gr = g.createRadialGradient(512, 512, 60, 512, 512, 760); gr.addColorStop(0, '#1f4fbd'); gr.addColorStop(0.6, '#173f9e'); gr.addColorStop(1, '#0f2a70'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024);
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  g.globalAlpha = 0.05; for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() > 0.5 ? '#ffffff' : '#000000'; g.fillRect(rnd() * 1024, rnd() * 1024, 1 + rnd() * 3, 1 + rnd() * 3); }
  g.globalAlpha = 0.07; g.strokeStyle = '#0a1a48'; g.lineWidth = 1; for (let i = 0; i < 1024; i += 6) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(1024, i); g.stroke(); }
  g.globalAlpha = 0.1; for (let i = 0; i < 70; i++) { const x = 512 + (rnd() - 0.5) * 620, y = 512 + (rnd() - 0.5) * 620; g.strokeStyle = rnd() > 0.5 ? '#0a1a48' : '#9db8ff'; g.lineWidth = 1 + rnd() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 90, y + (rnd() - 0.5) * 90); g.stroke(); }
  g.globalAlpha = 0.5; g.strokeStyle = '#ffffff'; g.lineWidth = 11; g.beginPath(); g.arc(512, 512, 150, 0, 7); g.stroke();
  g.globalAlpha = 0.1; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(512, 512, 140, 0, 7); g.fill();
  g.globalAlpha = 0.6; g.fillStyle = '#ffffff'; g.font = '900 52px -apple-system,Segoe UI,Roboto,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(512, 512); g.rotate(-Math.PI / 2); g.fillText('BOXING', 0, -24); g.font = '700 32px -apple-system,Segoe UI,Roboto,Arial,sans-serif'; g.fillText('COACH', 0, 28); g.restore();
  g.globalAlpha = 0.35; g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(40, 40, 944, 944);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function ringTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 18, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
// Publikum auf ansteigenden Rängen: klein gezeichnet und weich vergrössert, damit es wie im Hintergrund einer Übertragung unscharf wirkt
function crowdTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 320; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 320); bg.addColorStop(0, '#04050a'); bg.addColorStop(0.35, '#0a0d18'); bg.addColorStop(1, '#10131c'); g.fillStyle = bg; g.fillRect(0, 0, 1024, 320);
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const shirts = ['#2a2f3d', '#3a2d2d', '#253a44', '#44403a', '#1e2230', '#5a4a3c', '#6b2626', '#22324f', '#3d3d46', '#70685c'], skins = ['#b98b6e', '#8d6248', '#d6a98a', '#5e4130', '#c49a7c'];
  // die Ränge sind in der Höhe stärker gestreckt als in der Breite – Figuren deshalb breit und flach zeichnen
  for (let r = 15; r >= 0; r--) { const y = 306 - r * 17, sc = 1 - r * 0.03, br = 1 - r * 0.035; g.globalAlpha = Math.max(0.35, br);
    for (let x = -6 + rnd() * 8; x < 1030; x += (17 + rnd() * 7) * sc) { const yy = y + rnd() * 4;
      g.fillStyle = shirts[rnd() * shirts.length | 0]; g.beginPath(); g.ellipse(x, yy + 4.5 * sc, 8.5 * sc, 4.2 * sc, 0, 0, 7); g.fill();
      g.fillStyle = skins[rnd() * skins.length | 0]; g.beginPath(); g.ellipse(x, yy - 1.2 * sc, 4.2 * sc, 2 * sc, 0, 0, 7); g.fill();
      if (rnd() < 0.035) { g.globalAlpha = 0.9; g.fillStyle = '#eaf2ff'; g.beginPath(); g.arc(x + 4, yy + 3, 1.3, 0, 7); g.fill(); g.globalAlpha = Math.max(0.35, br); } } }
  // weichzeichnen (Unschärfe des Hintergrunds): das Bild mehrfach leicht versetzt über sich selbst legen
  for (let pss = 0; pss < 2; pss++) { g.globalAlpha = 0.5; [[2.5, 0], [-2.5, 0], [0, 1.2], [0, -1.2]].forEach(o => g.drawImage(c, o[0], o[1])); }
  g.globalAlpha = 1; const hz = g.createLinearGradient(0, 30, 0, 320); hz.addColorStop(0, 'rgba(30,70,160,.5)'); hz.addColorStop(0.5, 'rgba(50,70,130,.2)'); hz.addColorStop(1, 'rgba(255,150,80,.16)'); g.fillStyle = hz; g.fillRect(0, 0, 1024, 320);
  // Leuchtband über den Rängen
  const lb = g.createLinearGradient(0, 22, 0, 40); lb.addColorStop(0, 'rgba(255,120,60,0)'); lb.addColorStop(0.5, 'rgba(255,140,80,.85)'); lb.addColorStop(1, 'rgba(255,120,60,0)'); g.fillStyle = lb; g.fillRect(0, 22, 1024, 18);
  g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '700 11px -apple-system,Segoe UI,Roboto,Arial,sans-serif'; g.textBaseline = 'middle'; for (let x = 20; x < 1024; x += 170) g.fillText('BOXING COACH', x, 31);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = 6; return t;
}
function bannerTex() { // Ringschürze
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#16181f'); gr.addColorStop(1, '#090a0e'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#c8202c'; g.fillRect(0, 0, 1024, 7); g.textBaseline = 'middle'; g.textAlign = 'center';
  for (let i = 0; i < 4; i++) { const x = 128 + i * 256; g.fillStyle = i % 2 ? '#ff5a3c' : '#f3f5f8'; g.font = '900 44px -apple-system,Segoe UI,Roboto,Arial,sans-serif'; g.fillText(i % 2 ? 'TRAINING' : 'BOXING COACH', x, 68, 230); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function dotTex() { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); }
function hallTex() { const c = document.createElement('canvas'); c.width = 16; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#020308'); gr.addColorStop(0.45, '#070b18'); gr.addColorStop(0.72, '#111a36'); gr.addColorStop(0.86, '#0a0f20'); gr.addColorStop(1, '#030409'); g.fillStyle = gr; g.fillRect(0, 0, 16, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
// Umgebung für Spiegelungen (Leder, Haut): dunkle Halle mit hellen Lichtflächen, einmal pro Betrachter vorgefiltert
function arenaEnv(renderer) {
  const s = new THREE.Scene(), box = (w, h, d, x, y, z, col, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k) })); m.position.set(x, y, z); s.add(m); };
  s.add(new THREE.Mesh(new THREE.BoxGeometry(40, 24, 40), new THREE.MeshBasicMaterial({ color: 0x05070d, side: THREE.BackSide })));
  box(7, 0.2, 7, 0, 9, 0, 0xfff2e0, 9); box(0.2, 5, 9, -12, 4, 0, 0x5f8cff, 5); box(0.2, 5, 9, 12, 4, 0, 0xff8a5a, 2.5); box(9, 4, 0.2, 0, 4, 12, 0xffffff, 2.2); box(9, 4, 0.2, 0, 3, -12, 0x4466cc, 2.5); box(14, 0.2, 14, 0, -1, 0, 0x1c47ad, 0.6);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.04).texture; pm.dispose(); return t;
}
function buildRing(scene) {
  const sides = []; // Seile und Ecken, die ausgeblendet werden, wenn sie zwischen Kamera und Figur liegen
  const std = (color, rough = 0.8, metal = 0) => LITE ? new THREE.MeshLambertMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const add = (geo, mat, x, y, z, shadow) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.receiveShadow = !LITE || Array.isArray(mat);
    if (shadow && !LITE) m.castShadow = true;
    scene.add(m);
    return m;
  };
  // Hallenboden und Ringpodest mit blauem Ringboden
  add(new THREE.PlaneGeometry(60, 60), std(0x07090e, 1), 0, -0.9, 0).rotation.x = -Math.PI / 2;
  const skirt = LITE ? new THREE.MeshLambertMaterial({ map: bannerTex() }) : new THREE.MeshStandardMaterial({ map: bannerTex(), roughness: 0.8, envMapIntensity: 0.2 });
  add(new THREE.BoxGeometry(7, 0.9, 7), [skirt, skirt, std(0x10131a, 0.9), std(0x10131a, 0.9), skirt, skirt], 0, -0.46, 0);
  const canvasMat = LITE ? new THREE.MeshLambertMaterial({ map: canvasTex(), color: 0xb9c2d8 }) : new THREE.MeshStandardMaterial({ map: canvasTex(), roughness: 0.9, metalness: 0, envMapIntensity: 0.12, color: 0xb9c2d8 });
  add(new THREE.BoxGeometry(6.4, 0.04, 6.4), [std(0x0f2a6e, 0.9), std(0x0f2a6e, 0.9), canvasMat, std(0x0f2a6e, 0.9), std(0x0f2a6e, 0.9), std(0x0f2a6e, 0.9)], 0, -0.02, 0);
  // Lichtkegel der Scheinwerfer im Hallendunst
  const coneTex = (() => { const c = document.createElement('canvas'); c.width = 8; c.height = 128; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 8, 128); return new THREE.CanvasTexture(c); })();
  (LITE ? [] : [[1.2, 2.2, 0xfff1dc, 0.2], [-2.4, -1.6, 0x9db8ff, 0.13], [2.6, -2.4, 0xffd9c2, 0.1]]).forEach(([x, z, col, op]) => {
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 2.7, 7.6, 40, 1, true), new THREE.MeshBasicMaterial({ color: col, map: coneTex, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    cone.position.set(x * 0.55, 3.8, z * 0.55); cone.rotation.z = -x * 0.06; cone.rotation.x = z * 0.06; cone.renderOrder = 3; scene.add(cone);
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), new THREE.MeshBasicMaterial({ color: col, fog: false })); lamp.position.set(x * 0.62, 7.55, z * 0.62); lamp.rotation.x = Math.PI / 2; scene.add(lamp);
  });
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
  const n = 110, pos = new Float32Array(n * 3); // Handylichter und Blitzlichter in den Rängen
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = 14.5 + Math.random() * 10;
    pos[i * 3] = Math.cos(a) * d; pos[i * 3 + 1] = (d - 13) * 0.78 - 0.2 + Math.random() * 0.4; pos[i * 3 + 2] = Math.sin(a) * d;
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x9fb4ff, size: 0.2, map: dotTex(), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
  // Arena: ansteigende Ränge mit Publikum rundherum, darüber eine Lichttraverse
  const stands = new THREE.Mesh(new THREE.CylinderGeometry(27, 13, 11, 64, 1, true), new THREE.MeshBasicMaterial({ map: crowdTex(), color: 0xffffff, side: THREE.BackSide, fog: false })); stands.position.y = 4.6; scene.add(stands);
  const trussM = std(0x1a1c22, 0.5, 0.6), lampM = new THREE.MeshBasicMaterial({ color: 0xfff0d8, fog: false });
  [[0, -2.9, true], [0, 2.9, true], [-2.9, 0, false], [2.9, 0, false]].forEach(([x, z, alongX]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 6 : 0.16, 0.16, alongX ? 0.16 : 6), trussM); b.position.set(x, 7.7, z); scene.add(b);
    [-1.8, 0, 1.8].forEach(o => { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.16, 14), lampM); l.position.set(alongX ? o : x, 7.56, alongX ? z : o); scene.add(l); }); });
  // Licht: Scheinwerfer von oben, blaues Gegenlicht, weiches Grundlicht
  scene.add(new THREE.HemisphereLight(0xaebcff, 0x0a0c12, 0.5));
  const spot = new THREE.SpotLight(0xfff4e6, 330, 30, 0.55, 0.65, 2);
  spot.position.set(1.2, 7.5, 2.2);
  spot.castShadow = true;
  spot.shadow.mapSize.set(LITE ? 640 : 2048, LITE ? 640 : 2048);
  spot.shadow.bias = -0.0003;
  spot.shadow.normalBias = 0.02;
  spot.shadow.radius = 5;
  scene.add(spot, spot.target);
  const rim = new THREE.DirectionalLight(0x62b4ff, 3.2);
  rim.position.set(-3, 3.5, -4);
  scene.add(rim);
  const rim2 = new THREE.DirectionalLight(0xffa25e, 1.7); rim2.position.set(4, 3, -3.5); scene.add(rim2);
  if (!LITE) { const fill = new THREE.DirectionalLight(0xffd9b8, 0.9); fill.position.set(-4, 2.5, 4); scene.add(fill); }
  return sides;
}

export function mount(el, cfg, onTime) {
  cfg = cfg || {};
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = LITE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const cv = renderer.domElement;
  cv.style.cssText = 'display:block;width:100%;height:auto;border-radius:10px;touch-action:none;cursor:grab;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;background:radial-gradient(circle at 50% 46%,rgba(0,0,0,0) 42%,rgba(0,0,0,.42) 100%)';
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

// Boxsack an Ketten: schwingt nach jedem Treffer gedämpft aus
function makeBag(scene) {
  const g = new THREE.Group(), swing = new THREE.Group(); g.add(swing); scene.add(g);
  const leather = new THREE.MeshPhysicalMaterial({ color: 0x7a1411, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.4 }), dark = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.55 }), steel = new THREE.MeshStandardMaterial({ color: 0xa9b0bb, roughness: 0.3, metalness: 0.9 });
  const add = (geo, mt, y, par = swing) => { const o = new THREE.Mesh(geo, mt); o.position.y = y; o.castShadow = true; o.receiveShadow = true; par.add(o); return o; };
  const H = 3.3; // Aufhängepunkt
  add(new THREE.CylinderGeometry(0.19, 0.19, 1.12, 40), leather, 1.2 - H);
  add(new THREE.SphereGeometry(0.19, 40, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), leather, 0.64 - H).scale.y = 0.45;
  add(new THREE.CylinderGeometry(0.193, 0.193, 0.1, 40), dark, 1.71 - H); add(new THREE.CylinderGeometry(0.193, 0.193, 0.07, 40), dark, 0.72 - H);
  add(new THREE.CylinderGeometry(0.192, 0.192, 0.035, 40), new THREE.MeshStandardMaterial({ color: 0xf1f1f1, roughness: 0.6 }), 1.3 - H);
  add(new THREE.CylinderGeometry(0.17, 0.19, 0.04, 40), dark, 1.78 - H);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, c = add(new THREE.CylinderGeometry(0.008, 0.008, 0.62, 6), steel, 2.08 - H); c.position.x = Math.cos(a) * 0.075; c.position.z = Math.sin(a) * 0.075; c.rotation.z = Math.cos(a) * 0.235; c.rotation.x = -Math.sin(a) * 0.235; }
  add(new THREE.TorusGeometry(0.03, 0.008, 8, 20), steel, 2.4 - H);
  add(new THREE.CylinderGeometry(0.009, 0.009, 0.9, 6), steel, 2.85 - H);
  // Galgen: Pfosten ausserhalb des Bildes angedeutet durch einen Ausleger nach hinten
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 0.07), dark); arm.position.set(1.25, H, 0); arm.castShadow = true; g.add(arm);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, H, 0.09), dark); post.position.set(2.5, H / 2, 0); post.castShadow = true; g.add(post);
  g.position.set(0.56, H, 0); swing.position.y = 0; arm.position.y = 0; post.position.y = -H / 2;
  let a = 0, v = 0, az = 0, vz = 0, was = false, last = 0;
  return { group: g, update(hit, now, x) {
    if (x != null) g.position.x = x;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    const on = !!hit && hit.amt > 0.2; if (on && !was) { v += hit.zone === 'body' ? 1.1 : 1.5; vz += (hit.side || 0) * 0.9; } was = on;
    v += (-9 * a - 1.5 * v) * dt; a += v * dt; vz += (-9 * az - 1.5 * vz) * dt; az += vz * dt;
    swing.rotation.z = -a * 0.16; swing.rotation.x = az * 0.16;
  } };
}

function makeArrow(scene) {
  const mt = new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.95, depthTest: false });
  const g = new THREE.Group(), shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 10), mt), tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 14), mt);
  g.add(shaft, tip); g.renderOrder = 5; shaft.renderOrder = 5; tip.renderOrder = 5; scene.add(g);
  const d = new THREE.Vector3();
  return { g, set(a, b) { d.subVectors(b, a); const L = d.length(); if (L < 0.12) { g.visible = false; return; } g.visible = true; d.multiplyScalar(1 / L); const s = 0.06, e = L - 0.1; g.position.copy(a); g.quaternion.setFromUnitVectors(UP, d); shaft.position.set(0, (s + e - 0.1) / 2, 0); shaft.scale.set(1, Math.max(0.01, e - 0.1 - s), 1); tip.position.set(0, e - 0.055, 0); } };
}

// Bildqualität passt sich dem Gerät an: läuft es zu langsam, sinken zuerst Auflösung und Schattentakt. Die gefundene Stufe gilt auch für die nächste Übung.
let QL = LITE ? 1 : 0; try { QL = Math.max(QL, Math.min(3, +localStorage.getItem('pbc_q') || 0)); } catch (e) { /* ohne Speicher */ }
let half = false; export const halfRate = () => half;
const QPR = [2, 1.25, 1, 0.8], QSH = [1, 1, 1, 1];
// Betrachter für die eigene Figur: die App liefert pro Bild den Zustand (Gelenke, Gegner, Pfeile, Markierungen)
export function mountPose(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QPR[QL])); renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = LITE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  const cv = renderer.domElement, ov = document.createElement('canvas');
  el.style.position = 'relative';
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;border-radius:10px' + (QL ? '' : ';filter:contrast(1.07) saturate(1.12)');
  ov.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;border-radius:10px;touch-action:none;cursor:grab;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;background:radial-gradient(circle at 50% 46%,rgba(0,0,0,0) 42%,rgba(0,0,0,.42) 100%)';
  el.append(cv, ov);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070c); scene.fog = new THREE.Fog(0x05070c, 10, 26);
  try { scene.environment = arenaEnv(renderer); } catch (e) { /* ohne Spiegelungen weiter */ }
  const sides = buildRing(scene), cam = new THREE.PerspectiveCamera(33, 1.6, 0.1, 120), dummy = makeDummy(scene), bag = makeBag(scene);
  const me = makeFighter2(scene, 'me'), opp = makeFighter2(scene, 'opp'), ghost = makeFighter2(scene, 'ghost'), kbell = makeKettlebell(scene);
  let rig = null; // fertig modellierte Figur, wird erst bei Bedarf geladen
  // Treffer: kurzer Lichtblitz mit Ring am Auftreffpunkt, dazu ein kaum merklicher Kameraruck
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color: 0xfff1cf, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  const shock = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex(), color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  flash.renderOrder = shock.renderOrder = 6; flash.visible = shock.visible = false; scene.add(flash, shock);
  let impId = -1, impT = -1e9, impOn = false; const labT = new Map();
  const NS = 18, sp = new Float32Array(NS * 3), sv = new Float32Array(NS * 3), sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const spray = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdcecff, size: 0.035, map: dotTex(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); spray.frustumCulled = false; spray.visible = false; scene.add(spray);
  let sprT = -1e9, sprLast = 0;
  let rb = null; // realistische Figuren (eigene, Gegner bzw. Pratzenhalter, Vorher-Schatten)
  const arrows = [0, 1, 2, 3, 4].map(() => makeArrow(scene));
  const tapeM = new THREE.MeshStandardMaterial({ color: 0xe6c200, roughness: 0.6 }), tape = new THREE.Group();
  tape.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.006, 0.05), tapeM), new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 1.1), tapeM)); scene.add(tape);
  let w = 0, h = 0, dead = false, fN = 0, qS = 0, qN = 0, qL = 0, qP = 0, qF = false, warm = false;
  const T = new THREE.Vector3(), tmp = new THREE.Vector3();
  const proj = p => { tmp.copy(p).project(cam); return [(tmp.x + 1) / 2 * w, (1 - tmp.y) / 2 * h]; };
  return {
    render(st, c) {
      if (dead) return;
      const cw = el.clientWidth, ch = el.clientHeight || Math.round(cw / 1.6);
      if (cw && (cw !== w || ch !== h)) { w = cw; h = ch; renderer.setSize(w, h, false); const dpr = Math.min(window.devicePixelRatio || 1, QL ? 1.5 : 2); ov.width = w * dpr; ov.height = h * dpr; cam.aspect = w / h; cam.updateProjectionMatrix(); }
      if (!w) return;
      if (st.rig && !rig) rig = makeRigFighter(scene, typeof st.rig === 'string' ? st.rig : undefined);
      const useRig = !!(st.rig && rig && rig.ready);
      // Realistische Figuren: werden beim ersten Bild geladen; bis dahin bleibt die Bühne leer, bei einem Fehler springt die gezeichnete Figur ein
      const fig = st.fig || 'm4', key = fig + (st.pads ? '|p' : '');
      if (!rb || rb.key !== key) { if (rb) [rb.me, rb.opp, rb.ghost].forEach(x => x.dispose()); warm = false; rb = { key, me: makeRbFighter(scene, fig, 'me'), opp: makeRbFighter(scene, 'm2', 'opp', { pads: !!st.pads }), ghost: makeRbFighter(scene, fig, 'ghost') }; }
      const rbOk = rb.me.ready && rb.opp.ready && rb.ghost.ready, rbBad = !!(rb.me.error || rb.opp.error || rb.ghost.error), old = rbBad;
      rb.me.group.visible = rbOk && !st.fp; if (rbOk && !st.fp) { rb.me.setBare(!!st.bare); rb.ghost.setBare(!!st.bare); if (st.bare) { rb.me.setFist(st.fist ? 1 : st.kb ? 0.75 : 0); rb.ghost.setFist(st.fist ? 1 : st.kb ? 0.75 : 0); } rb.me.update(st.me, st.mir, st.now, st.pr, !!st.bare, !!st.lying, null, !!st.fist); }
      me.group.visible = old && !useRig; if (rig) rig.group.visible = old && useRig;
      if (old) (useRig ? rig : me).update(st.me, st.mir);
      kbell.g.visible = !!st.kb; if (st.kb) kbell.set(V3(st.kb.c), V3(st.kb.h));
      const showOp = !!st.op && !st.dummy && !st.bag;
      opp.group.visible = old && showOp; if (old && showOp) { opp.update(st.op, st.mir); opp.fade(st.front ? 0.12 : 1); }
      rb.opp.group.visible = rbOk && showOp; if (rbOk && showOp) { rb.opp.update(st.op, st.mir, st.now, null, false, false, st.palm); rb.opp.fade(st.front ? 0.14 : 1); }
      dummy.group.visible = !!st.dummy; if (st.dummy) dummy.hit(st.hit);
      bag.group.visible = !!st.bag; if (st.bag) bag.update(st.hit, st.now, st.bagX != null ? (st.bagX - 268) * K : null);
      ghost.group.visible = old && !!st.ghost; if (old && st.ghost) ghost.update(st.ghost, st.mir);
      rb.ghost.group.visible = rbOk && !!st.ghost; if (rbOk && st.ghost) rb.ghost.update(st.ghost, st.mir, null, null, !!st.bare, !!st.lying);
      arrows.forEach((a, i) => { const q = st.arrows[i]; if (q) a.set(V3(q[0]), V3(q[1])); else a.g.visible = false; });
      tape.visible = !!st.tape; if (st.tape) tape.position.set((st.tape[0] - 268) * K, 0.006, st.tape[1] * K);
      // Kamera lebt: langsames Schwenken und Atmen wie eine geführte Kamera (ruht, solange man selbst dreht)
      const dr = st.drag ? 0 : 1, y = (c.yaw + dr * 1.6 * Math.sin(st.now / 2900)) * Math.PI / 180, p = Math.min(86, c.pitch + dr * 0.6 * Math.sin(st.now / 3700) + (st.top ? 38 : 0)) * Math.PI / 180, dist = (st.zoom || 1) * (w && h && w / h < 1 ? 1.5 : 1) * (st.top ? 5.0 : 3.85) * (1 + dr * 0.012 * Math.sin(st.now / 4300));
      const hitNow = !!st.imp && st.imp.amt > 0.35; if (hitNow && (!impOn || st.imp.id !== impId)) { impT = st.now; impId = st.imp.id; flash.position.copy(V3(st.imp.p)); shock.position.copy(flash.position);
        if (st.imp.spray) { sprT = sprLast = st.now; const o = flash.position, dx = st.imp.dir || 1; for (let n = 0; n < NS; n++) { sp[n * 3] = o.x; sp[n * 3 + 1] = o.y; sp[n * 3 + 2] = o.z; sv[n * 3] = dx * (0.6 + Math.random() * 1.6); sv[n * 3 + 1] = 0.3 + Math.random() * 1.5; sv[n * 3 + 2] = (Math.random() - 0.5) * 1.6; } } } impOn = hitNow;
      const sa2 = (st.now - sprT) / 520; spray.visible = sa2 >= 0 && sa2 < 1;
      if (spray.visible) { const dt = Math.min(0.05, Math.max(0, (st.now - sprLast) / 1000)); sprLast = st.now; for (let n = 0; n < NS; n++) { sv[n * 3 + 1] -= 6 * dt; sp[n * 3] += sv[n * 3] * dt; sp[n * 3 + 1] += sv[n * 3 + 1] * dt; sp[n * 3 + 2] += sv[n * 3 + 2] * dt; } sg.attributes.position.needsUpdate = true; spray.material.opacity = 0.85 * (1 - sa2); }
      const ia = (st.now - impT) / 260; flash.visible = shock.visible = ia >= 0 && ia < 1;
      if (flash.visible) { const e = 1 - Math.pow(1 - ia, 3); flash.scale.setScalar(0.1 + 0.24 * e); flash.material.opacity = 0.8 * (1 - ia); shock.scale.setScalar(0.08 + 0.5 * e); shock.material.opacity = 0.55 * (1 - ia) * (1 - ia); }
      const shake = ia >= 0 && ia < 0.55 ? (1 - ia / 0.55) * 0.012 : 0;
      T.set(st.tx != null ? st.tx : st.top ? -0.3 : 0.02, st.ty != null ? st.ty : st.top ? 0.5 : 0.95, 0);
      cam.position.set(T.x - dist * Math.sin(y) * Math.cos(p), T.y + dist * Math.sin(p), T.z - dist * Math.cos(y) * Math.cos(p)); cam.lookAt(T);
      const fv = st.fp ? (w / h < 1.05 ? 58 : 47) : 33; if (cam.fov !== fv) { cam.fov = fv; cam.updateProjectionMatrix(); }
      if (st.fp) { const e = V3(st.fp.eye), a = V3(st.fp.at); cam.position.copy(e); cam.position.y += 0.012 * Math.sin(st.now / 310); cam.position.z += 0.016 * Math.sin(st.now / 570); cam.lookAt(a); }
      if (shake) { cam.position.x += Math.sin(st.now * 0.09) * shake; cam.position.y += Math.cos(st.now * 0.13) * shake; }
      const cd = new THREE.Vector2(cam.position.x, cam.position.z).normalize(); sides.forEach(o => { o.m.visible = o.n.dot(cd) < o.lim; });
      if (rbOk) { // Bildrate beobachten (nach dem Laden), bei Bedarf eine Stufe tiefer
        const d = st.now - qL; qL = st.now; if (++fN > 45 && d > 4 && d < 400) { qS += d; if (++qN >= 40) { const avg = qS / qN, setQ = q => { QL = q; fN = 0; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QPR[q])); cv.style.filter = q ? '' : 'contrast(1.07) saturate(1.12)'; try { localStorage.setItem('pbc_q', q); } catch (e) { /* ohne Speicher */ } };
          if (qP && avg > qP * 0.93) { setQ(QL - 1); qP = 0; qF = true; } // hat nichts gebracht (z. B. Stromsparmodus mit fester Bildrate): zurück und so lassen
          else { qP = 0; if (!half && !qF && QL < 3 && avg > (QL < 2 ? 21 : 24)) { qP = avg; setQ(QL + 1); } else if (!half && (QL === 3 || qF) && avg > 20) half = true; } qS = qN = 0; } } }
      renderer.shadowMap.needsUpdate = !rbOk || fN % QSH[QL] === 0;
      if (rbOk && !warm) { warm = true; const hid = []; scene.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } }); try { renderer.compile(scene, cam); renderer.shadowMap.needsUpdate = true; renderer.render(scene, cam); } catch (e) { /* ohne Vorwärmen */ } hid.forEach(o => { o.visible = false; }); }
      renderer.info.render.frame++; // three.js überspringt sonst nach einem Schattenbild die Skelett-Berechnung: der Körper liefe nur mit halber Bildrate
      renderer.render(scene, cam);
      // Beschriftungen und Markierungen über dem Bild
      const g = ov.getContext('2d'), s = ov.width / w; g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, w, h);
      // Beschriftungen im Spiel-Stil: Markierung am Gelenk, feine Führungslinie, Schild mit Text – die Schilder weichen einander aus
      const FONT = '-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,Helvetica,Arial,sans-serif', fs = Math.max(11, Math.min(18, w / 40)), rr = Math.max(7, w / 62), pulse = 1 + 0.14 * Math.sin(st.now / 170);
      const rrect = (x, y0, bw, bh, r) => { g.beginPath(); g.moveTo(x + r, y0); g.arcTo(x + bw, y0, x + bw, y0 + bh, r); g.arcTo(x + bw, y0 + bh, x, y0 + bh, r); g.arcTo(x, y0 + bh, x, y0, r); g.arcTo(x, y0, x + bw, y0, r); g.closePath(); };
      const marker = (a, al) => { g.globalAlpha = al; g.lineWidth = Math.max(1.5, w / 420); g.strokeStyle = '#ffb020'; g.beginPath(); g.arc(a[0], a[1], rr * pulse, 0, 7); g.stroke(); g.globalAlpha = al * 0.25; g.fillStyle = '#ffb020'; g.beginPath(); g.arc(a[0], a[1], rr * pulse, 0, 7); g.fill(); g.globalAlpha = al; g.fillStyle = '#fff'; g.beginPath(); g.arc(a[0], a[1], Math.max(2, rr * 0.28), 0, 7); g.fill(); g.globalAlpha = 1; };
      st.rings.forEach(q => marker(proj(V3(q)), 1));
      g.font = `650 ${fs}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left';
      const padX = fs * 0.62, bh = fs * 1.78, gap = Math.max(22, w * 0.045), seen = new Set(), placed = [];
      const labs = st.marks.map(q => { const a = proj(V3(q.p)), tw2 = g.measureText(q.text).width, bw = tw2 + padX * 2 + 4; seen.add(q.text); if (!labT.has(q.text)) labT.set(q.text, st.now);
        let x = q.left ? a[0] - rr - gap - bw : a[0] + rr + gap; x = Math.max(8, Math.min(w - bw - 8, x)); return { q, a, bw, x, y: a[1] - bh * 0.5 - fs * 0.9 }; }).sort((m, n) => m.y - n.y);
      labT.forEach((v, k2) => { if (!seen.has(k2)) labT.delete(k2); });
      labs.forEach(L2 => { let guard = 0; L2.y = Math.max(8, Math.min(h - bh - (w > 380 ? 40 : 8), L2.y));
        while (guard++ < 12) { const hit = placed.find(o => L2.x < o.x + o.bw + 6 && L2.x + L2.bw + 6 > o.x && L2.y < o.y + bh + 5 && L2.y + bh + 5 > o.y); if (!hit) break; L2.y = hit.y + bh + 6; }
        placed.push(L2); });
      labs.forEach(L2 => { const age = Math.min(1, (st.now - labT.get(L2.q.text)) / 200), al = age * age * (3 - 2 * age), sl = (1 - al) * 8 * (L2.q.left ? 1 : -1), x = L2.x + sl, cy = L2.y + bh / 2, ex = L2.x + L2.bw / 2 < L2.a[0] ? x + L2.bw : x;
        marker(L2.a, al);
        g.globalAlpha = al * 0.9; g.strokeStyle = '#ffb020'; g.lineWidth = Math.max(1.2, w / 560); g.beginPath(); const dx = ex - L2.a[0], dy = cy - L2.a[1], dl = Math.hypot(dx, dy) || 1; g.moveTo(L2.a[0] + dx / dl * rr * 1.15, L2.a[1] + dy / dl * rr * 1.15); g.lineTo(ex, cy); g.stroke();
        g.globalAlpha = al; if (!LITE) { g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 10; g.shadowOffsetY = 2; } rrect(x, L2.y, L2.bw, bh, bh * 0.32); g.fillStyle = 'rgba(10,12,18,.86)'; g.fill(); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
        g.lineWidth = 1; g.strokeStyle = 'rgba(255,176,32,.55)'; g.stroke();
        g.fillStyle = '#ffb020'; rrect(ex === x ? x : x + L2.bw - 4, L2.y + bh * 0.22, 4, bh * 0.56, 2); g.fill();
        g.fillStyle = '#ffffff'; g.fillText(L2.q.text, x + padX + (ex === x ? 4 : 0), cy + 0.5); g.globalAlpha = 1; });
      // Kombo-Anzeige oben in der Mitte: alle Schläge der Übung, der aktuelle leuchtet
      if (st.combo && st.combo.length > 1) { const n = st.combo.length, cs = Math.max(13, Math.min(30, w / (n > 6 ? 34 : 26))), cw = cs * 1.55, cg = cs * 0.34, tot = n * cw + (n - 1) * cg, x0 = (w - tot) / 2, y0 = Math.max(8, h * 0.035);
        rrect(x0 - cs * 0.5, y0 - cs * 0.28, tot + cs, cs * 1.9 + cs * 0.56, cs * 0.6); g.fillStyle = 'rgba(8,10,16,.6)'; g.fill();
        g.textAlign = 'center'; g.textBaseline = 'middle';
        st.combo.forEach((q, k2) => { const x = x0 + k2 * (cw + cg), on = q.on, up = on ? 1 + 0.1 * Math.min(1, q.amt || 0) : 1; g.save(); g.translate(x + cw / 2, y0 + cs * 0.95); g.scale(up, up);
          rrect(-cw / 2, -cs * 0.95, cw, cs * 1.9, cs * 0.42); g.fillStyle = on ? '#ffb020' : q.done ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.06)'; g.fill(); if (!on) { g.lineWidth = 1; g.strokeStyle = q.done ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.16)'; g.stroke(); }
          g.fillStyle = on ? '#0b0d10' : q.done ? '#ffffff' : 'rgba(255,255,255,.5)'; g.font = `800 ${q.t.length > 2 ? cs * 0.62 : cs * 1.12}px ${FONT}`; g.fillText(q.t, 0, q.t.length > 2 ? 1 : cs * 0.04); g.restore(); }); }
      // Legende als ruhige Leiste unten
      if (w > 380) { const lf = Math.max(11, fs * 0.74), ly = h - lf * 1.55; g.font = `600 ${lf}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle';
        const items = st.clean ? [] : st.legend || []; let tot = 0; const ws2 = items.map(q => { const m = g.measureText(q[1]).width + lf * 1.5; tot += m + lf; return m; });
        if (items.length) { rrect(10, ly - lf * 1.05, tot + lf * 0.6, lf * 2.1, lf * 1.05); g.fillStyle = 'rgba(10,12,18,.62)'; g.fill(); }
        let lx = 10 + lf * 0.8; items.forEach((q, n) => { g.fillStyle = q[0]; g.beginPath(); g.arc(lx + lf * 0.35, ly, lf * 0.38, 0, 7); g.fill(); g.fillStyle = '#e8ebf1'; g.fillText(q[1], lx + lf * 1.05, ly + 0.5); lx += ws2[n] + lf; });
        g.font = `500 ${lf * 0.92}px ${FONT}`; g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,.4)'; if (!st.fp && !st.les && !st.clean) g.fillText('Ziehen = Ansicht drehen', w - 14, ly + 0.5); }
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

/* ===================================================================================================
   Realistische Figuren (Microsoft Rocketbox, MIT-Lizenz): texturierte, geriggte Menschen mit Gesicht.
   Das Skelett (3ds-Max-Biped, «Bip01 …») wird jedes Bild aus den Gelenkpunkten der App ausgerichtet –
   Rumpf und Kopf über volle Achsenkreuze, Arme und Beine über die Richtung zum nächsten Gelenk.
   Boxhandschuhe bzw. Pratzen sitzen an den Handknochen.
   =================================================================================================== */
const RB = { Hips: 'Pelvis', Spine: 'Spine', Spine1: 'Spine1', Spine2: 'Spine2', Neck: 'Neck', Head: 'Head',
  LeftShoulder: 'L_Clavicle', LeftArm: 'L_UpperArm', LeftForeArm: 'L_Forearm', LeftHand: 'L_Hand', LeftUpLeg: 'L_Thigh', LeftLeg: 'L_Calf', LeftFoot: 'L_Foot', LeftToeBase: 'L_Toe0',
  RightShoulder: 'R_Clavicle', RightArm: 'R_UpperArm', RightForeArm: 'R_Forearm', RightHand: 'R_Hand', RightUpLeg: 'R_Thigh', RightLeg: 'R_Calf', RightFoot: 'R_Foot', RightToeBase: 'R_Toe0' };
const rbSrc = {}, rbTex = {}, texLoader = new THREE.TextureLoader();
const rbWait = {};
const rbTexture = (url, srgb) => { if (!rbTex[url]) { let done; rbWait[url] = new Promise(r => { done = r; }); const t = texLoader.load(url, done, undefined, done); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; rbTex[url] = t; } return rbTex[url]; };

// Boxhandschuh: gepolsterter Faustteil, Daumen, Manschette mit weissem Rand – y zeigt zu den Fingern, x zum Daumen
function makeGlove(color, pad) {
  const g = new THREE.Group();
  const leather = new THREE.MeshPhysicalMaterial({ color, roughness: 0.36, clearcoat: 0.55, clearcoatRoughness: 0.32 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf1f1f1, roughness: 0.55 }), dark = new THREE.MeshStandardMaterial({ color: 0x17181c, roughness: 0.6 });
  const add = (geo, mt, x, y, z, sc, rz) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); if (sc) o.scale.set(sc[0], sc[1], sc[2]); if (rz) o.rotation.z = rz; o.castShadow = true; g.add(o); return o; };
  if (pad) { // Pratze: flaches, leicht gewölbtes Polster mit Zielpunkt, Handrücken dahinter
    const disc = add(new THREE.SphereGeometry(0.115, 36, 20), leather, 0, 0.1, 0.03, [1, 1.22, 0.36]);
    add(new THREE.CircleGeometry(0.036, 28), white, 0, 0.1, 0.0725);
    add(new THREE.RingGeometry(0.07, 0.078, 36), white, 0, 0.1, 0.066);
    add(new THREE.SphereGeometry(0.07, 24, 16), dark, 0, 0.08, -0.012, [1, 1.3, 0.5]);
    add(new THREE.CylinderGeometry(0.046, 0.05, 0.07, 24), dark, 0, -0.02, 0);
    g.userData.face = disc;
  } else {
    const prof = [[0.0, 0.215], [0.03, 0.212], [0.056, 0.198], [0.072, 0.172], [0.079, 0.138], [0.078, 0.1], [0.07, 0.066], [0.058, 0.04], [0.05, 0.02], [0.049, 0.0]].map(q => new THREE.Vector2(q[0], q[1])).reverse();
    add(new THREE.LatheGeometry(prof, 36), leather, 0, 0.0, 0.004, [1, 1, 0.86]);
    add(new THREE.SphereGeometry(0.036, 24, 16), leather, 0.062, 0.088, 0.014, [0.95, 1.75, 0.95], -0.32); // Daumen
    add(new THREE.CylinderGeometry(0.05, 0.054, 0.085, 28), leather, 0, -0.04, 0.002, [1, 1, 0.9]);
    add(new THREE.CylinderGeometry(0.0555, 0.0575, 0.03, 28), white, 0, -0.068, 0.002, [1, 1, 0.9]);
    add(new THREE.CylinderGeometry(0.0508, 0.0508, 0.012, 28), white, 0, 0.004, 0.002, [1, 1, 0.9]);
  }
  g.userData.mat = leather;
  return g;
}

// Drehknochen nachrüsten: Die Figuren haben pro Arm nur je einen Knochen für Ober- und Unterarm. Dreht sich der Arm um seine Achse (Schulter nach innen,
// Faust beim Schlag), würde die Haut am Gelenk wie ein Bonbonpapier abgeschnürt. Zwei zusätzliche Knochen verteilen die Drehung über die Länge.
function addTwistBones(src) {
  if (src.userData.twist) return; src.userData.twist = true; src.updateMatrixWorld(true);
  const all = {}; src.traverse(o => { if (o.isBone) all[o.name.replace(/^Bip01[ _]?/, '')] = o; });
  const made = [];
  ['L', 'R'].forEach(s => [['UpperArm', 'Forearm', 'UpTwist', true], ['Forearm', 'Hand', 'FoTwist', false]].forEach(([a, b, nm, atRoot]) => {
    const A = all[s + '_' + a], C = all[s + '_' + b]; if (!A || !C) return;
    const t = new THREE.Bone(); t.name = 'Bip01_' + s + '_' + nm; t.position.copy(A.position); t.quaternion.copy(A.quaternion); t.scale.copy(A.scale); A.parent.add(t); t.updateMatrixWorld(true); made.push([A, C, t, atRoot]);
  }));
  const done = new Set(), v = new THREE.Vector3(), a = new THREE.Vector3(), d = new THREE.Vector3();
  src.traverse(o => {
    if (!o.isSkinnedMesh) return; const sk = o.skeleton, base = sk.bones.length, use = made.filter(m => sk.bones.includes(m[0]));
    const inv = sk.boneInverses.slice(), bones = sk.bones.slice(); use.forEach(m => { bones.push(m[2]); inv.push(sk.boneInverses[sk.bones.indexOf(m[0])].clone()); });
    if (!done.has(o.geometry)) { done.add(o.geometry);
      const P = o.geometry.attributes.position, SI = o.geometry.attributes.skinIndex, SW = o.geometry.attributes.skinWeight;
      use.forEach((m, k) => { const ia = sk.bones.indexOf(m[0]), ic = sk.bones.indexOf(m[2 - 1]); if (ic < 0) return;
        a.setFromMatrixPosition(sk.boneInverses[ia].clone().invert()); d.setFromMatrixPosition(sk.boneInverses[ic].clone().invert()).sub(a); const L2 = d.lengthSq();
        for (let i = 0; i < P.count; i++) for (let c = 0; c < 4; c++) { if (SI.getComponent(i, c) !== ia) continue; const w = SW.getComponent(i, c); if (w <= 0) continue;
          v.fromBufferAttribute(P, i).applyMatrix4(o.bindMatrix).sub(a); let t = Math.min(1, Math.max(0, v.dot(d) / L2)); t = t * t * (3 - 2 * t); const f = m[3] ? 1 - t : t; if (f <= 0.01) continue;
          let e = -1, lo = 1e9; for (let q = 0; q < 4; q++) if (q !== c && SW.getComponent(i, q) < lo) { lo = SW.getComponent(i, q); e = q; }
          if (lo > 0.02 && w * f < lo) continue; // kein freier Platz und das vorhandene Gewicht ist wichtiger
          SI.setComponent(i, e, base + k); SW.setComponent(i, e, w * f + Math.max(0, lo)); SW.setComponent(i, c, w * (1 - f)); break; }
      }); SI.needsUpdate = SW.needsUpdate = true; }
    o.bind(new THREE.Skeleton(bones, inv), o.bindMatrix);
  });
}

function makeRbFighter(scene, name, style = 'me', opt = {}) {
  const api = { group: new THREE.Group(), ready: false, error: null, update() {}, fade() {}, setBare() {}, dispose() { scene.remove(api.group); } };
  api.group.visible = false; scene.add(api.group);
  const dir = 'modelle/' + name + '/';
  rbSrc[name] = rbSrc[name] || new FBXLoader().loadAsync(dir + 'figur.fbx');
  rbSrc[name].then(src => {
    addTwistBones(src);
    const root = SkeletonUtils.clone(src), B = {}, all = {}; api.group.add(root);
    root.traverse(o => { if (o.isBone) all[o.name.replace(/^Bip01[ _]?/, '')] = o; });
    for (const n in RB) B[n] = all[RB[n]];
    const mats = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = style !== 'ghost'; o.frustumCulled = false;
      const mk = m => {
        let x;
        if (style === 'ghost') x = new THREE.MeshBasicMaterial({ color: 0xaab6d6, transparent: true, opacity: 0.16, depthWrite: false });
        else { const part = /head/i.test(m.name) ? 'head' : 'body', hair = /opac/i.test(m.name);
          x = new (LITE || hair ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial)(Object.assign({ map: rbTexture(dir + (hair ? 'opacity.png' : part + '.jpg'), true), normalMap: hair ? null : rbTexture(dir + part + '_n.jpg'), roughness: part === 'head' ? 0.5 : 0.6, metalness: 0, envMapIntensity: 0.75 }, LITE || hair ? {} : { clearcoat: 0.22, clearcoatRoughness: 0.5 }));
          if (hair) { x.transparent = true; x.alphaTest = 0.35; x.side = THREE.DoubleSide; }
          x.normalScale.set(0.9, 0.9); }
        x.name = m.name; mats.push(x); return x; };
      o.material = Array.isArray(o.material) ? o.material.map(mk) : mk(o.material);
    });
    root.updateMatrixWorld(true);
    const wp = n => B[n].getWorldPosition(new THREE.Vector3());
    const leg = wp('LeftUpLeg').distanceTo(wp('LeftLeg')) + wp('LeftLeg').distanceTo(wp('LeftFoot'));
    root.scale.multiplyScalar(126 * K / leg); root.updateMatrixWorld(true); // Beinlänge an die Posen der App angleichen
    const restQ = {}, restP = {}, restDir = {};
    for (const n in B) { restQ[n] = B[n].getWorldQuaternion(new THREE.Quaternion()); restP[n] = wp(n); }
    const CH = { LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', LeftFoot: 'LeftToeBase', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot', RightFoot: 'RightToeBase' };
    for (const n in CH) restDir[n] = restP[CH[n]].clone().sub(restP[n]).normalize();
    const hipOff = restP.Hips.clone().sub(restP.LeftUpLeg.clone().lerp(restP.RightUpLeg, 0.5));
    // Gliedmassen über Zwei-Knochen-IK: Hand und Fuss treffen ihr Ziel genau (mit den echten Knochenlängen der Figur),
    // Ellbogen und Knie zeigen dorthin, wo die Haltung sie vorgibt. So rutschen die Füsse nicht und die Faust landet, wo sie soll.
    const LEN = {}; [['LeftArm', 'LeftForeArm', 'LeftHand'], ['RightArm', 'RightForeArm', 'RightHand'], ['LeftUpLeg', 'LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg', 'RightFoot']].forEach(c => { LEN[c[0]] = [restP[c[0]].distanceTo(restP[c[1]]), restP[c[1]].distanceTo(restP[c[2]])]; });
    // Sohlenhöhe der Figur in Ruhelage: daran werden Knöchel und Ballen ausgerichtet, damit die Schuhe auf dem Boden stehen
    let sole = Infinity; root.traverse(o => { if (!o.isSkinnedMesh) return; const P = o.geometry.attributes.position, v = new THREE.Vector3(); for (let n = 0; n < P.count; n += 1) { o.getVertexPosition(n, v); v.applyMatrix4(o.matrixWorld); if (v.y < sole) sole = v.y; } });
    if (!isFinite(sole)) sole = 0;
    const ankleH = restP.LeftFoot.y - sole, ballH = restP.LeftToeBase.y - sole, footLen = restP.LeftFoot.distanceTo(restP.LeftToeBase);
    const hipParent = B.Hips.parent, hipParentQ = hipParent.getWorldQuaternion(new THREE.Quaternion());
    // Handschuhe/Pratzen: Finger einziehen (verschwinden im Handschuh), Handschuh an der Hand ausrichten
    const gloves = {};
    [['Left', 'L'], ['Right', 'R']].forEach(([side, s]) => {
      const h = B[side + 'Hand'], ws = h.getWorldScale(new THREE.Vector3()).x, mid = all[s + '_Finger2'], th = all[s + '_Finger0'];
      for (let i = 0; i < 5; i++) { const f = all[s + '_Finger' + i]; if (f) f.scale.setScalar(0.02); }
      const gl = makeGlove(opt.pads ? 0xc22a1e : style === 'opp' ? 0x1c1d22 : side === 'Left' ? 0xd6281c : 0x2776d8, !!opt.pads);
      const y = (mid ? mid.position.clone() : new THREE.Vector3(1, 0, 0)).normalize(), t = (th ? th.position.clone() : new THREE.Vector3(0, 0, 1));
      const x = t.addScaledVector(y, -t.dot(y)).normalize(), z = new THREE.Vector3().crossVectors(x, y).normalize();
      gl.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); gl.scale.setScalar(1 / ws);
      if (style === 'ghost') gl.traverse(o => { if (o.isMesh) { o.material = mats[0]; o.castShadow = false; } });
      h.add(gl); gloves[side] = gl; if (style !== 'ghost') { mats.push(gl.userData.mat); }
    });
    api.B = B; api.root = root; api.gloves = gloves;
    let bare = false; // ohne Handschuhe (Homeworkout): Hände sichtbar
    api.setBare = v => { if (v === bare) return; bare = v; ['L', 'R'].forEach(s => { for (let i = 0; i < 5; i++) { const f = all[s + '_Finger' + i]; if (f) f.scale.setScalar(v ? 1 : 0.02); } }); gloves.Left.visible = gloves.Right.visible = !v; };
    // Faust ohne Handschuh: Finger rollen zur Handfläche ein, der Daumen legt sich davor (0 = offene Hand, 1 = Faust)
    const curl = []; ['L', 'R'].forEach(s => { const palm = new THREE.Vector3(s === 'L' ? -1 : 1, 0, 0); for (let i = 0; i < 5; i++) ['', '1', '2'].forEach((x, k) => { const f = all[s + '_Finger' + i + x]; if (!f) return; const nx = f.children.find(o => o.isBone) || null, wq = f.getWorldQuaternion(new THREE.Quaternion());
      const d = nx ? nx.getWorldPosition(new THREE.Vector3()).sub(f.getWorldPosition(new THREE.Vector3())) : f.getWorldPosition(new THREE.Vector3()).sub(f.parent.getWorldPosition(new THREE.Vector3())); const ax = (i === 0 ? new THREE.Vector3(0, 0, 1) : d.normalize()).cross(palm).normalize().applyQuaternion(wq.invert());
      curl.push([f, f.quaternion.clone(), ax, (i === 0 ? [40, 55, 50] : [72, 92, 58])[k] * Math.PI / 180]); }); });
    let fistW = 0; api.setFist = v => { fistW += Math.max(-0.12, Math.min(0.12, v - fistW)); curl.forEach(c => { c[0].quaternion.copy(c[1]).multiply(new THREE.Quaternion().setFromAxisAngle(c[2], c[3] * fistW)); }); };
    const curW = new Map(), m4 = new THREE.Matrix4();
    const basis = (X, Yr) => { const Z = new THREE.Vector3().crossVectors(X, Yr).normalize(), Y = new THREE.Vector3().crossVectors(Z, X).normalize(); return new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(X.clone().normalize(), Y, Z)); };
    // Ruhe-Achsenkreuze (T-Pose, Blick nach +z): damit D = aktuelles Kreuz · Ruhekreuz⁻¹ die Drehung gegenüber der Ruhelage ist
    const X0 = new THREE.Vector3(1, 0, 0), Y0 = new THREE.Vector3(0, 1, 0), rest0 = basis(X0, Y0).invert();
    const frame = (X, Yr) => basis(X, Yr).multiply(rest0);
    const set = (n, D) => { const b = B[n], w = D.clone().multiply(restQ[n]), pw = curW.get(b.parent) || hipParentQ; b.quaternion.copy(pw.clone().invert().multiply(w)); curW.set(b, w); return D; };
    const pass = b => { if (b && !curW.has(b)) { const pw = curW.get(b.parent) || hipParentQ; curW.set(b, pw.clone().multiply(b.quaternion)); } };
    const aim = (n, from, to, Dp) => { const t = to.clone().sub(from); if (t.lengthSq() < 1e-8) return set(n, Dp); const v = restDir[n].clone().applyQuaternion(Dp); return set(n, new THREE.Quaternion().setFromUnitVectors(v, t.normalize()).multiply(Dp)); };
    // --- Gliedmassen -----------------------------------------------------------------------------------------
    // Jeder Arm/jedes Bein liegt in einer Ebene (Schulter–Ellbogen–Hand). Diese Ebene legt auch die Drehung der Knochen um ihre eigene Achse fest:
    // Ellbogenspitze und Kniescheibe zeigen immer dorthin, wohin das Gelenk wirklich knickt.
    const v3 = () => new THREE.Vector3(), sm01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const dn = (d, n) => { const X = d.clone().normalize(), Z = n.clone().addScaledVector(X, -n.dot(X)).normalize(), Y = v3().crossVectors(Z, X); return new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(X, Y, Z)); };
    const REST = {};
    [['LeftArm', 'LeftForeArm', 'LeftHand'], ['RightArm', 'RightForeArm', 'RightHand'], ['LeftUpLeg', 'LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg', 'RightFoot']].forEach((c, k) => {
      const u = restP[c[1]].clone().sub(restP[c[0]]), l = restP[c[2]].clone().sub(restP[c[1]]), n = k < 2 ? v3().crossVectors(u, l) : new THREE.Vector3(1, 0, 0);
      REST[c[0]] = dn(u, n).invert(); REST[c[1]] = dn(l, n).invert(); });
    ['Left', 'Right'].forEach(sd => { const s = sd[0], h = restP[sd + 'Hand'], m = all[s + '_Finger2'].getWorldPosition(v3()).sub(h), t = all[s + '_Finger0'].getWorldPosition(v3()).sub(h); REST[sd + 'Hand'] = dn(m, t).invert();
      const f = restP[sd + 'ToeBase'].clone().sub(restP[sd + 'Foot']); REST[sd + 'Foot'] = dn(f, v3().crossVectors(UP, f)).invert(); f.y = 0; REST[sd + 'ToeBase'] = dn(f, v3().crossVectors(UP, f)).invert(); });
    const twB = {}; ['L', 'R'].forEach(s => { twB[s] = [all[s + '_UpTwist'], all[s + '_FoTwist']]; });
    const setB = (b, w) => { const pw = curW.get(b.parent) || hipParentQ; b.quaternion.copy(pw.clone().invert().multiply(w)); curW.set(b, w); };
    const st0 = { t: 0, pole: {} }, HEADR = 0.105, gloveR = opt.pads ? 0.07 : 0.082;
    // Zwei-Knochen-Kette: liefert die Drehungen; weicher Anschlag kurz vor der Streckung, damit Ellbogen und Knie nicht «einrasten»
    const chain = (up, lo, S, target, pole, minAng, maxR) => {
      const a = LEN[up][0], b = LEN[up][1], L = a + b, D = v3().subVectors(target, S); let d = D.length(); if (d < 1e-5) { D.set(0, -1, 0); d = 1e-5; } D.multiplyScalar(1 / d);
      const s0 = L * (maxR - 0.05), s1 = L * 0.05; if (d > s0) d = s0 + s1 * (1 - Math.exp(-(d - s0) / s1));
      const dmin = Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(minAng * Math.PI / 180)); if (d < dmin + 0.04) { const t = Math.max(0, d - dmin + 0.04); d = dmin + t * t / 0.16; }
      const P = pole.clone().addScaledVector(D, -pole.dot(D)); if (P.lengthSq() < 1e-8) P.set(D.y, -D.x, 0.01); P.normalize();
      const ca = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d))), h = a * Math.sqrt(1 - ca * ca), E = S.clone().addScaledVector(D, a * ca).addScaledVector(P, h), H = S.clone().addScaledVector(D, d);
      return { E, H, D, P, h, n: v3().crossVectors(P, D), a, ca }; };
    const damp = (key, P, now, tau) => { // Knickrichtung zeitlich beruhigen: kein Umspringen von einem Bild zum nächsten
      const o = st0.pole[key], dt = (now - (o ? o.t : -1e9)) / 1000; if (now == null || !o || dt > 0.25 || dt < 0) { if (now != null) st0.pole[key] = { t: now, p: P.clone().normalize() }; return P; }
      o.t = now; o.p.lerp(P.clone().normalize(), 1 - Math.exp(-dt / tau)); if (o.p.lengthSq() < 1e-4) o.p.copy(P); o.p.normalize(); return o.p.clone(); };
    api.update = (j, mir, now, pron, bareH, lying, palm, boxing) => {
      const L = mir ? 'R' : 'L', R = mir ? 'L' : 'R', q = n => V3(j[n]);
      const LP = q(L + 'P'), RP = q(R + 'P'), LW = q(L + 'W'), RW = q(R + 'W'), LS = q(L + 'S'), RS = q(R + 'S'), H = q('H'), N = q('N'), NO = q('NO');
      const hipC = LP.clone().lerp(RP, 0.5), wC = LW.clone().lerp(RW, 0.5), shC = LS.clone().lerp(RS, 0.5);
      curW.clear();
      const Dh = frame(LP.clone().sub(RP), wC.clone().sub(hipC)), Dc = frame(LS.clone().sub(RS), shC.clone().sub(wC));
      const up = H.clone().sub(N).normalize().lerp(UP, 0.5).normalize(), fw = NO.clone().sub(H).normalize(), Dhead = frame(new THREE.Vector3().crossVectors(up, fw), up);
      // Füsse: der Ballen steht fest, der Knöchel ergibt sich daraus (Ferse darf sich heben und drehen)
      const foot = {}; let drop = 0;
      [['Left', L], ['Right', R]].forEach(([bn, s2]) => { const F = q(s2 + 'F'), T = q(s2 + 'T'); F.y += ankleH - 12 * K; T.y += ballH - 5 * K; const d = v3().subVectors(T, F).normalize(); F.copy(T).addScaledVector(d, -footLen); foot[bn] = { F, T, d };
        if (!lying) { const hp = restP[bn + 'UpLeg'].clone().sub(restP.LeftUpLeg.clone().lerp(restP.RightUpLeg, 0.5)).applyQuaternion(Dh).add(hipC), r2 = (hp.x - F.x) ** 2 + (hp.z - F.z) ** 2, Lm = (LEN[bn + 'UpLeg'][0] + LEN[bn + 'UpLeg'][1]) * 0.975;
          drop = Math.max(drop, hp.y - F.y - Math.sqrt(Math.max(0.01, Lm * Lm - r2))); } });
      drop = Math.min(0.12, Math.max(0, drop)); // Becken senkt sich, wenn ein Bein sonst nicht bis zum Boden reicht
      hipC.y -= drop;
      B.Hips.position.copy(hipParent.worldToLocal(hipC.clone().add(hipOff.clone().applyQuaternion(Dh))));
      set('Hips', Dh); set('Spine', Dh.clone().slerp(Dc, 0.3)); set('Spine1', Dh.clone().slerp(Dc, 0.65)); set('Spine2', Dc);
      set('Neck', Dc.clone().slerp(Dhead, 0.45)); set('Head', Dhead);
      set('LeftShoulder', Dc); set('RightShoulder', Dc);
      B.Hips.updateWorldMatrix(true, true); // Rumpf steht – jetzt liegen Schulter- und Hüftgelenke der Figur fest
      const cL = B.LeftArm.getWorldPosition(v3()), cR = B.RightArm.getWorldPosition(v3()), cM = cL.clone().add(cR).multiplyScalar(0.5), halfW = cL.distanceTo(cR) / 2, axL = cL.clone().sub(cM).normalize();
      const fwdC = new THREE.Vector3(0, 0, 1).applyQuaternion(Dc), upC = new THREE.Vector3(0, 1, 0).applyQuaternion(Dc), fwdH = new THREE.Vector3(0, 0, 1).applyQuaternion(Dhead), headC = B.Head.getWorldPosition(v3()).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(Dhead), 0.075).addScaledVector(fwdH, 0.025);
      // Zielpunkte der Hände: weder im eigenen Kopf noch ineinander
      const arm = {}, gR = bareH ? 0.035 : gloveR, off = bareH ? 0.07 : 0.095;
      [['Left', L], ['Right', R]].forEach(([bn, s2]) => { const T = q(s2 + 'H'), E0 = q(s2 + 'E'), S0 = q(s2 + 'S'); T.y -= drop; arm[bn] = { T, hint: E0.clone().sub(S0), fd: T.clone().sub(E0).setY(T.y + drop - E0.y).normalize(), out: axL.clone().multiplyScalar(bn === 'Left' ? 1 : -1), s2 }; });
      const fist = o => opt.pads ? o.T.clone() : o.T.clone().addScaledVector(o.fd, off);
      // Faust bleibt vor der eigenen Schulter (Blickrichtung), auch wenn der Oberkörper noch dreht – sonst klappt der Ellbogen nach hinten weg
      if (!bareH || boxing) for (const bn in arm) { const o = arm[bn], fx = o.T.clone().sub(bn === 'Left' ? cL : cR).dot(fwdH), m = 0.17, x = m - fx; if (x > -0.05) o.T.addScaledVector(fwdH, x > 0.05 ? x : (x + 0.05) * (x + 0.05) / 0.2); }
      for (let it = 0; it < 2; it++) {
        for (const bn in arm) { const o = arm[bn], G = fist(o), d = G.clone().sub(headC), min = HEADR + gR; if (d.length() < min) { d.addScaledVector(fwdH, 0.05).addScaledVector(o.out, 0.05).normalize(); // so weit hinausschieben, bis der Handschuh die Wange nur noch berührt
            const g0 = G.clone().sub(headC), pd = g0.dot(d), t = -pd + Math.sqrt(Math.max(0, pd * pd - g0.lengthSq() + min * min)); o.T.addScaledVector(d, t); } }
        if (!bareH) { const d = fist(arm.Left).sub(fist(arm.Right)), l = d.length(), min = 2 * gR * 0.97; if (l < min) { d.addScaledVector(axL, 0.03).normalize(); arm.Left.T.addScaledVector(d, (min - l) / 2); arm.Right.T.addScaledVector(d, -(min - l) / 2); } }
      }
      [['Left', 'L'], ['Right', 'R']].forEach(([bn, s]) => {
        const o = arm[bn], S = (bn === 'Left' ? cL : cR).clone(), LA = LEN[bn + 'Arm'][0] + LEN[bn + 'Arm'][1];
        // Schulterblatt geht mit: beim Strecken schiebt sich die Schulter nach vorne, über Kopf hebt sie sich
        const D0 = o.T.clone().sub(S), e0 = D0.length() / LA; D0.normalize(); const amt = 0.05 * sm01(0.82, 1.04, e0) + 0.035 * sm01(0.35, 0.9, D0.dot(upC)), cp = B[bn + 'Shoulder'].getWorldPosition(v3()), v0 = S.clone().sub(cp), v1 = v0.clone().addScaledVector(D0, amt).normalize();
        const Dcl = new THREE.Quaternion().setFromUnitVectors(v0.clone().normalize(), v1).multiply(Dc); set(bn + 'Shoulder', Dcl); S.copy(cp).addScaledVector(v1, v0.length());
        // Ellbogen: Vorgabe der Haltung, dazu ein kleiner Anteil «nach unten aussen», damit die Richtung nie unbestimmt ist
        if (opt.pads) { const Cp = o.T.clone(); for (let n = 0; n < 4; n++) { const c = chain(bn + 'Arm', bn + 'ForeArm', S, o.T, o.hint, 38, 0.985); o.T.copy(Cp).addScaledVector(c.H.sub(c.E).normalize(), -0.1); } } // Ziel ist die Mitte der Pratze, nicht das Handgelenk
        const D = o.T.clone().sub(S).normalize(), hp = o.hint.clone().multiplyScalar(1 / Math.max(0.05, o.hint.length())); hp.addScaledVector(D, -hp.dot(D));
        const pd = upC.clone().multiplyScalar(-0.7).addScaledVector(o.out, 0.6).addScaledVector(fwdC, -0.35); pd.addScaledVector(D, -pd.dot(D));
        let P = hp.addScaledVector(pd, 0.22); if (P.lengthSq() < 1e-6) P.copy(o.out); P.normalize();
        for (let n = 0; n < 4; n++) { const c = chain(bn + 'Arm', bn + 'ForeArm', S, o.T, P, 38, 0.985); // nicht in den Rumpf
          const rel = c.E.clone().sub(cM), miss = halfW * 0.84 - rel.dot(o.out), w = sm01(0.0, 0.1, S.clone().sub(c.E).dot(upC)) * (1 - sm01(0.13, 0.25, c.E.clone().sub(S).dot(fwdC))); if (miss * w < 1e-3) break;
          P.addScaledVector(o.out, miss * w / Math.max(0.08, c.h) * 1.1); P.addScaledVector(D, -P.dot(D)).normalize(); }
        P = damp(bn + 'A', P, now, 0.07);
        const c = chain(bn + 'Arm', bn + 'ForeArm', S, o.T, P, 38, 0.985), du = c.E.clone().sub(S), dl = c.H.clone().sub(c.E);
        const Qu = dn(du, c.n).multiply(REST[bn + 'Arm']), Qf = dn(dl, c.n).multiply(REST[bn + 'ForeArm']);
        // Faust: in der Deckung Daumen zum Gesicht, beim geraden Schlag dreht sie bis zum Handrücken nach oben
        const flex = du.clone().negate(); dl.normalize(); flex.addScaledVector(dl, -flex.dot(dl)); if (flex.lengthSq() < 1e-6) flex.copy(P).negate(); flex.normalize();
        let straight = sm01(0.6, 1, c.H.distanceTo(S) / LA), pr = pron && (!bareH || boxing) ? pron[o.s2 === 'L' ? 0 : 1] : 0; { const k0 = bn + 'P', q0 = st0.pole[k0], dt = q0 && now != null ? (now - q0.t) / 1000 : 1; if (q0 && dt >= 0 && dt < 0.25) straight = q0.p + (straight - q0.p) * (1 - Math.exp(-dt / 0.055)); if (now != null) st0.pole[k0] = { t: now, p: straight }; } const ang = ((bareH && !boxing ? 0 : 85 * straight) + pr) * (bn === 'Left' ? 1 : -1) * Math.PI / 180;
        const th = flex.applyAxisAngle(dl, ang); if (palm && palm[o.s2]) { const pn = new THREE.Vector3(...palm[o.s2]), t2 = v3().crossVectors(dl, pn); if (t2.lengthSq() > 0.01) th.copy(t2.normalize()); } const Qh = dn(dl, th).multiply(REST[bn + 'Hand']);
        const tb = twB[s]; if (tb[0]) { const mn = new THREE.Quaternion().setFromUnitVectors(restDir[bn + 'Arm'].clone().applyQuaternion(Dcl), du.clone().normalize()).multiply(Dcl); setB(tb[0], Qu.clone().slerp(mn, 0.65).multiply(restQ[bn + 'Arm'])); }
        set(bn + 'Arm', Qu); if (tb[1]) { tb[1].quaternion.identity(); const dH = dn(dl, th).multiply(REST[bn + 'Hand']), rel = Qf.clone().invert().multiply(dH), ax = restDir[bn + 'ForeArm'], tw = new THREE.Quaternion(ax.x * (rel.x * ax.x + rel.y * ax.y + rel.z * ax.z), ax.y * (rel.x * ax.x + rel.y * ax.y + rel.z * ax.z), ax.z * (rel.x * ax.x + rel.y * ax.y + rel.z * ax.z), rel.w).normalize(); setB(tb[1], Qf.clone().multiply(new THREE.Quaternion().slerp(tw, 0.8)).multiply(restQ[bn + 'ForeArm'])); }
        set(bn + 'ForeArm', Qf); set(bn + 'Hand', Qh);
        // Bein: Knie folgt der Haltung und zeigt über die Fussspitze
        const ft = foot[bn], Sl = B[bn + 'UpLeg'].getWorldPosition(v3()), Dl = ft.F.clone().sub(Sl).normalize(), k0 = q(o.s2 + 'K'); k0.y -= drop * 0.5; const kh = k0.sub(q(o.s2 + 'P')).multiplyScalar(1 / (63 * K)), td = ft.d.clone(); if (!lying) td.y = 0;
        kh.addScaledVector(Dl, -kh.dot(Dl)); td.addScaledVector(Dl, -td.dot(Dl)); let Pl = kh.addScaledVector(td, 0.35); const kf = new THREE.Vector3(0, 0, 1).applyQuaternion(Dh); kf.addScaledVector(Dl, -kf.dot(Dl)); Pl.addScaledVector(kf, 0.2); if (Pl.lengthSq() < 1e-6) Pl.copy(kf); Pl.normalize(); Pl = damp(bn + 'L', Pl, now, 0.04);
        const l = chain(bn + 'UpLeg', bn + 'Leg', Sl, ft.F, Pl, 32, 0.995); set(bn + 'UpLeg', dn(l.E.clone().sub(Sl), l.n).multiply(REST[bn + 'UpLeg'])); set(bn + 'Leg', dn(l.H.clone().sub(l.E), l.n).multiply(REST[bn + 'Leg']));
        const side = v3().crossVectors(UP, ft.d).addScaledVector(l.n, 0.12), Qft = dn(ft.d, side).multiply(REST[bn + 'Foot']); set(bn + 'Foot', Qft);
        const fl = v3().crossVectors(side.clone().setY(0).normalize(), UP), air = sm01(0.03, 0.09, ft.T.y - ballH), Qt = dn(fl, v3().crossVectors(UP, fl)).multiply(REST[bn + 'ToeBase']); set(bn + 'ToeBase', Qt.slerp(Qft, air));
      });
      if (style === 'me' && !opt.pads) { gloves.Left.userData.mat.color.set(mir ? 0x2776d8 : 0xd6281c); gloves.Right.userData.mat.color.set(mir ? 0xd6281c : 0x2776d8); }
    };
    // Kamera hinter dem Gegner: Gegner nur noch als durchscheinende Silhouette, damit er die eigene Figur nicht verdeckt
    const veil = new THREE.MeshBasicMaterial({ color: 0x8f9bb8, transparent: true, opacity: 0.13, depthWrite: false }), meshes = [];
    api.group.traverse(x => { if (x.isMesh) meshes.push([x, x.material]); });
    let faded = false;
    api.fade = o => { const f = o < 1; if (style === 'ghost' || f === faded) return; faded = f; meshes.forEach(([x, m]) => { x.material = f ? veil : m; x.castShadow = !f; }); };
    // erst zeigen, wenn auch die Texturen geladen sind (sonst erscheint die Figur kurz schwarz)
    return Promise.all(Object.keys(rbWait).filter(u => u.indexOf(dir) === 0).map(u => rbWait[u]));
  }).then(() => { api.ready = true; }).catch(e => { api.error = e; console.warn('Figur konnte nicht geladen werden:', e); });
  return api;
}
