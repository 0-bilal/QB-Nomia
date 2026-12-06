/**
 * إشعارات أندرويد المحلية (Capacitor LocalNotifications) — داخل تطبيق الأندرويد
 * لا يوفّر الـWebView واجهة Notification الخاصة بالمتصفح، فنستخدم الإشعارات
 * الأصلية: الإذن، الإرسال الفوري، الجدولة المسبقة، وفتح الشاشة عند الضغط.
 */
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { notificationId, type PlannedReminder } from './reminders'

export const notificationIdFor = notificationId

export const isNativeApp = () => Capacitor.isNativePlatform()

const CHANNEL_ID = 'qb-alerts'
const ROUTE_EVENT = 'qb-notification-route'
let pendingRoute: string | null = null
let initialized = false

export type NativePermission = 'granted' | 'denied' | 'default'

function mapPermission(display: string): NativePermission {
  if (display === 'granted') return 'granted'
  if (display === 'denied') return 'denied'
  return 'default'
}

export async function nativePermission(): Promise<NativePermission> {
  try {
    return mapPermission((await LocalNotifications.checkPermissions()).display)
  } catch {
    return 'denied'
  }
}

export async function requestNativePermission(): Promise<NativePermission> {
  try {
    return mapPermission((await LocalNotifications.requestPermissions()).display)
  } catch {
    return 'denied'
  }
}

/** يُستدعى مرة عند بدء التطبيق: قناة الإشعارات ومستمع الضغط على الإشعار. */
export function initNativeNotifications(): void {
  if (!isNativeApp() || initialized) return
  initialized = true
  LocalNotifications.createChannel({ id: CHANNEL_ID, name: 'تنبيهات QB-Nomia', description: 'المواعيد والتنبيهات المهمة', importance: 4 }).catch(() => {})
  LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
    const to = (action.notification.extra as { to?: unknown } | undefined)?.to
    if (typeof to !== 'string' || !to.startsWith('/')) return
    pendingRoute = to
    window.dispatchEvent(new Event(ROUTE_EVENT))
  }).catch(() => {})
}

/** يرجّع الشاشة اللي طلبها آخر ضغط على إشعار (مرة وحدة) — AppShell يفتحها بعد فتح القفل. */
export function takePendingNotificationRoute(): string | null {
  const r = pendingRoute
  pendingRoute = null
  return r
}

export function onNotificationRoute(cb: () => void): () => void {
  window.addEventListener(ROUTE_EVENT, cb)
  return () => window.removeEventListener(ROUTE_EVENT, cb)
}

export async function showNativeNotification(id: number, title: string, body: string, to?: string): Promise<void> {
  try {
    await LocalNotifications.schedule({ notifications: [{ id, title, body, channelId: CHANNEL_ID, isExactNotification: false, extra: { to, kind: 'alert' } }] })
  } catch {
    // فشل الإشعار غير حرج — التنبيه يبقى ظاهرًا داخل التطبيق.
  }
}

/** يستبدل كل التذكيرات المجدولة سابقًا بالخطة الحالية. */
export async function syncNativeReminders(plan: PlannedReminder[]): Promise<void> {
  if (!isNativeApp()) return
  try {
    const pending = await LocalNotifications.getPending()
    const old = pending.notifications.filter((n) => (n.extra as { kind?: string } | undefined)?.kind === 'reminder')
    if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) })
    if (!plan.length || (await nativePermission()) !== 'granted') return
    await LocalNotifications.schedule({
      notifications: plan.map((r) => ({
        id: r.id,
        title: r.title,
        body: r.body,
        channelId: CHANNEL_ID,
        schedule: { at: r.at, allowWhileIdle: true },
        isExactNotification: false,
        extra: { to: r.to, kind: 'reminder' },
      })),
    })
  } catch {
    // الجدولة تُعاد مع أي تغيير بالبيانات أو فتح للتطبيق.
  }
}
