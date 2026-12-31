const CACHE = "lovec-vltavinu-reborn-v5-4-2-runtime-45";
const CORE = [
  "./portrait-light.js",
  "./people.js",
  "./art/actors/dash.webp",
  "./art/actors/locals.webp",
  "./art/actors/search.webp",
  "./art/actors/faces.webp",
  "./art/actors/franta.webp",
  "./actors.js",
  "./drivers.js",
  "./air.js",
  "./hydrology.js",
  "./surface.js",
  "./art/actors/car.webp",
  "./art/actors/hunter.webp",
  "./art/actors/machines.webp",
  "./art/actors/people.webp",
  "./art/actors/standing.webp",
  "./art/actors/stride.webp",
  "./art/actors/tractor.webp",
  "./art/besednice.webp",
  "./art/chlum.webp",
  "./art/dig.webp",
  "./art/grain.png",
  "./art/locenice.webp",
  "./art/malse.webp",
  "./art/menu.webp",
  "./art/nesmen.webp",
  "./art/stones.webp",
  "./fonts/Barlow-OFL.txt",
  "./fonts/Condensed.ttf",
  "./fonts/Manrope-OFL.txt",
  "./fonts/Manrope.ttf",
  "./panels.css",
  "./sound.js",
  "./theme.css",
  "./","./index.html","./style.css","./game.js","./manifest.webmanifest",
  "./icon-180.png","./icon-192.png","./icon-512.png",
  "./assets/audio/ambient/ambient-besednice.mp3","./assets/audio/ambient/ambient-chlum.mp3",
  "./assets/audio/ambient/ambient-locenice.mp3","./assets/audio/ambient/ambient-nesmen.mp3",
  "./assets/audio/ambient/ambient-slavia.mp3",
  "./assets/audio/effects/danger-besednice.mp3","./assets/audio/effects/danger-caught.mp3",
  "./assets/audio/effects/danger-chlum.mp3","./assets/audio/effects/danger-nesmen.mp3",
  "./assets/audio/effects/danger-pulse.mp3","./assets/audio/effects/danger-slavia.mp3",
  "./assets/audio/effects/dig-hit.mp3","./assets/audio/effects/dig-impact-hard.mp3",
  "./assets/audio/effects/dig-impact-stone.mp3","./assets/audio/effects/dig-impact-wet.mp3",
  "./assets/audio/effects/dig-miss.mp3","./assets/audio/effects/dig-perfect.mp3",
  "./assets/audio/effects/finding-a.mp3","./assets/audio/effects/finding-b.mp3",
  "./assets/audio/effects/finding-c.mp3","./assets/audio/effects/finding-chime.mp3",
  "./assets/audio/effects/ui-click.mp3","./assets/audio/effects/ui-result.mp3",
  "./assets/ui/nzv-logo-purple.png"
];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(k => k.startsWith("lovec-vltavinu-reborn-") && k !== CACHE)
    .map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  // A previous worker may still control the first page after an update.
  const script = url.pathname.split("/").pop();
  const entry = new URL(["sound.js","actors.js"].includes(script) ? "./"+script : "./game.js", self.location.href);
  const currentScript = url.origin === entry.origin && url.pathname === entry.pathname && url.search === "?rev=45";
  const key = currentScript ? entry.href : e.request;
  const core = currentScript || CORE.some(path => new URL(path, self.location.href).href === url.href);
  const navigation = e.request.mode === "navigate";
  if (!navigation && !core) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const fallback = await cache.match(navigation ? "./index.html" : key);
    if (!navigation && fallback) return fallback;
    try {
      const response = await fetch(e.request);
      if (response.status === 200 && core) {
        await cache.put(key, response.clone());
      }
      return response.ok ? response : (fallback || response);
    } catch {
      return fallback || Response.error();
    }
  })());
});