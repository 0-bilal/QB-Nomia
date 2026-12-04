import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ALL_ITEMS } from './moreItems'
import { getHomeShortcut, resolveHomeShortcut } from '../lib/homeShortcut'
import { recordMoreVisit } from '../lib/moreUsage'
import { haptic } from '../lib/haptics'

/**
 * زر الوصول السريع بالزاوية اليمنى من رأس الرئيسية (design/home-shortcut-button.html، الخيار «ب»):
 * يفتح الشاشة اللي اختارها المستخدم من «الإعدادات»، ومخفي لين يختار. الفتح يُحسب زيارة مثل الفتح من «المزيد».
 */
export function HomeShortcutButton() {
  const navigate = useNavigate()
  const [item] = useState(() => resolveHomeShortcut(getHomeShortcut(), ALL_ITEMS))
  if (!item) return null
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
