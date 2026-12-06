import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './state/AuthContext'
import { DataProvider } from './state/DataContext'
import { IslandHost } from './components/IslandHost'
import { NativeBackHandler } from './components/NativeBackHandler'
import { initNativeNotifications } from './lib/nativeNotifications'
import { applyHideInRecents } from './lib/privacyScreen'
import { initLiveUpdate } from './lib/liveUpdate'
import { backgroundLiveUpdate } from './lib/appUpdate'

initNativeNotifications()
applyHideInRecents()
// يبلّغ أن الحزمة اشتغلت (وإلا ترجع للسابقة)، ثم يجهّز أي تحديث مباشر جديد بالخلفية للفتحة الجاية.
initLiveUpdate().then(() => setTimeout(() => void backgroundLiveUpdate(), 8000))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <NativeBackHandler />
      <AuthProvider>
        <DataProvider>
          <App />
          <IslandHost />
        </DataProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
