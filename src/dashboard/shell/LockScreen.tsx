import { useCallback, useEffect, useState } from 'react'
import { PROFILE_COLORS } from '../../lib/profile'
import { lockedUntil, VaultError } from '../../lib/dashVault'
import { realStorage } from '../bootstrap'
import type { DashSettings } from '../settings'
import { Icon } from '../ui'
import { relTime } from './relTime'

function greeting(d: Date): string {
  const h = d.getHours()
  return h >= 4 && h < 12 ? 'صباح الخير' : 'مساء الخير'
}

const CURVE = 'M0,230 C90,210 140,150 230,170 C320,190 360,120 450,110 C540,100 580,160 670,130 C760,100 800,60 880,70 C940,78 970,50 1000,40'

export function LockScreen({ settings, onUnlock, onForget }: { settings: DashSettings; onUnlock: (pin: string) => Promise<void>; onForget: () => void }) {
  const [pin, setPin] = useState('')
  const [msg, setMsg] = useState('أدخل الرقم السري لهذا الكمبيوتر')
  const [err, setErr] = useState(false)
  const [busy, setBusy] = useState(false)
  const [until, setUntil] = useState(() => lockedUntil(realStorage))
  const [now, setNow] = useState(() => Date.now())
  const [confirmForget, setConfirmForget] = useState(false)
  const len = settings.pinLength ?? 0
  const locked = until > now

  useEffect(() => {
    if (!locked) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [locked])

  const submit = useCallback(
    async (p: string) => {
      setBusy(true)
      setErr(false)
      setMsg('نفتح الخزنة ونسحب نسختك…')
      try {
        await onUnlock(p)
      } catch (e) {
        setPin('')
        setErr(true)
        if (e instanceof VaultError) {
          if (e.kind === 'locked') {
            setUntil(e.until)
            setNow(Date.now())
            setMsg('محاولات كثيرة. انتظر قليلًا')
          } else if (e.kind === 'wrong-pin') setMsg(e.left <= 2 ? `الرقم السري غير صحيح · باقي ${e.left === 1 ? 'محاولة' : 'محاولتين'} قبل الانتظار` : 'الرقم السري غير صحيح')
          else setMsg(e.message)
        } else setMsg(e instanceof Error ? e.message : 'تعذّر الفتح')
        setTimeout(() => setErr(false), 450)
      } finally {
        setBusy(false)
      }
    },
    [onUnlock],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (busy || locked || e.metaKey || e.ctrlKey || e.altKey) return
      if (/^\d$/.test(e.key)) {
        const n = pin.length < 6 ? pin + e.key : pin
        setPin(n)
        if (len && n.length === len) void submit(n)
      } else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1))
      else if (e.key === 'Enter' && pin.length >= 4) void submit(pin)
      else if (e.key === 'Escape') setPin('')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, locked, len, pin, submit])

  const dots = Math.max(len || 4, pin.length)
  const color = settings.lockName && settings.lockColor !== undefined ? PROFILE_COLORS[settings.lockColor] ?? PROFILE_COLORS[0] : null
  const secs = Math.ceil((until - now) / 1000)

  return (
    <div className="lock">
      <div className="aurora" />
      <svg className="lock-curve" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="lockfill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".1" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${CURVE} L1000,300 L0,300 Z`} fill="url(#lockfill)" />
        <path d={CURVE} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="lock-meta">
        <div className="brand">
          <div className="logo">QB</div>
          <div>
            <b>QB-Nomia</b>
            <small>لوحة سطح المكتب</small>
          </div>
        </div>
        {settings.lastPullAt && (
          <div className="capsule">
            <span className="dot" style={{ background: 'var(--color-income)' }} />
            آخر سحب: {relTime(settings.lastPullAt)}
          </div>
        )}
      </div>
      <div className="av" style={color ? { background: `color-mix(in srgb,${color} 18%,transparent)`, color, boxShadow: `0 0 0 1px color-mix(in srgb,${color} 40%,transparent)` } : { background: 'var(--color-surface)', color: 'var(--color-text-2)', boxShadow: '0 0 0 1px var(--color-border-strong)' }}>
        {settings.lockName ? settings.lockName.trim().charAt(0) : <Icon k="lock" size={30} />}
      </div>
      <h1>
        {greeting(new Date())}
        {settings.lockName ? `، ${settings.lockName.trim().split(/\s+/)[0]}` : ''}
      </h1>
      <p style={err ? { color: 'var(--color-expense)' } : undefined}>{locked ? `محاولات كثيرة. حاول بعد ${secs} ثانية` : msg}</p>
      <div className={`pin ${err ? 'err' : ''}`} aria-live="polite" aria-label={`${pin.length} أرقام مكتوبة`}>
        {Array.from({ length: dots }, (_, i) => (
          <span key={i} className={i < pin.length ? 'f' : ''} />
        ))}
      </div>
      <div className="kbd">
        اكتب بلوحة المفاتيح · <kbd>Backspace</kbd> للحذف{!len && <> · <kbd>Enter</kbd> للفتح</>}
      </div>
      <div className="lock-foot">
        {confirmForget ? (
          <>
            <button className="link press" style={{ padding: '10px 16px', color: 'var(--color-expense)' }} onClick={onForget}>
              نعم، افصل هذا الكمبيوتر
            </button>
            <button className="link press" style={{ padding: '10px 16px' }} onClick={() => setConfirmForget(false)}>
              إلغاء
            </button>
          </>
        ) : (
          <button className="link press" style={{ padding: '10px 16px' }} onClick={() => setConfirmForget(true)}>
            نسيت الرقم؟ اربط من جديد
          </button>
        )}
      </div>
    </div>
  )
}
