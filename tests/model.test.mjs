import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compare, selectProducts, noFilter, yuan, toCents, matches } from '../src/model.ts'
import { catalog } from '../src/catalog.ts'
test('示例明细能对账', () => {
  for (const item of catalog)
    for (const o of item.offers) {
      assert.equal(o.base + o.pack + o.delivery - o.discount, o.total)
      assert.ok(o.discount >= 0)
    }
  assert.equal(compare(catalog[0]).saving, 550)
  assert.equal(compare(catalog[1]).platform, '京东')
  assert.match(compare(catalog[1]).advice, /3 分钟/)
})
test('不计缺失报价，并列时优先已知送达时间', () => {
  const product = { offers: [null, { total: 150 }, { total: 150, minutes: 30 }] }
  assert.equal(compare(product).best.i, 2)
  assert.ok(compare(product).tie)
  assert.equal(compare(product, { ...noFilter, time: 20 }), null)
  assert.equal(compare(product, { ...noFilter, free: true }), null)
  assert.equal(compare(product, { ...noFilter, preferred: 0 }), null)
})
test('比较精确到分，拒绝负值与小数部分超过两位的输入', () => {
  assert.equal(toCents('0.29'), 29)
  assert.equal(toCents('-8'), undefined)
  assert.equal(toCents('1.001'), undefined)
  assert.equal(yuan(1299), '12.99')
  assert.equal(toCents('0'), 0)
})
test('按同一平台筛选优惠和时间，按最低实付排序，分词查询', () => {
  assert.equal(selectProducts([catalog[1]], 0, { ...noFilter, max: '17', time: 29 }, 'asc').length, 0)
  assert.equal(selectProducts(catalog, 2, noFilter, 'asc')[0].p.name, '冰美式')
  assert.ok(matches(catalog[1], 'KFC 汉堡'))
})
test('按平台筛选的建议不会推荐已排除的更快商家', () => {
  const preferred = compare(catalog[0], { ...noFilter, preferred: 1 })
  assert.equal(preferred.best.i, 1)
  assert.doesNotMatch(preferred.advice, /美团|多花/)
  const none = compare({ offers: [{ total: 10 }, null, { total: 500 }] }, { ...noFilter, preferred: 1 })
  assert.equal(none, null)
})
