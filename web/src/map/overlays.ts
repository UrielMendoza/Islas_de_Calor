import type { CanvasSource, GeoJSONSource, Map as MlMap, LayerSpecification, FilterSpecification } from "maplibre-gl";
import type { AppData, LayerState, Thermal } from "../types";
import type { ThermalGrid } from "./lstGrid";
import { DEM_TILES, OFM_TILEJSON } from "./basemaps";
import { colorExpr } from "./palette";

const FONT = ["Noto Sans Regular"];
const FONT_B = ["Noto Sans Bold"];
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export const AOI_COLOR = { urbano: "#ffffff", periurbano: "#e7b04a", rural: "#7cc38f" };
/** Contorno de las zonas de análisis (azul, punteado). */
export const ZONA_COLOR = { light: "#1557d6", dark: "#5aa9ff" };

function labelPoints(fc: AppData["unidades"], lon = "lx", lat = "ly"): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: fc.features.map((f) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [f.properties[lon], f.properties[lat]] },
      properties: f.properties,
    })),
  };
}

/**
 * Añade fuentes y capas propias. Se llama en cada carga de estilo (al cambiar mapa base)
 * y en el mapa derecho del comparador.
 */
export function installOverlays(map: MlMap, d: AppData, grid: ThermalGrid, canvas: HTMLCanvasElement, darkBase: boolean) {
  const style = map.getStyle();
  // capas propias por encima de calles y por debajo de las etiquetas de calles y lugares
  const LABELS = ["transportation_name", "place", "poi", "housenumber", "mountain_peak", "aerodrome_label"];
  const firstSymbol = style.layers.find((l) => l.type === "symbol" && LABELS.includes((l as any)["source-layer"]))?.id;
  const ink = darkBase ? "#f3eee6" : "#16181c";
  const halo = darkBase ? "rgba(10,12,15,0.85)" : "rgba(255,255,255,0.9)";

  const src = (id: string, spec: any) => !map.getSource(id) && map.addSource(id, spec);
  src("ofm", { type: "vector", url: OFM_TILEJSON });
  src("dem", { type: "raster-dem", tiles: [DEM_TILES], tileSize: 256, encoding: "terrarium", maxzoom: 14 });
  src("dem-hs", { type: "raster-dem", tiles: [DEM_TILES], tileSize: 256, encoding: "terrarium", maxzoom: 14 });
  src("termico", { type: "canvas", canvas, coordinates: grid.coordinates, animate: false });
  src("urbano", { type: "geojson", data: d.urbano });
  src("periurbano", { type: "geojson", data: d.periurbano });
  src("rural", { type: "geojson", data: d.rural });
  src("alc", { type: "geojson", data: d.alcaldias });
  src("uni", { type: "geojson", data: d.unidades });
  src("uni-pt", { type: "geojson", data: labelPoints(d.unidades) });
  src("sc", { type: "geojson", data: d.conservacion });
  src("hr", { type: "geojson", data: d.humedad });
  src("malla", { type: "geojson", data: d.malla });
  src("sitios", { type: "geojson", data: d.sitios });
  src("sitios-pt", { type: "geojson", data: labelPoints(d.sitios, "lon", "lat") });
  src("anot", { type: "geojson", data: d.anotaciones });
  src("bld-term", { type: "geojson", data: EMPTY });

  const add = (layer: LayerSpecification, top = false) => {
    if (!map.getLayer(layer.id)) map.addLayer(layer, top ? undefined : firstSymbol);
  };
  const lw = (a: number, b: number) => ["interpolate", ["linear"], ["zoom"], 9, a, 14, b] as any;

  add({ id: "hillshade", type: "hillshade", source: "dem-hs", layout: { visibility: "none" }, paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": darkBase ? "#000" : "#5b5346" } });
  add({ id: "verde", type: "fill", source: "ofm", "source-layer": "park", layout: { visibility: "none" }, paint: { "fill-color": "#3f9a5a", "fill-opacity": 0.35, "fill-outline-color": "#62c27d" } });
  add({
    id: "verde-bosque",
    type: "fill",
    source: "ofm",
    "source-layer": "landcover",
    filter: ["in", ["get", "class"], ["literal", ["wood", "grass", "wetland"]]] as FilterSpecification,
    layout: { visibility: "none" },
    paint: { "fill-color": "#3f9a5a", "fill-opacity": 0.28 },
  });
  // zonas excluidas del análisis (relleno tenue + trama de borde)
  add({ id: "rural-fill", type: "fill", source: "rural", paint: { "fill-color": AOI_COLOR.rural, "fill-opacity": 0.22 } });
  add({ id: "peri-fill", type: "fill", source: "periurbano", paint: { "fill-color": AOI_COLOR.periurbano, "fill-opacity": 0.16 } });
  add({ id: "sc-fill", type: "fill", source: "sc", paint: { "fill-color": "#2f7d4f", "fill-opacity": darkBase ? 0.2 : 0.14 } });
  add({
    id: "densidad",
    type: "fill",
    source: "uni",
    layout: { visibility: "none" },
    paint: {
      "fill-color": ["interpolate", ["linear"], ["get", "dens"], 5000, "#f1eef6", 9000, "#bdc9e1", 13000, "#74a9cf", 17000, "#2b8cbe", 21000, "#045a8d"] as any,
      "fill-opacity": 0.85,
    },
  });
  add({ id: "termico", type: "raster", source: "termico", paint: { "raster-opacity": 0.85, "raster-resampling": "nearest", "raster-fade-duration": 0 } });
  add({ id: "hr-fill", type: "fill", source: "hr", layout: { visibility: "none" }, paint: { "fill-color": ["interpolate", ["linear"], ["get", "hr"], 24, "#f7fbff", 29, "#6baed6", 34, "#08306b"] as any, "fill-opacity": 0.16 } });
  add({ id: "hr-line", type: "line", source: "hr", layout: { visibility: "none" }, paint: { "line-color": ink, "line-width": 0.8, "line-opacity": 0.7 } });
  add({ id: "uni-hit", type: "fill", source: "uni", paint: { "fill-color": "#000", "fill-opacity": 0 } });
  add({ id: "sc-line", type: "line", source: "sc", paint: { "line-color": darkBase ? "#5be08f" : "#14894a", "line-width": lw(1.2, 3), "line-dasharray": [2.5, 1.2] } });
  add({ id: "rural-line", type: "line", source: "rural", paint: { "line-color": AOI_COLOR.rural, "line-width": lw(1, 2), "line-opacity": 0.95 } });
  add({ id: "peri-line", type: "line", source: "periurbano", paint: { "line-color": AOI_COLOR.periurbano, "line-width": lw(0.8, 1.8), "line-opacity": 0.9 } });
  add({ id: "alc-line", type: "line", source: "alc", paint: { "line-color": ink, "line-width": lw(0.5, 1.4), "line-opacity": 0.45, "line-dasharray": [3, 2] } });
  add({ id: "uni-line", type: "line", source: "uni", paint: { "line-color": ink, "line-width": lw(0.6, 1.6), "line-opacity": 0.7 } });
  add({ id: "urb-casing", type: "line", source: "urbano", paint: { "line-color": darkBase ? "#000" : "#fff", "line-width": lw(3, 6), "line-opacity": 0.55 } });
  add({ id: "urb-line", type: "line", source: "urbano", paint: { "line-color": darkBase ? AOI_COLOR.urbano : "#16181c", "line-width": lw(1.4, 2.8) } });
  const zc = darkBase ? ZONA_COLOR.dark : ZONA_COLOR.light;
  add({ id: "sitios-fill", type: "fill", source: "sitios", paint: { "fill-color": zc, "fill-opacity": 0 } });
  // resplandor: halo claro (u oscuro) difuso y un brillo azul suave bajo una línea fina continua
  add({ id: "sitios-glow", type: "line", source: "sitios", layout: { "line-join": "round" }, paint: { "line-color": zc, "line-width": 9, "line-blur": 7, "line-opacity": 0.45 } });
  add({ id: "sitios-casing", type: "line", source: "sitios", layout: { "line-join": "round" }, paint: { "line-color": darkBase ? "#0b0d10" : "#ffffff", "line-width": 3.6, "line-blur": 1, "line-opacity": 0.85 } });
  add({ id: "sitios-line", type: "line", source: "sitios", layout: { "line-join": "round" }, paint: { "line-color": zc, "line-width": 1.4, "line-opacity": 1 } });
  add({
    id: "malla-3d",
    type: "fill-extrusion",
    source: "malla",
    layout: { visibility: "none" },
    paint: {
      "fill-extrusion-color": "#888",
      "fill-extrusion-height": ["*", ["max", 0, ["-", ["get", "t"], 20]], 110],
      "fill-extrusion-opacity": 0.92,
      "fill-extrusion-vertical-gradient": true,
    },
  });
  add({
    id: "bld-base",
    type: "fill-extrusion",
    source: "ofm",
    "source-layer": "building",
    minzoom: 13,
    layout: { visibility: "none" },
    paint: {
      "fill-extrusion-color": darkBase ? "#3a3f48" : "#d9d4ca",
      "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6],
      "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
      "fill-extrusion-opacity": 0.9,
    },
  });
  add({
    id: "bld-term",
    type: "fill-extrusion",
    source: "bld-term",
    layout: { visibility: "none" },
    paint: { "fill-extrusion-color": "#888", "fill-extrusion-height": ["get", "h"], "fill-extrusion-base": ["get", "mh"], "fill-extrusion-opacity": 0.95 },
  });

  // etiquetas: siempre encima
  add(
    {
      id: "uni-label",
      type: "symbol",
      source: "uni-pt",
      layout: { "text-field": ["get", "nombre"], "text-font": FONT_B, "text-size": ["interpolate", ["linear"], ["zoom"], 9, 9.5, 13, 13], "text-max-width": 8, "text-letter-spacing": 0.03 },
      paint: { "text-color": ink, "text-halo-color": halo, "text-halo-width": 1.6 },
    },
    true,
  );
  // flechas a los focos cálidos (capítulos de las fichas)
  add({ id: "anot-casing", type: "line", source: "anot", filter: ["==", ["get", "tipo"], "flecha"], layout: { visibility: "none", "line-cap": "round", "line-join": "round" }, paint: { "line-color": halo, "line-width": 7.5 } }, true);
  add({ id: "anot-line", type: "line", source: "anot", filter: ["==", ["get", "tipo"], "flecha"], layout: { visibility: "none", "line-cap": "round", "line-join": "round" }, paint: { "line-color": ink, "line-width": 3.4 } }, true);
  add(
    {
      id: "anot-label",
      type: "symbol",
      source: "anot",
      filter: ["==", ["get", "tipo"], "etiqueta"],
      layout: {
        visibility: "none",
        "text-field": ["format", ["concat", "Foco ", ["to-string", ["get", "num"]]], { "font-scale": 1.05, "text-font": ["literal", FONT_B] }, "\n", {}, ["concat", ["to-string", ["get", "lst"]], " °C · máx ", ["to-string", ["get", "lst_max"]], " °C\n", ["to-string", ["get", "km2"]], " km²"], { "font-scale": 0.9 }],
        "text-font": FONT,
        "text-size": 12,
        "text-anchor": ["case", [">", ["get", "dx"], 0.5], "left", ["<", ["get", "dx"], -0.5], "right", [">", ["get", "dy"], 0], "bottom", "top"],
        "text-offset": [0, 0],
        "text-padding": 4,
        "text-allow-overlap": true,
        "text-justify": "auto",
      },
      paint: { "text-color": ink, "text-halo-color": halo, "text-halo-width": 2 },
    },
    true,
  );
  add(
    {
      id: "sitios-label",
      type: "symbol",
      source: "sitios-pt",
      layout: { "text-field": ["upcase", ["case", ["has", "num"], ["concat", ["to-string", ["get", "num"]], " · ", ["get", "nombre"]], ["get", "nombre"]]], "text-font": FONT_B, "text-size": 12, "text-letter-spacing": 0.1, "text-max-width": 12, "text-allow-overlap": false },
      paint: { "text-color": zc, "text-halo-color": halo, "text-halo-width": 2.2 },
    },
    true,
  );
  add(
    {
      id: "hr-label",
      type: "symbol",
      source: "hr",
      layout: { visibility: "none", "text-field": ["concat", ["to-string", ["get", "hr"]], " %"], "text-font": FONT, "text-size": 10 },
      paint: { "text-color": ink, "text-halo-color": halo, "text-halo-width": 1.4 },
    },
    true,
  );
}

const vis = (map: MlMap, id: string, on: boolean) => {
  if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
};

/** Aplica el estado de capas al mapa. `thermal` permite forzar la variable (mapa derecho del comparador). */
export function syncLayers(map: MlMap, s: LayerState, d: AppData, focusSitio: string | null, thermal: Thermal = s.thermal) {
  const shown: Thermal = thermal === "none" ? "lst" : thermal;
  const colorBy = colorExpr(shown, d.meta, s.stretch);

  vis(map, "termico", thermal !== "none");
  if (map.getLayer("termico")) map.setPaintProperty("termico", "raster-opacity", s.opacity);

  vis(map, "malla-3d", s.malla);
  if (map.getLayer("malla-3d")) {
    map.setPaintProperty("malla-3d", "fill-extrusion-color", colorBy as any);
    const usesDI = shown === "di" || shown === "dic";
    map.setPaintProperty("malla-3d", "fill-extrusion-height", usesDI ? ["*", ["max", 0, ["-", ["get", "d"], 16]], 140] : ["*", ["max", 0, ["-", ["get", "t"], 20]], 110]);
  }

  vis(map, "urb-line", s.urbano);
  vis(map, "urb-casing", s.urbano);
  vis(map, "peri-fill", s.periurbano);
  vis(map, "peri-line", s.periurbano);
  vis(map, "rural-fill", s.rural);
  vis(map, "rural-line", s.rural);
  vis(map, "alc-line", s.alcaldias);
  vis(map, "uni-line", s.unidades);
  vis(map, "uni-label", s.unidades);
  vis(map, "uni-hit", s.unidades || s.densidad);
  vis(map, "densidad", s.densidad);
  vis(map, "sc-fill", s.sc);
  vis(map, "sc-line", s.sc);
  vis(map, "hr-fill", s.humedad);
  vis(map, "hr-line", s.humedad);
  vis(map, "hr-label", s.humedad);
  vis(map, "sitios-line", s.sitios);
  vis(map, "sitios-casing", s.sitios);
  vis(map, "sitios-glow", s.sitios);
  for (const id of ["anot-casing", "anot-line", "anot-label"]) {
    vis(map, id, !!s.anotaciones);
    if (map.getLayer(id)) {
      const base: any[] = ["==", ["get", "tipo"], id === "anot-label" ? "etiqueta" : "flecha"];
      map.setFilter(id, ["all", base, ["==", ["get", "zona"], s.anotaciones ?? ""]] as unknown as FilterSpecification);
    }
  }
  vis(map, "sitios-fill", s.sitios);
  vis(map, "sitios-label", s.sitios);
  vis(map, "verde", s.verde);
  vis(map, "verde-bosque", s.verde);
  vis(map, "hillshade", s.relieve);

  if (map.getLayer("sitios-line")) {
    const isF: any = ["==", ["get", "id"], focusSitio ?? ""];
    map.setPaintProperty("sitios-line", "line-width", ["case", isF, 2.2, 1.5]);
    map.setPaintProperty("sitios-casing", "line-width", ["case", isF, 4.6, 3.6]);
    map.setPaintProperty("sitios-glow", "line-width", ["case", isF, 12, 9]);
    map.setPaintProperty("sitios-line", "line-opacity", focusSitio ? ["case", isF, 1, 0.5] : 1);
    map.setPaintProperty("sitios-casing", "line-opacity", focusSitio ? ["case", isF, 0.9, 0.35] : 0.85);
    map.setPaintProperty("sitios-glow", "line-opacity", focusSitio ? ["case", isF, 0.55, 0.15] : 0.45);
    // relleno tenue: la zona enfocada, o todas cuando no hay enfoque (vista general de zonas)
    map.setPaintProperty("sitios-fill", "fill-opacity", focusSitio ? ["case", isF, 0.07, 0] : ["case", ["has", "num"], 0.08, 0]);
    map.setPaintProperty("sitios-label", "text-opacity", focusSitio ? ["case", ["==", ["get", "id"], focusSitio], 1, 0.4] : 1);
  }

  // edificios: la capa base siempre carga teselas; se vuelve invisible si se colorean por variable térmica
  const termico = s.edificios && s.edificiosColor === "temperatura";
  vis(map, "bld-base", s.edificios);
  if (map.getLayer("bld-base")) map.setPaintProperty("bld-base", "fill-extrusion-opacity", termico ? 0 : 0.9);
  vis(map, "bld-term", termico);
  if (map.getLayer("bld-term")) map.setPaintProperty("bld-term", "fill-extrusion-color", ["case", ["==", ["get", "t"], -999], "#6b6f76", colorBy] as any);

  // ocultar edificios propios del mapa base cuando se muestran los 3D
  for (const l of map.getStyle().layers) {
    if ((l as any)["source-layer"] === "building" && (l as any).source !== "ofm") vis(map, l.id, !s.edificios);
  }

  const hasTerrain = !!map.getTerrain();
  if (s.relieve && !hasTerrain) map.setTerrain({ source: "dem", exaggeration: 1.4 });
  if (!s.relieve && hasTerrain) map.setTerrain(null);
}

/** Vuelve a subir el lienzo térmico a la GPU tras repintarlo. */
export function refreshCanvas(map: MlMap) {
  if (!map.style) return;
  const src = map.getSource("termico") as CanvasSource | undefined;
  if (!src) return;
  src.play();
  map.once("render", () => src.pause());
  map.triggerRepaint();
}

/** Construye la capa de edificios coloreados con la LST y el DI del píxel que ocupan. */
export function updateThermalBuildings(map: MlMap, grid: ThermalGrid) {
  const target = map.getSource("bld-term") as GeoJSONSource | undefined;
  if (!target) return 0;
  if (map.getZoom() < 13.5) {
    target.setData(EMPTY);
    return 0;
  }
  const feats = map.querySourceFeatures("ofm", { sourceLayer: "building" });
  const seen = new Set<string>();
  const out: GeoJSON.Feature[] = [];
  for (const f of feats) {
    const g = f.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon;
    const ring = g.type === "Polygon" ? g.coordinates[0] : g.type === "MultiPolygon" ? g.coordinates[0][0] : null;
    if (!ring || ring.length < 3) continue;
    let x = 0;
    let y = 0;
    const n = ring.length - 1;
    for (let i = 0; i < n; i++) {
      x += ring[i][0];
      y += ring[i][1];
    }
    x /= n;
    y /= n;
    const key = `${f.id ?? ""}:${x.toFixed(6)},${y.toFixed(6)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const v = grid.valueAt(x, y);
    const p = f.properties as Record<string, number>;
    out.push({
      type: "Feature",
      geometry: g,
      properties: {
        t: v === null ? -999 : Math.round(v.t * 10) / 10,
        d: v === null || isNaN(v.d) ? -999 : Math.round(v.d * 10) / 10,
        h: p.render_height ?? 6,
        mh: p.render_min_height ?? 0,
      },
    });
    if (out.length > 60000) break;
  }
  target.setData({ type: "FeatureCollection", features: out });
  return out.length;
}
