import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ScreenScroll } from '../components/ScreenScroll'
import { ScreenHeader } from '../components/ScreenHeader'
import { QrCode } from '../components/QrCode'
import { getSheetsSecretToken, getSheetsWebAppUrl, getSyncScheme, isSheetsSyncConfigured, setSyncScheme } from '../config/sheetsSync'
import { probeSheets } from '../lib/sheetsSync'
import { encodePairing, generatePairingCode, PAIRING_TTL_SECONDS } from '../lib/pairing'
import { notify } from '../lib/notify'
import { rise } from '../lib/motion'

export const DASHBOARD_URL = 'https://0-bilal.github.io/QB-Nomia/dashboard/'

type State = { kind: 'loading' } | { kind: 'ready'; code: string; text: string; exp: number } | { kind: 'error'; message: string }

function Svg({ size = 18, children }: { size?: number; children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

function Row({ icon, tone, title, children }: { icon: ReactNode; tone?: string; title: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-t border-[var(--color-border)] py-3 first:border-t-0">
      <div
        className="flex flex-shrink-0 items-center justify-center rounded-[11px]"
        style={{ width: 32, height: 32, background: tone ? `color-mix(in srgb, ${tone} 14%, transparent)` : 'rgba(255,255,255,0.06)', color: tone ?? 'var(--color-text-2)' }}
      >
        {icon}
      </div>
      <div className="min-w-0 text-[12px] leading-relaxed text-[var(--color-text-2)]">
        <div className="text-[13px] font-semibold text-[var(--color-text)]">{title}</div>
        {children}
      </div>
    </div>
  )
}

/** «4:52» */
function mmss(s: number): string {
  const v = Math.max(0, s)
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`
}

export function LinkComputerScreen() {
  const navigate = useNavigate()
  const configured = isSheetsSyncConfigured()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))

  const generate = useCallback(async () => {
    setState({ kind: 'loading' })
    try {
      const url = getSheetsWebAppUrl()
      const token = getSheetsSecretToken()
      let scheme = getSyncScheme()
      if (!scheme) {
        scheme = (await probeSheets(url, token)).scheme
        setSyncScheme(scheme)
      }
      const code = generatePairingCode()
      const exp = Math.floor(Date.now() / 1000) + PAIRING_TTL_SECONDS
      const text = await encodePairing({ url, token, scheme, exp }, code)
      setState({ kind: 'ready', code, text, exp })
    } catch (err) {
      setState({ kind: 'error', message: err instanceof Error ? err.message : 'تعذّر تجهيز رمز الربط' })
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- توليد الرمز أول ما تنفتح الشاشة
    if (configured) void generate()
  }, [configured, generate])

  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000)
    return () => clearInterval(id)
  }, [])

  const left = state.kind === 'ready' ? state.exp - now : 0
  const expired = state.kind === 'ready' && left <= 0

  async function copy() {
    if (state.kind !== 'ready') return
    try {
      await navigator.clipboard.writeText(state.text)
      notify('success', 'نسخنا رمز الربط. الصقه في اللوحة على الكمبيوتر')
    } catch {
      notify('error', 'تعذّر النسخ')
    }
  }

  return (
    <ScreenScroll header={<ScreenHeader title="ربط الكمبيوتر" onBack={() => navigate(-1)} className="pt-8 pb-6" />}>
      <div className="qb-rise px-1 text-[12.5px] leading-relaxed text-[var(--color-text-3)]">
        افتح اللوحة على الكمبيوتر، وامسح الرمز بالكاميرا. الكمبيوتر يقرأ بياناتك فقط وما يعدّل شيئًا.
      </div>

      {!configured ? (
        <div className="qb-card-elevated qb-rise mt-4 p-5" style={rise(1)}>
          <div className="text-[15px] font-semibold">اربط النسخة الاحتياطية أولًا</div>
          <div className="mt-1.5 text-[12px] leading-relaxed text-[var(--color-text-3)]">
            اللوحة على الكمبيوتر تقرأ من جدولك في Google Sheets، فلازم تكون المزامنة مربوطة قبل الربط.
          </div>
          <button onClick={() => navigate('/sync-settings/setup')} className="qb-btn-primary mt-4 w-full py-3 text-[13.5px]">
            ربط المزامنة
          </button>
        </div>
      ) : (
        <>
          <div className="qb-card-elevated qb-rise mt-4 p-5" style={rise(1)}>
            <div className="relative mx-auto flex items-center justify-center overflow-hidden rounded-[22px] bg-[#f4f4f6] p-2.5" style={{ width: 236, height: 236 }}>
              {state.kind === 'ready' && !expired ? (
                <QrCode value={state.text} size={216} />
              ) : (
                <div className="px-6 text-center text-[12px] font-medium text-[#55555f]">
                  {state.kind === 'loading' ? 'نجهّز الرمز...' : state.kind === 'error' ? state.message : 'انتهى الرمز. اضغط «رمز جديد»'}
                </div>
              )}
            </div>

            <div className="mt-[18px] text-center text-[11.5px] text-[var(--color-text-3)]">اكتب هذي الأرقام على الكمبيوتر بعد المسح</div>
            <div className="num mt-2 flex justify-center gap-1.5" dir="ltr" style={{ opacity: expired ? 0.35 : 1 }}>
              {(state.kind === 'ready' ? state.code : '······').split('').map((ch, i) => (
                <span key={i} className="flex items-center justify-center rounded-[14px] bg-[var(--color-surface-high)] text-[24px] font-bold" style={{ width: 40, height: 50, marginInlineStart: i === 3 ? 10 : 0 }}>
                  {ch}
                </span>
              ))}
            </div>
            {state.kind === 'ready' && (
              <div className="mt-3.5 flex items-center justify-center gap-2 text-[11.5px] text-[var(--color-text-2)]">
                <svg viewBox="0 0 20 20" width={18} height={18} style={{ transform: 'rotate(-90deg)' }}>
                  <circle cx="10" cy="10" r="8" stroke="rgba(255,255,255,.1)" strokeWidth="2.4" fill="none" />
                  <circle
                    cx="10"
                    cy="10"
                    r="8"
                    stroke={expired ? 'var(--color-expense)' : 'var(--color-subscription)'}
                    strokeWidth="2.4"
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray="50.3"
                    strokeDashoffset={50.3 * (1 - Math.max(0, left) / PAIRING_TTL_SECONDS)}
                    style={{ transition: 'stroke-dashoffset 1s linear' }}
                  />
                </svg>
                {expired ? (
                  <span>انتهت صلاحية الرمز</span>
                ) : (
                  <span>
                    ينتهي بعد <b className="num">{mmss(left)}</b>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="mt-3.5 flex gap-2">
            <button
              onClick={copy}
              disabled={state.kind !== 'ready' || expired}
              className="qb-press flex flex-1 items-center justify-center gap-2 rounded-[17px] border border-[var(--color-border)] bg-[var(--color-surface)] py-3.5 text-[13.5px] font-semibold text-[var(--color-text-2)] disabled:opacity-40"
            >
              <Svg>
                <rect x="8" y="8" width="12" height="12" rx="3" />
                <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
              </Svg>
              انسخ رمز الربط
            </button>
            <button
              onClick={() => void generate()}
              disabled={state.kind === 'loading'}
              className="qb-press flex flex-1 items-center justify-center gap-2 rounded-[17px] border border-[var(--color-border)] bg-[var(--color-surface)] py-3.5 text-[13.5px] font-semibold text-[var(--color-text-2)] disabled:opacity-40"
            >
              <Svg>
                <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
                <path d="M21 3v5h-5" />
              </Svg>
              رمز جديد
            </button>
          </div>
        </>
      )}

      <div className="qb-card qb-rise mt-3.5 px-3.5 py-1" style={rise(2)}>
        <Row
          title="افتح اللوحة على الكمبيوتر"
          icon={
            <Svg size={16}>
              <rect x="3" y="4" width="18" height="12" rx="2" />
              <path d="M8 20h8M12 16v4" />
            </Svg>
          }
        >
          <span dir="ltr" className="num inline-block select-all">
            {DASHBOARD_URL.replace('https://', '')}
          </span>
        </Row>
        <Row
          title="يُفك التشفير داخل متصفح الكمبيوتر"
          tone="var(--color-income)"
          icon={
            <Svg size={16}>
              <path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z" />
              <path d="M9 12l2 2 4-4" />
            </Svg>
          }
        >
          البيانات تنتقل من جدولك مشفّرة، وما تمر على أي خادم لنا
        </Row>
        <Row
          title="يعرض آخر نسخة مرفوعة"
          icon={
            <Svg size={16}>
              <path d="M12 8v4l3 2" />
              <circle cx="12" cy="12" r="9" />
            </Svg>
          }
        >
          كل تعديل بجوالك يُرفع تلقائيًا، واللوحة تسحبه عند فتحها أو بزر «تحديث»
        </Row>
      </div>

      <div
        className="qb-rise mt-3.5 flex gap-2.5 rounded-[18px] px-3.5 py-3 text-[11.5px] leading-relaxed"
        style={{ ...rise(3), background: 'color-mix(in srgb, var(--color-subscription) 12%, transparent)', border: '1px solid color-mix(in srgb, var(--color-subscription) 30%, transparent)', color: '#f3dca9' }}
      >
        <span className="mt-0.5 flex-shrink-0">
          <Svg size={16}>
            <path d="M12 9v4M12 17h.01" />
            <path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
          </Svg>
        </span>
        <span>لا تعرض الرمز لأحد. من يملك الرمز والأرقام يقدر يقرأ نسختك. لو فقدت الكمبيوتر، افصله من إعدادات اللوحة، أو غيّر رمز المزامنة من «تحديث الحماية».</span>
      </div>
    </ScreenScroll>
  )
}
