import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ALL_ITEMS, type MoreItem } from './moreItems'
import { getHomeShortcut, getHomeShortcutPosition, resolveHomeShortcut, type HomeShortcutPosition } from '../lib/homeShortcut'
import { recordMoreVisit } from '../lib/moreUsage'
import { haptic } from '../lib/haptics'

/** الشاشة المختارة ومكان الزر — يُقرأ مرة لكل تركيب للرئيسية (الرجوع من الإعدادات يعيد التركيب). */
export function useHomeShortcut(): { item: MoreItem | null; position: HomeShortcutPosition } {
  const [state] = useState(() => ({ item: resolveHomeShortcut(getHomeShortcut(), ALL_ITEMS), position: getHomeShortcutPosition() }))
  return state
}

/**
 * زر الوصول السريع برأس الرئيسية (design/home-shortcut-button.html + design/shortcut-position-update-row.html):
 * يفتح الشاشة اللي اختارها المستخدم من «الإعدادات». الفتح يُحسب زيارة مثل الفتح من «المزيد».
 */
export function HomeShortcutButton({ item }: { item: MoreItem }) {
  const navigate = useNavigate()
  return (
    <button
      onClick={() => {
        haptic('tick')
        recordMoreVisit(item.to)
        navigate(item.to)
      }}
      aria-label={item.full}
      title={item.full}
      className="qb-glass-circle qb-press flex items-center justify-center rounded-full border"
      style={{ width: 40, height: 40, color: 'var(--color-text)', animation: 'qb-pop 420ms var(--ease-spring) both' }}
    >
      {item.icon}
    </button>
  )
}
