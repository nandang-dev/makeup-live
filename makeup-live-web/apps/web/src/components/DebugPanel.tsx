import { useT } from '../i18n';
import { useDebugStore } from '../store/debugStore';

/** Kontrol uji di pojok (hanya `?debug=1`). Efek dipilih lewat panel katalog seperti pengguna biasa. */
export function DebugPanel() {
  const { showLandmarks, hairEvery, setShowLandmarks, setHairEvery } = useDebugStore();
  const t = useT();
  return (
    <div className="debug">
      <label className="toggle">
        <input type="checkbox" checked={showLandmarks} onChange={(e) => setShowLandmarks(e.target.checked)} />
        {t('debug.landmarks')}
      </label>
      <label className="toggle">
        {t('debug.hairEvery')}
        <select value={hairEvery} onChange={(e) => setHairEvery(Number(e.target.value))}>
          <option value={1}>1</option>
          <option value={2}>2</option>
          <option value={3}>3</option>
        </select>
        {t('debug.frame')}
      </label>
    </div>
  );
}
