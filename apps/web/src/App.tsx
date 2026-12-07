import type { EngineStats } from '@makeup-live/engine';
import { useCallback, useState } from 'react';
import { CameraView } from './components/CameraView';
import { SpikePanel } from './components/SpikePanel';
import { StatsBadge } from './components/StatsBadge';

/** Halaman spike Fase 0: uji realisme lipstik + rambut dan fps di HP. Bukan UI final. */
export function App() {
  const [started, setStarted] = useState(false);
  const [stats, setStats] = useState<EngineStats | null>(null);
  const onStats = useCallback((s: EngineStats) => setStats(s), []);

  if (!started) {
    return (
      <main className="intro">
        <h1>Makeup Live</h1>
        <p className="intro__tag">Spike Fase 0: uji kamera, lipstik &amp; cat rambut</p>
        <p className="intro__privacy">
          Video kamera diproses langsung di perangkat ini dan <strong>tidak dikirim ke server mana pun</strong>.
        </p>
        <button type="button" className="intro__start" onClick={() => setStarted(true)}>
          Mulai kamera
        </button>
      </main>
    );
  }

  return (
    <main className="app">
      <CameraView onStats={onStats} />
      <StatsBadge stats={stats} />
      <SpikePanel />
    </main>
  );
}
