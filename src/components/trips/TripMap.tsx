import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type { TripPlace, TripPlaceIcon } from '../../types'
import { TRIP_ICON_PATHS } from './TripIcons'

const MAP_W = 340
const MAP_H = 200
const Z_MIN = 1
const Z_MAX = 5
/** حجم النقاط والأسماء ثابت على الشاشة مهما كبّرت. */
const NODE_PX = 0.97
const PAN_PAD = 20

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

export interface TripMapHandle {
  zoomBy: (factor: number) => void
  /** كل الأماكن داخل الإطار الظاهر. */
  fit: () => void
  /** ينتقل لمكان (ويكبّر عليه لو الخريطة مصغّرة). */
  focus: (id: string, zoom?: number) => void
}

interface TripMapProps {
  places: TripPlace[]
  from?: string | null
  to?: string | null
  car?: CarMotion | null
  /** نص على منتصف المسار (المسافة والتكلفة). */
  label?: string | null
  /** select/pick: الضغط على مكان يستدعي onPlace. pick يُظهر «من» و«إلى» فوق النقطتين. none: للعرض. pin: الضغط أو السحب يحدد موضع دبوس. */
  tap?: 'select' | 'pick' | 'none' | 'pin'
  onPlace?: (id: string) => void
  /** مسارات خافتة متقطعة (أماكن سبق لك مشوار لها). */
  ghosts?: [string, string][]
  pin?: { x: number; y: number; icon: TripPlaceIcon; name: string } | null
  onPin?: (p: { x: number; y: number }) => void
  /** مكان أُضيف للتو — ينزل بحركة. */
  freshId?: string | null
  /** تملأ الحاوية (ملء الشاشة) بدل نسبة الرسم الثابتة. */
  fill?: boolean
  /** page: داخل صفحة تتمرر — إصبع واحد عمودي يمرّر الصفحة، والتكبير بإصبعين أو ضغطتين. full: كل الإيماءات للخريطة. */
  gesture?: 'page' | 'full'
  /** مساحة مغطّاة فوق وتحت الخريطة (رأس وشريط سفلي) — «عرض الكل» والانتقال لمكان يحسبونها. */
  insets?: { top: number; bottom: number }
  /** تكبير مبدئي على نقطة. */
  initial?: { z: number; x: number; y: number }
  onZoomChange?: (z: number) => void
  /** مشوار بمحطات: الأماكن بالترتيب، تُرسم أجزاء وتُرقّم (بدل from/to). */
  path?: string[] | null
  /** الجزء الجاي (متقطع) من آخر محطة لهالمكان. */
  next?: string | null
  className?: string
  style?: CSSProperties
}

