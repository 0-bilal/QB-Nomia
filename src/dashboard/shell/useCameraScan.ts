import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'

export type CamState = 'idle' | 'starting' | 'on' | 'denied' | 'none'

/** يشغّل الكاميرا ويقرأ QR من الصورة داخل المتصفح — ما تُحفظ ولا تُرسل. */
export function useCameraScan(active: boolean, onText: (text: string) => boolean) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<CamState>('idle')
  const cb = useRef(onText)
  useEffect(() => {
    cb.current = onText
  })

  useEffect(() => {
    if (!active) return
    let stream: MediaStream | null = null
    let raf = 0
    let last = 0
    let stopped = false
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })

    const loop = (t: number) => {
      if (stopped) return
      raf = requestAnimationFrame(loop)
      const v = videoRef.current
      if (!v || !ctx || v.readyState < 2 || t - last < 180) return
      last = t
      const w = Math.min(640, v.videoWidth)
      const h = Math.round((v.videoHeight / v.videoWidth) * w)
      if (!w || !h) return
      canvas.width = w
      canvas.height = h
      ctx.drawImage(v, 0, 0, w, h)
      const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'attemptBoth' })
      if (code?.data && cb.current(code.data)) stop()
    }
    const stop = () => {
      stopped = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((tr) => tr.stop())
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      queueMicrotask(() => setState('none'))
      return
    }
    queueMicrotask(() => !stopped && setState('starting'))
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } }, audio: false })
      .then((s) => {
        if (stopped) {
          s.getTracks().forEach((tr) => tr.stop())
          return
        }
        stream = s
        const v = videoRef.current
        if (v) {
          v.srcObject = s
          void v.play().catch(() => undefined)
        }
        setState('on')
        raf = requestAnimationFrame(loop)
      })
      .catch((err: unknown) => {
        if (stopped) return
        const name = err instanceof DOMException ? err.name : ''
        setState(name === 'NotFoundError' || name === 'OverconstrainedError' ? 'none' : 'denied')
      })
    return stop
  }, [active])

  return { videoRef, state }
}
