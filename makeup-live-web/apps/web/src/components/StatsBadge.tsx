import type { EngineStats } from '@makeup-live/engine';

export function StatsBadge({ stats }: { stats: EngineStats | null }) {
  if (!stats) return null;
  const fpsClass = stats.fps >= 24 ? 'ok' : stats.fps >= 18 ? 'warn' : 'bad';
  return (
    <div className="stats">
      <strong className={`stats__fps stats__fps--${fpsClass}`}>{stats.fps.toFixed(0)} fps</strong>
      <span>wajah {stats.faceMs.toFixed(1)} ms ({stats.faceDelegate})</span>
      {stats.hairDelegate && <span>rambut {stats.hairMs.toFixed(1)} ms ({stats.hairDelegate})</span>}
      <span>{stats.width}×{stats.height}</span>
      {!stats.faceFound && <span className="stats__warn">wajah tidak terdeteksi</span>}
    </div>
  );
}
