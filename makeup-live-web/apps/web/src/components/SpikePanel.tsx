import type { Finish } from '@makeup-live/engine';
import { FaceShapePanel } from './FaceShapePanel';
import {
  BLUSH_SWATCHES,
  HAIR_SWATCHES,
  LIP_SWATCHES,
  SHADOW_SWATCHES,
  useSpikeStore,
  type LayerKey,
} from '../store/spikeStore';

const FINISH_LABEL: Record<Finish, string> = { matte: 'Matte', satin: 'Satin', glossy: 'Glossy', shimmer: 'Shimmer' };

function Swatches({ colors, value, onPick }: { colors: readonly string[]; value: string; onPick: (hex: string) => void }) {
  return (
    <div className="swatches">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={c}
          className={`swatch${c === value ? ' swatch--active' : ''}`}
          style={{ background: c }}
          onClick={() => onPick(c)}
        />
      ))}
    </div>
  );
}

function HairLoadChip() {
  const hairLoad = useSpikeStore((s) => s.hairLoad);
  const on = useSpikeStore((s) => s.hair.on);
  if (!on) return null;
  if (hairLoad.state === 'loading') {
    return (
      <span className="chip" role="status">
        <span className="spinner" aria-hidden="true" />
        {hairLoad.progress === null ? 'Menyiapkan model rambut…' : `Memuat model rambut ${Math.round(hairLoad.progress * 100)}%`}
      </span>
    );
  }
  if (hairLoad.state === 'error') return <span className="chip chip--error">Model rambut gagal dimuat. Matikan lalu nyalakan lagi.</span>;
  return null;
}

function LayerControls({
  layer,
  label,
  colors,
  finishes,
}: {
  layer: LayerKey;
  label: string;
  colors: readonly string[];
  /** Pilihan finish; kosong = tidak ditampilkan. */
  finishes?: readonly Finish[];
}) {
  const state = useSpikeStore((s) => s[layer]);
  const setLayer = useSpikeStore((s) => s.setLayer);
  return (
    <section className="panel__row">
      <label className="toggle">
        <input type="checkbox" checked={state.on} onChange={(e) => setLayer(layer, { on: e.target.checked })} />
        {label}
      </label>
      <Swatches colors={colors} value={state.hex} onPick={(hex) => setLayer(layer, { hex, on: true })} />
      <input
        className="opacity"
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={state.opacity}
        aria-label={`Intensitas ${label}`}
        onChange={(e) => setLayer(layer, { opacity: Number(e.target.value) })}
      />
      {finishes && (
        <select
          aria-label={`Finish ${label}`}
          value={state.finish}
          onChange={(e) => setLayer(layer, { finish: e.target.value as Finish, on: true })}
        >
          {finishes.map((f) => (
            <option key={f} value={f}>
              {FINISH_LABEL[f]}
            </option>
          ))}
        </select>
      )}
      {layer === 'hair' && <HairLoadChip />}
    </section>
  );
}

export function SpikePanel() {
  const { showLandmarks, hairEvery, setShowLandmarks, setHairEvery } = useSpikeStore();
  return (
    <div className="panel">
      <LayerControls layer="lipstick" label="Lipstik" colors={LIP_SWATCHES} finishes={['matte', 'satin', 'glossy', 'shimmer']} />
      <LayerControls layer="blush" label="Blush" colors={BLUSH_SWATCHES} />
      <LayerControls layer="eyeshadow" label="Eyeshadow" colors={SHADOW_SWATCHES} finishes={['matte', 'shimmer']} />
      <LayerControls layer="hair" label="Rambut" colors={HAIR_SWATCHES} />
      <FaceShapePanel />
      <section className="panel__row panel__row--debug">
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
      </section>
    </div>
  );
}
