import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AppServices } from './core/AppServices';

const wsUrl = import.meta.env.VITE_WEBSOCKET_STREAM_URL || 'wss://stream.binance.com:9443/stream';

// Boot the core data engines outside of React
AppServices.initialize({ wsUrl });

// Clean up connections if the user closes or reloads the browser tab
window.addEventListener('beforeunload', () => {
  AppServices.teardown();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
