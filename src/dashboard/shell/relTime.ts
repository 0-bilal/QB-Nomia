/** «الآن»، «قبل 3 د»، «قبل ساعتين»، «اليوم 9:42 م»… */
export function relTime(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime()
  const m = Math.max(0, Math.round((now - t) / 60000))
  if (m < 1) return 'الآن'
  if (m < 60) return `قبل ${m} د`
  const d = new Date(t)
  const time = d.toLocaleTimeString('ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit' })
  const today = new Date(now).toDateString() === d.toDateString()
  if (today) return `اليوم ${time}`
  const y = new Date(now - 864e5).toDateString() === d.toDateString()
  if (y) return `أمس ${time}`
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`
}
