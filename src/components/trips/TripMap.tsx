import { useRef, type MouseEvent as ReactMouseEvent } from 'react'
import type { TripPlace, TripPlaceIcon } from '../../types'
import { TRIP_ICON_PATHS } from './TripIcons'

const MAP_W = 340
const MAP_H = 200

/** مسار منحني بين مكانين — الانحناء باتجاه وسط الخريطة حتى ما يطلع برّا الرسم. */
function routeGeo(a: { x: number; y: number }, b: { x: number; y: number }) {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const dx = b.x - a.x
  const dy = b.y - a.y
  const c1 = [mx - dy * 0.22, my + dx * 0.22]
  const c2 = [mx + dy * 0.22, my - dx * 0.22]
  const near = (c: number[]) => Math.hypot(c[0] - MAP_W / 2, c[1] - MAP_H / 2)
  const [cx, cy] = near(c1) <= near(c2) ? c1 : c2
  return {
    d: `M${a.x} ${a.y} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`,
    lx: 0.25 * a.x + 0.5 * cx + 0.25 * b.x,
    ly: 0.25 * a.y + 0.5 * cy + 0.25 * b.y,
  }
}

/** go: من البداية للنهاية. back: العكس. loop: رايح راجع. park: واقفة عند النهاية. */
export type CarMotion = 'go' | 'back' | 'loop' | 'park'

