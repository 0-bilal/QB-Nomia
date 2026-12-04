import { realStorage } from './bootstrap'

/** إعدادات هذا الكمبيوتر — بدون أي بيانات مالية. */
export interface DashSettings {
  /** دقائق الخمول قبل القفل. */
  autoLockMin: 5 | 15 | 30 | 60
  /** تحديث تلقائي بالدقائق، 0 = يدوي فقط، -1 = عند الفتح فقط. */
  refreshMin: 0 | 5 | 15 | -1
  hideByDefault: boolean
  /** طول الرقم السري (4-6) — حتى تنفتح الشاشة تلقائيًا عند آخر رقم. */
  pinLength?: number
  /** الاسم واللون لشاشة القفل — فقط لو مفعّل «الاسم بشاشة القفل» بجوالك. */
  lockName?: string
  lockColor?: number
  lastPullAt?: string
  lastRecords?: number
  /** إصدار الجوال اللي رفع آخر نسخة. */
  appVersion?: string
}

const KEY = 'qbdash.settings'
const DEFAULTS: DashSettings = { autoLockMin: 15, refreshMin: 15, hideByDefault: false }

export function loadSettings(): DashSettings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(realStorage.getItem(KEY) ?? '{}') as Partial<DashSettings>) }
  } catch {
    return { ...DEFAULTS }
  }
}

export function saveSettings(patch: Partial<DashSettings>): DashSettings {
  const next = { ...loadSettings(), ...patch }
  realStorage.setItem(KEY, JSON.stringify(next))
  return next
}

export function clearSettings(): void {
  realStorage.removeItem(KEY)
}
