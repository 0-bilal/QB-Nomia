/** زر الوصول السريع بالرئيسية — مسار شاشة من «المزيد» يختارها المستخدم. تفضيل جهاز محلي (localStorage) مثل تفضيلات القفل. */

const KEY = 'qbnomia.home.shortcut'
const POSITION_KEY = 'qbnomia.home.shortcutPosition'

/** مكان الزر: يمين لحاله (الافتراضي)، أو يسار ملاصق للمجموعة، أو يسار بمسافة عنها. */
export type HomeShortcutPosition = 'right' | 'group' | 'apart'

export const HOME_SHORTCUT_POSITIONS: [HomeShortcutPosition, string][] = [
  ['right', 'يمين'],
  ['group', 'مع المجموعة'],
  ['apart', 'يسار منفصل'],
]

export function getHomeShortcutPosition(): HomeShortcutPosition {
  try {
    const v = localStorage.getItem(POSITION_KEY)
    return v === 'group' || v === 'apart' ? v : 'right'
  } catch {
    return 'right'
  }
}

export function setHomeShortcutPosition(position: HomeShortcutPosition): void {
  try {
    localStorage.setItem(POSITION_KEY, position)
  } catch {
    // تفضيل عرض فقط — تجاهل فشل التخزين.
  }
}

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
