import { useCallback, useEffect, useRef, useState } from "react";
import type { Map as MlMap } from "maplibre-gl";
import type { AppData, Camera, LayerState } from "./types";
import { ThermalGrid } from "./map/lstGrid";
import { BASEMAPS } from "./map/basemaps";
import { CHAPTERS, type Chapter } from "./story";
import { MapView, type Hover } from "./components/MapView";
import { StoryPanel } from "./components/StoryPanel";
import { LayerPanel } from "./components/LayerPanel";
import { Legend } from "./components/Legend";
import { fmt, signed } from "./components/charts";
import { DI_COLORS, UTFVI_COLORS, classOf, lstHex } from "./map/palette";

const BASE = import.meta.env.BASE_URL + "data/";

async function loadAll(): Promise<{ data: AppData; grid: ThermalGrid }> {
  const j = (f: string) => fetch(BASE + f).then((r) => {
    if (!r.ok) throw new Error(`${f}: ${r.status}`);
    return r.json();
  });
  const [meta, urbano, periurbano, rural, unidades, alcaldias, conservacion, humedad, malla, sitios, anotaciones] = await Promise.all([
    j("meta.json"),
    j("urbano.geojson"),
    j("periurbano.geojson"),
    j("rural.geojson"),
    j("unidades.geojson"),
    j("alcaldias.geojson"),
    j("conservacion.geojson"),
    j("humedad.geojson"),
    j("malla500.geojson"),
    j("sitios.geojson"),
    j("anotaciones.geojson"),
  ]);
  // los sitios de la v0.2 se conservan en el archivo con activo=false y no se muestran
  sitios.features = sitios.features.filter((f: any) => f.properties.activo !== false);
  const data: AppData = { meta, urbano, periurbano, rural, unidades, alcaldias, conservacion, humedad, malla, sitios, anotaciones };
  const grid = await ThermalGrid.load(BASE, meta);
  return { data, grid };
}

type Mode = "recorrido" | "explorar";

function fullRanges(d: AppData): Pick<LayerState, "rangeT" | "rangeD"> {
  return {
    rangeT: [Math.floor(d.meta.lst_rango[0]), Math.ceil(d.meta.lst_rango[1])],
    rangeD: [Math.floor(d.meta.di_rango[0]), Math.ceil(d.meta.di_rango[1])],
  };
}

function initialLayers(d: AppData): LayerState {
  return {
    thermal: "lst",
    compare: null,
    opacity: 0.85,
    ...fullRanges(d),
    stretch: "codigo",
    malla: false,
    edificios: false,
    edificiosColor: "temperatura",
    urbano: true,
    periurbano: false,
    rural: false,
    alcaldias: false,
    unidades: false,
    densidad: false,
    sc: false,
    humedad: false,
    sitios: false,
    anotaciones: null,
    verde: false,
    relieve: false,
  };
}

const prefersDark = () => {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return true;
  }
};

/** Parámetros de URL útiles para capturas: ?cap=<id de capítulo>&tema=claro&base=positron */
const params = new URLSearchParams(window.location.search);

export default function App() {
  const [loaded, setLoaded] = useState<{ data: AppData; grid: ThermalGrid } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadAll()
      .then(setLoaded)
      .catch((e) => setError(String(e)));
  }, []);

  if (error) return <div className="splash">No se pudieron cargar los datos: {error}</div>;
  if (!loaded)
    return (
      <div className="splash">
        <div className="splash-mark" />
        <span>Cargando la termografía del valle…</span>
      </div>
    );
  return <Portal data={loaded.data} grid={loaded.grid} />;
}

function cameraOf(c: Chapter, d: AppData): Camera {
  const s = c.sitio ? d.sitios.features.find((f) => f.properties.id === c.sitio)?.properties : null;
  const center = c.camera.center ?? (s ? [s.lon, s.lat] : [-99.12, 19.43]);
  return { ...c.camera, center: center as [number, number] };
}

