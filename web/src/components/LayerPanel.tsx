import type { AppData, LayerState, Thermal } from "../types";
import { BASEMAPS } from "../map/basemaps";
import { AOI_COLOR } from "../map/overlays";
import { lstHex } from "../map/palette";
import { fmt } from "./charts";

interface Props {
  layers: LayerState;
  set: (patch: Partial<LayerState>) => void;
  basemap: string;
  setBasemap: (id: string) => void;
  data: AppData;
  onSitio: (id: string) => void;
  onClose: () => void;
}

function Toggle({ on, label, hint, swatch, onChange }: { on: boolean; label: string; hint?: string; swatch?: React.ReactNode; onChange: (v: boolean) => void }) {
  return (
    <label className={`toggle ${on ? "is-on" : ""}`}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-switch" aria-hidden />
      {swatch && <span className="toggle-swatch">{swatch}</span>}
      <span className="toggle-text">
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

function Dual({ value, lo, hi, onChange, label }: { value: [number, number]; lo: number; hi: number; onChange: (v: [number, number]) => void; label: string }) {
  return (
    <div className="dual">
      <input type="range" min={lo} max={hi} step={0.5} value={value[0]} onChange={(e) => onChange([Math.min(+e.target.value, value[1] - 0.5), value[1]])} aria-label={`${label} mínimo visible`} />
      <input type="range" min={lo} max={hi} step={0.5} value={value[1]} onChange={(e) => onChange([value[0], Math.max(+e.target.value, value[0] + 0.5)])} aria-label={`${label} máximo visible`} />
    </div>
  );
}

const VARS: { id: Thermal; label: string }[] = [
  { id: "lst", label: "LST" },
  { id: "utfvi", label: "UTFVI" },
  { id: "di", label: "DI" },
  { id: "dic", label: "DI cont." },
  { id: "none", label: "—" },
];

export function LayerPanel({ layers, set, basemap, setBasemap, data, onSitio, onClose }: Props) {
  const m = data.meta;
  const tLo = Math.floor(m.lst_rango[0]);
  const tHi = Math.ceil(m.lst_rango[1]);
  const dLo = Math.floor(m.di_rango[0]);
  const dHi = Math.ceil(m.di_rango[1]);
  const usesDI = layers.thermal === "di" || layers.thermal === "dic";

  return (
    <aside className="panel" aria-label="Panel de capas">
      <header className="panel-head">
        <h3>Capas</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Cerrar panel">
          ×
        </button>
      </header>

      <div className="panel-body">
        <section className="pgroup">
          <h4>Variable térmica</h4>
          <div className="seg" role="radiogroup" aria-label="Variable térmica">
            {VARS.map((o) => (
              <button key={o.id} role="radio" aria-checked={layers.thermal === o.id} className={layers.thermal === o.id ? "is-on" : ""} onClick={() => set({ thermal: o.id })} title={o.id === "none" ? "Ninguna" : undefined}>
                {o.label}
              </button>
            ))}
          </div>

          {layers.thermal === "lst" && (
            <div className="seg is-sub" role="radiogroup" aria-label="Escala de LST">
              <button className={layers.stretch === "codigo" ? "is-on" : ""} onClick={() => set({ stretch: "codigo" })}>
                Escala GEE 10–45 °C
              </button>
              <button className={layers.stretch === "percentiles" ? "is-on" : ""} onClick={() => set({ stretch: "percentiles" })}>
                Percentiles
              </button>
            </div>
          )}

          {layers.thermal !== "none" && (
            <>
              <div className="slider-row">
                <span>Rango visible {usesDI ? "DI" : "LST"}</span>
                <b>{usesDI ? `${fmt(layers.rangeD[0], 1)}–${fmt(layers.rangeD[1], 1)}` : `${fmt(layers.rangeT[0], 1)}–${fmt(layers.rangeT[1], 1)}`} °C</b>
              </div>
              {usesDI ? (
                <Dual value={layers.rangeD} lo={dLo} hi={dHi} onChange={(v) => set({ rangeD: v })} label="DI" />
              ) : (
                <Dual value={layers.rangeT} lo={tLo} hi={tHi} onChange={(v) => set({ rangeT: v })} label="LST" />
              )}
              <div className="quick">
                {usesDI ? (
                  <>
                    <button onClick={() => set({ rangeD: [m.di_def.umbrales[2], dHi] })}>Mayoría con disconfort (≥ 27)</button>
                    <button onClick={() => set({ rangeD: [dLo, dHi] })}>Todo</button>
                  </>
                ) : (
                  <>
                    <button onClick={() => set({ rangeT: [m.utfvi.umbrales_c[3], tHi] })}>ICU fuerte o más</button>
                    <button onClick={() => set({ rangeT: [tLo, m.utfvi.umbrales_c[0]] })}>Sin efecto ICU</button>
                    <button onClick={() => set({ rangeT: [tLo, tHi] })}>Todo</button>
                  </>
                )}
              </div>

              <div className="slider-row">
                <span>Opacidad</span>
                <b>{Math.round(layers.opacity * 100)}%</b>
              </div>
              <input type="range" min={0.1} max={1} step={0.05} value={layers.opacity} onChange={(e) => set({ opacity: +e.target.value })} aria-label="Opacidad de la capa térmica" />
            </>
          )}
        </section>

        <section className="pgroup">
          <h4>Comparador</h4>
          <Toggle on={layers.compare !== null} label="Deslizar entre dos variables" hint="Izquierda: variable activa · derecha: la que elija" onChange={(v) => set({ compare: v ? (layers.thermal === "di" ? "utfvi" : "di") : null, thermal: layers.thermal === "none" ? "lst" : layers.thermal })} />
          {layers.compare !== null && (
            <div className="seg is-sub" role="radiogroup" aria-label="Variable del lado derecho">
              {VARS.filter((o) => o.id !== "none" && o.id !== layers.thermal).map((o) => (
                <button key={o.id} className={layers.compare === o.id ? "is-on" : ""} onClick={() => set({ compare: o.id })}>
                  {o.label}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="pgroup">
          <h4>3D</h4>
          <Toggle on={layers.malla} label="Malla 500 m extruida" hint="Altura y color según la variable activa" onChange={(v) => set({ malla: v })} />
          <Toggle on={layers.edificios} label="Edificios OSM" hint="Visibles desde zoom 13.5" onChange={(v) => set({ edificios: v })} />
          <div className="seg is-sub" role="radiogroup" aria-label="Color de los edificios">
            <button className={layers.edificiosColor === "neutro" ? "is-on" : ""} onClick={() => set({ edificiosColor: "neutro", edificios: true })}>
              Neutro
            </button>
            <button className={layers.edificiosColor === "temperatura" ? "is-on" : ""} onClick={() => set({ edificiosColor: "temperatura", edificios: true })}>
              Por variable térmica
            </button>
          </div>
        </section>

        <section className="pgroup">
          <h4>Área de estudio</h4>
          <Toggle on={layers.urbano} label="Núcleo urbano" hint="Área analizada" swatch={<i className="sw sw-urb" />} onChange={(v) => set({ urbano: v })} />
          <Toggle on={layers.periurbano} label="Periurbano" hint="Excluido del análisis" swatch={<i className="sw" style={{ background: AOI_COLOR.periurbano }} />} onChange={(v) => set({ periurbano: v })} />
          <Toggle on={layers.rural} label="Rural" hint="Excluido del análisis" swatch={<i className="sw" style={{ background: AOI_COLOR.rural }} />} onChange={(v) => set({ rural: v })} />
          <Toggle on={layers.unidades} label="Localidades urbanas" hint="Censo 2020 · clic para ficha" swatch={<i className="sw sw-line" />} onChange={(v) => set({ unidades: v })} />
          <Toggle on={layers.densidad} label="Densidad de población" hint="hab/km² por localidad" swatch={<i className="sw sw-dens" />} onChange={(v) => set({ densidad: v })} />
          <Toggle on={layers.alcaldias} label="Alcaldías CDMX" swatch={<i className="sw sw-dash" />} onChange={(v) => set({ alcaldias: v })} />
        </section>

        <section className="pgroup">
          <h4>Contexto</h4>
          <Toggle on={layers.humedad} label="Humedad relativa ERA5-Land" hint="Entrada del DI · celdas 0.1°" swatch={<i className="sw sw-hr" />} onChange={(v) => set({ humedad: v })} />
          <Toggle on={layers.sitios} label="Zonas de análisis" swatch={<i className="sw sw-zona" />} onChange={(v) => set({ sitios: v })} />
          <Toggle on={layers.sc} label="Suelo de Conservación" swatch={<i className="sw sw-sc" />} onChange={(v) => set({ sc: v })} />
          <Toggle on={layers.verde} label="Parques y vegetación (OSM)" swatch={<i className="sw sw-verde" />} onChange={(v) => set({ verde: v })} />
          <Toggle on={layers.relieve} label="Relieve 3D y sombreado" hint="Modelo de elevación Terrarium" onChange={(v) => set({ relieve: v })} />
        </section>

        <section className="pgroup">
          <h4>Mapa base</h4>
          <div className="basemaps">
            {BASEMAPS.map((b) => (
              <button key={b.id} className={`basemap basemap-${b.id} ${basemap === b.id ? "is-on" : ""}`} onClick={() => setBasemap(b.id)} title={b.hint}>
                <span className="basemap-thumb" aria-hidden />
                {b.label}
              </button>
            ))}
          </div>
        </section>

        <section className="pgroup">
          <h4>Ir a zona</h4>
          <ul className="zlist">
            {data.sitios.features.map((f) => (
              <li key={f.properties.id}>
                <button onClick={() => onSitio(f.properties.id)}>
                  <span>
                    {f.properties.num ? `${f.properties.num}. ` : ""}
                    {f.properties.nombre}
                    <small>{f.properties.tipo}</small>
                  </span>
                  <b style={{ color: "var(--ink)" }}>
                    <i className="dot" style={{ background: lstHex(f.properties.lst, m) }} />
                    {fmt(f.properties.lst)}°
                  </b>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </aside>
  );
}
