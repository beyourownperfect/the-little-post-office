import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/index.css';

// Subpath-safe paper texture URL (precached by PWA for instant offline availability)
document.documentElement.style.setProperty(
  '--paper-texture-parchment',
  `url("${import.meta.env.BASE_URL}textures/parchment.webp")`,
);

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found.');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
