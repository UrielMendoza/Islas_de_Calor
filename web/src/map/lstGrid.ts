import type { LstStretch, Meta, Thermal } from "../types";
import { colorFor } from "./palette";

async function decode(url: string): Promise<{ data: Uint8Array; w: number; h: number }> {
  const blob = await fetch(url).then((r) => r.blob());
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const c = document.createElement("canvas");
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
  const data = new Uint8Array(c.width * c.height);
  for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4];
  return { data, w: c.width, h: c.height };
}

export interface Sample {
  t: number;
  d: number;
}

/**
 * Rásters LST y DI cuantizados (PNG 8 bits). Se decodifican en el navegador para
 * colorear al vuelo (LST, UTFVI, DI), consultar el valor bajo el cursor y
 * colorear edificios 3D. UTFVI se deriva de LST con los umbrales en °C.
 */
export class ThermalGrid {
  private constructor(
    readonly lst: Uint8Array,
    readonly di: Uint8Array,
    readonly meta: Meta,
  ) {}

  static async load(base: string, meta: Meta): Promise<ThermalGrid> {
    const [a, b] = await Promise.all([decode(base + "lst_grid.png"), decode(base + "di_grid.png")]);
    return new ThermalGrid(a.data, b.data, meta);
  }

  newCanvas(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = this.meta.width;
    c.height = this.meta.height;
    return c;
  }

  get coordinates(): [[number, number], [number, number], [number, number], [number, number]] {
    const [l, b, r, t] = this.meta.bounds;
    return [
      [l, t],
      [r, t],
      [r, b],
      [l, b],
    ];
  }

  private idx(lng: number, lat: number): number {
    const [l, b, r, t] = this.meta.bounds;
    if (lng < l || lng >= r || lat <= b || lat > t) return -1;
    const col = Math.floor(((lng - l) / (r - l)) * this.meta.width);
    const row = Math.floor(((t - lat) / (t - b)) * this.meta.height);
    return row * this.meta.width + col;
  }

  valueAt(lng: number, lat: number): Sample | null {
    const i = this.idx(lng, lat);
    if (i < 0 || this.lst[i] === 0) return null;
    const m = this.meta;
    return { t: m.lst_off + (this.lst[i] - 1) * m.q, d: this.di[i] ? m.di_off + (this.di[i] - 1) * m.q : NaN };
  }

  /** Pinta un lienzo con la variable indicada, ocultando valores fuera de rango. */
  render(canvas: HTMLCanvasElement, mode: Thermal, rangeT: [number, number], rangeD: [number, number], stretch: LstStretch) {
    const m = this.meta;
    const little = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
    const pack = (r: number, g: number, b: number) => (little ? ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0);
    const usesDI = mode === "di" || mode === "dic";
    // Tabla de color indexada por el nivel de la variable que manda el color
    const lut = new Uint32Array(256);
    for (let v = 1; v < 256; v++) {
      const val = (usesDI ? m.di_off : m.lst_off) + (v - 1) * m.q;
      const rng = usesDI ? rangeD : rangeT;
      if (val < rng[0] || val > rng[1]) continue;
      const [r, g, b] = colorFor(mode, val, val, m, stretch);
      lut[v] = pack(r, g, b);
    }
    const src = usesDI ? this.di : this.lst;
    const ctx = canvas.getContext("2d")!;
    const img = ctx.createImageData(m.width, m.height);
    const out = new Uint32Array(img.data.buffer);
    for (let i = 0; i < src.length; i++) out[i] = lut[src[i]];
    ctx.putImageData(img, 0, 0);
  }
}
