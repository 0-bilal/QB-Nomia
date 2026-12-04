import '../index.css'
import './dashboard.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { DataProvider } from '../state/DataContext'
import { IslandHost } from '../components/IslandHost'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DataProvider>
      <App />
      <IslandHost />
    </DataProvider>
  </StrictMode>,
)
