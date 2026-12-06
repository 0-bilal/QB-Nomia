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

initNativeNotifications()
applyHideInRecents()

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
