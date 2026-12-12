export const categories = [
  '全部',
  '美食快餐',
  '奶茶咖啡',
  '甜品烘焙',
  '超市便利',
  '水果生鲜',
  '医药健康',
  '鲜花绿植',
]
export const platforms = [
  { key: 'mt', name: '美团外卖', short: '美团', url: 'https://h5.waimai.meituan.com/' },
  { key: 'jd', name: '京东外卖', short: '京东', url: 'https://m.jd.com/' },
  { key: 'tb', name: '淘宝闪购', short: '淘宝闪购', url: 'https://taobaoshangou.ele.me/' },
] as const
export type PlatformIndex = 0 | 1 | 2
export type Offer = {
  total: number
  minutes?: number
  base?: number
  pack?: number
  delivery?: number
  discount?: number
}
export type Product = {
  id: string
  name: string
  brand: string
  spec: string
  category: number
  photo?: number
  tags?: string
  offers: (Offer | null)[]
  source: 'demo' | 'manual' | 'live'
  updatedAt?: number
  city?: string
}
export type Page = 'home' | 'likes' | 'history'
export type Sort = 'default' | 'asc' | 'desc' | 'saving'
export type Filter = { max: string; time: number; free: boolean; preferred: number }
export const noFilter: Filter = { max: '', time: 0, free: false, preferred: -1 }

export function yuan(cents: number) {
  return (cents / 100).toFixed(cents % 10 === 0 ? 1 : 2)
}
export function toCents(value: string) {
  if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(value.trim())) return undefined
  return Math.round(Number(value) * 100)
}

export function compare(product: Product, filter: Filter = noFilter) {
  const available = product.offers.flatMap((offer, i) => (offer ? [{ ...offer, i }] : []))
  const ranked = available
    .filter(
      (o) =>
        (!filter.time || (o.minutes !== undefined && o.minutes <= filter.time)) &&
        (!filter.free || o.delivery === 0) &&
        (!filter.max || o.total <= (toCents(filter.max) ?? Infinity)) &&
        (filter.preferred === -1 || o.i === filter.preferred),
    )
    .sort((a, b) => a.total - b.total || (a.minutes ?? Infinity) - (b.minutes ?? Infinity))
  if (!ranked.length) return null
  const best = ranked[0]
  const winners = ranked.filter((o) => o.total === best.total)
  const highest = Math.max(...available.map((o) => o.total))
  const saving = highest - best.total
  const fastest = ranked
    .filter((o) => o.minutes !== undefined)
    .sort((a, b) => a.minutes! - b.minutes! || a.total - b.total)[0]
  const tie = winners.length > 1
  const constrained = ranked.length < available.length
  const platform = platforms[best.i].short
  const title = constrained
    ? tie
      ? '符合条件且同价'
      : platform + '符合条件'
    : tie
      ? winners.length === available.length
        ? '各平台同价'
        : '并列最低价'
      : platform + '最划算'
  let advice = ''
  if (tie) {
    advice = winners.map((o) => platforms[o.i].short).join('、') + '同价。'
    if (best.minutes && winners.every((o) => o.minutes) && winners[1].minutes! > best.minutes)
      advice += '选' + platform + '送达更快。'
    else advice += '可以按送达时间或会员权益选择。'
  } else if (fastest && fastest.minutes && best.minutes && fastest.minutes < best.minutes) {
    advice =
      '赶时间可选' +
      platforms[fastest.i].short +
      '，多花 ¥' +
      yuan(fastest.total - best.total) +
      '，预计快 ' +
      (best.minutes - fastest.minutes) +
      ' 分钟。'
  } else if (
    best.minutes &&
    ranked.length > 1 &&
    ranked.every((o) => o.minutes) &&
    fastest?.i === best.i
  ) {
    advice = platform + '的预计送达时间也最短，约 ' + best.minutes + ' 分钟。'
  } else {
    advice =
      ranked.length > 1
        ? '比第二低的' +
          platforms[ranked[1].i].short +
          '便宜 ¥' +
          yuan(ranked[1].total - best.total) +
          '，结算时请核对优惠和配送费。'
        : '仅' + platform + '符合筛选条件。'
  }
  return { available, best, saving, title, advice, platform, tie, winners, constrained }
}
export function matches(p: Product, q: string) {
  const haystack = [p.name, p.brand, p.spec, p.tags, categories[p.category]].join(' ').toLowerCase()
  return q
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((w) => haystack.includes(w))
}
export function selectProducts(items: Product[], cat: number, filter: Filter, sort: Sort) {
  const matches = items
    .filter((p) => !cat || p.category === cat)
    .flatMap((p) => {
      const info = compare(p, filter)
      return info ? [{ p, info }] : []
    })
  if (sort === 'saving') matches.sort((a, b) => b.info.saving - a.info.saving)
  if (sort === 'asc' || sort === 'desc')
    matches.sort((a, b) => (a.info.best.total - b.info.best.total) * (sort === 'asc' ? 1 : -1))
  return matches
}
export function timestamp(date?: number) {
  if (!date) return ''
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(date))
}
