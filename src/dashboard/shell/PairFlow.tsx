import { useEffect, useRef, useState } from 'react'
import { decodePairing, extractPairingString, PairingError, type PairingPayload } from '../../lib/pairing'
import { probeSheets, SheetsProbeError, type RemoteCopy } from '../../lib/sheetsSync'
import { isValidDashPin, type DashCreds } from '../../lib/dashVault'
import { pullCopy, recordsCount, NoCopyError } from '../remote'
import { Icon, Opts } from '../ui'
import type { DashSettings } from '../settings'
import { Code6 } from './Code6'
import { useCameraScan } from './useCameraScan'

type Pane = 1 | 2 | 3 | 4
type Chk = 'wait' | 'run' | 'ok' | 'fail'
const MAX_WRONG = 5

const STEPS = [
  ['امسح الرمز من جوالك', 'الجوال: المزامنة ← اعرض بياناتك على الكمبيوتر'],
  ['اكتب الأرقام الستة', 'تظهر تحت الرمز في جوالك'],
  ['نسحب نسختك ونفك تشفيرها', 'داخل هذا المتصفح فقط'],
  ['أنشئ رقمًا سريًا للكمبيوتر', 'يقفل اللوحة لو ابتعدت'],
] as const

const CHECKS = ['فك رمز الربط', 'الوصول لجدولك في Google', 'سحب النسخة المشفّرة', 'فك التشفير وقراءة البيانات'] as const

export interface Linked {
  creds: DashCreds
  copy: RemoteCopy
  pin: string
  autoLockMin: DashSettings['autoLockMin']
}

function errText(e: unknown): string {
  if (e instanceof PairingError || e instanceof SheetsProbeError || e instanceof NoCopyError) return e.message
  if (e instanceof TypeError) return 'ما قدرنا نوصل لجدولك. تأكد من الاتصال بالإنترنت وجرّب مرة ثانية'
  return e instanceof Error ? e.message : 'صار خطأ غير متوقع'
}

