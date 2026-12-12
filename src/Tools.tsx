import { useState } from 'react'
import { Check, Download } from 'lucide-react'
import { Modal } from './common'
import { noFilter, platforms, toCents, type Filter } from './model'
type Close = { close: () => void }

export function FilterDialog({
  initial,
  close,
  apply,
}: Close & { initial: Filter; apply: (v: Filter) => void }) {
  const [v, set] = useState(initial)
  const invalid = v.max !== '' && toCents(v.max) === undefined
  return (
    <Modal title="筛选" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!invalid) apply(v)
        }}
      >
        <h3>平台</h3>
        <div className="options">
          {['不限', ...platforms.map((x) => x.short)].map((text, i) => (
            <button
              key={text}
              type="button"
              aria-pressed={v.preferred === i - 1}
              onClick={() => set({ ...v, preferred: i - 1 })}
            >
              {text}
            </button>
          ))}
        </div>
        <h3>预计送达</h3>
        <div className="options">
          {[0, 20, 30, 45, 60].map((t) => (
            <button
              type="button"
              key={t}
              aria-pressed={v.time === t}
              onClick={() => set({ ...v, time: t })}
            >
              {t ? t + '分钟内' : '不限'}
            </button>
          ))}
        </div>
        <label className="field">
          最高到手价（元）
          <input
            placeholder="不限"
            value={v.max}
            maxLength={8}
            inputMode="decimal"
            onChange={(e) => set({ ...v, max: e.target.value })}
          />
        </label>
        {invalid && <p className="error">请填写有效金额，最多保留两位小数</p>}
        <label className="check">
          <input
            type="checkbox"
            checked={v.free}
            onChange={(e) => set({ ...v, free: e.target.checked })}
          />
          仅看免配送费
        </label>
        <p className="help">
          同一平台需满足全部条件。列表标出符合条件的最低到手价，详情保留各平台原始报价。
        </p>
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={() => set(noFilter)}>
            重置
          </button>
          <button className="primary">应用筛选</button>
        </div>
      </form>
    </Modal>
  )
}

export function CityPicker({ city, close, save }: Close & { city: string; save: (s: string) => void }) {
  const [name, set] = useState('')
  const cities = [
    '上海市',
    '北京市',
    '广州市',
    '深圳市',
    '杭州市',
    '成都市',
    '武汉市',
    '南京市',
    '重庆市',
    '苏州市',
    '西安市',
    '天津市',
  ]
  return (
    <Modal title="选择城市" close={close}>
      <p className="help">
        当前城市为{city}。城市会用于查询已接入的报价，并标记手动比价记录。各地示例数据相同。
      </p>
      <div className="city-list options">
        {cities.map((c) => (
          <button aria-pressed={city === c} key={c} onClick={() => save(c)}>
            {c}
            {city === c && <Check size={15} />}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) save(name.trim())
        }}
      >
        <label className="field">
          其他城市
          <input
            placeholder="输入城市名称"
            maxLength={16}
            value={name}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <div className="modal-actions">
          <button className="primary" disabled={!name.trim()}>
            确认切换
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function DataInfo({ close, live, start }: Close & { live: boolean; start: () => void }) {
  return (
    <Modal title="比价说明" close={close}>
      <div className="description">
        <h3>{live ? '平台报价' : '示例数据'}</h3>
        <p>
          {live
            ? '首页展示已接入数据源提供的城市报价。详情显示采集时间，可能不包含你的个人红包或会员价。'
            : '当前没有接入三家平台的授权报价。首页商品、价格和送达时间均为演示示例，不代表平台实际售价或库存。'}
        </p>
        <h3>怎样比得准？</h3>
        <p>
          请在同一时间、同一收货地址下，选择同一门店、同款规格和数量。到手价按商品原价加打包费、配送费，再减优惠计算。价差是最高与最低到手价之差。
        </p>
        <h3>用自己的结算价比价</h3>
        <p>
          手动输入或识别至少两家的结算截图，核实实付金额后再比较。截图仅在本机识别。收藏和最近 100
          条比价记录保存在此浏览器。
        </p>
      </div>
      <div className="modal-actions">
        <button className="primary" onClick={start}>
          手动比价
        </button>
      </div>
      {import.meta.env.MODE !== 'android' && (
        <a
          href="https://github.com/impulseeee/waimai/releases/latest"
          target="_blank"
          rel="noopener noreferrer"
          className="download"
        >
          <Download size={16} />
          下载安装包和源码
        </a>
      )}
    </Modal>
  )
}

export function ClearDialog({ close, clear }: Close & { clear: () => void }) {
  return (
    <Modal title="清空比价记录？" close={close}>
      <p className="help">将删除本机所有比价记录，包括手动录入的价格。收藏的商品仍会保留。</p>
      <div className="modal-actions">
        <button className="secondary" onClick={close}>
          取消
        </button>
        <button className="primary" onClick={clear}>
          确认清空
        </button>
      </div>
    </Modal>
  )
}
