import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { createAppServer } from '../server.mjs'

const route = '/api/prices?city=上海市&q=生椰拿铁'
const secret = 'test-credential-only'

async function start(t, server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(
    () =>
      new Promise((resolve) => {
        server.close(resolve)
        server.closeAllConnections()
      }),
  )
  return 'http://127.0.0.1:' + server.address().port
}

async function fixture(t, handler, options = {}) {
  const endpoint = await start(t, createServer(handler))
  return start(t, createAppServer({ url: endpoint + '/search', token: secret, ...options }))
}

function product() {
  return {
    id: 'sh-coconut',
    name: '生椰拿铁',
    brand: '瑞幸咖啡',
    spec: '大杯',
    category: 2,
    offers: [
      { total: 1290, base: 1800, pack: 100, delivery: 200, discount: 810, minutes: 30 },
      { total: 1590 },
      null,
    ],
    updatedAt: Date.now(),
  }
}

async function expectUnavailable(host) {
  const res = await fetch(host + route)
  assert.equal(res.status, 502)
  const body = await res.json()
  assert.equal(body.configured, true)
  assert.deepEqual(body.items, [])
  assert.ok(body.error)
  assert.ok(!JSON.stringify(body).includes(secret))
}

test('missing feed returns only an unconfigured status', async (t) => {
  const host = await start(t, createAppServer({ url: '' }))
  const res = await fetch(host + route)
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { configured: false, items: [] })
})

test('forward city, query and server token only, preserve platform order and integer cents', async (t) => {
  let received
  const item = product()
  const host = await fixture(t, (req, res) => {
    received = req
    const extra = structuredClone(item)
    extra.offers[0].url = 'https://invalid.example/'
    res.end(JSON.stringify({ items: [{ ...extra, debug: secret }], internal: secret }))
  })
  const res = await fetch(host + route + '&coupon=x&token=other', {
    headers: { Authorization: 'Bearer other', Cookie: 'foo=bar' },
  })
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.equal(received.method, 'GET')
  assert.equal(received.headers.authorization, 'Bearer ' + secret)
  assert.equal(received.headers.cookie, undefined)
  const url = new URL(received.url, 'http://localhost')
  assert.equal(url.pathname, '/search')
  assert.deepEqual(Object.fromEntries(url.searchParams), { city: '上海市', q: '生椰拿铁' })
  assert.deepEqual(await res.json(), { configured: true, items: [{ ...item, id: 'live-sh-coconut' }] })
})

test('blank search and empty authorized response are supported without a token', async (t) => {
  let received
  const host = await fixture(
    t,
    (req, res) => {
      received = req
      res.end('{"items":[]}')
    },
    { token: '' },
  )
  const res = await fetch(host + '/api/prices?city=北京市')
  assert.deepEqual(await res.json(), { configured: true, items: [] })
  assert.equal(received.headers.authorization, undefined)
  assert.equal(new URL(received.url, host).searchParams.get('q'), '')
})

test('invalid query parameters are rejected before upstream access', async (t) => {
  let calls = 0
  const host = await fixture(t, (req, res) => {
    calls++
    res.end()
  })
  for (const params of ['q=拿铁', 'city=+', 'city=上海&q=' + 'x'.repeat(121), 'city=a%00b']) {
    assert.equal((await fetch(host + '/api/prices?' + params)).status, 400)
  }
  assert.equal((await fetch(host + route, { method: 'POST' })).status, 405)
  assert.equal(calls, 0)
})

test('reject malformed, duplicate, stale, incomplete and inconsistent prices atomically', async (t) => {
  let reply
  const host = await fixture(t, (req, res) => {
    res.end(reply)
  })
  const item = product()
  const [full, basic] = item.offers
  for (const patch of [
    { category: 8 },
    { name: '' },
    { name: 'x'.repeat(121) },
    { updatedAt: Date.now() - 16 * 60_000 },
    { updatedAt: Date.now() + 3 * 60_000 },
    { offers: [full, basic] },
    { offers: [null, basic, null] },
    { offers: [full, { total: -1 }, basic] },
    { offers: [full, { total: 1.1 }, basic] },
    { offers: [full, { total: 200, delivery: 10 }, basic] },
    { offers: [full, { ...full, total: 1291 }, basic] },
    { offers: [full, { ...basic, minutes: 0 }, basic] },
  ]) {
    reply = JSON.stringify({ items: [item, { ...item, id: 'second', ...patch }] })
    await expectUnavailable(host)
  }
  for (reply of [
    'not json',
    '{}',
    JSON.stringify({ items: [item, item] }),
    JSON.stringify({ items: Array.from({ length: 101 }, (_, i) => ({ ...item, id: String(i) })) }),
  ]) {
    await expectUnavailable(host)
  }
})

test('reject redirects, upstream errors, oversized decoded streams and timeouts', async (t) => {
  let mode
  let calls = 0
  const host = await fixture(
    t,
    (req, res) => {
      calls++
      if (mode === 'redirect') res.writeHead(302, { Location: '/other' }).end()
      if (mode === 'error') res.writeHead(401).end(secret)
      if (mode === 'large') {
        res.writeHead(200, { 'Content-Encoding': 'gzip' })
        res.end(gzipSync('{"items":[],"data":"' + 'x'.repeat(530000) + '"}'))
      }
      // The timeout case intentionally never sends a response.
    },
    { timeout: 200 },
  )
  for (mode of ['redirect', 'error', 'large', 'timeout']) await expectUnavailable(host)
  assert.equal(calls, 4)
})

test('serve compiled files, preserve gzip bytes, and refuse paths outside dist', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'fanbibi-static-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dist = join(root, 'dist')
  await mkdir(dist)
  const data = gzipSync('OCR')
  await writeFile(join(root, 'outside'), secret)
  await writeFile(join(dist, '.env'), secret)
  await symlink(join(root, 'outside'), join(dist, 'symlink'))
  await writeFile(join(dist, 'index.html'), '饭比比')
  await writeFile(join(dist, 'model.gz'), data)
  await writeFile(join(dist, 'core.wasm'), 'fixture')
  const host = await start(t, createAppServer({ url: '', dist }))
  assert.equal(await (await fetch(host + '/')).text(), '饭比比')
  const res = await fetch(host + '/model.gz')
  assert.equal(res.headers.get('content-type'), 'application/gzip')
  assert.equal(res.headers.get('content-encoding'), null)
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), data)
  const wasm = await fetch(host + '/core.wasm', { method: 'HEAD' })
  assert.equal(wasm.headers.get('content-type'), 'application/wasm')
  assert.equal(await wasm.text(), '')
  for (const path of ['/%2e%2e%2foutside', '/symlink', '/.env', '/bad%', '/%00', '/missing']) {
    assert.equal((await fetch(host + path)).status, 404)
  }
})
