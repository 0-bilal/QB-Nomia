import type { ActiveJourney } from '../../types'
import { useTripData, VEHICLE } from './useTripData'

/** كبسولة «مشوار جاري» في رأس صيانة السيارة: من وين، وزر «وصلت» مباشرة. */
export function TripCapsule({ journey, onArrive }: { journey: ActiveJourney; onArrive: () => void }) {
  const { placeName } = useTripData()
  const last = journey.stops[journey.stops.length - 1]
  const meta = journey.mode === 'quick' ? `${placeName(journey.viaPlaceId ?? '')} ↔` : `من ${placeName(last.placeId)}`
  return (
    <div
      className="relative flex h-10 max-w-full items-center gap-2 whitespace-nowrap rounded-full border pe-1 ps-3.5 text-[12.5px] font-semibold"
      style={{
        background: 'rgba(28,28,33,.9)',
        borderColor: 'var(--color-border-strong)',
        backdropFilter: 'blur(20px) saturate(1.6)',
        WebkitBackdropFilter: 'blur(20px) saturate(1.6)',
        boxShadow: '0 12px 30px -12px rgba(0,0,0,.8)',
        animation: 'qb-pop 420ms var(--ease-spring) both',
      }}
    >
      <span
        className="absolute -z-10 rounded-full"
        style={{
          inset: '-12px -16px',
          background: 'rgba(5,5,6,.35)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          maskImage: 'radial-gradient(closest-side, #000 60%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(closest-side, #000 60%, transparent 100%)',
        }}
      />
      <span className="qb-trip-pulse h-2 w-2 flex-none rounded-full" style={{ background: VEHICLE }} />
      <span className="flex-none">مشوار جاري</span>
      <span className="h-3.5 w-px flex-none bg-[var(--color-border-strong)]" />
      <span className="min-w-0 truncate font-medium text-[var(--color-text-2)]">{meta}</span>
      <button type="button" onClick={onArrive} className="qb-press inline-flex h-[30px] flex-none items-center rounded-full px-3 text-[12px] font-bold text-[#0a0a0c]" style={{ background: VEHICLE }}>
        {journey.mode === 'quick' ? 'رجعت' : 'وصلت'}
      </button>
    </div>
  )
}
