import { useDebugStore } from '../store/debugStore';

/** Kontrol uji di pojok (hanya `?debug=1`). Efek dipilih lewat panel katalog seperti pengguna biasa. */
export function DebugPanel() {
  const { showLandmarks, hairEvery, setShowLandmarks, setHairEvery } = useDebugStore();
  return (
    <div className="debug">
      <label className="toggle">
        <input type="checkbox" checked={showLandmarks} onChange={(e) => setShowLandmarks(e.target.checked)} />
        Titik wajah
      </label>
      <label className="toggle">
        Rambut tiap
        <select value={hairEvery} onChange={(e) => setHairEvery(Number(e.target.value))}>
          <option value={1}>1</option>
          <option value={2}>2</option>
          <option value={3}>3</option>
        </select>
        frame
      </label>
    </div>
  );
}
