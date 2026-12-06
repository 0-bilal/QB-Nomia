/**
 * إخفاء محتوى التطبيق من شاشة التطبيقات الأخيرة (تطبيق الأندرويد فقط) —
 * يفعّل FLAG_SECURE عبر @capacitor-community/privacy-screen، وهذا يمنع
 * تصوير الشاشة أيضًا، فهو اختياري ومطفأ افتراضيًا.
 */
import { PrivacyScreen } from '@capacitor-community/privacy-screen'
import { isNativeApp } from './nativeNotifications'

const KEY = 'qbnomia.privacy.hideInRecents'

export function getHideInRecents(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export async function setHideInRecents(on: boolean): Promise<void> {
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    // تفضيل محلي فقط.
  }
  await applyHideInRecents()
}

export async function applyHideInRecents(): Promise<void> {
  if (!isNativeApp()) return
  try {
    if (getHideInRecents()) await PrivacyScreen.enable()
    else await PrivacyScreen.disable()
  } catch {
    // الإضافة غير متاحة — يبقى السلوك الافتراضي.
  }
}
