import type { AppData, LayerState, Thermal } from "../types";
import type { Sample } from "../map/lstGrid";
import { DI_COLORS, DI_CONT, LST_COLORS, UTFVI_COLORS, diStops, lstStops } from "../map/palette";
import { AOI_COLOR } from "../map/overlays";
import { fmt } from "./charts";

function Ramp({ title, unit, colors, stops, lo, hi, range, cursor, note }: { title: string; unit: string; colors: string[]; stops: number[]; lo: number; hi: number; range: [number, number]; cursor: number | null; note: string }) {
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))}%`;
  const grad = colors.map((c, i) => `${c} ${pos(stops[i])}`).join(",");
  const filtered = range[0] > lo || range[1] < hi;
  return (
    <div className="lg-block">
      <div className="lg-title">
        {title} <span>{unit}</span>
      </div>
      <div className="lg-ramp" style={{ background: `linear-gradient(90deg, ${grad})` }}>
        {cursor !== null && isFinite(cursor) && <span className="lg-cursor" style={{ left: pos(cursor) }} />}
        {filtered && (
          <>
            <span className="lg-mask" style={{ left: 0, width: pos(range[0]) }} />
            <span className="lg-mask" style={{ left: pos(range[1]), right: 0 }} />
          </>
        )}
      </div>
      <div className="lg-ticks">
        {[lo, (lo + hi) / 2, hi].map((s, i) => (
          <span key={i}>
            {i === 0 ? "≤" : i === 2 ? "≥" : ""}
            {fmt(s, 0)}
          </span>
        ))}
      </div>
      <div className="lg-note">{note}</div>
    </div>
  );
}

function Classes({ title, unit, labels, sub, colors, cuts, cursor }: { title: string; unit: string; labels: string[]; sub?: string[]; colors: string[]; cuts: string[]; cursor: number | null }) {
  return (
    <div className="lg-block">
      <div className="lg-title">
        {title} <span>{unit}</span>
      </div>
      <ul className="lg-classes">
        {labels.map((l, i) => (
          <li key={l} className={cursor === i ? "is-hover" : ""}>
            <i style={{ background: colors[i] }} />
            <span>
              {l}
              {sub && <em> · {sub[i]}</em>}
            </span>
            <small>{cuts[i]}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

const cutsOf = (u: number[], d = 1, suf = "") => Array.from({ length: u.length + 1 }, (_, i) =>(i === 0 ? `< ${fmt(u[0], d)}${suf}` : i === u.length ? `≥ ${fmt(u[u.length - 1], d)}${suf}` : `${fmt(u[i - 1], d)}–${fmt(u[i], d)}${suf}`));

function ThermalLegend({ mode, layers, data, hover }: { mode: Thermal; layers: LayerState; data: AppData; hover: Sample | null }) {
  const m = data.meta;
  const cls = (v: number | undefined, u: number[]) => (v === undefined || !isFinite(v) ? null : u.filter((x) => v >= x).length);
  switch (mode) {
    case "lst": {
      const s = lstStops(m, layers.stretch);
      return (
        <Ramp
          title="Temperatura superficial"
          unit="LST · °C"
          colors={LST_COLORS}
          stops={s}
          lo={s[0]}
          hi={s[s.length - 1]}
          range={layers.rangeT}
          cursor={hover?.t ?? null}
          note={layers.stretch === "codigo" ? "Escala del código GEE: 10–45 °C" : "Escala ajustada a percentiles p2–p99"}
        />
      );
    }
    case "utfvi":
      return <Classes title="Efecto isla de calor" unit="UTFVI" labels={m.utfvi.icu} sub={m.utfvi.eco} colors={UTFVI_COLORS} cuts={cutsOf(m.utfvi.umbrales, 3)} cursor={cls(hover?.t, m.utfvi.umbrales_c)} />;
    case "di":
      return <Classes title="Índice de disconfort" unit="DI · °C" labels={m.di_def.clases} colors={DI_COLORS} cuts={cutsOf(m.di_def.umbrales, 0)} cursor={cls(hover?.d, m.di_def.umbrales)} />;
    case "dic":
      return <Ramp title="Índice de disconfort" unit="DI · °C" colors={DI_COLORS} stops={diStops()} lo={DI_CONT[0]} hi={DI_CONT[1]} range={layers.rangeD} cursor={hover?.d ?? null} note="Visualización continua del código GEE: 12–34" />;
    default:
      return null;
  }
}

export function Legend({ layers, data, hover }: { layers: LayerState; data: AppData; hover: Sample | null }) {
  const usesColor = layers.thermal !== "none" || layers.malla || (layers.edificios && layers.edificiosColor === "temperatura");
  const main: Thermal = layers.thermal === "none" ? (usesColor ? "lst" : "none") : layers.thermal;
  const second = layers.compare && layers.compare !== layers.thermal ? layers.compare : null;
  const lines = layers.urbano || layers.periurbano || layers.rural || layers.sc || layers.sitios || layers.humedad || layers.densidad || layers.verde;

  return (
    <div className="legend" aria-label="Simbología">
      {second && <div className="lg-side">Izquierda</div>}
      <ThermalLegend mode={main} layers={layers} data={data} hover={hover} />
      {second && (
        <>
          <div className="lg-side">Derecha</div>
          <ThermalLegend mode={second} layers={layers} data={data} hover={hover} />
        </>
      )}
      {lines && (
        <ul className="lg-lines">
          {layers.urbano && (
            <li>
              <i className="sw sw-urb" />
              Núcleo urbano (área de estudio)
            </li>
          )}
          {layers.periurbano && (
            <li>
              <i className="sw" style={{ background: AOI_COLOR.periurbano }} />
              Periurbano (excluido)
            </li>
          )}
          {layers.rural && (
            <li>
              <i className="sw" style={{ background: AOI_COLOR.rural }} />
              Rural (excluido)
            </li>
          )}
          {layers.sc && (
            <li>
              <i className="sw sw-sc" />
              Suelo de Conservación CDMX
            </li>
          )}
          {layers.sitios && (
            <li>
              <i className="sw sw-zona" />
              Zona de análisis
            </li>
          )}
          {layers.humedad && (
            <li>
              <i className="sw sw-hr" />
              HR ERA5-Land, {fmt(data.meta.hr_rango[0], 0)}–{fmt(data.meta.hr_rango[1], 0)} %
            </li>
          )}
          {layers.densidad && (
            <li>
              <i className="sw sw-dens" />
              Densidad de población (hab/km²)
            </li>
          )}
          {layers.verde && (
            <li>
              <i className="sw sw-verde" />
              Parques y vegetación OSM
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
