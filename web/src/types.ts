export interface Stats {
  n: number;
  km2: number;
  lst: number;
  lst_p10: number;
  lst_p90: number;
  lst_max: number;
  dif: number;
  di: number;
  di_p90: number;
  /** % del área en cada clase UTFVI (1–6) */
  utfvi: number[];
  /** % del área en cada clase DI (1–6) */
  dicl: number[];
  /** % del área con ICU Fuerte, Muy fuerte o Extremo */
  icu: number;
  /** % del área con DI ≥ 27 °C */
  di_mayoria: number;
}

export interface Hist {
  bins: number[];
  n: number[];
}

export interface Meta {
  version: string;
  fuentes: Record<string, string>;
  periodo: string;
  bounds: [number, number, number, number];
  width: number;
  height: number;
  q: number;
  lst_off: number;
  di_off: number;
  resolucion_m: number;
  t_media: number;
  t_media_k: number;
  lst_rango: [number, number];
  lst_pct: number[];
  di_rango: [number, number];
  di_media: number;
  hr_rango: [number, number];
  utfvi: { umbrales: number[]; umbrales_c: number[]; icu: string[]; eco: string[]; paleta: string[] };
  di_def: { umbrales: number[]; clases: string[]; paleta: string[] };
  lst_def: { paleta: string[]; min: number; max: number };
  total: Stats;
  cdmx: Stats;
  edomex: Stats;
  /** filas: clase UTFVI 1–6; columnas: clase DI 1–6; % del área urbana */
  cruce_utfvi_di: number[][];
  focos_umbral: number;
  frescos_umbral: number;
  hist_lst: Hist;
  hist_di: Hist;
}

/** Variable térmica visible. */
export type Thermal = "lst" | "utfvi" | "di" | "dic" | "none";
export type BuildingColor = "neutro" | "temperatura";
export type LstStretch = "codigo" | "percentiles";

export interface LayerState {
  thermal: Thermal;
  /** Variable del lado derecho del comparador (null = sin comparador) */
  compare: Thermal | null;
  opacity: number;
  /** Rango visible en °C de la variable base (LST para lst/utfvi, DI para di/dic) */
  rangeT: [number, number];
  rangeD: [number, number];
  stretch: LstStretch;
  malla: boolean;
  edificios: boolean;
  edificiosColor: BuildingColor;
  urbano: boolean;
  periurbano: boolean;
  rural: boolean;
  alcaldias: boolean;
  unidades: boolean;
  densidad: boolean;
  sc: boolean;
  humedad: boolean;
  sitios: boolean;
  /** Zona cuyas flechas a focos cálidos se muestran (anotaciones.geojson), o null. */
  anotaciones: string | null;
  verde: boolean;
  relieve: boolean;
}

export interface Camera {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
}

export type GeoFC = GeoJSON.FeatureCollection<GeoJSON.Geometry, Record<string, any>>;

export interface AppData {
  meta: Meta;
  urbano: GeoFC;
  periurbano: GeoFC;
  rural: GeoFC;
  unidades: GeoFC;
  alcaldias: GeoFC;
  conservacion: GeoFC;
  humedad: GeoFC;
  malla: GeoFC;
  sitios: GeoFC;
  anotaciones: GeoFC;
}
