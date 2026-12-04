import { useMemo } from 'react'
import qrcode from 'qrcode-generator'

/**
 * رمز QR كـ SVG (مسار واحد) — داكن على فاتح دائمًا حتى تقرأه أي كاميرا.
 * `logo` يترك مربعًا في المنتصف (مستوى تصحيح Q يتحمّله).
 */
export function QrCode({ value, size = 220, logo = true }: { value: string; size?: number; logo?: boolean }) {
  const { d, n } = useMemo(() => {
    const qr = qrcode(0, 'Q')
    qr.addData(value, 'Byte')
    qr.make()
    const count = qr.getModuleCount()
    let path = ''
    for (let r = 0; r < count; r++) for (let c = 0; c < count; c++) if (qr.isDark(r, c)) path += `M${c} ${r}h1v1h-1z`
    return { d: path, n: count }
  }, [value])
  const box = Math.round(n * 0.2)
  const at = (n - box) / 2
  return (
    <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} width={size} height={size} shapeRendering="crispEdges" role="img" aria-label="رمز QR للربط">
      <rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#f4f4f6" />
      <path d={d} fill="#0a0a0c" />
      {logo && (
        <g shapeRendering="geometricPrecision">
          <rect x={at - 0.6} y={at - 0.6} width={box + 1.2} height={box + 1.2} rx={box * 0.3} fill="#f4f4f6" />
          <rect x={at} y={at} width={box} height={box} rx={box * 0.26} fill="#0a0a0c" />
          <text x={n / 2} y={n / 2} dy="0.35em" textAnchor="middle" fill="#f4f4f6" fontSize={box * 0.42} fontWeight={800} style={{ fontFamily: "var(--font-num)" }}>
            QB
          </text>
        </g>
      )}
    </svg>
  )
}
