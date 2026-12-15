import { useEffect, useRef, useState } from "react";
import maplibregl, { type Map as MlMap, type MapGeoJSONFeature } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { AppData, Camera, LayerState, Meta, Thermal } from "../types";
import type { Sample, ThermalGrid } from "../map/lstGrid";
import { BASEMAPS } from "../map/basemaps";
import { installOverlays, refreshCanvas, syncLayers, updateThermalBuildings } from "../map/overlays";
import { DI_COLORS, THERMAL_LABEL, UTFVI_COLORS, classOf } from "../map/palette";
import { fmt, signed } from "./charts";

export interface Hover {
  v: Sample | null;
  x: number;
  y: number;
  lng: number;
  lat: number;
}

interface Props {
  data: AppData;
  grid: ThermalGrid;
  layers: LayerState;
  basemap: string;
  camera: { cam: Camera; key: number } | null;
  focusSitio: string | null;
  onHover: (h: Hover | null) => void;
  onMap: (m: MlMap) => void;
  onBuildings: (n: number) => void;
}

const parse = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v) as number[];

function bar(vals: number[], colors: string[]) {
  return vals.map((c, i) => (c > 0 ? `<span style="width:${c}%;background:${colors[i]}"></span>` : "")).join("");
}

function popupHtml(f: MapGeoJSONFeature, meta: Meta) {
  const p = f.properties as Record<string, any>;
  const dif = Number(p.dif);
  const kicker = p.num ? `Zona ${p.num} · ${String(p.tipo).replace(/^zona · /, "")}` : p.tipo ? `Sitio · ${p.tipo}` : `Localidad urbana · ${p.ent === "México" ? "Edomex" : "CDMX"}`;
  const pob = p.pob ? `<span><b>${Number(p.pob).toLocaleString("es-MX")}</b> hab · ${Number(p.dens).toLocaleString("es-MX")} hab/km²</span>` : "";
  return `
    <div class="pop">
      <div class="pop-kicker">${kicker}</div>
      <div class="pop-title">${p.nombre}</div>
      <div class="pop-temp">${fmt(Number(p.lst))}<small>°C LST</small>
        <em class="${dif > 0.3 ? "is-hot" : dif < -0.3 ? "is-cool" : ""}">${signed(dif)} vs media</em></div>
      <div class="pop-sub">UTFVI · % del área</div>
      <div class="pop-bar">${bar(parse(p.utfvi), UTFVI_COLORS)}</div>
      <div class="pop-temp is-di">${fmt(Number(p.di))}<small>°C DI</small><em>${meta.di_def.clases[classOf(Number(p.di), meta.di_def.umbrales)]}</em></div>
      <div class="pop-sub">DI · % del área</div>
      <div class="pop-bar">${bar(parse(p.dicl), DI_COLORS)}</div>
      <div class="pop-facts"><span>ICU fuerte+ <b>${fmt(Number(p.icu), 0)}%</b></span><span>DI ≥ 27 <b>${fmt(Number(p.di_mayoria), 0)}%</b></span><span><b>${fmt(Number(p.km2), 1)}</b> km²</span>${pob}</div>
    </div>`;
}

const POP_LAYERS = ["sitios-fill", "uni-hit"];

