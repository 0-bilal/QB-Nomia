/**
 * كبسولة عنوان عائمة (النمط "ج") — تظهر في منتصف أعلى الشاشة بعد تمرير العنوان الكبير،
 * وتعرض اسم الصفحة (أو القسم الحالي)، مع هالة ضبابية خفيفة حولها حتى تبقى مقروءة فوق المحتوى المتمرر.
 * meta: جزء ثانٍ بعد فاصل (مثل شهر المجموعة اللي تمرّ عليها) — يتبدّل بنبضة خفيفة كل ما تغيّر.
 */
export function FloatingTitle({ title, visible, dot, meta, align = 'center' }: { title: string; visible: boolean; dot?: string; meta?: string; align?: 'center' | 'right' }) {
  const x = align === 'right' ? '0' : '-50%'
  return (
    <div
      aria-hidden={!visible}
      className="pointer-events-none absolute top-1/2 z-10"
      style={{
        ...(align === 'right' ? { right: 20 } : { left: '50%' }),
        opacity: visible ? 1 : 0,
        transform: visible ? `translate(${x}, -50%)` : `translate(${x}, calc(-50% - 10px)) scale(0.92)`,
        transition: 'opacity 220ms ease, transform 320ms cubic-bezier(0.22,1,0.36,1)',
      }}
    >
      <span
        className="absolute rounded-full"
        style={{
          inset: '-14px -24px',
          background: 'rgba(5,5,6,0.35)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          maskImage: 'radial-gradient(closest-side, #000 55%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(closest-side, #000 55%, transparent 100%)',
        }}
      />
      <span
        className={`relative flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-[13.5px] font-bold ${meta ? 'max-w-[min(64vw,250px)]' : 'max-w-[44vw]'}`}
        style={{
          background: 'rgba(28,28,33,0.82)',
          borderColor: 'var(--color-border-strong)',
          backdropFilter: 'blur(20px) saturate(1.6)',
          WebkitBackdropFilter: 'blur(20px) saturate(1.6)',
          boxShadow: '0 12px 30px -12px rgba(0,0,0,0.8)',
        }}
      >
        {dot && <span className="flex-shrink-0 rounded-full" style={{ width: 7, height: 7, background: dot }} />}
        <span className="truncate">{title}</span>
        {meta && (
          <>
            <span className="flex-shrink-0 rounded-full bg-[var(--color-text-3)]" style={{ width: 3, height: 3 }} />
            <span key={meta} className="num flex-shrink-0 font-semibold text-[var(--color-text-2)]" style={{ animation: 'qb-pop 260ms var(--ease-spring) both' }}>
              {meta}
            </span>
          </>
        )}
      </span>
    </div>
  )
}