function Portal({ data, grid }: { data: AppData; grid: ThermalGrid }) {
  const startCap = Math.max(0, CHAPTERS.findIndex((c) => c.id === params.get("cap")));
  const [mode, setMode] = useState<Mode>(params.get("modo") === "explorar" ? "explorar" : "recorrido");
  const [active, setActive] = useState(startCap);
  const [layers, setLayers] = useState<LayerState>(() => initialLayers(data));
  const [theme, setTheme] = useState<"dark" | "light">(() => (params.get("tema") === "claro" ? "light" : params.get("tema") === "oscuro" ? "dark" : prefersDark() ? "dark" : "light"));
  const [basemap, setBasemap] = useState(params.get("base") ?? (theme === "dark" ? "dark" : "positron"));
  const [panel, setPanel] = useState(mode === "explorar");
  const [camera, setCamera] = useState<{ cam: Camera; key: number } | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [nBuild, setNBuild] = useState(0);
  const mapRef = useRef<MlMap | null>(null);
  const [is3d, setIs3d] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const patch = useCallback((p: Partial<LayerState>) => setLayers((l) => ({ ...l, ...p })), []);

  const chapter = CHAPTERS[active];
  const focusSitio = mode === "recorrido" ? chapter.sitio ?? null : null;

  // cada capítulo aplica su cámara y sus capas
  useEffect(() => {
    if (mode !== "recorrido") return;
    patch({ ...fullRanges(data), ...chapter.layers });
    setCamera({ cam: cameraOf(chapter, data), key: Date.now() });
  }, [active, mode, chapter, patch, data]);

  const onMap = useCallback((m: MlMap) => {
    mapRef.current = m;
    (window as any).__map = m;
    m.on("pitchend", () => setIs3d(m.getPitch() > 5));
  }, []);

  const toggle3d = () => {
    const m = mapRef.current;
    if (!m) return;
    if (m.getPitch() > 5) {
      m.easeTo({ pitch: 0, bearing: 0, duration: 900 });
      patch({ edificios: false });
    } else {
      m.easeTo({ pitch: 58, bearing: -18, duration: 900, zoom: Math.max(m.getZoom(), 11) });
      patch({ edificios: true });
    }
  };

  const goSitio = (id: string) => {
    const idx = CHAPTERS.findIndex((c) => c.sitio === id);
    if (mode === "recorrido" && idx >= 0) {
      setActive(idx);
      return;
    }
    const s = data.sitios.features.find((z) => z.properties.id === id);
    if (!s) return;
    patch({ sitios: true, edificios: true });
    setCamera({ cam: { center: [s.properties.lon, s.properties.lat], zoom: s.properties.num ? 11.8 : 13.4, pitch: 50, bearing: -20 }, key: Date.now() });
  };

  const switchTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (basemap === "dark" || basemap === "positron") setBasemap(next === "dark" ? "dark" : "positron");
  };

  const enterExplore = () => {
    setMode("explorar");
    setPanel(true);
  };

  const m = data.meta;
  const v = hover?.v ?? null;
  const uc = v ? classOf(v.t, m.utfvi.umbrales_c) : 0;
  const dc = v && isFinite(v.d) ? classOf(v.d, m.di_def.umbrales) : -1;
  const bm = BASEMAPS.find((b) => b.id === basemap) ?? BASEMAPS[0];

  return (
    <div className={`app mode-${mode} ${panel ? "has-panel" : ""}`}>
      <header className="masthead">
        <div className="brand">
          <span className="brand-mark" aria-hidden />
          <div>
            <h1>
              Calor urbano <em>en la ZMVM</em>
            </h1>
            <p>LST, isla de calor (UTFVI) y disconfort (DI) · primavera 2022</p>
          </div>
        </div>
        <div className="modes" role="tablist" aria-label="Modo">
          <button role="tab" aria-selected={mode === "recorrido"} className={mode === "recorrido" ? "is-on" : ""} onClick={() => setMode("recorrido")}>
            Recorrido
          </button>
          <button role="tab" aria-selected={mode === "explorar"} className={mode === "explorar" ? "is-on" : ""} onClick={enterExplore}>
            Explorar
          </button>
        </div>
      </header>

      {mode === "recorrido" && <StoryPanel chapters={CHAPTERS} active={active} onActive={setActive} data={data} />}

      <main className="stage">
        <MapView data={data} grid={grid} layers={layers} basemap={basemap} camera={camera} focusSitio={focusSitio} onHover={setHover} onMap={onMap} onBuildings={setNBuild} />

        <div className="toolbar" role="toolbar" aria-label="Herramientas del mapa">
          <button className={panel ? "is-on" : ""} onClick={() => setPanel((p) => !p)} title="Panel de capas">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M12 3 2 8l10 5 10-5-10-5Z M2 13l10 5 10-5 M2 17.5l10 5 10-5" />
            </svg>
            <span>Capas</span>
          </button>
          <button className={layers.compare ? "is-on" : ""} onClick={() => patch({ compare: layers.compare ? null : layers.thermal === "di" ? "utfvi" : "di", thermal: layers.thermal === "none" ? "lst" : layers.thermal })} title="Comparar dos variables">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M12 2v20 M4 5h5v14H4z M15 5h5v14h-5z" />
            </svg>
            <span>Comparar</span>
          </button>
          <button className={is3d ? "is-on" : ""} onClick={toggle3d} title="Alternar vista 2D / 3D">
            <b>{is3d ? "3D" : "2D"}</b>
            <span>Vista</span>
          </button>
          <button className={layers.relieve ? "is-on" : ""} onClick={() => patch({ relieve: !layers.relieve })} title="Relieve del terreno">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="m2 20 7-12 4 6 3-4 6 10H2Z" />
            </svg>
            <span>Relieve</span>
          </button>
          <button onClick={switchTheme} title="Tema claro / oscuro">
            <svg viewBox="0 0 24 24" aria-hidden>
              {theme === "dark" ? <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" /> : <path d="M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z" />}
            </svg>
            <span>{theme === "dark" ? "Oscuro" : "Claro"}</span>
          </button>
        </div>

        {panel && <LayerPanel layers={layers} set={patch} basemap={basemap} setBasemap={setBasemap} data={data} onSitio={goSitio} onClose={() => setPanel(false)} />}

        <div className="readout" aria-live="polite">
          {v ? (
            <>
              <span className="ro-cell">
                <i style={{ background: lstHex(v.t, m, layers.stretch) }} />
                <small>LST</small>
                <b>{fmt(v.t)} °C</b>
                <small>{signed(v.t - m.t_media)}</small>
              </span>
              <span className="ro-cell">
                <i style={{ background: UTFVI_COLORS[uc] }} />
                <small>UTFVI</small>
                <b>{m.utfvi.icu[uc]}</b>
              </span>
              {dc >= 0 && (
                <span className="ro-cell">
                  <i style={{ background: DI_COLORS[dc] }} />
                  <small>DI</small>
                  <b>{fmt(v.d)} °C</b>
                  <small className="ro-wrap">{m.di_def.clases[dc]}</small>
                </span>
              )}
            </>
          ) : (
            <span className="readout-idle">Pase el cursor sobre el núcleo urbano para leer LST, UTFVI y DI</span>
          )}
        </div>

        <Legend layers={layers} data={data} hover={v} />

        {layers.edificios && layers.edificiosColor === "temperatura" && (
          <div className="bnote">{nBuild > 0 ? `${nBuild.toLocaleString("es-MX")} edificios coloreados por variable térmica` : "Acerque el mapa (zoom ≥ 13.5) para colorear edificios"}</div>
        )}
        <div className="basenote">{bm.hint}</div>
      </main>
    </div>
  );
}
