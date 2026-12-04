import { useEffect, useRef, useState } from 'react'
import type { DashCreds } from '../../lib/dashVault'
import { isValidDashPin } from '../../lib/dashVault'
import { formatDate } from '../../lib/format'
import type { DashSettings } from '../settings'
import { CardHead, Icon, Opts, soft } from '../ui'

const HOLD_MS = 1600

function since(iso: string | undefined): string {
  if (!iso) return 'لم يتم بعد'
  const d = new Date(iso)
  const time = d.toLocaleTimeString('ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit' })
  const today = new Date().toDateString() === d.toDateString()
  return `${today ? 'اليوم' : formatDate(iso.slice(0, 10))} ${time}`
}

function HoldButton({ onDone }: { onDone: () => void }) {
  const [p, setP] = useState(0)
  const start = useRef(0)
  const raf = useRef(0)
  const stop = () => {
    cancelAnimationFrame(raf.current)
    setP(0)
  }
  const tick = () => {
    const v = Math.min(1, (performance.now() - start.current) / HOLD_MS)
    setP(v)
    if (v >= 1) onDone()
    else raf.current = requestAnimationFrame(tick)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  return (
    <button
      className="hold"
      onPointerDown={() => {
        start.current = performance.now()
        raf.current = requestAnimationFrame(tick)
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
    >
      <i style={{ width: `${p * 100}%`, transition: 'none' }} />
      <span>اضغط مطوّلًا للفصل</span>
    </button>
  )
}

function PinField({ value, onChange, placeholder, autoFocus }: { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean }) {
  return (
    <input
      className="field num"
      type="password"
      inputMode="numeric"
      autoComplete="off"
      maxLength={6}
      autoFocus={autoFocus}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      style={{ flex: 1, textAlign: 'center', letterSpacing: 6 }}
    />
  )
}

interface Props {
  settings: DashSettings
  onSettings: (patch: Partial<DashSettings>) => void
  creds: DashCreds
  records: number
  onChangePin: (current: string, next: string) => Promise<void>
  onDisconnect: () => void
}

export function Settings({ settings, onSettings, creds, records, onChangePin, onDisconnect }: Props) {
  const [pinOpen, setPinOpen] = useState(false)
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submitPin = async () => {
    setErr('')
    if (!isValidDashPin(next)) return setErr('الرقم الجديد من 4 إلى 6 أرقام')
    setBusy(true)
    try {
      await onChangePin(cur, next)
      setPinOpen(false)
      setCur('')
      setNext('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'تعذّر التغيير')
    } finally {
      setBusy(false)
    }
  }

  const host = (() => {
    try {
      return new URL(creds.url).host
    } catch {
      return 'Web App'
    }
  })()

  return (
    <div className="d-grid">
      <div className="card c7">
        <CardHead
          title="هذا الكمبيوتر"
          sub={`مربوط منذ ${formatDate(creds.linkedAt.slice(0, 10))} · مشفّرة ${creds.scheme}`}
          icon={
            <div className="ib" style={{ background: soft('var(--color-income)'), color: 'var(--color-income)' }}>
              <Icon k="shield" />
            </div>
          }
        />
        {(
          [
            ['آخر سحب', `${since(settings.lastPullAt)}${records ? ` · ${records.toLocaleString('en-US')} سجل` : ''}`],
            ['مصدر البيانات', `جدولك في Google · ${host}`],
            ['نوع الوصول', 'قراءة فقط: اللوحة لا ترفع شيئًا'],
            ['المحفوظ هنا', 'الرابط والرمز مشفّرين برقمك السري، وبياناتك المالية بذاكرة الصفحة فقط'],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="d-row">
            <span className="t2" style={{ width: 140, fontSize: 12.5, flexShrink: 0 }}>
              {k}
            </span>
            <b style={{ fontSize: 13, fontWeight: 500 }}>{v}</b>
          </div>
        ))}
      </div>

      <div className="card c5">
        <CardHead title="التحديث" />
        <label className="lbl">سحب أحدث نسخة تلقائيًا</label>
        <Opts<DashSettings['refreshMin']>
          options={[
            [0, 'يدوي فقط'],
            [5, 'كل 5 دقائق'],
            [15, 'كل 15 دقيقة'],
            [-1, 'عند الفتح فقط'],
          ]}
          value={settings.refreshMin}
          onChange={(v) => onSettings({ refreshMin: v })}
        />
        <p className="hint-s">كل تعديل بجوالك يُرفع لجدولك تلقائيًا، فاللوحة تعرض آخر ما رُفع.</p>
      </div>

      <div className="card c7">
        <CardHead title="القفل والخصوصية" />
        <label className="lbl">قفل تلقائي بعد الخمول</label>
        <Opts<DashSettings['autoLockMin']>
          options={[
            [5, '5 دقائق'],
            [15, '15 دقيقة'],
            [30, '30 دقيقة'],
            [60, 'ساعة'],
          ]}
          value={settings.autoLockMin}
          onChange={(v) => onSettings({ autoLockMin: v })}
        />
        <div className="d-row" style={{ marginTop: 12 }}>
          <div className="tt">
            <b>إخفاء الأرصدة افتراضيًا</b>
            <small>تظهر الأرقام بعلامات عند الفتح، وتكشفها بزر العين</small>
          </div>
          <div
            role="switch"
            aria-checked={settings.hideByDefault}
            tabIndex={0}
            className={`toggle ${settings.hideByDefault ? 'on' : ''}`}
            onClick={() => onSettings({ hideByDefault: !settings.hideByDefault })}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSettings({ hideByDefault: !settings.hideByDefault })}
          />
        </div>
        <div className="d-row" style={{ flexWrap: 'wrap' }}>
          <div className="tt">
            <b>تغيير الرقم السري للكمبيوتر</b>
            <small>يتطلب الرقم الحالي</small>
          </div>
          {!pinOpen && (
            <button className="link" onClick={() => setPinOpen(true)}>
              تغيير
            </button>
          )}
          {pinOpen && (
            <form
              style={{ width: '100%', display: 'flex', gap: 8, marginTop: 10 }}
              onSubmit={(e) => {
                e.preventDefault()
                void submitPin()
              }}
            >
              <PinField value={cur} onChange={setCur} placeholder="الحالي" autoFocus />
              <PinField value={next} onChange={setNext} placeholder="الجديد" />
              <button className="opt on" type="submit" disabled={busy || cur.length < 4 || next.length < 4}>
                {busy ? 'لحظة…' : 'حفظ'}
              </button>
              <button
                className="opt"
                type="button"
                onClick={() => {
                  setPinOpen(false)
                  setErr('')
                }}
              >
                إلغاء
              </button>
            </form>
          )}
          {err && (
            <div className="err-box" style={{ width: '100%' }}>
              <Icon k="alert" small />
              <span>{err}</span>
            </div>
          )}
        </div>
      </div>

      <div className="card c5" style={{ borderColor: soft('var(--color-expense)', 30) }}>
        <CardHead title="فصل هذا الكمبيوتر" />
        <p className="t2" style={{ fontSize: 12.5, lineHeight: 1.8, marginBottom: 14 }}>
          يمسح من هذا المتصفح الرابط والرمز والإعدادات. بياناتك على جوالك وفي جدولك ما تتأثر. ولو تبي تقطع وصول أي كمبيوتر ما تقدر توصله، غيّر رمز المزامنة من جوالك.
        </p>
        <HoldButton onDone={onDisconnect} />
      </div>
    </div>
  )
}
