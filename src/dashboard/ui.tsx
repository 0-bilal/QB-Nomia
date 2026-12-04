import { createContext, useContext, type CSSProperties, type ReactNode } from 'react'
import type { ActivityItem } from '../state/DataContext'
import type { Category } from '../types'
import { CategoryIcon } from '../components/CategoryIcons'
import { categoryColor } from '../lib/categoryStats'
import { maskAmounts, type DashPage, type DashTip } from '../lib/dashInsights'
import { daysLeftLabel, type UpcomingItem } from '../lib/homeFeed'
import { MONTHS_AR } from '../lib/txFilters'

/* ---------- وضع الإخفاء ---------- */
export const HideContext = createContext(false)
export const useHide = () => useContext(HideContext)

/* ---------- التنقل بين الصفحات ---------- */
export const NavContext = createContext<(p: DashPage, opts?: { query?: string }) => void>(() => undefined)
export const useGo = () => useContext(NavContext)

/* ---------- أدوات ---------- */
export const fmt = (n: number) => Math.round(Math.abs(n)).toLocaleString('en-US')
export const soft = (c: string, p = 15) => `color-mix(in srgb,${c} ${p}%,transparent)`
export const HIDDEN = '•••••'

export const P = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  card: 'M3 6h18v12H3zM3 10h18M7 15h3',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4-6.3',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  tree: 'M12 3v18M12 8l-6 4M12 8l6 4M12 14l-5 4M12 14l5 4',
  repeat: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  car: 'M5 17h14M6 17v2M18 17v2M3 13l2-6h14l2 6v4H3zM7 13h.01M17 13h.01',
  brief: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 2.7-1.1V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1.3z',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z',
  alert: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  down: 'M12 5v14M5 12l7 7 7-7',
  up: 'M12 19V5M5 12l7-7 7 7',
  swap: 'M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  doc: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6',
  play: 'M5 3l14 9-14 9z',
  cash: 'M3 7h18v10H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  bank: 'M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18',
  piggy: 'M19 10c1 0 2 1 2 2v2h-2l-1 3h-3v-2H9v2H6l-1-3a6 6 0 0 1 5-9h4a6 6 0 0 1 5 5zM15 9h.01',
  shield: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z',
  shieldOk: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7zM9 12l2 2 4-4',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 12h6M12 9v6',
  wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16 13h.01M3 7l12-4v4',
  drop: 'M12 2.7l5.7 5.7a8 8 0 1 1-11.3 0z',
  game: 'M6 12h4M8 10v4M15 11h.01M18 13h.01M17.3 5H6.7a4 4 0 0 0-4 3.6L2 15a3 3 0 0 0 5.4 2L9 15h6l1.6 2a3 3 0 0 0 5.4-2l-.7-6.4A4 4 0 0 0 17.3 5z',
  chev: 'M15 6l-6 6 6 6',
  chevR: 'M9 6l6 6-6 6',
  store: 'M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6',
  lock: 'M4 11h16v10H4zM8 11V7a4 4 0 0 1 8 0v4',
  check: 'M5 12l5 5L20 7',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0',
  refresh: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5',
  phone: 'M9 2h6a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zM11 18h2',
  scan: 'M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10',
  copy: 'M10 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2',
  scale: 'M12 4v16M8 20h8M5 7h14M5 7l-3 6.5a3 3 0 0 0 6 0zM19 7l-3 6.5a3 3 0 0 0 6 0z',
} as const
export type IconKey = keyof typeof P

export function Icon({ k, color, small, size, style }: { k: IconKey; color?: string; small?: boolean; size?: number; style?: CSSProperties }) {
  return (
    <svg className={`i ${small ? 's' : ''}`} viewBox="0 0 24 24" style={{ ...(color ? { color } : {}), ...(size ? { width: size, height: size } : {}), ...style }}>
      <path d={P[k]} />
    </svg>
  )
}

/* ---------- المبالغ ---------- */
export function Money({ v, className = '', style, cur = true }: { v: number; className?: string; style?: CSSProperties; cur?: boolean }) {
  const hide = useHide()
  if (hide) return <span className={`num ${className}`} style={style}>{HIDDEN}</span>
  return (
    <span className={`num ${className}`} style={style}>
      {v < 0 ? '−' : ''}
      {fmt(v)}
      {cur && <span className="cur">ر.س</span>}
    </span>
  )
}

