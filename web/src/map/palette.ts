import type { Meta, Thermal, LstStretch } from "../types";

/**
 * Paletas tomadas tal cual de los scripts de Earth Engine del equipo:
 *  - LST:   ['#0000ff','#04824b','#ffff00','#ffae00','#ff0000'], min 10, max 45
 *  - UTFVI: ['#2b83ba','#abdda4','#fdae61','#f46d43','#d7191c','#7f0000'] (6 clases)
 *  - DI:    ['#2b83ba','#abdda4','#ffffbf','#fdae61','#d7191c','#7f0000'] (continuo 12–34 y 6 clases)
 */
export const LST_COLORS = ["#0000ff", "#04824b", "#ffff00", "#ffae00", "#ff0000"];
export const UTFVI_COLORS = ["#2b83ba", "#abdda4", "#fdae61", "#f46d43", "#d7191c", "#7f0000"];
export const DI_COLORS = ["#2b83ba", "#abdda4", "#ffffbf", "#fdae61", "#d7191c", "#7f0000"];
export const DI_CONT: [number, number] = [12, 34];

export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgbStr = ([r, g, b]: RGB) => `rgb(${r},${g},${b})`;

/** Interpola una lista de colores en paradas dadas (lineal por tramos). */
export function interp(stops: number[], colors: string[], v: number): RGB {
  const rgb = colors.map(hexToRgb);
  if (v <= stops[0]) return rgb[0];
  if (v >= stops[stops.length - 1]) return rgb[rgb.length - 1];
  let i = 0;
  while (v > stops[i + 1]) i++;
  const f = (v - stops[i]) / (stops[i + 1] - stops[i]);
  return [0, 1, 2].map((k) => Math.round(rgb[i][k] + (rgb[i + 1][k] - rgb[i][k]) * f)) as RGB;
}

export function evenStops(lo: number, hi: number, n: number) {
  return Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1));
}

/** Paradas de la rampa LST: las del código (10–45 lineal) o percentiles p2…p99. */
export function lstStops(meta: Meta, stretch: LstStretch): number[] {
  if (stretch === "codigo") return evenStops(meta.lst_def.min, meta.lst_def.max, LST_COLORS.length);
  const p = meta.lst_pct; // p2, p12, p35, p65, p90, p99 -> 5 paradas
  return [p[0], p[1], (p[2] + p[3]) / 2, p[4], p[5]];
}
export const diStops = () => evenStops(DI_CONT[0], DI_CONT[1], DI_COLORS.length);

export function classOf(v: number, umbrales: number[]): number {
  let c = 0;
  for (const u of umbrales) if (v >= u) c++;
  return c; // 0..5
}

/** Color (rgb) de un valor según la variable. `t` es LST °C y `d` DI °C. */
export function colorFor(mode: Thermal, t: number, d: number, meta: Meta, stretch: LstStretch): RGB {
  switch (mode) {
    case "utfvi":
      return hexToRgb(UTFVI_COLORS[classOf(t, meta.utfvi.umbrales_c)]);
    case "di":
      return hexToRgb(DI_COLORS[classOf(d, meta.di_def.umbrales)]);
    case "dic":
      return interp(diStops(), DI_COLORS, d);
    default:
      return interp(lstStops(meta, stretch), LST_COLORS, t);
  }
}
export const lstHex = (t: number, meta: Meta, stretch: LstStretch = "codigo") => rgbStr(interp(lstStops(meta, stretch), LST_COLORS, t));
export const diHex = (d: number) => rgbStr(interp(diStops(), DI_COLORS, d));

/** Expresión MapLibre de color para una variable, sobre propiedades t (LST) y d (DI). */
export function colorExpr(mode: Thermal, meta: Meta, stretch: LstStretch): unknown[] {
  const step = (prop: string, umbrales: number[], colors: string[]) => {
    const e: unknown[] = ["step", ["get", prop], colors[0]];
    umbrales.forEach((u, i) => e.push(u, colors[i + 1]));
    return e;
  };
  const lin = (prop: string, stops: number[], colors: string[]) => ["interpolate", ["linear"], ["get", prop], ...stops.flatMap((s, i) => [s, colors[i]])];
  switch (mode) {
    case "utfvi":
      return step("t", meta.utfvi.umbrales_c, UTFVI_COLORS);
    case "di":
      return step("d", meta.di_def.umbrales, DI_COLORS);
    case "dic":
      return lin("d", diStops(), DI_COLORS);
    default:
      return lin("t", lstStops(meta, stretch), LST_COLORS);
  }
}

export const THERMAL_LABEL: Record<Thermal, string> = {
  lst: "LST",
  utfvi: "UTFVI · ICU",
  di: "DI · clases",
  dic: "DI · continuo",
  none: "Ninguna",
};
