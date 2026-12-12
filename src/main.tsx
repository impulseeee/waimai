import { createRoot } from 'react-dom/client'
import { useState, useEffect, useMemo, useRef } from 'react'
import { Hero, Header, Categories, Results } from './Home'
import { catalog } from './catalog'
import {
  type Page,
  type Product,
  type Sort,
  type Filter,
  noFilter,
  matches,
  selectProducts,
} from './model'
import { CityPicker, FilterDialog, DataInfo, ClearDialog } from './Tools'
import { Details, Manual } from './Compare'
import './main.css'
import './dialogs.css'

const standalone = ['static', 'android'].includes(import.meta.env.MODE)

type Overlay =
  | { kind: 'city' | 'filters' | 'source' | 'clear' | 'none' }
  | { kind: 'detail'; p: Product; filter: Filter }
  | { kind: 'manual'; p?: Product }
function useSaved<T>(key: string, initial: T) {
  const [value, set] = useState<T>(() => {
    try {
      const str = localStorage.getItem('fan-v1-' + key)
      return str ? (JSON.parse(str) as T) : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('fan-v1-' + key, JSON.stringify(value))
    } catch {
      /* Private browsing can disable storage. Keep in-memory access. */
    }
  }, [key, value])
  return [value, set] as const
}
function usePrices(city: string, query: string) {
  const [attempt, refresh] = useState(0)
  const [feed, set] = useState<{ mode: 'demo' | 'live' | 'loading' | 'error'; items: Product[] }>({
    mode: standalone ? 'demo' : 'loading',
    items: standalone ? catalog : [],
  })
  useEffect(() => {
    if (standalone) return
    const ac = new AbortController()
    let timer: number | undefined
    async function load() {
      set((previous) => (previous.mode === 'demo' ? previous : { mode: 'loading', items: [] }))
      try {
        const response = await fetch('/api/prices?' + new URLSearchParams({ city, q: query }), {
          signal: ac.signal,
        })
        if (!response.ok) throw Error('price feed failed')
        const data = await response.json()
        if (!data.configured) set({ mode: 'demo', items: catalog })
        else {
          const items = data.items.map((p: Product) => ({
            ...p,
            source: 'live',
            city,
            id: p.id + '@' + city,
          }))
          set({ mode: 'live', items })
          timer = window.setTimeout(load, 5 * 60_000)
        }
      } catch {
        if (!ac.signal.aborted) set({ mode: 'error', items: [] })
      }
    }
    load()
    return () => {
      ac.abort()
      clearTimeout(timer)
    }
  }, [city, query, attempt])
  return { feed, retry: () => refresh((n) => n + 1) }
}

function App() {
  const [city, setCity] = useSaved('city', '上海市')
  const [likes, setLikes] = useSaved<Product[]>('likes', [])
  const [history, setHistory] = useSaved<Product[]>('history', [])
  const [page, setPage] = useState<Page>('home')
  const [modal, show] = useState<Overlay>({ kind: 'none' })
  const [query, setQuery] = useState(''),
    [cat, setCat] = useState(0)
  const [sort, setSort] = useState<Sort>('default'),
    [filter, setFilter] = useState(noFilter)
  const [message, notify] = useState('')
  const [cycle, restart] = useState(0)
  const { feed, retry } = usePrices(city, query)
  const timer = useRef<number>(0)
  const isHome = page === 'home'
  const filtered = Object.keys(noFilter).some(
    (k) => filter[k as keyof typeof filter] !== noFilter[k as keyof typeof filter],
  )
  const items = isHome ? feed.items : page === 'likes' ? likes : history
  const rows = useMemo(
    () =>
      selectProducts(
        isHome && query && feed.mode === 'demo' ? items.filter((p) => matches(p, query)) : items,
        cat,
        filter,
        sort,
      ),
    [items, query, cat, filter, sort, feed.mode, isHome],
  )
  function close() {
    show({ kind: 'none' })
  }
  function toast(s: string) {
    clearTimeout(timer.current)
    notify(s)
    timer.current = window.setTimeout(() => notify(''), 1800)
  }
  function like(product: Product) {
    const on = likes.some((p) => p.id === product.id)
    setLikes(on ? likes.filter((p) => p.id !== product.id) : [product, ...likes])
    toast(on ? '已取消收藏' : '已加入我的收藏')
  }
  function open(p: Product, activeFilter = filter) {
    setHistory((old) => [p, ...old.filter((item) => item.id !== p.id)].slice(0, 100))
    show({ kind: 'detail', p, filter: activeFilter })
  }
  function search(q: string) {
    setQuery(q)
    setCat(0)
    setFilter(noFilter)
    setSort('default')
  }
  function go(tab: Page) {
    setPage(tab)
    search('')
    restart((n) => n + 1)
    close()
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  function manual(p?: Product) {
    show({ kind: 'manual', p })
  }
  return (
    <div className="shell">
      <Header
        page={page}
        city={city}
        changeCity={() => show({ kind: 'city' })}
        go={go}
        manual={() => manual()}
      />
      <main>
        {isHome && (
          <>
            <Hero key={cycle} query={query} search={search} />
            <Categories
              current={cat}
              choose={(i) => {
                setCat(i)
                setQuery('')
                restart((n) => n + 1)
              }}
            />
          </>
        )}
        <Results
          query={query}
          page={page}
          cat={cat}
          source={
            { demo: '示例数据', live: '平台报价', loading: '加载中', error: '暂时无法获取' }[feed.mode]
          }
          showSource={() => show({ kind: 'source' })}
          sort={sort}
          setSort={setSort}
          filter={filter}
          filtered={filtered}
          showFilters={() => show({ kind: 'filters' })}
          reset={() => go(!isHome && !filtered ? 'home' : page)}
          rows={rows}
          likes={likes}
          like={like}
          open={open}
          manual={() => manual()}
          clearHistory={() => show({ kind: 'clear' })}
          hasHistory={!!history.length}
          retry={retry}
        />
      </main>
      <footer>
        价格以平台结算页为准 <span>·</span>{' '}
        <button onClick={() => show({ kind: 'source' })}>比价说明</button>
      </footer>
      {modal.kind === 'source' && (
        <DataInfo close={close} live={feed.mode === 'live'} start={() => manual()} />
      )}
      {modal.kind === 'clear' && (
        <ClearDialog
          close={close}
          clear={() => {
            setHistory([])
            close()
            toast('已清空比价记录')
          }}
        />
      )}
      {modal.kind === 'city' && (
        <CityPicker
          close={close}
          city={city}
          save={(v) => {
            setCity(v)
            close()
            if (!isHome) go('home')
            toast('已切换到' + v)
          }}
        />
      )}
      {modal.kind === 'filters' && (
        <FilterDialog
          initial={filter}
          close={close}
          apply={(v) => {
            setFilter(v)
            close()
          }}
        />
      )}
      {modal.kind === 'detail' && (
        <Details
          p={modal.p}
          filter={modal.filter}
          close={close}
          liked={likes.some((v) => v.id === modal.p.id)}
          like={() => like(modal.p)}
          manual={() => manual(modal.p)}
        />
      )}
      {modal.kind === 'manual' && (
        <Manual
          initial={modal.p}
          query={query}
          city={city}
          close={close}
          compare={(p) => {
            setLikes((old) => old.map((item) => (item.id === p.id ? p : item)))
            open(p, noFilter)
          }}
        />
      )}
      {message && modal.kind === 'none' && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)

if (import.meta.env.MODE === 'static' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // The online app also works where service workers are disabled.
  })
}