export function Signed({ v, className = '', style }: { v: number; className?: string; style?: CSSProperties }) {
  const hide = useHide()
  return (
    <span className={`num ${className}`} dir="ltr" style={style}>
      {hide ? HIDDEN : `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(v)}`}
    </span>
  )
}

/** رقم بدون عملة يحترم الإخفاء (للمبالغ الصغيرة داخل النص). */
export function Amt({ v }: { v: number }) {
  const hide = useHide()
  return <span className="num">{hide ? '•••' : fmt(v)}</span>
}

/** نسبة التغيّر: `goodWhenUp` للدخل، والعكس للمصروف. */
export function Delta({ pct, goodWhenUp = true }: { pct: number | null; goodWhenUp?: boolean }) {
  if (pct === null) return null
  if (pct === 0) return <span className="delta nt">0%</span>
  const good = pct > 0 === goodWhenUp
  return (
    <span className={`delta ${good ? 'up' : 'dn'}`}>
      {pct > 0 ? '▲' : '▼'} {Math.abs(pct)}%
    </span>
  )
}

/* ---------- رسوم ---------- */
export function pathOf(v: number[], w: number, h: number, pad = 0, min?: number, max?: number): [number, number][] {
  const lo = min ?? Math.min(...v)
  const hi = max ?? Math.max(...v)
  const r = hi - lo || 1
  const n = Math.max(1, v.length - 1)
  return v.map((y, i) => [(i / n) * w, pad + (1 - (y - lo) / r) * (h - pad * 2)])
}

export function smooth(pts: [number, number][]): string {
  if (!pts.length) return ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const cx = (x0 + x1) / 2
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`
  }
  return d
}

/** مساحة متدرجة تحت خط — داخل <svg> بأبعاد w×h. */
export function Area({ values, w, h, color, id, pad = 20 }: { values: number[]; w: number; h: number; color: string; id: string; pad?: number }) {
  if (values.length < 2) return null
  const p = pathOf(values, w, h, pad)
  const l = smooth(p)
  const last = p[p.length - 1]
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${l} L${w},${h} L0,${h}Z`} fill={`url(#${id})`} />
      <path d={l} fill="none" stroke={color} strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
      <circle cx={last[0]} cy={last[1]} r="4.5" fill={color} />
      <circle cx={last[0]} cy={last[1]} r="10" fill={color} opacity=".18" className="pulse" />
    </>
  )
}

export function Spark({ values, h, color, fade }: { values: number[]; h: number; color: string; fade?: boolean }) {
  if (values.length < 2) return null
  const w = 600
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" style={{ display: 'block', opacity: fade ? 0.55 : 1 }}>
      <path d={smooth(pathOf(values, w, h, 3))} fill="none" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function Ring({ pct, size, color, stroke = 6 }: { pct: number; size: number; color: string; stroke?: number }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} className="d-ring">
      <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.07)" strokeWidth={stroke} fill="none" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.max(0, Math.min(pct, 1)))}
        style={{ transition: 'stroke-dashoffset 1.2s var(--ease-out-expo)' }}
      />
    </svg>
  )
}

export function Donut({ items, size = 180, stroke = 22 }: { items: { v: number; col: string }[]; size?: number; stroke?: number }) {
  const tot = items.reduce((a, b) => a + b.v, 0) || 1
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  let off = 0
  return (
    <svg width={size} height={size} className="d-ring">
      {items.map((it, i) => {
        const len = (it.v / tot) * c
        const el = <circle key={i} cx={size / 2} cy={size / 2} r={r} stroke={it.col} strokeWidth={stroke} fill="none" strokeDasharray={`${Math.max(len - 3, 1)} ${c}`} strokeDashoffset={-off} />
        off += len
        return el
      })}
    </svg>
  )
}

/* ---------- عناصر ---------- */
export function Chips<K extends string>({ options, value, onChange, style }: { options: [K, ReactNode][]; value: K; onChange: (k: K) => void; style?: CSSProperties }) {
  return (
    <div className="chips" style={style}>
      {options.map(([k, l]) => (
        <button type="button" key={k} className={k === value ? 'on' : ''} onClick={() => onChange(k)}>
          {l}
        </button>
      ))}
    </div>
  )
}

