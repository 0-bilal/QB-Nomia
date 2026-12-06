import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { App as CapApp } from '@capacitor/app'
import { isNativeApp } from '../lib/nativeNotifications'
import { runTopBackHandler } from '../lib/backStack'

/** شاشات الجذر: الرجوع منها يصغّر التطبيق بدل ما يقفله. */
const ROOT_PATHS = new Set(['/', '/login', '/intro', '/setup'])

/**
 * زر/إيماءة الرجوع بتطبيق الأندرويد: يغلق الورقة المفتوحة، وإلا يرجع للصفحة
 * السابقة، وإلا يرجع للرئيسية، ومن الرئيسية يصغّر التطبيق (بدل الإغلاق النهائي).
 */
export function NativeBackHandler() {
  const navigate = useNavigate()
  const location = useLocation()
  const pathRef = useRef(location.pathname)
  useEffect(() => {
    pathRef.current = location.pathname
  }, [location.pathname])

  useEffect(() => {
    if (!isNativeApp()) return
    const handle = CapApp.addListener('backButton', () => {
      if (runTopBackHandler()) return
      const path = pathRef.current
      if (ROOT_PATHS.has(path)) {
        CapApp.minimizeApp().catch(() => {})
        return
      }
      const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
      if (idx > 0) navigate(-1)
      else navigate('/', { replace: true })
    })
    return () => {
      handle.then((h) => h.remove()).catch(() => {})
    }
  }, [navigate])

  return null
}
