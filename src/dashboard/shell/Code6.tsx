import { useRef } from 'react'

/** ستة مربعات للأرقام: تنتقل تلقائيًا، وتقبل اللصق، والمسح يرجع للخلف. */
export function Code6({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const digits = value.padEnd(6, ' ').slice(0, 6).split('')
  const set = (i: number, d: string) => {
    const arr = digits.map((c) => (c === ' ' ? '' : c))
    arr[i] = d
    onChange(arr.join('').slice(0, 6))
  }
  return (
    <div className="code6" dir="ltr">
      {digits.map((c, i) => (
        <span key={i} style={{ display: 'contents' }}>
          {i === 3 && <span className="gap" />}
          <input
            ref={(el) => {
              refs.current[i] = el
            }}
            className="num"
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label={`الرقم ${i + 1}`}
            maxLength={1}
            disabled={disabled}
            autoFocus={i === 0}
            value={c === ' ' ? '' : c}
            onChange={(e) => {
              const d = e.target.value.replace(/\D/g, '').slice(-1)
              if (!d) return
              set(i, d)
              refs.current[i + 1]?.focus()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Backspace') {
                e.preventDefault()
                if (c !== ' ') set(i, '')
                else if (i > 0) {
                  const arr = digits.map((x) => (x === ' ' ? '' : x))
                  arr[i - 1] = ''
                  onChange(arr.join(''))
                  refs.current[i - 1]?.focus()
                }
              } else if (e.key === 'ArrowLeft') refs.current[i + 1]?.focus()
              else if (e.key === 'ArrowRight') refs.current[i - 1]?.focus()
            }}
            onPaste={(e) => {
              const p = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
              if (!p) return
              e.preventDefault()
              onChange(p)
              refs.current[Math.min(5, p.length)]?.focus()
            }}
          />
        </span>
      ))}
    </div>
  )
}
