// The static build supplies content fingerprints and the list of public assets.
const shell = 'chronobot-shell-' + SHELL_VERSION;
const media = 'chronobot-media-' + MEDIA_VERSION;
const pending = new Map();

self.addEventListener('install', event => {
  event.waitUntil(caches.open(shell).then(cache =>
    cache.addAll(SHELL_FILES.map(path => new Request(path,{cache:'reload'})))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (/^chronobot-(shell|media)-/.test(name) && name !== shell && name !== media) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

async function mediaFile(path) {
  const cache = await caches.open(media);
  const saved = await cache.match(path);
  if (saved) return saved;
  if (!pending.has(path)) {
    const job = fetch(path,{redirect:'error'}).then(async response => {
      if (response.status !== 200 || response.headers.get('content-type')?.includes('text/html')) {
        throw Error('Media unavailable');
      }
      const blob = await response.blob();
      try { await cache.put(path,new Response(blob)); }
      catch { /* Playback can continue when storage is full. */ }
      return blob;
    }).finally(()=>pending.delete(path));
    pending.set(path,job);
  }
  return new Response(await pending.get(path));
}

async function serveMedia(request,path) {
  const response = await mediaFile(path);
  const range = request.headers.get('range');
  if (!range) return response;
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match) return response;
  const blob = await response.blob();
  const start = match[1] ? Number(match[1]) : Math.max(0,blob.size-Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]),blob.size-1) : blob.size-1;
  if (start > end) {
    return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+blob.size}});
  }
  return new Response(blob.slice(start,end+1,blob.type),{status:206,headers:{
    'Accept-Ranges':'bytes','Content-Length':String(end-start+1),
    'Content-Range':'bytes '+start+'-'+end+'/'+blob.size
  }});
}

self.addEventListener('fetch', event => {
  const {request} = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const path = url.pathname === '/index.html' ? '/' : url.pathname;
  if (SHELL_FILES.includes(path)) {
    event.respondWith(caches.open(shell).then(async cache => await cache.match(path) || fetch(request)));
  } else if (MEDIA_FILES.includes(path)) {
    event.respondWith(serveMedia(request,path).catch(()=>fetch(request)));
  }
});

self.addEventListener('message', event => {
  if (event.data !== 'save' && event.data !== 'status') return;
  const port = event.ports[0];
  event.waitUntil((async () => {
    const cache = await caches.open(media);
    let completed = 0;
    for (const path of MEDIA_FILES) {
      if (!await cache.match(path)) {
        if (event.data === 'status') return port.postMessage('partial');
        await mediaFile(path);
        if (!await cache.match(path)) throw Error('Not enough storage');
      }
      port.postMessage(Math.round(++completed*100/MEDIA_FILES.length));
    }
    port.postMessage('ready');
  })().catch(()=>port.postMessage('error')));
});

