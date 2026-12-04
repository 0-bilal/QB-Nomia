/** زر الوصول السريع بالرئيسية — مسار شاشة من «المزيد» يختارها المستخدم. تفضيل جهاز محلي (localStorage) مثل تفضيلات القفل. */

const KEY = 'qbnomia.home.shortcut'

/** المسار المحفوظ، أو null لو الزر غير مفعّل. */
export function getHomeShortcut(): string | null {
  try {
    return localStorage.getItem(KEY) || null
  } catch {
    return null
  }
}

/** يحفظ المسار، وnull يوقف الزر. */
export function setHomeShortcut(route: string | null): void {
  try {
    if (route) localStorage.setItem(KEY, route)
    else localStorage.removeItem(KEY)
  } catch {
    // تفضيل عرض فقط — تجاهل فشل التخزين.
  }
}

/** يرجّع الشاشة المحفوظة من القائمة، أو null لو ما فيه اختيار أو الشاشة ما عادت موجودة (فيختفي الزر بدل ما يفتح شاشة غلط). */
export function resolveHomeShortcut<T extends { to: string }>(route: string | null, items: T[]): T | null {
  if (!route) return null
  return items.find((i) => i.to === route) ?? null
}
