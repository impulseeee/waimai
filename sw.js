const version = "1d7c93cb69091acf"
const files = ["THIRD-PARTY.txt","app.webmanifest","assets/index-D9g0N1Aa.css","assets/index-DfqQUcJO.js","assets/index-DkgChCA8.js","images/food-0.webp","images/food-1.webp","images/food-10.webp","images/food-11.webp","images/food-12.webp","images/food-13.webp","images/food-14.webp","images/food-15.webp","images/food-2.webp","images/food-3.webp","images/food-4.webp","images/food-5.webp","images/food-6.webp","images/food-7.webp","images/food-8.webp","images/food-9.webp","images/icon-0.webp","images/icon-1.webp","images/icon-10.webp","images/icon-11.webp","images/icon-2.webp","images/icon-3.webp","images/icon-4.webp","images/icon-5.webp","images/icon-6.webp","images/icon-7.webp","images/icon-8.webp","images/icon-9.webp","images/ride.webp","index.html","logo-192.png","logo.png","ocr/LICENSE.txt","ocr/NOTICE.txt","ocr/chi_sim.traineddata.gz","ocr/tesseract-core-lstm.js","ocr/tesseract-core-lstm.wasm","ocr/worker.min.js","ocr/worker.min.js.LICENSE.txt"]
// "files" and "version" are prepended at build time.
const prefix = 'fanbibi-' + self.registration.scope + '-'
const cacheName = prefix + version
const shell = new URL('index.html', self.registration.scope).href
const resources = new Set(files.map((file) => new URL(file, self.registration.scope).href))

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(Array.from(resources, (url) => new Request(url, { cache: 'reload' }))),
      ),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((name) => name.startsWith(prefix) && name !== cacheName)
          .map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  url.search = ''
  const key = url.href === self.registration.scope ? shell : url.href
  if (!resources.has(key)) return
  event.respondWith(
    caches.open(cacheName).then(async (cache) => (await cache.match(key)) || fetch(event.request)),
  )
})
