// Offline-Cache: Netz zuerst (damit Updates ankommen), sonst Cache.
const C = 'pbc-v16';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-180.png', './viewer3d.js',
  './lib/three/build/three.module.js', './lib/three/examples/jsm/loaders/FBXLoader.js', './lib/three/examples/jsm/loaders/GLTFLoader.js',
  './lib/three/examples/jsm/utils/SkeletonUtils.js', './lib/three/examples/jsm/utils/BufferGeometryUtils.js',
  './lib/three/examples/jsm/curves/NURBSCurve.js', './lib/three/examples/jsm/curves/NURBSUtils.js', './lib/three/examples/jsm/libs/fflate.module.js',
  // Figuren (Microsoft Rocketbox, MIT-Lizenz)
  './modelle/m4/figur.fbx', './modelle/m4/body.jpg', './modelle/m4/head.jpg', './modelle/m4/body_n.jpg', './modelle/m4/head_n.jpg', './modelle/m2/figur.fbx', './modelle/m2/body.jpg', './modelle/m2/head.jpg', './modelle/m2/body_n.jpg', './modelle/m2/head_n.jpg', './modelle/f2/figur.fbx', './modelle/f2/body.jpg', './modelle/f2/head.jpg', './modelle/f2/body_n.jpg', './modelle/f2/head_n.jpg', './modelle/f2/opacity.png'];
// Vorschaubilder der Übungen: fehlt eines, läuft die App trotzdem offline
const PICS = 'bag_12 bag_123 bag_body bag_circle bag_defense bag_free bag_hooks bag_inout bag_jab bag_power bag_speed d_angle d_block d_elbow d_layback d_roll d_side d_slip d_stepback free_combos fw_basic fw_circle fw_inout fw_pivot head_body hw_bridge hw_climber hw_combo hw_crunch hw_duck hw_frontkick hw_highknee hw_hooks hw_hooksquat hw_jabcross hw_jack hw_knee hw_lunge hw_mob hw_plank hw_pushup hw_shuffle hw_squat jab jab_body_head jab_cross jab_cross_exit jab_cross_hook jab_cross_pivot jab_distance jab_slip_cross kb_goblet kb_lunge kb_overhead kb_row kb_swing ko_combo pad_12 pad_123 pad_1232 pad_body pad_free pad_jab pad_move pad_parry pad_roll pad_slip pad_speed pad_upper plank roll_hook_pivot rx1 rx2 rx3 rx4 sb_free sb_opponent slip_counter sp_12_def sp_body sp_corner sp_counter sp_free sp_jab sp_jab_def sp_lead sp_levels sp_pressure sp_straight sp_touch t_close t_finish t_parry t_slipcross uppercuts'.split(' ').map(x => `./bilder/${x}.webp`);
self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS).then(() => Promise.all(PICS.map(x => c.add(x).catch(() => {}))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('pbc-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      const copy = r.clone();
      caches.open(C).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