interface View {
  z: number
  cx: number
  cy: number
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * خريطة مرسومة بأسلوب التطبيق (بدون إنترنت ولا GPS): شوارع ومربعات خافتة، وأماكنك
 * نقاط، والمسار بين مكانين يترسم بحركة وسيارة صغيرة تمشي عليه. تتكبّر حتى 5× (إصبعين،
 * ضغطتين، عجلة، أو أزرار عبر ref) وتتحرك بالسحب، والأسماء المتزاحمة تختفي وترجع مع
 * التكبير. مواضع الأماكن للتوضيح فقط — المسافة دائمًا من قراءات العداد.
 */
export const TripMap = forwardRef<TripMapHandle, TripMapProps>(function TripMap(
  { places, from, to, car = null, label, tap = 'select', onPlace, ghosts = [], pin, onPin, freshId, fill = false, gesture = 'page', insets, initial, onZoomChange, path = null, next = null, className = '', style },
  ref,
) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<View>(() => (initial ? { z: initial.z, cx: initial.x, cy: initial.y } : { z: 1, cx: MAP_W / 2, cy: MAP_H / 2 }))
  const viewRef = useRef(view)
  const sizeRef = useRef(size)
  const animRef = useRef(0)
  const ins = useMemo(() => insets ?? { top: 0, bottom: 0 }, [insets])

  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    sizeRef.current = size
  }, [size])

  const clamp = useCallback(
    (v: View): View => {
      const { w, h } = sizeRef.current
      const z = Math.min(Z_MAX, Math.max(Z_MIN, v.z))
      if (!w || !h) return { ...v, z }
      const vw = MAP_W / z
      const vh = vw * (h / w)
      const ppu = w / vw
      const minX = -PAN_PAD + vw / 2
      const maxX = MAP_W + PAN_PAD - vw / 2
      const minY = -PAN_PAD - ins.top / ppu + vh / 2
      const maxY = MAP_H + PAN_PAD + ins.bottom / ppu - vh / 2
      return { z, cx: minX > maxX ? MAP_W / 2 : Math.min(maxX, Math.max(minX, v.cx)), cy: minY > maxY ? MAP_H / 2 : Math.min(maxY, Math.max(minY, v.cy)) }
    },
    [ins],
  )

  const commit = useCallback(
    (v: View) => {
      const next = clamp(v)
      viewRef.current = next
      setView(next)
    },
    [clamp],
  )

  useEffect(() => {
    onZoomChange?.(view.z)
  }, [view.z, onZoomChange])

  // أول قياس: نطبّق الحدود على العرض المبدئي.
  useEffect(() => {
    if (size.w) commit(viewRef.current)
  }, [size.w, size.h, commit])

  const toWorld = useCallback((clientX: number, clientY: number) => {
    const el = boxRef.current!
    const r = el.getBoundingClientRect()
    const v = viewRef.current
    const vw = MAP_W / v.z
    const ppu = r.width / vw
    const vh = vw * (r.height / r.width)
    return { x: v.cx - vw / 2 + (clientX - r.left) / ppu, y: v.cy - vh / 2 + (clientY - r.top) / ppu, ppu }
  }, [])

  const zoomAt = useCallback(
    (factor: number, clientX: number, clientY: number) => {
      const before = toWorld(clientX, clientY)
      const v = viewRef.current
      const z = Math.min(Z_MAX, Math.max(Z_MIN, v.z * factor))
      // نفس النقطة تبقى تحت الإصبع.
      const k = v.z / z
      commit({ z, cx: before.x + (v.cx - before.x) * k, cy: before.y + (v.cy - before.y) * k })
    },
    [toWorld, commit],
  )

  const animateTo = useCallback(
    (target: View) => {
      cancelAnimationFrame(animRef.current)
      const start = viewRef.current
      const end = clamp(target)
      if (reducedMotion()) return commit(end)
      const t0 = performance.now()
      const ease = (t: number) => 1 - Math.pow(2, -10 * t)
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / 520)
        const e = ease(t)
        commit({ z: start.z + (end.z - start.z) * e, cx: start.cx + (end.cx - start.cx) * e, cy: start.cy + (end.cy - start.cy) * e })
        if (t < 1) animRef.current = requestAnimationFrame(step)
      }
      animRef.current = requestAnimationFrame(step)
    },
    [clamp, commit],
  )
  useEffect(() => () => cancelAnimationFrame(animRef.current), [])

  useImperativeHandle(
    ref,
    () => ({
      zoomBy(f) {
        const v = viewRef.current
        animateTo({ ...v, z: Math.min(Z_MAX, Math.max(Z_MIN, v.z * f)) })
      },
      fit() {
        const { w, h } = sizeRef.current
        if (!w || !places.length) return
        const xs = places.map((p) => p.x)
        const ys = places.map((p) => p.y)
        const visH = Math.max(80, h - ins.top - ins.bottom)
        const bw = Math.max(...xs) - Math.min(...xs) + 60
        const bh = Math.max(...ys) - Math.min(...ys) + 70
        const z = Math.max(Z_MIN, Math.min(Z_MAX, Math.min(MAP_W / bw, (MAP_W * visH) / w / bh)))
        const ppu = w / (MAP_W / z)
        animateTo({ z, cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2 + 6 + (ins.bottom - ins.top) / 2 / ppu })
      },
      focus(id, zoom = 2.4) {
        const p = places.find((q) => q.id === id)
        const { w } = sizeRef.current
        if (!p || !w) return
        const z = Math.max(viewRef.current.z, zoom)
        const ppu = w / (MAP_W / z)
        animateTo({ z, cx: p.x, cy: p.y + 10 / z + (ins.bottom - ins.top) / 2 / ppu })
      },
    }),
    [animateTo, places, ins],
  )

  // ---------- الإيماءات ----------
  const ptrs = useRef(new Map<number, { x: number; y: number }>())
  const gestureState = useRef({ moved: false, last: { x: 0, y: 0 }, pinch: null as null | { d: number; z: number }, lastTap: 0, dragPin: false })

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      zoomAt(Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    cancelAnimationFrame(animRef.current)
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gestureState.current
    g.moved = false
    g.last = { x: e.clientX, y: e.clientY }
    g.dragPin = false
    if (tap === 'pin' && pin && ptrs.current.size === 1) {
      const w = toWorld(e.clientX, e.clientY)
      g.dragPin = Math.hypot((w.x - pin.x) * w.ppu, (w.y - pin.y) * w.ppu) < 28
    }
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()]
      g.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: viewRef.current.z }
      g.dragPin = false
    }
    // نلتقط المؤشر لما يكون السحب للخريطة كلها (ملء الشاشة أو إصبعين أو سحب دبوس).
    if (gesture === 'full' || ptrs.current.size === 2 || g.dragPin || e.pointerType === 'mouse') {
      for (const id of ptrs.current.keys()) {
        try {
          e.currentTarget.setPointerCapture(id)
        } catch {
          // مؤشر انتهى قبل الالتقاط.
        }
      }
    }
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!ptrs.current.has(e.pointerId)) return
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gestureState.current
    if (ptrs.current.size === 2 && g.pinch) {
      const [a, b] = [...ptrs.current.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      zoomAt((g.pinch.z * d) / g.pinch.d / viewRef.current.z, (a.x + b.x) / 2, (a.y + b.y) / 2)
      g.moved = true
      return
    }
    const dx = e.clientX - g.last.x
    const dy = e.clientY - g.last.y
    if (!g.moved && Math.hypot(dx, dy) < 5) return
    g.moved = true
    if (g.dragPin && onPin) {
      const w = toWorld(e.clientX, e.clientY)
      onPin({ x: Math.min(MAP_W - 12, Math.max(12, w.x)), y: Math.min(MAP_H - 20, Math.max(14, w.y)) })
      g.last = { x: e.clientX, y: e.clientY }
      return
    }
    const ppu = toWorld(0, 0).ppu
    const v = viewRef.current
    commit({ ...v, cx: v.cx - dx / ppu, cy: v.cy - dy / ppu })
    g.last = { x: e.clientX, y: e.clientY }
  }

  function onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    const had = ptrs.current.delete(e.pointerId)
    const g = gestureState.current
    if (ptrs.current.size < 2) g.pinch = null
    if (!had || g.moved || ptrs.current.size || e.type === 'pointercancel') {
      if (!ptrs.current.size) g.moved = false
      return
    }
    const now = performance.now()
    const w = toWorld(e.clientX, e.clientY)
    if (now - g.lastTap < 300) {
      g.lastTap = 0
      const v = viewRef.current
      animateTo({ z: Math.min(Z_MAX, v.z * 1.8), cx: w.x, cy: w.y })
      return
    }
    g.lastTap = now
    if (tap === 'pin') {
      onPin?.({ x: Math.min(MAP_W - 12, Math.max(12, w.x)), y: Math.min(MAP_H - 20, Math.max(14, w.y)) })
      return
    }
    if ((tap === 'select' || tap === 'pick') && onPlace) {
      let best: TripPlace | null = null
      let bd = 26
      for (const p of places) {
        const d = Math.hypot((w.x - p.x) * w.ppu, (w.y - p.y) * w.ppu - 6)
        if (d < bd) {
          bd = d
          best = p
        }
      }
      if (best) onPlace(best.id)
    }
  }

  // ---------- الرسم ----------
  const { w, h } = size
  const vw = MAP_W / view.z
  const vh = w ? vw * (h / w) : MAP_H
  const ppu = w ? w / vw : 1
  const vx = view.cx - vw / 2
  const vy = view.cy - vh / 2
  const s = NODE_PX / ppu

  const byId = (id?: string | null) => places.find((p) => p.id === id)
  const A = byId(from)
  const B = byId(to)
  const r = !path && A && B && A.id !== B.id ? routeGeo(A, B) : null
  const routeKey = path ? `p-${path.join('-')}` : `${from}-${to}`
  // أجزاء المشوار بمحطات.
  const pathLegs: { d: string; i: number }[] = []
  if (path) {
    for (let i = 1; i < path.length; i++) {
      const pa = byId(path[i - 1])
      const pb = byId(path[i])
      if (pa && pb && pa.id !== pb.id) pathLegs.push({ d: routeGeo(pa, pb).d, i })
    }
  }
  const lastStop = path?.length ? byId(path[path.length - 1]) : null
  const nextPlace = byId(next)
  const nextD = lastStop && nextPlace && lastStop.id !== nextPlace.id ? routeGeo(lastStop, nextPlace).d : null

  // أسماء ذكية: المختار أولًا ثم المنزل والعمل، والاسم اللي يتزاحم مع اسم أهم منه أو مع نقطة يختفي.
  const visibleLabels = useMemo(() => {
    const shown = new Set<string>()
    if (!w) return shown
    const prio = (p: TripPlace) => (p.id === from || p.id === to || path?.includes(p.id) || p.id === next ? 0 : p.id === 'home' || p.isWork ? 1 : 2)
    const screen = (p: { x: number; y: number }) => ({ x: (p.x - vx) * ppu, y: (p.y - vy) * ppu })
    const taken: { l: number; r: number; t: number; b: number }[] = []
    const nodes = places.map((p) => ({ id: p.id, ...screen(p) }))
    for (const p of [...places].sort((a, b) => prio(a) - prio(b))) {
      const c = screen(p)
      const half = (p.name.length * 6 + 6) / 2
      const box = { l: c.x - half, r: c.x + half, t: c.y + 18, b: c.y + 34 }
      const overlap = (o: { l: number; r: number; t: number; b: number }) => !(box.r < o.l || box.l > o.r || box.b < o.t || box.t > o.b)
      const hit = taken.some(overlap) || (prio(p) === 2 && nodes.some((n) => n.id !== p.id && overlap({ l: n.x - 15, r: n.x + 15, t: n.y - 15, b: n.y + 15 })))
      if (prio(p) < 2 || !hit) {
        shown.add(p.id)
        taken.push(box)
      }
    }
    return shown
  }, [places, from, to, path, next, w, vx, vy, ppu])

  const carBody = (
    <g transform={`scale(${s})`}>
      <circle r="11" fill="var(--color-vehicle)" opacity=".22" />
      <circle r="5.5" fill="var(--color-vehicle)" stroke="#0a0a0c" strokeWidth="2" />
    </g>
  )
  let carEl = null
  if (r && A && B && car) {
    if (car === 'park' || reducedMotion()) {
      const at = car === 'back' ? A : B
      carEl = <g transform={`translate(${at.x + 15 * s} ${at.y - 13 * s})`}>{carBody}</g>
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

  const labelW = label ? label.length * 5.6 + 18 : 0

  return (
    <div
      ref={boxRef}
      data-own-gesture
      className={`relative overflow-hidden ${fill ? 'h-full w-full' : 'rounded-[18px] border border-[var(--color-border)]'} ${className}`}
      style={{
        background: 'radial-gradient(90% 80% at 75% 15%, rgba(69,200,255,.06), transparent 60%), #0c0c0f',
        aspectRatio: fill ? undefined : `${MAP_W} / ${MAP_H}`,
        touchAction: gesture === 'full' ? 'none' : 'pan-y',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        ...style,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {w > 0 && (
        <svg viewBox={`${vx} ${vy} ${vw} ${vh}`} className="absolute inset-0 block h-full w-full" style={{ cursor: tap === 'pin' ? 'crosshair' : 'grab' }} role="img" aria-label="خريطة أماكنك">
          <rect className="qb-trip-park" x="150" y="96" width="70" height="40" rx="10" />
          <rect className="qb-trip-blk" x="14" y="12" width="56" height="34" rx="6" />
          <rect className="qb-trip-blk" x="168" y="10" width="40" height="26" rx="6" />
          <rect className="qb-trip-blk" x="236" y="96" width="46" height="30" rx="6" />
          <rect className="qb-trip-blk" x="296" y="104" width="34" height="34" rx="6" />
          <rect className="qb-trip-blk" x="14" y="66" width="48" height="36" rx="6" />
          <rect className="qb-trip-blk" x="120" y="160" width="44" height="30" rx="6" />
          <rect className="qb-trip-blk" x="300" y="14" width="30" height="22" rx="6" />
          <rect className="qb-trip-blk" x="186" y="164" width="40" height="28" rx="6" />
          {/* شوارع فرعية تظهر مع التكبير */}
          <g style={{ opacity: Math.min(1, Math.max(0, (view.z - 1.4) / 1.2)) }}>
            <path className="qb-trip-road" strokeWidth="2.4" d="M40 0 L44 200" />
            <path className="qb-trip-road" strokeWidth="2.4" d="M160 0 C 165 60, 150 130, 168 200" />
            <path className="qb-trip-road" strokeWidth="2.4" d="M290 0 C 300 80, 280 150, 300 200" />
            <path className="qb-trip-road" strokeWidth="2.4" d="M0 84 C 100 90, 250 70, 340 76" />
            <path className="qb-trip-road" strokeWidth="2.4" d="M0 172 C 90 176, 200 160, 340 178" />
            <path className="qb-trip-road" strokeWidth="2" d="M120 40 L 200 58 L 196 100" />
            <path className="qb-trip-road" strokeWidth="2" d="M60 120 L 74 70 L 130 72" />
            <path className="qb-trip-road" strokeWidth="2" d="M250 140 L 320 132" />
          </g>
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
            return <path key={`g-${a}-${b}`} className="qb-trip-rt-ghost" vectorEffect="non-scaling-stroke" d={routeGeo(ga, gb).d} />
          })}

          {pathLegs.map((l) => (
            <g key={`${routeKey}-${l.i}`}>
              <path className="qb-trip-rt-base" vectorEffect="non-scaling-stroke" d={l.d} />
              <path className="qb-trip-rt-draw" vectorEffect="non-scaling-stroke" pathLength={1} d={l.d} style={{ animationDelay: `${0.1 + (l.i - 1) * 0.35}s` }} />
            </g>
          ))}
          {nextD && <path key={`n-${next}`} className="qb-trip-rt-next" vectorEffect="non-scaling-stroke" d={nextD} />}

          {r && (
            <g key={routeKey}>
              <path className="qb-trip-rt-base" vectorEffect="non-scaling-stroke" d={r.d} />
              <path className="qb-trip-rt-draw" vectorEffect="non-scaling-stroke" pathLength={1} d={r.d} />
              <path className="qb-trip-rt-run" vectorEffect="non-scaling-stroke" pathLength={1} d={r.d} />
            </g>
          )}

          {places.map((p) => {
            const stopNo = path ? path.indexOf(p.id) + 1 : 0
            const sel = path ? stopNo > 0 : p.id === from || p.id === to
            const picked = !!next && p.id === next
            const dim = (path && !sel && !picked) || tap === 'none' || tap === 'pin'
            const tag = tap === 'pick' ? (p.id === from ? 'من' : p.id === to ? 'إلى' : '') : ''
            return (
              <g key={p.id} transform={`translate(${p.x} ${p.y}) scale(${s})`}>
                <g className={`qb-trip-place ${picked ? 'new' : sel && tap !== 'pin' ? 'sel' : ''} ${dim && !sel ? 'dim' : ''} ${p.id === freshId ? 'qb-trip-drop' : ''}`}>
                  <circle className="ring" r="15" />
                  <circle className="bg" r="15" />
                  <svg className="ic" x={-8} y={-8} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {TRIP_ICON_PATHS[p.icon]}
                  </svg>
                  {p.isWork && <circle cx={10.5} cy={-10.5} r={3.8} fill="var(--color-commitment)" stroke="#0c0c0f" strokeWidth={1.5} />}
                  {stopNo > 0 && (
                    <g transform="translate(-11 -11)">
                      <circle r={6.5} fill="#fff" />
                      <text y={3} style={{ font: '700 8.5px var(--font-num)', fill: '#0a0a0c', stroke: 'none' }}>
                        {stopNo}
                      </text>
                    </g>
                  )}
                  {tag && (
                    <text className="tag" y={-21}>
                      {tag}
                    </text>
                  )}
                  <text y={28} style={{ opacity: visibleLabels.has(p.id) ? 1 : 0, transition: 'opacity .25s' }}>
                    {p.name}
                  </text>
                </g>
              </g>
            )
          })}

          {r && label && (
            <g key={`l-${routeKey}`} transform={`translate(${r.lx} ${r.ly}) scale(${s})`}>
              <g className="qb-trip-label">
                <rect x={-labelW / 2} y={-11} width={labelW} height={21} rx={10.5} fill="rgba(28,28,33,.92)" stroke="var(--color-border-strong)" />
                <text y={4} textAnchor="middle" className="num" style={{ font: '600 10px var(--font-num)', fill: 'var(--color-text)' }}>
                  {label}
                </text>
              </g>
            </g>
          )}

          {pin && (
            <g transform={`translate(${pin.x} ${pin.y}) scale(${s})`}>
              <g className="qb-trip-place new qb-trip-drop">
                <circle className="bg" r="15" />
                <svg className="ic" x={-8} y={-8} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {TRIP_ICON_PATHS[pin.icon]}
                </svg>
                <text y={28}>{pin.name || 'مكان جديد'}</text>
              </g>
            </g>
          )}

          {carEl && <g key={`car-${routeKey}-${car}`}>{carEl}</g>}
        </svg>
      )}
    </div>
  )
})
