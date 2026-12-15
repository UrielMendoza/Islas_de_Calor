import type { Card } from "../story";
import type { AppData, GeoFC, Stats } from "../types";
import { DI_COLORS, UTFVI_COLORS, classOf, diHex, lstHex } from "../map/palette";
import { AOI_COLOR } from "../map/overlays";
import { Authors } from "./Authors";
import { BigTemp, ClassBar, CrossTab, Histogram, RankBars, diHistColor, fmt, lstHistColor, signed } from "./charts";

/** Área geodésica aproximada (km²) de una colección de polígonos. */
export function areaKm2(fc: GeoFC): number {
  const R = 6371.0088;
  const ring = (c: number[][]) => {
    let s = 0;
    for (let i = 0; i < c.length - 1; i++) {
      const [x1, y1] = c[i];
      const [x2, y2] = c[i + 1];
      s += ((x2 - x1) * Math.PI) / 180 * (2 + Math.sin((y1 * Math.PI) / 180) + Math.sin((y2 * Math.PI) / 180));
    }
    return Math.abs((s * R * R) / 2);
  };
  const poly = (p: number[][][]) => ring(p[0]) - p.slice(1).reduce((a, h) => a + ring(h), 0);
  let a = 0;
  for (const f of fc.features) {
    const g = f.geometry;
    if (g.type === "Polygon") a += poly(g.coordinates);
    if (g.type === "MultiPolygon") a += g.coordinates.reduce((s, p) => s + poly(p), 0);
  }
  return a;
}

function SitioStats({ p, data }: { p: Stats & Record<string, any>; data: AppData }) {
  const m = data.meta;
  const dc = classOf(p.di, m.di_def.umbrales);
  return (
    <div className="card">
      <div className="duo">
        <BigTemp value={p.lst} label={`LST media · ${signed(p.dif)} °C vs media urbana`} color={lstHex(p.lst, m)} />
        <BigTemp value={p.di} label={m.di_def.clases[dc]} color={DI_COLORS[dc]} unit="°C DI" />
      </div>
      <ClassBar title="UTFVI · efecto ICU (% del área)" vals={p.utfvi} labels={m.utfvi.icu} colors={UTFVI_COLORS} compact />
      <ClassBar title="DI · clases (% del área)" vals={p.dicl} labels={m.di_def.clases} colors={DI_COLORS} compact />
      <dl className="facts">
        <div>
          <dt>P10 · P90 LST</dt>
          <dd>
            {fmt(p.lst_p10)} · {fmt(p.lst_p90)} °C
          </dd>
        </div>
        <div>
          <dt>ICU fuerte o más</dt>
          <dd>{fmt(p.icu, 0)}%</dd>
        </div>
        <div>
          <dt>DI ≥ 27 °C</dt>
          <dd>{fmt(p.di_mayoria, 0)}%</dd>
        </div>
      </dl>
    </div>
  );
}

/** Ficha de una zona de análisis: lo mismo que un sitio y medidas de relieve, homogeneidad y focos. */
function ZonaStats({ p, data }: { p: Stats & Record<string, any>; data: AppData }) {
  const m = data.meta;
  const t = m.total as Stats & Record<string, any>;
  return (
    <>
      <SitioStats p={p} data={data} />
      <div className="card card-sub">
        <dl className="facts">
          <div>
            <dt>Altitud P10–P90</dt>
            <dd>
              {p.elev_p10}–{p.elev_p90} m
            </dd>
          </div>
          <div>
            <dt>Pendiente media</dt>
            <dd>{fmt(p.pend)}°</dd>
          </div>
          <div>
            <dt>Rango intercuartil LST</dt>
            <dd>
              {fmt(p.lst_iqr)} °C <small>urbano {fmt(t.lst_iqr)}</small>
            </dd>
          </div>
          <div>
            <dt>Focos cálidos</dt>
            <dd>
              {fmt(p.focos_pct)}% <small>urbano {fmt(t.focos_pct)}</small>
            </dd>
          </div>
          <div>
            <dt>Superficie fresca</dt>
            <dd>
              {fmt(p.frescos_pct)}% <small>urbano {fmt(t.frescos_pct)}</small>
            </dd>
          </div>
          {p.id === "poniente" && p.grad100 != null ? (
            <div>
              <dt>LST vs altitud</dt>
              <dd>{signed(p.grad100)} °C/100 m</dd>
            </div>
          ) : (
            <div>
              <dt>Focos ≥ 1 ha</dt>
              <dd>
                {p.focos_n} <small>mayor {fmt(p.foco_max_km2, 2)} km²</small>
              </dd>
            </div>
          )}
        </dl>
        <p className="card-note">
          {fmt(p.km2, 0)} km² · {p.criterio}. Foco cálido: LST ≥ {fmt(m.focos_umbral)} °C (5 % más caliente del núcleo urbano); superficie fresca: LST ≤ {fmt(m.frescos_umbral)} °C (5 % más fresco).
        </p>
      </div>
    </>
  );
}

