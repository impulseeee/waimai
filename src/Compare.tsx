import { useRef, useState, type FormEvent } from 'react'
import { Check, ChevronRight, Copy, Crown, ExternalLink, ImagePlus, LoaderCircle } from 'lucide-react'
import { Like, Mark, Modal, Photo, Money, meta } from './common'
import {
  platforms,
  compare as analyze,
  yuan,
  toCents,
  timestamp,
  type Product,
  type Offer,
  type Filter,
} from './model'
import { parseReceipt, readReceipt } from './ocr'

type DetailsProps = {
  p: Product
  filter: Filter
  close: () => void
  liked: boolean
  like: () => void
  manual: () => void
}
const rows = [
  ['商品原价', 'base'],
  ['打包费', 'pack'],
  ['配送费', 'delivery'],
  ['优惠', 'discount'],
  ['到手价', 'total'],
  ['预计送达', 'minutes'],
] as const
function Breakdown({ p, best }: { p: Product; best: number[] }) {
  const hasItems = p.offers.some((o) => o?.base !== undefined)
  const hasMinutes = p.offers.some((o) => o?.minutes)
  return (
    <div
      className={
        p.offers.some((o) => o && Object.values(o).some((v) => v >= 100000))
          ? 'breakdown large-totals'
          : 'breakdown'
      }
    >
      <table>
        <thead>
          <tr>
            <th scope="col">费用明细</th>
            {platforms.map((v, i) => (
              <th scope="col" key={i}>
                <div>
                  <Mark index={i} />
                  {i === 2 ? '淘宝' : v.short}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, key]) => {
            if (key === 'minutes' ? !hasMinutes : key !== 'total' && !hasItems) return null
            return (
              <tr key={key} className={key}>
                <th scope="row">{label}</th>
                {p.offers.map((o, i) => {
                  const cost = o?.[key]
                  return (
                    <td key={i} className={key === 'total' && best.includes(i) ? 'winner' : ''}>
                      {cost === undefined ? (
                        '—'
                      ) : key === 'minutes' ? (
                        cost + '分钟'
                      ) : (
                        <>
                          {key === 'discount' && cost > 0 ? '−' : ''}
                          <Money total={cost} />
                        </>
                      )}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Stores({ name }: { name: string }) {
  const [copied, set] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(name)
      set('已复制')
    } catch {
      set('请长按商品名复制')
    }
    window.setTimeout(() => set(''), 2000)
  }
  return (
    <div className="stores">
      <button onClick={copy} type="button">
        {copied ? <Check /> : <Copy />}
        {copied || '复制商品名'}
      </button>
      {platforms.map(({ url, short }, i) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          title={'打开' + short + '官网'}
        >
          {i === 2 ? '淘宝闪购' : short}
          <ExternalLink />
        </a>
      ))}
    </div>
  )
}
export function Details({ p, filter, close, liked, like, manual }: DetailsProps) {
  const info = analyze(p, filter)!
  const demo = p.source === 'demo'
  const old = !!p.updatedAt && Date.now() - p.updatedAt > 900000
  return (
    <Modal title="价格详情" close={close} kind="detail-modal">
      <div className="detail-heading">
        <Photo p={p} />
        <div>
          <h3>
            {p.name}{' '}
            <span className="badge">
              {demo ? '示例' : p.source === 'manual' ? '手动录入' : '平台报价'}
            </span>
          </h3>
          <p>{meta(p)}</p>
          {!demo && (
            <p>
              {p.city} · {timestamp(p.updatedAt)}
            </p>
          )}
        </div>
        <Like p={p} on={liked} click={like} />
      </div>
      <div className="advice">
        <h3>
          <Crown size={25} fill="#ffb229" color="#ff9800" />
          {info.tie ? (
            '多个平台同价'
          ) : (
            <>
              推荐在 <em>{info.platform}</em> 下单
            </>
          )}
        </h3>
        <p>
          到手价 <b>¥{yuan(info.best.total)}</b>
          {info.saving > 0 && (
            <>
              ，比最高省 <b>¥{yuan(info.saving)}</b>
            </>
          )}
        </p>
        <p className="explain">
          {info.constrained ? '建议已考虑你的筛选条件。' : ''}
          {info.advice}
        </p>
      </div>
      <Breakdown p={p} best={info.winners.map((o) => o.i)} />
      <p className="help">
        {demo
          ? '示例仅用于演示。请在各平台确认同一门店和规格的结算价。'
          : old
            ? '这条报价已超过 15 分钟，建议重新核对当前结算价。'
            : '报价以对应平台的结算页为准。'}
        {info.available.length < 3 && ' 未提供报价的平台不参与比较。'}
      </p>
      <Stores name={p.name} />
      <div className="modal-actions">
        <button className="primary" onClick={manual}>
          {p.source === 'manual' ? '修改比价' : '比我的到手价'}
        </button>
      </div>
    </Modal>
  )
}

type ManualProps = {
  initial?: Product
  query: string
  city: string
  close: () => void
  compare: (p: Product) => void
}
type Candidate = { cents: number; index: number; order: number }
function ReceiptInput({ onAdd }: { onAdd: (index: number, cents: number) => void }) {
  const file = useRef<HTMLInputElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const [progress, setProgress] = useState(-1)
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [message, setMessage] = useState('')
  const [batch, setBatch] = useState(0)
  async function parse(images: File[]) {
    if (progress >= 0) return
    if (images.length > 3) {
      setMessage('一次最多识别三张截图，请重新选择。')
      return
    }
    setMessage('')
    setCandidates([])
    setProgress(0)
    setBatch(images.length)
    const found: Candidate[] = [],
      failed: number[] = []
    for (const [i, image] of images.entries()) {
      if (!file.current) return
      try {
        const receipt = await readReceipt(image, (p) =>
          setProgress(Math.floor((i * 100 + p) / images.length)),
        )
        if (receipt.amount === undefined) failed.push(i + 1)
        else
          found.push({
            cents: Math.round(receipt.amount * 100),
            index: platforms.findIndex((p) => p.key === receipt.platform),
            order: i + 1,
          })
      } catch {
        failed.push(i + 1)
      }
    }
    setProgress(-1)
    setCandidates(found)
    if (failed.length)
      setMessage(
        (images.length > 1 ? '第 ' + failed.join('、') + ' 张截图' : '') +
          '未识别到明确实付价。请裁剪至“实付”或“合计”附近再试，或直接输入。',
      )
    requestAnimationFrame(() => area.current?.scrollIntoView({ block: 'nearest' }))
  }
  function fill(entry: Candidate, i: number) {
    onAdd(i, entry.cents)
    setCandidates((old) => old.filter((x) => x.order !== entry.order))
    if (!message.includes('未识别')) setMessage('已填入' + platforms[i].short + '，请核对金额。')
  }
  const validAll =
    candidates.length > 1 &&
    candidates.every((x) => x.index !== -1) &&
    new Set(candidates.map((c) => c.index)).size === candidates.length
  return (
    <div className="receipt" ref={area}>
      <input
        type="file"
        hidden
        multiple
        ref={file}
        accept="image/*"
        aria-label="上传结算截图"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? [])
          if (list.length) parse(list)
          e.target.value = ''
        }}
      />
      <button
        type="button"
        className="scan"
        disabled={progress >= 0}
        onClick={() => file.current?.click()}
      >
        <span className="scan-icon">
          {progress >= 0 ? <LoaderCircle className="spin" /> : <ImagePlus />}
        </span>
        <span>
          <strong>{progress >= 0 ? '正在本机识别 ' + progress + '%' : '识别结算截图'}</strong>
          <small>可同时选 3 张含实付金额的截图，仅在本机识别。</small>
        </span>
        <ChevronRight size={19} />
      </button>
      {candidates.map((candidate) => (
        <div className="candidate" key={candidate.order}>
          <p>
            {batch > 1 ? '第 ' + candidate.order + ' 张 · ' : ''}识别到 <b>¥{yuan(candidate.cents)}</b>
            ，请选择填入的平台。
          </p>
          <div className="options">
            {platforms.map((p, i) => (
              <button
                type="button"
                key={p.key}
                aria-pressed={candidate.index === i}
                onClick={() => fill(candidate, i)}
              >
                {p.short}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCandidates((old) => old.filter((x) => x !== candidate))}
            >
              取消
            </button>
          </div>
        </div>
      ))}
      {validAll && (
        <button
          type="button"
          className="confirm-all secondary"
          onClick={() => {
            for (const c of candidates) onAdd(c.index, c.cents)
            setCandidates([])
            setMessage('已按识别的平台填入 ' + candidates.length + ' 个价格，请核对。')
          }}
        >
          按识别的平台全部填入
        </button>
      )}
      {message && (
        <p className="help" role="status">
          {message}
        </p>
      )}
    </div>
  )
}

export function Manual({ initial, query, city, close, compare }: ManualProps) {
  const editing = initial?.source === 'manual'
  const [name, rename] = useState(initial?.name ?? query)
  const [spec, setSpec] = useState(initial?.spec ?? '')
  const [prices, setPrices] = useState(
    platforms.map((_, i) => {
      const o = editing ? initial.offers[i] : null
      return o ? yuan(o.total) : ''
    }),
  )
  const [times, setTimes] = useState(
    platforms.map((_, i) => (editing ? String(initial.offers[i]?.minutes ?? '') : '')),
  )
  const [error, warn] = useState('')
  function update(i: number, value: string) {
    setPrices((old) => old.map((x, n) => (i === n ? value : x)))
    warn('')
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return warn('请填写商品名称')
    const offers: (Offer | null)[] = []
    for (const [i, price] of prices.entries()) {
      const value = price.trim(),
        minutes = times[i].trim(),
        prefix = platforms[i].short
      if (!value) {
        if (minutes) return warn('请填写' + prefix + '到手价，或清空对应的送达时间')
        offers.push(null)
        continue
      }
      const total = toCents(value)
      if (total === undefined)
        return warn('请检查' + prefix + '到手价，金额须在 0 至 99999.99 元之间，最多两位小数')
      if (minutes && (!/^\d{1,4}$/.test(minutes) || Number(minutes) < 1 || Number(minutes) > 1440))
        return warn('请填写 1 至 1440 分钟的整数')
      offers.push({ total, minutes: minutes ? Number(minutes) : undefined })
    }
    if (offers.filter(Boolean).length < 2) return warn('请至少填写两个平台的到手价')
    const sameItem = name.trim() === initial?.name
    compare({
      id: editing ? initial.id : 'user-' + Date.now(),
      source: 'manual',
      city: editing ? initial.city : city,
      brand: sameItem ? initial.brand : '',
      name: name.trim(),
      spec: spec.trim(),
      category: sameItem ? initial.category : 0,
      offers,
      updatedAt: Date.now(),
      photo: sameItem ? initial.photo : undefined,
    })
  }
  return (
    <Modal title="手动比价" close={close} kind="manual-modal">
      <form noValidate onSubmit={submit}>
        <p className="help">输入同款商品的结算到手价，至少填两家。请包含打包费、配送费并扣除优惠。</p>
        <label className="field">
          <span>
            商品名称 <b>*</b>
          </span>
          <input
            required
            value={name}
            maxLength={80}
            onChange={(e) => rename(e.target.value)}
            placeholder="请输入商品名称（如：生椰拿铁）"
          />
        </label>
        <label className="field">
          <span>
            规格 <small>（可选）</small>
          </span>
          <input
            value={spec}
            maxLength={80}
            onChange={(e) => setSpec(e.target.value)}
            placeholder="如：大杯、500ml、单个等"
          />
        </label>
        <div className="price-fields">
          {platforms.map((v, i) => (
            <label key={i}>
              <Mark index={i} />
              <span>{v.short}到手价</span>
              <span className="price-input">
                ¥
                <input
                  inputMode="decimal"
                  value={prices[i]}
                  placeholder="请输入价格"
                  maxLength={8}
                  onChange={(e) => update(i, e.target.value)}
                  aria-label={v.short + '到手价'}
                  onPaste={(e) => {
                    const amount = parseReceipt(e.clipboardData.getData('text')).amount
                    if (amount !== undefined) {
                      e.preventDefault()
                      update(i, yuan(Math.round(amount * 100)))
                    }
                  }}
                />
              </span>
            </label>
          ))}
        </div>
        <h3>
          预计送达 <small>（可选）</small>
        </h3>
        <div className="times">
          {platforms.map((v, i) => (
            <label key={i}>
              <Mark index={i} />
              <input
                aria-label={v.short + '预计送达分钟数'}
                placeholder="约几分钟"
                value={times[i]}
                maxLength={4}
                inputMode="numeric"
                onChange={(e) => setTimes(times.map((x, n) => (i === n ? e.target.value : x)))}
              />
            </label>
          ))}
        </div>
        <ReceiptInput onAdd={(i, cents) => update(i, yuan(cents))} />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button className="primary">开始比价</button>
        </div>
      </form>
    </Modal>
  )
}
