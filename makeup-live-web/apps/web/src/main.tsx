import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

// Alat internal pembuat aset gaya rambut; dimuat terpisah supaya tidak membebani bundle try-on.
const HairTool = lazy(() => import('./tools/HairTool').then((m) => ({ default: m.HairTool })));
const tool = new URLSearchParams(window.location.search).get('tool');
if (tool) {
  const meta = document.createElement('meta');
  meta.name = 'robots';
  meta.content = 'noindex';
  document.head.append(meta);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {tool === 'hair' ? (
      <Suspense fallback={<p>Memuat alat…</p>}>
        <HairTool />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