/** Tabla comparativa de las zonas frente al núcleo urbano. */
function ZonasTabla({ data }: { data: AppData }) {
  const m = data.meta;
  const zonas = data.sitios.features.map((f) => f.properties as Stats & Record<string, any>).filter((p) => p.num);
  const rows = [...zonas, { ...(m.total as any), num: 0, nombre: "Núcleo urbano" }];
  const cols: { k: string; t: string; f: (p: any) => string }[] = [
    { k: "lst", t: "LST\n°C", f: (p) => fmt(p.lst) },
    { k: "lst_iqr", t: "RIC\n°C", f: (p) => fmt(p.lst_iqr) },
    { k: "di_mayoria", t: "DI≥27\n%", f: (p) => fmt(p.di_mayoria, 0) },
    { k: "icu", t: "ICU F+\n%", f: (p) => fmt(p.icu, 0) },
    { k: "focos_pct", t: "Focos\n%", f: (p) => fmt(p.focos_pct) },
    { k: "frescos_pct", t: "Fresco\n%", f: (p) => fmt(p.frescos_pct) },
  ];
  return (
    <div className="card">
      <table className="ztable">
        <thead>
          <tr>
            <th>Zona</th>
            {cols.map((c) => (
              <th key={c.k}>{c.t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.nombre} className={p.num ? "" : "is-total"}>
              <td>
                {p.num ? <b className="znum">{p.num}</b> : null}
                {p.num ? p.nombre.replace(/^Zona /, "").replace(/^Área montañosa del /, "") : "Núcleo"}
              </td>
              {cols.map((c) => (
                <td key={c.k}>
                  {c.k === "lst" && <i className="dot" style={{ background: lstHex(p.lst, m) }} />}
                  {c.f(p)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="card-note">
        RIC: rango intercuartil de la LST (menor = más homogénea). ICU F+: efecto de isla de calor fuerte o mayor. Focos: área con LST ≥ {fmt(m.focos_umbral)} °C; fresco: LST ≤ {fmt(m.frescos_umbral)} °C.
      </p>
    </div>
  );
}

export function StoryCard({ card, data }: { card: Card; data: AppData }) {
  const m = data.meta;

  switch (card.kind) {
    case "total":
      return (
        <div className="card">
          <dl className="facts is-big">
            <div>
              <dt>LST media</dt>
              <dd style={{ color: "var(--ink)" }}>{fmt(m.total.lst)}°</dd>
            </div>
            <div>
              <dt>Efecto ICU fuerte+</dt>
              <dd>{fmt(m.total.icu, 0)}%</dd>
            </div>
            <div>
              <dt>DI ≥ 27 °C</dt>
              <dd>{fmt(m.total.di_mayoria, 0)}%</dd>
            </div>
          </dl>
          <Histogram hist={m.hist_lst} color={lstHistColor(m)} mean={m.total.lst} ticks={[15, 20, 25, 30, 35, 40, 45]} label="Distribución de la LST en el núcleo urbano" />
          <p className="card-note">
            {fmt(m.total.km2, 0)} km² de núcleo urbano · píxel de {m.resolucion_m} m · {m.periodo}.
          </p>
        </div>
      );

    case "area": {
      const rows = [
        { k: "Núcleo urbano (analizado)", fc: data.urbano, c: AOI_COLOR.urbano, line: true },
        { k: "Periurbano (excluido)", fc: data.periurbano, c: AOI_COLOR.periurbano },
        { k: "Rural (excluido)", fc: data.rural, c: AOI_COLOR.rural },
      ];
      return (
        <div className="card">
          <ul className="aoi-list">
            {rows.map((r) => (
              <li key={r.k}>
                <i className={r.line ? "sw sw-urb" : "sw"} style={r.line ? undefined : { background: r.c }} />
                <span>{r.k}</span>
                <b>{fmt(areaKm2(r.fc), 0)} km²</b>
              </li>
            ))}
          </ul>
          <p className="card-note">
            {data.unidades.features.length} localidades urbanas (CDMX y Estado de México) forman el núcleo; las estadísticas de cada una se calculan sólo con sus píxeles.
          </p>
        </div>
      );
    }

    case "lst": {
      const rows = data.unidades.features
        .map((f) => ({ label: f.properties.nombre, value: f.properties.lst }))
        .sort((a, b) => b.value - a.value);
      const pick = [...rows.slice(0, 4), ...rows.slice(-3)];
      return (
        <div className="card">
          <BigTemp value={m.total.lst} label={`media · rango ${fmt(m.lst_rango[0], 0)}–${fmt(m.lst_rango[1], 0)} °C`} color={lstHex(m.total.lst, m)} />
          <div className="card-title">Localidades más cálidas y más frescas</div>
          <RankBars rows={pick} color={(v) => lstHex(v, m)} />
          <p className="card-note">Paleta y escala del código GEE (10–45 °C). En el panel de capas puede cambiarse a un ajuste por percentiles.</p>
        </div>
      );
    }

    case "zona": {
      const f = data.sitios.features.find((z) => z.properties.id === card.id);
      return f ? <ZonaStats p={f.properties as any} data={data} /> : null;
    }

    case "zonas":
      return <ZonasTabla data={data} />;

    case "sitio": {
      const f = data.sitios.features.find((z) => z.properties.id === card.id);
      return f ? <SitioStats p={f.properties as any} data={data} /> : null;
    }

    case "utfvi":
      return (
        <div className="card">
          <div className="card-title">UTFVI · Sobrino e Irakulis (2020)</div>
          <ul className="utfvi-table">
            {m.utfvi.icu.map((l, i) => {
              const lo = i === 0 ? null : m.utfvi.umbrales[i - 1];
              const hi = i === 5 ? null : m.utfvi.umbrales[i];
              const range = lo === null ? `< ${hi}` : hi === null ? `> ${lo}` : `${lo}–${hi}`;
              return (
                <li key={l}>
                  <i style={{ background: UTFVI_COLORS[i] }} />
                  <span className="u-name">
                    {l}
                    <small>Ecológico: {m.utfvi.eco[i]}</small>
                  </span>
                  <span className="u-range">{range}</span>
                  <b>{fmt(m.total.utfvi[i])}%</b>
                </li>
              );
            })}
          </ul>
          <p className="card-note">
            LST media del núcleo urbano: {fmt(m.t_media, 2)} °C ({fmt(m.t_media_k, 2)} K). Los umbrales equivalen a {m.utfvi.umbrales_c.map((u) => fmt(u)).join(", ")} °C de LST.
          </p>
        </div>
      );

    case "di":
      return (
        <div className="card">
          <div className="card-title">DI de Thom · clases</div>
          <ul className="utfvi-table">
            {m.di_def.clases.map((l, i) => {
              const lo = i === 0 ? null : m.di_def.umbrales[i - 1];
              const hi = i === 5 ? null : m.di_def.umbrales[i];
              const range = lo === null ? `< ${hi}` : hi === null ? `≥ ${lo}` : `${lo}–${hi}`;
              return (
                <li key={l}>
                  <i style={{ background: DI_COLORS[i] }} />
                  <span className="u-name">{l}</span>
                  <span className="u-range">{range} °C</span>
                  <b>{fmt(m.total.dicl[i])}%</b>
                </li>
              );
            })}
          </ul>
          <Histogram hist={m.hist_di} color={diHistColor(m)} mean={m.total.di} ticks={[10, 15, 20, 25, 30, 35]} label="Distribución del DI en el núcleo urbano" />
          <p className="card-note">
            HR en el núcleo urbano: {fmt(m.hr_rango[0])}–{fmt(m.hr_rango[1])} %. DI medio {fmt(m.total.di)} °C.
          </p>
        </div>
      );

    case "cruce": {
      const sinEfecto = m.cruce_utfvi_di[0];
      const tot = sinEfecto.reduce((a, b) => a + b, 0);
      return (
        <div className="card">
          <CrossTab meta={m} />
          <p className="card-note">
            Del {fmt(tot, 0)} % del área sin efecto ICU, {fmt((sinEfecto[2] / tot) * 100, 0)} % está en la clase DI «{m.di_def.clases[2]}».
          </p>
        </div>
      );
    }

    case "unidades": {
      const rows = data.unidades.features
        .map((f) => ({ label: f.properties.nombre, value: f.properties.di, sub: `${fmt(f.properties.icu, 0)}% ICU fuerte+ · ${(f.properties.dens / 1000).toFixed(1)} mil hab/km²` }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6);
      return (
        <div className="card">
          <div className="card-title">DI medio · seis localidades más altas</div>
          <RankBars rows={rows} color={diHex} unit="°C" />
        </div>
      );
    }

    case "cierre":
      return (
        <div className="card">
          <dl className="facts">
            <div>
              <dt>LST</dt>
              <dd>Landsat 8 · SMW</dd>
            </div>
            <div>
              <dt>UTFVI</dt>
              <dd>Sobrino e Irakulis 2020</dd>
            </div>
            <div>
              <dt>DI</dt>
              <dd>Thom · ERA5-Land</dd>
            </div>
          </dl>
          <div className="card-authors">
            <span>Autores</span>
            <Authors />
          </div>
          <p className="card-note">Visor en desarrollo · versión {m.version}. Textos y cifras sujetos a revisión de los autores.</p>
        </div>
      );
  }
}