export function Opts<K extends string | number>({ options, value, onChange }: { options: [K, string][]; value: K; onChange: (k: K) => void }) {
  return (
    <div className="opts">
      {options.map(([k, l]) => (
        <button type="button" key={String(k)} className={`opt ${k === value ? 'on' : ''}`} onClick={() => onChange(k)}>
          {l}
        </button>
      ))}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}

export function CardHead({ title, sub, children, icon }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="ch">
      {icon}
      <div>
        <h3>{title}</h3>
        {sub && <small>{sub}</small>}
      </div>
      <span className="sp" />
      {children}
    </div>
  )
}

const TIP_COLOR: Record<DashTip['tone'], string> = {
  expense: 'var(--color-expense)',
  income: 'var(--color-income)',
  subscription: 'var(--color-subscription)',
  vehicle: 'var(--color-vehicle)',
  neutral: 'var(--color-text-2)',
}

export function TipCard({ tip }: { tip: DashTip }) {
  const hide = useHide()
  const go = useGo()
  const c = TIP_COLOR[tip.tone]
  const t = (s: string) => (hide ? maskAmounts(s) : s)
  return (
    <div className="tip" role="button" tabIndex={0} onClick={() => go(tip.page)} onKeyDown={(e) => e.key === 'Enter' && go(tip.page)}>
      <div className="ib" style={{ background: soft(c), color: c }}>
        <Icon k={tip.icon} small />
      </div>
      <div style={{ flex: 1 }}>
        <b>{t(tip.title)}</b>
        <p>{t(tip.detail)}</p>
        <div className="src">
          <Icon k="check" small />
          {tip.source}
        </div>
      </div>
    </div>
  )
}

/** صف «القادم»: التاريخ بمربع، والاسم والنوع، والمبلغ. */
const UP_KIND: Record<UpcomingItem['kind'], [string, string]> = {
  subscription: ['اشتراك', 'var(--color-subscription)'],
  commitment: ['التزام', 'var(--color-commitment)'],
  recurring: ['حركة متكررة', 'var(--color-transfer)'],
  renewal: ['تجديد عميل', 'var(--color-income)'],
}

export function UpRow({ u }: { u: UpcomingItem }) {
  const late = u.daysLeft < 0
  const [label, col] = UP_KIND[u.kind]
  return (
    <div className="d-row">
      <div
        style={{
          width: 44,
          height: 46,
          borderRadius: 13,
          background: late ? soft('var(--color-expense)') : 'var(--color-surface-high)',
          color: late ? 'var(--color-expense)' : 'var(--color-text)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <b className="num" style={{ fontSize: 16, lineHeight: 1 }}>
          {u.date.slice(8, 10)}
        </b>
        <small style={{ fontSize: 9.5, opacity: 0.7 }}>{MONTHS_AR[Number(u.date.slice(5, 7)) - 1]}</small>
      </div>
      <div className="tt">
        <b>{u.name}</b>
        <small>
          <span style={{ color: late ? 'var(--color-expense)' : col }}>{label}</span> · {daysLeftLabel(u.daysLeft)}
        </small>
      </div>
      {u.amount !== undefined && <Signed v={u.amount} className="amt" style={u.amount > 0 ? { color: 'var(--color-income)' } : undefined} />}
    </div>
  )
}

/* ---------- جدول الحركات ---------- */
const KIND_LABEL: Record<ActivityItem['kind'], string> = {
  expense: 'مصروف',
  income: 'دخل',
  transfer: 'تحويل',
  'loan-given': 'سلفة أعطيتها',
  'loan-received': 'سلفة استلمتها',
  contribution: 'دفعها غيرك',
  adjustment: 'تسوية',
}

function Highlight({ text, q }: { text: string; q: string }) {
  if (!q || !text.includes(q)) return <>{text}</>
  const parts = text.split(q)
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 && <mark>{q}</mark>}
        </span>
      ))}
    </>
  )
}

