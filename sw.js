const CACHE = "lovec-vltavinu-reborn-v5-4-2-runtime-51";
const CORE = [
  "./field3d/bark-n.webp",
  "./field3d/bark.webp",
  "./field3d/cast.js",
  "./field3d/engine.js",
  "./field3d/field-n.webp",
  "./field3d/field.webp",
  "./field3d/foliage.webp",
  "./field3d/land.js",
  "./field3d/paths.js",
  "./field3d/light.webp",
  "./field3d/meadow-n.webp",
  "./field3d/meadow.webp",
  "./field3d/mocap.js",
  "./field3d/mocap.md",
  "./field3d/motion.js",
  "./field3d/motors.js",
  "./field3d/path-n.webp",
  "./field3d/path.webp",
  "./field3d/places.js",
  "./field3d/river.js",
  "./field3d/rock-n.webp",
  "./field3d/rock.webp",
  "./field3d/dawn.webp",
  "./field3d/optics.js",
  "./art/slavie.webp",
  "./field3d/hall.js",
  "./finale.css",
  "./showcase.js",
  "./showcase.css",
  "./field3d/scene.js",
  "./field3d/sky.webp",
  "./field3d/three-license.txt",
  "./field3d/town-n.webp",
  "./field3d/town.webp",
  "./field3d/wood-n.webp",
  "./field3d/wood.webp",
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
// A browser may preload an MP3 with a Range request. A concurrent
// cache.addAll() can then see a 206 response and reject the entire install.
// Fetch full audio files on separate URLs, store them under normal play URLs.
async function installGame() {
  const cache=await caches.open(CACHE);
  const audio=CORE.filter(path=>path.endsWith(".mp3"));
  await cache.addAll(CORE.filter(path=>!path.endsWith(".mp3")).map(path=>
    new Request(new URL(path,self.location.href),{cache:"reload"})));
  async function download() {
    while(audio.length) {
      const key=audio.shift();
      const url=new URL(key,self.location.href);
      url.searchParams.set("offline","51");
      const response=await fetch(url,{cache:"no-store"});
      if(response.status!==200)throw new Error("Chybí celý zvuk "+key+" ("+response.status+")");
      await cache.put(key,response);
    }
  }
  await Promise.all(Array.from({length:5},download));
  await self.skipWaiting();
}
self.addEventListener("install",e=>e.waitUntil(installGame()));
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(k => k.startsWith("lovec-vltavinu-reborn-") && k !== CACHE)
    .map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// A media element can request just part of a track, even while offline.
// Return the requested byte interval without forwarding the preload URL.
async function playFromCache(request,response) {
  const blob=await response.blob();
  const length=blob.size;
  const headers=new Headers({
    "Content-Type":"audio/mpeg",
    "Accept-Ranges":"bytes",
    "Content-Length":String(length)
  });
  const range=/^bytes=(\d*)-(\d*)$/i.exec(request.headers.get("Range")||"");
  if(!range||!(range[1]||range[2]))return new Response(blob,{headers});
  const first=range[1]?Number(range[1]):Math.max(0,length-Number(range[2]));
  const last=range[1]&&range[2]?Math.min(length-1,Number(range[2])):length-1;
  if(first>last||first>=length) {
    return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+length}});
  }
  headers.set("Content-Length",String(last-first+1));
  headers.set("Content-Range","bytes "+first+"-"+last+"/"+length);
  return new Response(blob.slice(first,last+1),{status:206,headers});
}

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  // A previous worker may still control the first page after an update.
  const entry = new URL(url.href);
  entry.search="";
  const currentScript = /^\?rev=(?:45|46|49|50|51)$/.test(url.search) &&
    CORE.some(path => (path.endsWith(".js") || path.endsWith(".css")) && new URL(path,self.location.href).href === entry.href);
  const key = currentScript ? entry.href : e.request;
  const core = currentScript || CORE.some(path => new URL(path, self.location.href).href === url.href);
  const navigation = e.request.mode === "navigate";
  if (!navigation && !core) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const media=core && url.pathname.endsWith(".mp3");
    const fallback = await cache.match(navigation ? "./index.html" : key,{ignoreVary:media});
    if(media && fallback)return playFromCache(e.request,fallback);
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