export function PairFlow({ onLinked, notice }: { onLinked: (l: Linked) => Promise<void>; notice?: string }) {
  const [pane, setPane] = useState<Pane>(1)
  const [mode, setMode] = useState<'cam' | 'paste'>('cam')
  const [pasted, setPasted] = useState('')
  const [pairing, setPairing] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [wrong, setWrong] = useState(0)
  const [err, setErr] = useState(notice ?? '')
  const [checks, setChecks] = useState<Chk[]>(['wait', 'wait', 'wait', 'wait'])
  const [records, setRecords] = useState<number | null>(null)
  const [result, setResult] = useState<{ creds: DashCreds; copy: RemoteCopy } | null>(null)
  const [pin, setPin] = useState('')
  const [pin1, setPin1] = useState<string | null>(null)
  const [lockMin, setLockMin] = useState<DashSettings['autoLockMin']>(15)
  const [busy, setBusy] = useState(false)
  const pinRef = useRef<HTMLInputElement>(null)

  const cam = useCameraScan(pane === 1 && mode === 'cam', (text) => {
    const s = extractPairingString(text)
    if (!s) return false
    setPairing(s)
    setErr('')
    setPane(2)
    return true
  })

  const usePasted = () => {
    const s = extractPairingString(pasted)
    if (!s) return setErr('هذا مو رمز ربط من QB-Nomia. انسخه كامل من الجوال وجرّب مرة ثانية')
    setPairing(s)
    setErr('')
    setPane(2)
  }

  const mark = (i: number, s: Chk) => setChecks((c) => c.map((x, j) => (j === i ? s : x)))

  const run = async (digits: string) => {
    if (!pairing || busy) return
    setBusy(true)
    setErr('')
    setPane(3)
    setChecks(['run', 'wait', 'wait', 'wait'])
    setRecords(null)
    let step = 0
    try {
      let p: PairingPayload
      try {
        p = await decodePairing(pairing, digits)
      } catch (e) {
        if (e instanceof PairingError && e.kind === 'wrong-code') {
          const n = wrong + 1
          setWrong(n)
          setCode('')
          if (n >= MAX_WRONG) {
            setPairing(null)
            setPane(1)
            setErr('أخطأت الأرقام 5 مرات. اضغط «رمز جديد» على الجوال وامسحه من جديد')
          } else {
            setPane(2)
            setErr(`${e.message}. باقي ${MAX_WRONG - n} ${MAX_WRONG - n <= 2 ? (MAX_WRONG - n === 1 ? 'محاولة' : 'محاولتين') : 'محاولات'}`)
          }
          return
        }
        if (e instanceof PairingError && e.kind === 'expired') {
          setPairing(null)
          setCode('')
          setPane(1)
          setErr(e.message)
          return
        }
        throw e
      }
      mark(0, 'ok')
      step = 1
      mark(1, 'run')
      const probe = await probeSheets(p.url, p.token)
      if (!probe.hasData) throw new NoCopyError()
      mark(1, 'ok')
      step = 2
      mark(2, 'run')
      const creds: DashCreds = { url: p.url, token: p.token, scheme: probe.scheme, linkedAt: new Date().toISOString() }
      const copy = await pullCopy(creds)
      mark(2, 'ok')
      step = 3
      mark(3, 'run')
      setRecords(recordsCount(copy.snapshot))
      mark(3, 'ok')
      setResult({ creds, copy })
    } catch (e) {
      mark(step, 'fail')
      setErr(errText(e))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (pane === 2 && code.length === 6 && !busy) void run(code)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  useEffect(() => {
    if (pane === 4) pinRef.current?.focus()
  }, [pane, pin1])

  const finishPin = async () => {
    if (!result) return
    if (pin1 === null) {
      if (!isValidDashPin(pin)) return setErr('الرقم السري من 4 إلى 6 أرقام')
      setPin1(pin)
      setPin('')
      setErr('')
      return
    }
    if (pin !== pin1) {
      setPin('')
      setPin1(null)
      return setErr('الرقمين ما تطابقوا. اكتبه من جديد')
    }
    setBusy(true)
    try {
      await onLinked({ ...result, pin, autoLockMin: lockMin })
    } catch (e) {
      setErr(errText(e))
      setBusy(false)
    }
  }

  const restart = () => {
    setPairing(null)
    setCode('')
    setWrong(0)
    setErr('')
    setChecks(['wait', 'wait', 'wait', 'wait'])
    setPane(1)
  }

  const stepClass = (i: number) => (i + 1 === pane ? 'step on' : i + 1 < pane ? 'step done' : 'step')
  const failed = checks.includes('fail')

  return (
    <div className="pair">
      <div className="pair-info">
        <div className="aurora" />
        <div className="brand" style={{ position: 'relative' }}>
          <div className="logo">QB</div>
          <div>
            <b>QB-Nomia</b>
            <small>لوحة سطح المكتب</small>
          </div>
        </div>
        <h1 style={{ position: 'relative' }}>محفظتك على شاشة أكبر</h1>
        <p className="lead" style={{ position: 'relative' }}>
          اربط هذا الكمبيوتر بجوالك مرة وحدة. اللوحة تقرأ نسختك المشفّرة من جدولك في Google وتفكها هنا، وتعرض لك التحليلات والنصائح.
        </p>
        <div className="steps">
          {STEPS.map(([t, s], i) => (
            <div key={t} className={stepClass(i)}>
              <div className="n num">{i + 1 < pane ? <Icon k="check" small /> : i + 1}</div>
              <div>
                <b>{t}</b>
                <small>{s}</small>
              </div>
            </div>
          ))}
        </div>
        <div className="privacy">
          <Icon k="lock" small />
          <span>اللوحة للعرض فقط: ما تعدّل بياناتك ولا ترفع شيئًا لجدولك. التعديل يبقى من جوالك.</span>
        </div>
      </div>

      <div className="pair-act">
        {pane === 1 && (
          <div className="pane on">
            <div className="seg">
              <button className={mode === 'cam' ? 'on' : ''} onClick={() => setMode('cam')}>
                <Icon k="scan" small />
                مسح بالكاميرا
              </button>
              <button className={mode === 'paste' ? 'on' : ''} onClick={() => setMode('paste')}>
                <Icon k="copy" small />
                لصق رمز الربط
              </button>
            </div>
            {mode === 'cam' ? (
              <>
                <div className="cam">
                  <video ref={cam.videoRef} muted playsInline />
                  <div className="frame">
                    <i />
                    <i />
                    <i />
                    <i />
                    {cam.state === 'on' && <div className="scan" />}
                  </div>
                  <div className="hint">
                    <div className="capsule">
                      <span className="dot pulse" style={{ background: cam.state === 'on' ? 'var(--color-income)' : cam.state === 'starting' || cam.state === 'idle' ? 'var(--color-text-3)' : 'var(--color-expense)' }} />
                      {cam.state === 'on' ? 'قرّب شاشة جوالك من الكاميرا' : cam.state === 'denied' ? 'ما سمحت بالكاميرا' : cam.state === 'none' ? 'ما فيه كاميرا متاحة' : 'نشغّل الكاميرا…'}
                    </div>
                  </div>
                </div>
                <p className="hint-s">
                  {cam.state === 'denied' || cam.state === 'none' ? 'تقدر تسمح بالكاميرا من شريط العنوان، أو تستخدم «لصق رمز الربط».' : 'المتصفح بيطلب إذن الكاميرا. الصورة تُقرأ هنا وما تُحفظ ولا تُرسل.'}
                </p>
              </>
            ) : (
              <>
                <label className="lbl" htmlFor="pastebox">
                  رمز الربط
                </label>
                <textarea id="pastebox" className="field mono-scroll" placeholder="QBN1.…" value={pasted} onChange={(e) => setPasted(e.target.value)} autoFocus />
                <p className="hint-s">انسخه من جوالك («انسخ رمز الربط») وأرسله لنفسك، ثم الصقه هنا. الرمز وحده ما يكفي، تحتاج معه الأرقام الستة.</p>
                <div style={{ marginTop: 16 }}>
                  <button className="btn white press" disabled={!pasted.trim()} onClick={usePasted}>
                    التالي
                  </button>
                </div>
              </>
            )}
            {err && (
              <div className="err-box">
                <Icon k="alert" small />
                <span>{err}</span>
              </div>
            )}
          </div>
        )}

        {pane === 2 && (
          <div className="pane on">
            <div className="capsule" style={{ marginBottom: 18 }}>
              <Icon k="check" small color="var(--color-income)" />
              تمت قراءة الرمز
            </div>
            <h2>اكتب الأرقام الستة</h2>
            <p className="sub">الظاهرة تحت الرمز في جوالك. صالحة لدقائق قليلة.</p>
            <Code6 value={code} onChange={setCode} disabled={busy} />
            <p className="hint-s" style={{ textAlign: 'center' }}>
              بعد {MAX_WRONG} محاولات خاطئة يُلغى الرمز، وتحتاج رمزًا جديدًا من الجوال.
            </p>
            {err && (
              <div className="err-box">
                <Icon k="alert" small />
                <span>{err}</span>
              </div>
            )}
            <div style={{ marginTop: 20, display: 'flex', gap: 8 }}>
              <button className="btn ghost press" style={{ width: 120 }} onClick={restart}>
                رجوع
              </button>
              <button className="btn white press" disabled={code.length !== 6 || busy} onClick={() => void run(code)}>
                فك الرمز
              </button>
            </div>
          </div>
        )}

        {pane === 3 && (
          <div className="pane on">
            <h2>نجهّز لوحتك</h2>
            <p className="sub">كل الخطوات تتم داخل هذا المتصفح.</p>
            <div className="checks">
              {CHECKS.map((t, i) => (
                <div key={t} className={`chk ${checks[i] === 'wait' ? '' : checks[i]}`}>
                  <span className="c">{checks[i] === 'ok' ? <Icon k="check" small /> : checks[i] === 'fail' ? <Icon k="alert" small /> : null}</span>
                  {t}
                  {i === 1 && <small>Web App</small>}
                  {i === 3 && records !== null && <small className="num">{records.toLocaleString('en-US')} سجل</small>}
                </div>
              ))}
            </div>
            {err && (
              <div className="err-box">
                <Icon k="alert" small />
                <span>{err}</span>
              </div>
            )}
            <div style={{ marginTop: 18, display: 'flex', gap: 8 }}>
              {failed ? (
                <>
                  <button className="btn ghost press" style={{ width: 140 }} onClick={restart}>
                    من البداية
                  </button>
                  <button className="btn white press" onClick={() => void run(code)} disabled={busy}>
                    حاول مرة ثانية
                  </button>
                </>
              ) : (
                <button
                  className="btn white press"
                  disabled={!result}
                  onClick={() => {
                    setErr('')
                    setPane(4)
                  }}
                >
                  التالي
                </button>
              )}
            </div>
          </div>
        )}

        {pane === 4 && (
          <div className="pane on">
            <h2>{pin1 === null ? 'رقم سري لهذا الكمبيوتر' : 'أكّد الرقم السري'}</h2>
            <p className="sub">{pin1 === null ? 'يختلف عن رقم جوالك. يُطلب كل ما تفتح اللوحة، وبعد مدة الخمول.' : 'اكتبه مرة ثانية للتأكيد.'}</p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void finishPin()
              }}
            >
              <div className="code6" style={{ justifyContent: 'flex-start' }} onClick={() => pinRef.current?.focus()}>
                {Array.from({ length: 6 }, (_, i) => (
                  <input key={i} readOnly tabIndex={-1} value={i < pin.length ? '•' : ''} aria-hidden style={i === pin.length ? { borderColor: 'var(--color-accent-line)' } : undefined} />
                ))}
              </div>
              <input
                ref={pinRef}
                className="lock-input"
                inputMode="numeric"
                type="password"
                autoComplete="new-password"
                aria-label="الرقم السري"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <p className="hint-s">من 4 إلى 6 أرقام، ثم Enter.</p>
              {pin1 === null && (
                <>
                  <label className="lbl" style={{ marginTop: 22 }}>
                    قفل تلقائي بعد الخمول
                  </label>
                  <Opts<DashSettings['autoLockMin']>
                    options={[
                      [5, '5 دقائق'],
                      [15, '15 دقيقة'],
                      [30, '30 دقيقة'],
                      [60, 'ساعة'],
                    ]}
                    value={lockMin}
                    onChange={setLockMin}
                  />
                </>
              )}
              {err && (
                <div className="err-box">
                  <Icon k="alert" small />
                  <span>{err}</span>
                </div>
              )}
              <div style={{ marginTop: 24 }}>
                <button className="btn white press" type="submit" disabled={!isValidDashPin(pin) || busy}>
                  {pin1 === null ? 'التالي' : busy ? 'نقفل الخزنة…' : 'افتح اللوحة'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