function KindIcon({ item, cat }: { item: ActivityItem; cat?: Category }) {
  if ((item.kind === 'expense' || item.kind === 'contribution') && cat) {
    const c = categoryColor(cat)
    return (
      <div className="ib" style={{ width: 34, height: 34, borderRadius: 11, background: soft(c), color: c }}>
        {cat.icon ? <CategoryIcon iconKey={cat.icon} size={16} /> : <b style={{ fontSize: 13 }}>{cat.name.trim().charAt(0)}</b>}
      </div>
    )
  }
  const map: Partial<Record<ActivityItem['kind'], [IconKey, string]>> = {
    income: ['down', 'var(--color-income)'],
    transfer: ['swap', 'var(--color-transfer)'],
    'loan-given': ['people', 'var(--color-owed-to)'],
    'loan-received': ['people', 'var(--color-owed-by)'],
    adjustment: ['scale', 'var(--color-text-2)'],
    expense: ['up', 'var(--color-expense)'],
    contribution: ['people', 'var(--color-text-2)'],
  }
  const [k, c] = map[item.kind]!
  return (
    <div className="ib" style={{ width: 34, height: 34, borderRadius: 11, background: soft(c), color: c }}>
      <Icon k={k} small />
    </div>
  )
}

export function dayLabel(iso: string, todayIso: string): string {
  const diff = Math.round((Date.parse(`${todayIso}T00:00:00Z`) - Date.parse(`${iso}T00:00:00Z`)) / 864e5)
  if (diff === 0) return 'اليوم'
  if (diff === 1) return 'أمس'
  return `${Number(iso.slice(8, 10))} ${MONTHS_AR[Number(iso.slice(5, 7)) - 1]}${iso.slice(0, 4) !== todayIso.slice(0, 4) ? ` ${iso.slice(0, 4)}` : ''}`
}

export function TxTable({ items, query = '', categories, savingsIds, todayIso }: { items: ActivityItem[]; query?: string; categories: Category[]; savingsIds: Set<string>; todayIso: string }) {
  const hide = useHide()
  const catById = new Map(categories.map((c) => [c.id, c]))
  const rows: ReactNode[] = []
  let last = ''
  for (const it of items) {
    if (it.date !== last) {
      last = it.date
      const net = items.filter((r) => r.date === last && r.kind !== 'transfer' && r.kind !== 'adjustment').reduce((s, r) => s + r.amount, 0)
      rows.push(
        <tr key={`d-${last}`} className="day">
          <td colSpan={4}>{dayLabel(last, todayIso)}</td>
          <td className="l">
            صافي اليوم <Signed v={net} />
          </td>
        </tr>,
      )
    }
    const fromSav = it.kind === 'expense' && savingsIds.has(it.accountIds[0])
    rows.push(
      <tr key={it.id}>
        <td>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <KindIcon item={it} cat={it.categoryId ? catById.get(it.categoryId) : undefined} />
            <b style={{ fontWeight: 600 }}>
              <Highlight text={it.title} q={query} />
            </b>
            {fromSav && (
              <span className="tag stripes" style={{ color: 'var(--color-text)' }}>
                من مدخراتك
              </span>
            )}
          </div>
        </td>
        <td className="t2" style={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis' }}>
          <Highlight text={it.note || '—'} q={query} />
        </td>
        <td className="t2">{KIND_LABEL[it.kind]}</td>
        <td className="t2">
          <Highlight text={it.subtitle} q={query} />
        </td>
        <td className="l">
          {it.kind === 'contribution' ? (
            <span className="num muted">{hide ? '•••' : fmt(it.paidAmount ?? 0)} · لم تُخصم</span>
          ) : it.kind === 'transfer' ? (
            <span className="num t2">{hide ? HIDDEN : fmt(it.amount)}</span>
          ) : it.kind === 'adjustment' ? (
            <Signed v={it.amount} className="t2" />
          ) : (
            <b style={it.amount > 0 ? { color: 'var(--color-income)' } : undefined}>
              <Signed v={it.amount} />
            </b>
          )}
        </td>
      </tr>,
    )
  }
  return (
    <table>
      <thead>
        <tr>
          <th>العنوان</th>
          <th>الملاحظة</th>
          <th>النوع</th>
          <th>الحساب</th>
          <th className="l">المبلغ</th>
        </tr>
      </thead>
      <tbody>{rows}</tbody>
    </table>
  )
}
