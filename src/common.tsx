import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Heart, X, PackageOpen } from 'lucide-react'
import { type Product, yuan } from './model'

export function Modal({
  title,
  children,
  close,
  kind = '',
}: {
  title: string
  children: ReactNode
  close: () => void
  kind?: string
}) {
  const id = useId(),
    ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    const prior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = prior
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={kind}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-body">
        <div className="modal-header">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-button" onClick={close} aria-label="关闭">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Mark({ index }: { index: number }) {
  return <img className="mark" alt="" src={'./images/icon-' + (9 + index) + '.webp'} />
}
export function Photo({ p }: { p: Product }) {
  return p.photo !== undefined ? (
    <img className="photo" alt="" src={'./images/food-' + p.photo + '.webp'} loading="lazy" />
  ) : p.category ? (
    <span className="photo fallback">
      <img alt="" src={'./images/icon-' + p.category + '.webp'} />
    </span>
  ) : (
    <span className="photo fallback">
      <PackageOpen />
    </span>
  )
}
export function Money({ total }: { total: number }) {
  return (
    <span className="money">
      <span className="currency">¥</span>
      {yuan(total)}
    </span>
  )
}
export function Like({ p, on, click }: { p: Product; on: boolean; click: () => void }) {
  return (
    <button
      type="button"
      className={'icon-button like' + (on ? ' selected' : '')}
      aria-pressed={on}
      aria-label={(on ? '取消收藏' : '收藏') + p.name}
      onClick={click}
    >
      <Heart fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}
export function meta(p: Product) {
  return [p.brand, p.spec].filter(Boolean).join(' · ') || '自定义商品'
}
