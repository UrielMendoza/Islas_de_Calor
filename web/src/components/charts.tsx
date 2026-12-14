import type { Hist, Meta } from "../types";
import { DI_COLORS, UTFVI_COLORS, classOf, lstHex } from "../map/palette";

export const fmt = (n: number | null | undefined, d = 1) => (n === null || n === undefined || !isFinite(n) ? "—" : n.toFixed(d));
export const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toFixed(1)}`;

/** Barra apilada con el % de área en cada clase (UTFVI o DI). */
export function ClassBar({ vals, labels, colors, compact = false, title }: { vals: number[]; labels: string[]; colors: string[]; compact?: boolean; title?: string }) {
  return (
    <div className={`classbar ${compact ? "is-compact" : ""}`}>
      {title && <div className="classbar-title">{title}</div>}
      <div className="classbar-track" role="img" aria-label={vals.map((p, i) => `${labels[i]} ${p}%`).join(", ")}>
        {vals.map((p, i) => (p > 0 ? <span key={i} style={{ width: `${p}%`, background: colors[i] }} title={`${labels[i]}: ${fmt(p)}%`} /> : null))}
      </div>
      {!compact && (
        <div className="classbar-keys">
          {vals.map((p, i) => (
            <span key={i}>
              <i style={{ background: colors[i] }} />
              {labels[i]} <b>{fmt(p, 0)}%</b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Cifra principal con muestra de color. */
export function BigTemp({ value, dif, label, color, unit = "°C" }: { value: number; dif?: number; label: string; color: string; unit?: string }) {
  return (
    <div className="bigtemp">
      <div className="bigtemp-swatch" style={{ background: color }} />
      <div>
        <div className="bigtemp-value">
          {fmt(value)}
          <small>{unit}</small>
        </div>
        <div className="bigtemp-label">{label}</div>
      </div>
      {dif !== undefined && (
        <div className={`chip ${dif > 0.3 ? "is-hot" : dif < -0.3 ? "is-cool" : ""}`}>
          {signed(dif)} °C<span>vs media</span>
        </div>
      )}
    </div>
  );
}

/** Barras horizontales ordenadas. */
export function RankBars({ rows, unit = "°C", color }: { rows: { label: string; value: number; sub?: string }[]; unit?: string; color: (v: number) => string }) {
  const lo = Math.min(...rows.map((r) => r.value)) - 1.5;
  const hi = Math.max(...rows.map((r) => r.value)) + 0.3;
  return (
    <div className="rankbars">
      {rows.map((r) => (
        <div className="rankbar" key={r.label} title={`${r.label}: ${fmt(r.value)} ${unit}`}>
          <span className="rankbar-label">{r.label}</span>
          <span className="rankbar-track">
            <span style={{ width: `${((r.value - lo) / (hi - lo)) * 100}%`, background: color(r.value) }} />
          </span>
          <span className="rankbar-value">
            {fmt(r.value)}
            <small>{unit}</small>
          </span>
          {r.sub && <span className="rankbar-sub">{r.sub}</span>}
        </div>
      ))}
    </div>
  );
}

/** Histograma (% de píxeles) con barras coloreadas por la simbología de la variable. */
export function Histogram({ hist, color, mean, ticks, label }: { hist: Hist; color: (v: number) => string; mean: number; ticks: number[]; label: string }) {
  const { bins, n } = hist;
  const total = n.reduce((a, b) => a + b, 0);
  const max = Math.max(...n);
  const W = 340;
  const H = 64;
  const step = bins[1] - bins[0];
  const lo = bins[0];
  const hi = bins[bins.length - 1];
  const sx = (t: number) => ((t - lo) / (hi - lo)) * W;
  const bw = sx(lo + step);
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H + 16}`} role="img" aria-label={label}>
        {n.map((v, i) => (
          <rect key={i} x={sx(bins[i]) + 0.5} width={Math.max(bw - 1, 0.5)} y={H - (v / max) * (H - 14)} height={(v / max) * (H - 14)} fill={color(bins[i] + step / 2)}>
            <title>{`${fmt(bins[i])}–${fmt(bins[i] + step)} °C: ${fmt((v / total) * 100)} %`}</title>
          </rect>
        ))}
        <line x1={sx(mean)} x2={sx(mean)} y1={0} y2={H} className="chart-zero" />
        <text x={sx(mean) + 4} y={10} className="chart-ann" textAnchor="start">
          media {fmt(mean)}°
        </text>
        {ticks.map((t) => (
          <text key={t} x={sx(t)} y={H + 13} textAnchor="middle" className="chart-tick">
            {t}°
          </text>
        ))}
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  );
}
export const lstHistColor = (meta: Meta) => (t: number) => lstHex(t, meta);
export const utfviHistColor = (meta: Meta) => (t: number) => UTFVI_COLORS[classOf(t, meta.utfvi.umbrales_c)];
export const diHistColor = (meta: Meta) => (d: number) => DI_COLORS[classOf(d, meta.di_def.umbrales)];

/** Matriz UTFVI × DI: % del área urbana en cada combinación de clases. */
export function CrossTab({ meta }: { meta: Meta }) {
  const M = meta.cruce_utfvi_di;
  const max = Math.max(...M.flat());
  const cell = 34;
  const L = 92;
  const T = 30;
  const W = L + cell * 6 + 4;
  const H = T + cell * 6 + 30;
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Porcentaje del área urbana por combinación de clases UTFVI y DI">
        {DI_COLORS.map((c, j) => (
          <g key={j}>
            <rect x={L + j * cell + 1} y={T - 10} width={cell - 2} height={6} rx={2} fill={c} />
            <text x={L + j * cell + cell / 2} y={T - 14} textAnchor="middle" className="chart-tick">
              {j + 1}
            </text>
          </g>
        ))}
        {M.map((row, i) => (
          <g key={i}>
            <rect x={L - 10} y={T + i * cell + 1} width={6} height={cell - 2} rx={2} fill={UTFVI_COLORS[i]} />
            <text x={L - 14} y={T + i * cell + cell / 2 + 3.5} textAnchor="end" className="chart-tick">
              {meta.utfvi.icu[i]}
            </text>
            {row.map((v, j) => {
              const a = v / max;
              return (
                <g key={j}>
                  <rect x={L + j * cell + 1} y={T + i * cell + 1} width={cell - 2} height={cell - 2} rx={3} className={v > 0 ? "xt-cell" : "xt-empty"} style={{ fillOpacity: v > 0 ? 0.12 + 0.88 * Math.sqrt(a) : 1 }}>
                    <title>{`UTFVI ${meta.utfvi.icu[i]} × DI «${meta.di_def.clases[j]}»: ${fmt(v, 2)} % del área`}</title>
                  </rect>
                  {v >= 1 && (
                    <text x={L + j * cell + cell / 2} y={T + i * cell + cell / 2 + 3.5} textAnchor="middle" className={`xt-val ${a > 0.45 ? "is-inv" : ""}`}>
                      {fmt(v, 0)}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        ))}
        <text x={L + cell * 3} y={H - 6} textAnchor="middle" className="chart-axis">
          clase DI (1 = sin disconfort … 6 = emergencia médica)
        </text>
      </svg>
      <figcaption>Filas: clase UTFVI (efecto ICU). Columnas: clase DI. Cifras en % del área urbana.</figcaption>
    </figure>
  );
}
