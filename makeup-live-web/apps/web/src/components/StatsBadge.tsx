import type { EngineStats } from '@makeup-live/engine';
import { useT } from '../i18n';

export function StatsBadge({ stats }: { stats: EngineStats | null }) {
  const t = useT();
  if (!stats) return null;
  const fpsClass = stats.fps >= 24 ? 'ok' : stats.fps >= 18 ? 'warn' : 'bad';
  return (
    <div className="stats">
      <strong className={`stats__fps stats__fps--${fpsClass}`}>{stats.fps.toFixed(0)} fps</strong>
      <span>{t('stats.face')} {stats.faceMs.toFixed(1)} ms ({stats.faceDelegate})</span>
      {stats.hairDelegate && <span>{t('stats.hair')} {stats.hairMs.toFixed(1)} ms ({stats.hairDelegate})</span>}
      <span>{stats.width}×{stats.height}</span>
      {!stats.faceFound && <span className="stats__warn">{t('stats.noFace')}</span>}
    </div>
  );
}
