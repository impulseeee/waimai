import type { Page, Worker } from 'tesseract.js'

export type Receipt = {
  text: string
  amount?: number
  platform?: 'mt' | 'jd' | 'tb'
}

function identifyPlatform(text: string): Receipt['platform'] {
  const matches = [
    /美团/.test(text) && 'mt',
    /京东|\bJD(?:\.COM)?\b/i.test(text) && 'jd',
    /淘宝|饿了么/.test(text) && 'tb',
  ] as const
  const found = matches.filter(Boolean)
  return found.length === 1 ? found[0] || undefined : undefined
}

// Monetary fields are often rendered as separate fragments, e.g. “实 付”,
// “¥” and “12.90”. The Chinese model can read a yuan sign as 半, 关 or Y.
const money =
  /^(?:人民币|RMB|CNY|YY?|[¥羊半关着兰#])?(\d{1,5}(?:\.\d{1,2})?)(?![.\d:%件份个分钟折张杯天]|,\d)/i
const label =
  /(?:实付(?:款|价)?|实际支付|应付款?|(?:应|需|待)支付|合计|总计)(?:金额)?|支付金额|到手价?|券后价/g
const lineItem =
  /(?:商品|餐品|菜品|费用|包装费?|打包费?|运费|配送费?|优惠|满减|减免|红包|折扣|已省|优惠券|积分|退款)(?:金额|价格|费用)?$/

function readTotal(text: string): number | undefined {
  const totals = new Set<number>()
  const estimates = new Set<number>()
  const lines = text
    .replace(/¥[\r\n]+/g, '¥')
    .split(/[\r\n]+/)
    .filter(Boolean)
  for (const [index, line] of lines.entries()) {
    const checkout = line.match(/^[¥Y](\d{1,5}(?:\.\d{1,2})?)元?(?:去支付|提交订单|立即支付|确认支付)$/)
    if (checkout) estimates.add(Number(checkout[1]))
    for (const field of line.matchAll(label)) {
      const prefix = line.slice(0, field.index)
      if (lineItem.test(prefix)) continue
      const rest = line.slice(field.index + field[0].length).replace(/^[:=]/, '')
      const value = money.exec(rest || lines[index + 1] || '')
      if (!value) continue
      const group = /合计|总计|到手|券后/.test(field[0]) ? estimates : totals
      group.add(Number(value[1]))
    }
  }
  // In particular do not use the last number on a bill: it may be savings,
  // a phone number or the order number. Ambiguous totals need manual review.
  const candidates = totals.size ? totals : estimates
  if (candidates.size > 0) {
    return candidates.size === 1 ? [...candidates][0] : undefined
  }
  const rawPrice = text.match(
    /^(?:(?:美团(?:外卖)?|京东(?:外卖)?|淘宝(?:闪购)?):?)?(?:¥|RMB|CNY)?(\d{1,5}(?:\.\d{1,2})?)元?$/i,
  )
  return rawPrice ? Number(rawPrice[1]) : undefined
}

export function parseReceipt(text: string): Receipt {
  const clean = text
    .normalize('NFKC')
    .replace(/[^\S\r\n]+/g, '')
    .trim()
  return { text, amount: readTotal(clean), platform: identifyPlatform(clean) }
}

// Sparse text mode finds separated columns but may return the right-hand
// price before its left-hand label. Rebuild visual rows using their centers.
function readLines(page: Page): string {
  const lines = (page.blocks ?? [])
    .flatMap((block) => block.paragraphs.flatMap((para) => para.lines))
    .map(({ bbox, text }) => ({
      x: bbox.x0,
      y: (bbox.y1 + bbox.y0) / 2,
      height: bbox.y1 - bbox.y0,
      text: text.trim(),
    }))
    .sort((a, b) => a.y - b.y)
  const rows: (typeof lines)[] = []
  for (const line of lines) {
    const row = rows[rows.length - 1]
    if (!row || Math.abs(line.y - row[0].y) > Math.max(line.height, row[0].height) / 2) {
      rows.push([line])
    } else {
      row.push(line)
    }
  }
  return (
    rows
      .map((row) =>
        row
          .sort((a, b) => a.x - b.x)
          .map((line) => line.text)
          .join(' '),
      )
      .join('\n') || page.text
  )
}

async function renderReceipt(file: File): Promise<HTMLCanvasElement> {
  if (file.size > 16 * 1024 * 1024) throw new Error('截图请小于 16 MB')
  const bitmap = await createImageBitmap(file)
  try {
    // Cap mobile memory use. For long scrolling captures, keep the bottom
    // checkout section instead of shrinking all the text to unreadable sizes.
    const canvas = document.createElement('canvas')
    const scale = Math.min(2, 680 / bitmap.width)
    canvas.width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)
    canvas.height = Math.min(2200, height)
    const ctx = canvas.getContext('2d')
    if (!ctx || !canvas.width || !canvas.height) throw new Error('无法读取图片')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, canvas.height - height, canvas.width, height)
    return canvas
  } finally {
    bitmap.close()
  }
}

// OCR is isolated to a short-lived worker; no screenshots, text or language
// data are written to localStorage, IndexedDB or an external service.
export async function readReceipt(file: File, progress: (percent: number) => void): Promise<Receipt> {
  progress(0)
  const canvas = await renderReceipt(file)
  const { default: tesseract } = await import('tesseract.js')
  const local = new URL('ocr/', document.baseURI).href
  let worker: Worker | undefined
  let timer: number | undefined
  let finished = false
  let onFailure: (reason: unknown) => void
  const stopped = new Promise<never>((_, reject) => {
    onFailure = reject
    timer = window.setTimeout(() => reject(new Error('识别超时，请裁剪至结算金额附近再试')), 60000)
  })
  try {
    const task = async () => {
      worker = await tesseract.createWorker('chi_sim', tesseract.OEM.LSTM_ONLY, {
        workerPath: local + 'worker.min.js',
        corePath: local + 'tesseract-core-lstm.js',
        langPath: local,
        workerBlobURL: false,
        cacheMethod: 'none',
        errorHandler: (error) => onFailure(new Error(String(error))),
        logger: ({ status, progress: done }) => {
          if (finished) return
          if (status === 'loading language traineddata') progress(Math.round(5 + done * 15))
          if (status === 'recognizing text') progress(Math.min(99, Math.round(20 + done * 79)))
        },
      })
      if (finished) {
        await worker.terminate()
        throw new Error('识别已结束')
      }
      await worker.setParameters({
        tessedit_pageseg_mode: tesseract.PSM.SPARSE_TEXT,
        user_defined_dpi: '200',
      })
      const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true })
      const result = parseReceipt(readLines(data))
      progress(100)
      return result
    }
    return await Promise.race([task(), stopped])
  } finally {
    finished = true
    window.clearTimeout(timer)
    await worker?.terminate()
    canvas.width = canvas.height = 0
  }
}
