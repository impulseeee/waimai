import { useState, useRef } from 'react'
import {
  MapPin,
  ChevronDown,
  Plus,
  Search,
  CircleX,
  ArrowDownUp,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  Info,
  ChevronRight,
  SearchX,
  History,
  Heart,
  Trash2,
} from 'lucide-react'
import {
  categories,
  platforms,
  type Filter,
  type Page,
  type Sort,
  type Product,
  type selectProducts,
  timestamp,
} from './model'
import { Mark, Money, Photo, Like, meta } from './common'

const nav = { home: '比价首页', likes: '我的收藏', history: '比价记录' } as const
export function Header({
  page,
  go,
  city,
  changeCity,
  manual,
}: {
  page: Page
  go: (p: Page) => void
  city: string
  changeCity: () => void
  manual: () => void
}) {
  return (
    <header>
      <div className="brand-group">
        <button onClick={() => go('home')} className="brand">
          <img alt="" src="./images/icon-8.webp" />
          饭比比
        </button>
        <div className="divider" />
        <button className="city" onClick={changeCity}>
          <MapPin fill="currentColor" strokeWidth={1.9} />
          <span>{city}</span>
          <ChevronDown size={18} />
        </button>
      </div>
      <nav>
        {(Object.keys(nav) as Page[]).map((key) => (
          <button onClick={() => go(key)} key={key} aria-current={page === key ? 'page' : undefined}>
            {nav[key]}
          </button>
        ))}
      </nav>
      <button className="manual" onClick={manual}>
        <Plus size={21} strokeWidth={2.5} />
        手动比价
      </button>
    </header>
  )
}