interface TripMapProps {
  places: TripPlace[]
  from?: string | null
  to?: string | null
  car?: CarMotion | null
  /** نص على منتصف المسار (المسافة والتكلفة). */
  label?: string | null
  /** select/pick: الضغط على مكان يستدعي onPlace. pick يُظهر «من» و«إلى» فوق النقطتين. none: للعرض. pin: الضغط على الخريطة ينزّل دبوس مكان جديد. */
  tap?: 'select' | 'pick' | 'none' | 'pin'
  onPlace?: (id: string) => void
  /** مسارات خافتة متقطعة (أماكن سبق لك مشوار لها). */
  ghosts?: [string, string][]
  pin?: { x: number; y: number; icon: TripPlaceIcon; name: string } | null
  onPin?: (p: { x: number; y: number }) => void
  /** مكان أُضيف للتو — ينزل بحركة. */
  freshId?: string | null
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * خريطة مرسومة بأسلوب التطبيق (بدون إنترنت ولا GPS): شوارع ومربعات خافتة، وأماكنك
 * نقاط، والمسار بين مكانين يترسم بحركة وسيارة صغيرة تمشي عليه. مواضع الأماكن للتوضيح
 * فقط — المسافة دائمًا من قراءات العداد.
 */
export function TripMap({ places, from, to, car = null, label, tap = 'select', onPlace, ghosts = [], pin, onPin, freshId }: TripMapProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const byId = (id?: string | null) => places.find((p) => p.id === id)
  const A = byId(from)
  const B = byId(to)
  const r = A && B && A.id !== B.id ? routeGeo(A, B) : null

  function onSvgClick(e: ReactMouseEvent<SVGSVGElement>) {
    if (tap !== 'pin' || !onPin || !svgRef.current) return
    const rc = svgRef.current.getBoundingClientRect()
    const x = Math.round(((e.clientX - rc.left) / rc.width) * MAP_W)
    const y = Math.round(((e.clientY - rc.top) / rc.height) * MAP_H)
    onPin({ x: Math.min(MAP_W - 20, Math.max(20, x)), y: Math.min(MAP_H - 35, Math.max(22, y)) })
  }

  const carBody = (
    <>
      <circle r="11" fill="var(--color-vehicle)" opacity=".22" />
      <circle r="5.5" fill="var(--color-vehicle)" stroke="#0a0a0c" strokeWidth="2" />
    </>
  )
  let carEl = null
  if (r && B && car) {
    if (car === 'park' || reducedMotion()) {
      const at = car === 'back' ? A! : B
      carEl = <g transform={`translate(${at.x + 15} ${at.y - 13})`}>{carBody}</g>
    } else {
      const kp = car === 'go' ? ['0;1', '0;1', '3.2s'] : car === 'back' ? ['1;0', '0;1', '3.2s'] : ['0;1;1;0;0', '0;.42;.5;.92;1', '7s']
      carEl = (
        <g>
          {carBody}
          <animateMotion dur={kp[2]} begin=".6s" repeatCount="indefinite" calcMode="linear" keyPoints={kp[0]} keyTimes={kp[1]} path={r.d} />
        </g>
      )
    }
  }

  const routeKey = `${from}-${to}`

  return (
    <div
      className="relative overflow-hidden rounded-[18px] border border-[var(--color-border)]"
      style={{ background: 'radial-gradient(90% 80% at 75% 15%, rgba(69,200,255,.06), transparent 60%), #0c0c0f' }}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        className="block h-auto w-full"
        onClick={onSvgClick}
        style={tap === 'pin' ? { cursor: 'crosshair' } : undefined}
        role="img"
        aria-label="خريطة أماكنك"
      >
        <rect className="qb-trip-park" x="150" y="96" width="70" height="40" rx="10" />
        <rect className="qb-trip-blk" x="14" y="12" width="56" height="34" rx="6" />
        <rect className="qb-trip-blk" x="168" y="10" width="40" height="26" rx="6" />
        <rect className="qb-trip-blk" x="236" y="96" width="46" height="30" rx="6" />
        <rect className="qb-trip-blk" x="296" y="104" width="34" height="34" rx="6" />
        <rect className="qb-trip-blk" x="14" y="66" width="48" height="36" rx="6" />
        <rect className="qb-trip-blk" x="120" y="160" width="44" height="30" rx="6" />
        <rect className="qb-trip-blk" x="300" y="14" width="30" height="22" rx="6" />
        <rect className="qb-trip-blk" x="186" y="164" width="40" height="28" rx="6" />
        <path className="qb-trip-road" strokeWidth="13" d="M-10 124 C 80 112, 170 150, 360 92" />
        <path className="qb-trip-road-c" d="M-10 124 C 80 112, 170 150, 360 92" />
        <path className="qb-trip-road" strokeWidth="9" d="M98 -10 C 104 70, 78 150, 108 215" />
        <path className="qb-trip-road" strokeWidth="9" d="M228 -10 C 236 70, 262 140, 248 215" />
        <path className="qb-trip-road" strokeWidth="7" d="M-10 44 C 120 62, 220 30, 360 50" />
        <path className="qb-trip-road" strokeWidth="6" d="M150 215 C 180 172, 300 186, 360 154" />

        {ghosts.map(([a, b]) => {
          const ga = byId(a)
          const gb = byId(b)
          if (!ga || !gb || ga.id === gb.id) return null
          return <path key={`g-${a}-${b}`} className="qb-trip-rt-ghost" d={routeGeo(ga, gb).d} />
        })}

        {r && (
          <g key={routeKey}>
            <path className="qb-trip-rt-base" d={r.d} />
            <path className="qb-trip-rt-draw" pathLength={1} d={r.d} />
            <path className="qb-trip-rt-run" pathLength={1} d={r.d} />
            {label && (
              <foreignObject x={r.lx - 75} y={r.ly - 11} width="150" height="24">
                <div className="flex justify-center">
                  <span
                    className="qb-trip-label num inline-flex h-[21px] items-center whitespace-nowrap rounded-full border px-2 text-[10px] font-semibold"
                    style={{ background: 'rgba(28,28,33,.92)', borderColor: 'var(--color-border-strong)' }}
                  >
                    {label}
                  </span>
                </div>
              </foreignObject>
            )}
          </g>
        )}

        {places.map((p) => {
          const sel = p.id === from || p.id === to
          const tag = tap === 'pick' ? (p.id === from ? 'من' : p.id === to ? 'إلى' : '') : ''
          const clickable = (tap === 'select' || tap === 'pick') && onPlace
          return (
            <g
              key={p.id}
              className={`qb-trip-place ${sel && tap !== 'pin' ? 'sel' : ''} ${tap === 'none' || tap === 'pin' ? 'dim' : ''} ${p.id === freshId ? 'qb-trip-drop' : ''}`}
              onClick={clickable ? () => onPlace(p.id) : undefined}
              style={clickable ? { cursor: 'pointer' } : undefined}
            >
              <circle className="ring" cx={p.x} cy={p.y} r="15" />
              <circle className="bg" cx={p.x} cy={p.y} r="15" />
              <svg className="ic" x={p.x - 8} y={p.y - 8} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {TRIP_ICON_PATHS[p.icon]}
              </svg>
              {tag && (
                <text className="tag" x={p.x} y={p.y - 21}>
                  {tag}
                </text>
              )}
              <text x={p.x} y={p.y + 28}>
                {p.name}
              </text>
              {/* مساحة لمس أكبر من الدائرة */}
              {clickable && <circle cx={p.x} cy={p.y + 6} r="24" fill="transparent" />}
            </g>
          )
        })}

        {pin && (
          <g key={`${pin.x}-${pin.y}`} className="qb-trip-place new qb-trip-drop">
            <circle className="bg" cx={pin.x} cy={pin.y} r="15" />
            <svg className="ic" x={pin.x - 8} y={pin.y - 8} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {TRIP_ICON_PATHS[pin.icon]}
            </svg>
            <text x={pin.x} y={pin.y + 28}>
              {pin.name || 'مكان جديد'}
            </text>
          </g>
        )}

        {carEl && <g key={`car-${routeKey}-${car}`}>{carEl}</g>}
      </svg>
    </div>
  )
}