export function MapView({ data, grid, layers, basemap, camera, focusSitio, onHover, onMap, onBuildings }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const elB = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const mapB = useRef<MlMap | null>(null);
  const st = useRef({ layers, basemap, focusSitio });
  st.current = { layers, basemap, focusSitio };
  const ready = useRef(false);
  const readyB = useRef(false);
  const canvases = useRef<{ a: HTMLCanvasElement; b: HTMLCanvasElement } | null>(null);
  if (!canvases.current) canvases.current = { a: grid.newCanvas(), b: grid.newCanvas() };
  const keys = useRef({ a: "", b: "" });
  const [swipe, setSwipe] = useState(50);

  const paint = (which: "a" | "b", mode: Thermal | null, force = false) => {
    const l = st.current.layers;
    if (!mode || mode === "none") return false;
    const key = `${mode}|${l.rangeT}|${l.rangeD}|${l.stretch}`;
    if (!force && key === keys.current[which]) return false;
    keys.current[which] = key;
    grid.render(canvases.current![which], mode, l.rangeT, l.rangeD, l.stretch);
    return true;
  };

  const dark = () => (BASEMAPS.find((b) => b.id === st.current.basemap) ?? BASEMAPS[0]).dark;

  // inicialización
  useEffect(() => {
    const bm = BASEMAPS.find((b) => b.id === basemap) ?? BASEMAPS[0];
    paint("a", st.current.layers.thermal, true);
    const m = new maplibregl.Map({
      container: el.current!,
      style: bm.style,
      center: [-99.13, 19.42],
      zoom: 9.6,
      maxPitch: 78,
      attributionControl: { compact: true, customAttribution: "Landsat 8 C2 L2 (USGS) · ERA5-Land (Copernicus) · INEGI 2020" },
      hash: false,
    });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    m.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");

    m.on("style.load", () => {
      installOverlays(m, data, grid, canvases.current!.a, dark());
      ready.current = true;
      syncLayers(m, st.current.layers, data, st.current.focusSitio);
    });

    // valor bajo el cursor
    let raf = 0;
    m.on("mousemove", (e) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        onHover({ v: grid.valueAt(e.lngLat.lng, e.lngLat.lat), x: e.point.x, y: e.point.y, lng: e.lngLat.lng, lat: e.lngLat.lat });
      });
    });
    m.getCanvas().addEventListener("mouseleave", () => onHover(null));

    // fichas al hacer clic
    const popup = new maplibregl.Popup({ closeButton: true, maxWidth: "300px", className: "popup" });
    m.on("click", (e) => {
      const ids = POP_LAYERS.filter((id) => m.getLayer(id) && m.getLayoutProperty(id, "visibility") !== "none");
      const f = m.queryRenderedFeatures(e.point, { layers: ids })[0];
      if (!f) return;
      popup.setLngLat(e.lngLat).setHTML(popupHtml(f, data.meta)).addTo(m);
    });
    for (const id of POP_LAYERS) {
      m.on("mouseenter", id, () => (m.getCanvas().style.cursor = "pointer"));
      m.on("mouseleave", id, () => (m.getCanvas().style.cursor = ""));
    }

    // el mapa derecho del comparador sigue al principal
    m.on("move", () => {
      const b = mapB.current;
      if (b) b.jumpTo({ center: m.getCenter(), zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing() });
    });

    // edificios por variable térmica: se recalculan al terminar cada movimiento
    let t: number | undefined;
    const rebuild = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        const l = st.current.layers;
        if (!(l.edificios && l.edificiosColor === "temperatura")) return;
        onBuildings(updateThermalBuildings(m, grid));
        if (mapB.current && readyB.current) updateThermalBuildings(mapB.current, grid);
      }, 220);
    };
    m.on("moveend", rebuild);
    m.on("sourcedata", (e) => {
      if (e.sourceId === "ofm" && e.isSourceLoaded) rebuild();
    });

    onMap(m);
    return () => {
      // en desarrollo React monta dos veces: no dejar referencias al mapa destruido
      ready.current = false;
      map.current = null;
      m.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // comparador: crea o destruye el mapa derecho
  const comparing = layers.compare !== null && layers.compare !== layers.thermal;
  useEffect(() => {
    if (!comparing || !elB.current || !map.current) return;
    const m = map.current;
    const bm = BASEMAPS.find((b) => b.id === st.current.basemap) ?? BASEMAPS[0];
    paint("b", st.current.layers.compare, true);
    const b = new maplibregl.Map({
      container: elB.current,
      style: bm.style,
      center: m.getCenter(),
      zoom: m.getZoom(),
      pitch: m.getPitch(),
      bearing: m.getBearing(),
      maxPitch: 78,
      interactive: false,
      attributionControl: false,
    });
    mapB.current = b;
    b.on("style.load", () => {
      installOverlays(b, data, grid, canvases.current!.b, dark());
      readyB.current = true;
      syncLayers(b, st.current.layers, data, st.current.focusSitio, st.current.layers.compare ?? "none");
      const l = st.current.layers;
      if (l.edificios && l.edificiosColor === "temperatura") b.once("idle", () => updateThermalBuildings(b, grid));
    });
    b.on("sourcedata", (e) => {
      const l = st.current.layers;
      if (e.sourceId === "ofm" && e.isSourceLoaded && readyB.current && l.edificios && l.edificiosColor === "temperatura") updateThermalBuildings(b, grid);
    });
    return () => {
      readyB.current = false;
      mapB.current = null;
      keys.current.b = "";
      b.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comparing]);

  // cambio de mapa base
  const firstBase = useRef(true);
  useEffect(() => {
    if (firstBase.current) {
      firstBase.current = false;
      return;
    }
    const bm = BASEMAPS.find((b) => b.id === basemap) ?? BASEMAPS[0];
    ready.current = false;
    readyB.current = false;
    map.current?.setStyle(bm.style, { diff: false });
    mapB.current?.setStyle(bm.style, { diff: false });
  }, [basemap]);

  // estado de capas
  useEffect(() => {
    const m = map.current;
    if (paint("a", layers.thermal) && m && ready.current) refreshCanvas(m);
    if (m && ready.current) {
      syncLayers(m, layers, data, focusSitio);
      if (layers.edificios && layers.edificiosColor === "temperatura") onBuildings(updateThermalBuildings(m, grid));
    }
    const b = mapB.current;
    if (b && readyB.current) {
      if (paint("b", layers.compare)) refreshCanvas(b);
      syncLayers(b, layers, data, focusSitio, layers.compare ?? "none");
      if (layers.edificios && layers.edificiosColor === "temperatura") updateThermalBuildings(b, grid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layers, focusSitio]);

  // cámara del recorrido
  useEffect(() => {
    const m = map.current;
    if (!camera || !m) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fly = () => m.flyTo({ ...camera.cam, duration: reduce ? 0 : 2800, curve: 1.3, essential: true });
    // volar antes de que cargue el estilo (y el terreno) puede congelar la animación
    if (ready.current) fly();
    else m.once("idle", fly);
  }, [camera]);

  // arrastre del divisor
  const dragging = useRef(false);
  const onDown = (e: React.PointerEvent) => {
    dragging.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!dragging.current || !el.current) return;
    const r = el.current.getBoundingClientRect();
    setSwipe(Math.min(96, Math.max(4, ((e.clientX - r.left) / r.width) * 100)));
  };

  return (
    <>
      <div ref={el} className="map" />
      {comparing && (
        <>
          <div ref={elB} className="map map-b" style={{ clipPath: `inset(0 0 0 ${swipe}%)` }} aria-hidden />
          <div className="swipe" style={{ left: `${swipe}%` }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => (dragging.current = false)} role="separator" aria-label="Divisor del comparador" aria-valuenow={Math.round(swipe)}>
            <span className="swipe-tag is-left">{THERMAL_LABEL[layers.thermal]}</span>
            <span className="swipe-knob" aria-hidden>
              ‹ ›
            </span>
            <span className="swipe-tag is-right">{THERMAL_LABEL[layers.compare!]}</span>
          </div>
        </>
      )}
    </>
  );
}