export function Hero({ query, search }: { query: string; search: (v: string) => void }) {
  const [text, setText] = useState(query)
  const input = useRef<HTMLInputElement>(null)
  function submit(word: string) {
    setText(word.trim())
    search(word.trim())
  }
  return (
    <section className="hero">
      <div className="banner">
        <img className="ride" alt="" src="./images/ride.webp" fetchPriority="high" />
        <h1>
          外卖比一比，
          <strong>
            省钱再下单
            <svg viewBox="0 0 240 20" preserveAspectRatio="none" aria-hidden="true">
              <path
                d="M4 15 Q67 -1 123 4 Q135 5 120 12 Q112 17 133 12 Q180 4 234 14"
                stroke="#ffca09"
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
          </strong>
        </h1>
      </div>
      <div className="search-area">
        <form
          className="search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            submit(text)
            input.current?.blur()
          }}
        >
          <Search aria-hidden="true" strokeWidth={2} />
          <input
            ref={input}
            aria-label="搜索商品或商家名称"
            placeholder="搜索商品或商家名称"
            value={text}
            maxLength={50}
            onChange={(e) => {
              setText(e.target.value)
              if (!e.target.value && query) search('')
            }}
          />
          {text && (
            <button
              className="clear-field"
              type="button"
              aria-label="清除搜索"
              onClick={() => {
                submit('')
                input.current?.focus()
              }}
            >
              <CircleX size={18} />
            </button>
          )}
          <button className="primary" type="submit">
            比价
          </button>
        </form>
        <div className="hot">
          <span>热门搜索</span>
          {['生椰拿铁', '香辣鸡腿堡', '多肉葡萄', '披萨'].map((word) => (
            <button key={word} onClick={() => submit(word)}>
              {word}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
export function Categories({ current, choose }: { current: number; choose: (n: number) => void }) {
  return (
    <div className="categories" role="group" aria-label="商品分类">
      {categories.map((name, i) => (
        <button key={name} aria-pressed={current === i} onClick={() => choose(i)}>
          <span>
            <img alt="" src={'./images/icon-' + i + '.webp'} />
          </span>
          {name}
        </button>
      ))}
    </div>
  )
}

type ResultProps = {
  query: string
  page: Page
  cat: number
  source: string
  showSource: () => void
  sort: Sort
  setSort: (sort: Sort) => void
  filtered: boolean
  showFilters: () => void
  reset: () => void
  filter: Filter
  rows: ReturnType<typeof selectProducts>
  likes: Product[]
  open: (p: Product) => void
  like: (p: Product) => void
  manual: () => void
  clearHistory: () => void
  hasHistory: boolean
  retry: () => void
}
export function Results(props: ResultProps) {
  const { query, page, cat, source, sort, setSort, filtered, rows, likes, open, like, filter } = props
  const title = page !== 'home' ? nav[page] : query ? '搜索结果' : cat ? categories[cat] : '热门比价'
  const home = page === 'home'
  return (
    <section className={'results ' + (home ? '' : 'personal')}>
      <div className="toolbar">
        <div className="title">
          <h2>{title}</h2>
          {home && (
            <button className="data-info" onClick={props.showSource}>
              {source}
              <Info size={16} />
            </button>
          )}
          {page === 'history' && props.hasHistory && (
            <button className="data-info" onClick={props.clearHistory}>
              <Trash2 size={15} />
              清空记录
            </button>
          )}
        </div>
        <div className="sorting">
          <button aria-pressed={sort === 'default'} onClick={() => setSort('default')}>
            {home ? '综合排序' : '最近添加'}
          </button>
          <button
            aria-pressed={sort === 'asc' || sort === 'desc'}
            onClick={() => setSort(sort === 'asc' ? 'desc' : 'asc')}
          >
            到手价{sort === 'asc' ? <ArrowUp /> : sort === 'desc' ? <ArrowDown /> : <ArrowDownUp />}
          </button>
          <button aria-pressed={sort === 'saving'} onClick={() => setSort('saving')}>
            价差最大
          </button>
          <div className="divider" />
          <button aria-pressed={filtered} onClick={props.showFilters}>
            <SlidersHorizontal />
            筛选
          </button>
        </div>
      </div>
      {(filtered || query) && (
        <div className="filter-summary">
          {query && <span>“{query}”</span>}
          {filter.max && <span>¥{filter.max} 以内</span>}
          {!!filter.time && <span>{filter.time} 分钟内</span>}
          {filter.free && <span>免配送费</span>}
          {filter.preferred >= 0 && <span>{platforms[filter.preferred].name}</span>}
          <small>共 {rows.length} 件</small>
          <button onClick={props.reset}>重置</button>
        </div>
      )}
      {home && source === '暂时无法获取' ? (
        <div className="empty">
          <SearchX />
          <h3>暂时无法获取平台报价</h3>
          <button onClick={props.retry}>重新加载</button>
          <button onClick={props.manual}>手动比价</button>
        </div>
      ) : rows.length ? (
        <div className="table" role="table" aria-label="各平台到手价">
          <div className="thead row" role="row">
            <span role="columnheader">商品信息</span>
            {platforms.map((v, i) => (
              <span role="columnheader" key={v.key}>
                <Mark index={i} />
                <span>{v.name}</span>
                <span className="compact">{['美团', '京东', '淘宝'][i]}</span>
              </span>
            ))}
            <span role="columnheader" className="opinion-head">
              选购建议
            </span>
            <span role="columnheader" aria-label="操作"></span>
          </div>
          {rows.map(({ p, info }) => (
            <div key={p.id} role="row" className="row item">
              <div className="product" role="cell">
                <Photo p={p} />
                <div className="product-info">
                  <h3>{p.name}</h3>
                  <p>{meta(p)}</p>
                  {!home && (
                    <small>
                      {p.source === 'demo'
                        ? '示例数据'
                        : (p.source === 'live' ? '平台记录' : '手动比价') +
                          ' · ' +
                          timestamp(p.updatedAt)}
                    </small>
                  )}
                </div>
              </div>
              {p.offers.map((o, i) => {
                const lowest = info.winners.some((v) => v.i === i)
                return (
                  <div
                    key={i}
                    role="cell"
                    className={
                      'price' + (lowest ? ' winner' : '') + (o && o.total >= 10000 ? ' long-price' : '')
                    }
                  >
                    <div>
                      <Mark index={i} />
                      {o ? <Money total={o.total} /> : <span className="unavailable">暂无</span>}
                      {lowest && (
                        <span className="badge">
                          {info.constrained ? '符合' : info.tie ? '并列' : '最低'}
                        </span>
                      )}
                    </div>
                    <p>{o?.minutes ? o.minutes + '分钟送达' : o ? '送达时间未知' : '未提供报价'}</p>
                  </div>
                )
              })}
              <div role="cell" className="suggest">
                <h3>{info.title}</h3>
                <p>
                  {info.saving > 0 ? (
                    <>
                      比最高省 <Money total={info.saving} />
                    </>
                  ) : info.tie ? (
                    '按时效选择'
                  ) : (
                    '按筛选条件推荐'
                  )}
                </p>
              </div>
              <div className="actions" role="cell">
                <Like p={p} on={likes.some((v) => v.id === p.id)} click={() => like(p)} />
                <button
                  className="detail-link"
                  onClick={() => open(p)}
                  aria-label={'查看' + p.name + '价格详情'}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">
          {home || filtered ? <SearchX /> : page === 'history' ? <History /> : <Heart />}
          <h3>
            {source === '加载中' && home
              ? '正在查询报价…'
              : filtered
                ? '暂无符合条件的商品'
                : home
                  ? '没有找到相关商品'
                  : page === 'history'
                    ? '还没有比价记录'
                    : '还没有收藏商品'}
          </h3>
          <p>
            {filtered
              ? '可以放宽价格或送达时间限制。'
              : home
                ? '试试其他关键词，或输入同款商品的结算价。'
                : page === 'history'
                  ? '查看商品详情或手动比价后，会在这里留下记录。'
                  : '点击商品右侧的爱心，即可随时查看。'}
          </p>
          <button onClick={home && !filtered ? props.manual : props.reset}>
            {filtered ? '清除筛选' : home ? '手动比价' : '去比价'}
          </button>
        </div>
      )}
    </section>
  )
}
