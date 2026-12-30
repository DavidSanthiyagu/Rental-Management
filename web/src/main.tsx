import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { LanguageProvider } from './core/i18n';
import { RentalStoreProvider } from './core/rentalStore';
import './index.css';

// Register Workbox service worker for offline app-shell caching.
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <RentalStoreProvider>
        <App />
      </RentalStoreProvider>
    </LanguageProvider>
  </StrictMode>
);
