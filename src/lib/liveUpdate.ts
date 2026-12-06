/**
 * التحديث المباشر لتطبيق الأندرويد (بدون تنزيل APK جديد) عبر @capgo/capacitor-updater
 * بوضع يدوي ذاتي الاستضافة: كل نشر على GitHub Pages يرفع حزمة الواجهة (بناء Capacitor)
 * مضغوطة، ويذكرها version.json مع «بصمة الجزء الأصلي» (nativeHash). التطبيق يثبّت الحزمة
 * فقط لو بصمتها تطابق بصمة الـAPK المثبّت — وإلا يعني التحديث فيه تغيير أصلي (إضافة،
 * أيقونة، صلاحية...) ويحتاج APK جديد. بيانات localStorage تبقى لأن أصل الصفحة ما يتغيّر.
 * لا يرسل أي إحصاءات لأي خادم (statsUrl فارغ في capacitor.config.ts).
 */
import { CapacitorUpdater } from '@capgo/capacitor-updater'
import { Capacitor } from '@capacitor/core'

const NATIVE_HASH_KEY = 'qbnomia.liveUpdate.nativeHash'

export interface LiveBundle {
  url: string
  checksum: string
}

const isNative = () => Capacitor.isNativePlatform()

/** بصمة الجزء الأصلي للـAPK المثبّت — تُسجَّل لما تشتغل الحزمة المدمجة بالـAPK نفسه. */
export function installedNativeHash(): string | null {
  try {
    return localStorage.getItem(NATIVE_HASH_KEY)
  } catch {
    return null
  }
}

/**
 * يُستدعى أول ما يبدأ التطبيق: يبلّغ الإضافة إن الحزمة الحالية اشتغلت (وإلا ترجع تلقائيًا
 * للحزمة السابقة بعد 10 ثوانٍ)، ويسجّل بصمة الـAPK لو كانت الحزمة المشغّلة هي المدمجة.
 */
export async function initLiveUpdate(): Promise<void> {
  if (!isNative()) return
  try {
    await CapacitorUpdater.notifyAppReady()
    const { bundle } = await CapacitorUpdater.current()
    if (bundle.id === 'builtin') localStorage.setItem(NATIVE_HASH_KEY, __NATIVE_HASH__)
  } catch {
    // الإضافة غير متاحة (APK قديم) — يبقى التحديث بتنزيل APK.
  }
}

/** هل التحديث المنشور ينفع يتثبّت مباشرة على هذا الـAPK؟ */
export function canLiveUpdate(remoteNativeHash: string | undefined, bundle: LiveBundle | undefined): boolean {
  if (!isNative() || !bundle || !remoteNativeHash) return false
  const installed = installedNativeHash()
  return installed !== null && installed === remoteNativeHash
}

function bundleVersion(version: string, buildId: string): string {
  return `${version}-${buildId}`
}

/** ينزّل الحزمة (أو يعيد استخدامها لو نزلت قبل) ويرجّع معرّفها. */
export async function downloadLiveBundle(version: string, buildId: string, bundle: LiveBundle): Promise<string> {
  const target = bundleVersion(version, buildId)
  const { bundles } = await CapacitorUpdater.list()
  const existing = bundles.find((b) => b.version === target && b.status !== 'error')
  if (existing) return existing.id
  const info = await CapacitorUpdater.download({ url: bundle.url, version: target, checksum: bundle.checksum })
  return info.id
}

/** يطبّق الحزمة الآن (يعيد تحميل التطبيق عليها). */
export async function applyLiveBundle(id: string): Promise<void> {
  await CapacitorUpdater.set({ id })
}

/** يجهّز الحزمة لتشتغل بالفتحة الجاية — للتحديث الصامت بالخلفية. */
export async function queueLiveBundle(id: string): Promise<void> {
  await CapacitorUpdater.next({ id })
}
