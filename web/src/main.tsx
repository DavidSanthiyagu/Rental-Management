import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { AuthProvider } from './core/authContext';
import { LanguageProvider } from './core/i18n';
import { RentalStoreProvider } from './core/rentalStore';
import { ThemeProvider } from './core/themeContext';
import './index.css';

// Register Workbox service worker for offline app-shell caching.
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <RentalStoreProvider>
            <App />
          </RentalStoreProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  </StrictMode>
);
