// Offline-Cache: Netz zuerst (damit Updates ankommen), sonst Cache.
const C = 'pbc-v10';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-180.png', './viewer3d.js',
  './lib/three/build/three.module.js', './lib/three/examples/jsm/loaders/FBXLoader.js', './lib/three/examples/jsm/loaders/GLTFLoader.js',
  './lib/three/examples/jsm/utils/SkeletonUtils.js', './lib/three/examples/jsm/utils/BufferGeometryUtils.js',
  './lib/three/examples/jsm/curves/NURBSCurve.js', './lib/three/examples/jsm/curves/NURBSUtils.js', './lib/three/examples/jsm/libs/fflate.module.js',
  // Figuren (Microsoft Rocketbox, MIT-Lizenz)
  './bewegung/video.json', './modelle/m4/figur.fbx', './modelle/m4/body.jpg', './modelle/m4/head.jpg', './modelle/m4/body_n.jpg', './modelle/m4/head_n.jpg', './modelle/m1/figur.fbx', './modelle/m1/body.jpg', './modelle/m1/head.jpg', './modelle/m1/body_n.jpg', './modelle/m1/head_n.jpg', './modelle/f2/figur.fbx', './modelle/f2/body.jpg', './modelle/f2/head.jpg', './modelle/f2/body_n.jpg', './modelle/f2/head_n.jpg', './modelle/f2/opacity.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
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
