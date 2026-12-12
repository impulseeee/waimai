import { createServer } from 'node:http'
import { realpath, open } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'

const maxBytes = 512 * 1024
const maxAge = 15 * 60_000
const parts = ['base', 'pack', 'delivery', 'discount']

function check(condition) {
  if (!condition) throw new Error('Invalid price feed')
}

function cleanText(value, maxLength, allowEmpty = false) {
  check(typeof value === 'string' && value.length <= maxLength && !/[\u0000-\u001f\u007f]/.test(value))
  check(allowEmpty || value.trim())
  return value.trim()
}

function integer(value, min, max) {
  check(Number.isSafeInteger(value) && value >= min && value <= max)
  return value
}

function quote(input) {
  if (input === null) return null
  const result = { total: integer(input.total, 0, 99_999_999) }
  if (Object.hasOwn(input, 'minutes')) result.minutes = integer(input.minutes, 1, 1440)
  if (parts.some((key) => Object.hasOwn(input, key))) {
    for (const key of parts) result[key] = integer(input[key], 0, 99_999_999)
    check(result.base + result.pack + result.delivery - result.discount === result.total)
  }
  return result
}

function normalize(payload) {
  check(Array.isArray(payload?.items) && payload.items.length <= 100)
  const now = Date.now()
  const ids = new Set()
  return payload.items.map((item) => {
    const id = 'live-' + cleanText(item.id, 96)
    check(!ids.has(id))
    ids.add(id)
    check(Array.isArray(item.offers) && item.offers.length === 3)
    const offers = item.offers.map(quote)
    check(offers.filter(Boolean).length >= 2)
    return {
      id,
      name: cleanText(item.name, 120),
      brand: cleanText(item.brand, 80, true),
      spec: cleanText(item.spec, 80, true),
      category: integer(item.category, 1, 7),
      offers,
      updatedAt: integer(item.updatedAt, now - maxAge, now + 120_000),
    }
  })
}

async function fetchPrices({ url, token, timeout }, city, query) {
  const endpoint = new URL(url)
  check(!endpoint.username && !endpoint.password)
  // Local development can use an HTTP fixture. Never forward secrets over public HTTP.
  check(
    endpoint.protocol === 'https:' ||
      (endpoint.protocol === 'http:' &&
        (!token || ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname))),
  )
  endpoint.searchParams.set('city', city)
  endpoint.searchParams.set('q', query)
  const headers = { Accept: 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  const response = await fetch(endpoint, {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
  })
  if (!response.ok || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel()
    throw new Error('Price feed unavailable')
  }
  // Enforce the limit on decompressed content even if Content-Length is absent.
  let size = 0
  const chunks = []
  for await (const chunk of response.body) {
    size += chunk.byteLength
    check(size <= maxBytes)
    chunks.push(chunk)
  }
  return normalize(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))))
}

async function prices(res, params, feed) {
  const send = (status, data) => {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(data))
  }
  if (!feed.url) return send(200, { configured: false, items: [] })
  const city = params.get('city')?.trim()
  const query = params.get('q')?.trim() ?? ''
  if (!city || city.length > 64 || query.length > 120 || /[\u0000-\u001f\u007f]/.test(city + query)) {
    return send(400, { configured: true, items: [], error: '请检查城市和搜索词。' })
  }
  try {
    const items = await fetchPrices(feed, city, query)
    send(200, { configured: true, items })
  } catch {
    send(502, { configured: true, items: [], error: '暂时无法获取有效报价，请稍后重试。' })
  }
}

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
}

async function serveAsset(req, res, root, path) {
  let file
  try {
    const name = path === '/' ? 'index.html' : decodeURIComponent(path.slice(1))
    if (/[\\\x00]/.test(name) || name.split('/').some((p) => p.startsWith('.') || !p)) {
      return res.writeHead(404).end()
    }
    const directory = await realpath(root)
    const full = await realpath(resolve(directory, name))
    if (!full.startsWith(directory + sep)) return res.writeHead(404).end()
    file = await open(full, 'r')
    const stat = await file.stat()
    if (!stat.isFile()) return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': mime[extname(full).toLowerCase()] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache',
    })
    if (req.method === 'HEAD') return res.end()
    await pipeline(file.createReadStream(), res)
  } catch {
    if (!res.headersSent) res.writeHead(404).end()
    else res.destroy()
  } finally {
    await file?.close()
  }
}

export function createAppServer({
  url = process.env.PRICE_FEED_URL?.trim(),
  token = process.env.PRICE_FEED_TOKEN?.trim(),
  timeout = 6000,
  dist = new URL('./dist/', import.meta.url),
} = {}) {
  return createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    if (!req.url?.startsWith('/')) return res.writeHead(400).end()
    const { pathname, searchParams } = new URL('http://localhost' + req.url)
    const api = pathname === '/api/prices'
    if (req.method !== 'GET' && (api || req.method !== 'HEAD')) {
      return res.writeHead(405, { Allow: api ? 'GET' : 'GET, HEAD' }).end()
    }
    if (api) return prices(res, searchParams, { url, token, timeout })
    return serveAsset(req, res, dist, pathname)
  })
}

if (import.meta.main) {
  const port = Number(process.env.PORT || 3000)
  createAppServer().listen(port, '0.0.0.0', () => console.log('饭比比服务已启动，端口 %d', port))
}
