"""
Prepara los insumos del geoportal "Islas de calor · CDMX y área conurbada" (v0.2).

Tres variables, como en el artículo para Terra Digitalis:
  LST    Temperatura superficial terrestre (°C), Landsat 8 TIRS B10, SMW (Ermida et al., 2020),
         primavera 2022 (21-mar a 21-jun), mediana, núcleo urbano corregido.
  UTFVI  Índice de Variación del Campo Térmico Urbano (Sobrino e Irakulis, 2020)
         UTFVI = (LST_K − media_K) / media_K   (igual que el código GEE del equipo)
  DI     Índice de Disconfort de Thom (1959), adaptado por Sobrino e Irakulis (2020)
         DI = LST − 0.55 · (1 − 0.01 · HR) · (LST − 14.5)
         HR de ERA5-Land (abr–jun 2022, 18 UTC, mediana; ver scripts/era5_humedad.py)

Entradas
  data/LST_SMW_2022_urb.tif                 LST (°C) del proyecto
  data/gee/{LST,UTFVI,DI,HR}_2022.tif       (opcional) exportaciones de GEE; si existen se usan tal cual
  data/era5land/hr_2022_primavera_18utc.csv HR por celda ERA5-Land (si no hay HR_2022.tif)
  data/aoi/{Urb,PeriUrb,Rur}_32614.shp      delimitación urbana, periurbana y rural del proyecto
  data/vector/*.geojson                     alcaldías, Suelo de Conservación, municipios Edomex
  data/derivados/DEM_30m.tif                elevación (scripts/dem_terrarium.py) para las zonas

Salida (web/public/data/)
  lst_grid.png   LST cuantizada 8 bits   (0 = sin dato; T  = 10 + (v−1)·0.15 °C)
  di_grid.png    DI cuantizado 8 bits    (0 = sin dato; DI =  5 + (v−1)·0.15 °C)
  meta.json      georreferencia, umbrales, estadísticas, histogramas, tabla cruzada UTFVI×DI
  urbano.geojson / periurbano.geojson / rural.geojson   ámbitos del estudio
  unidades.geojson   localidades urbanas (alcaldías y municipios) con estadísticas y población 2020
  alcaldias.geojson  límites de alcaldías (referencia)
  conservacion.geojson  Suelo de Conservación CDMX (contexto)
  humedad.geojson    celdas ERA5-Land con HR
  malla500.geojson   malla de 500 m con LST, UTFVI y DI medios
  anotaciones.geojson  flechas a los focos cálidos principales de las zonas en FLECHAS
  sitios.geojson     zonas de análisis (fichas temáticas) con estadísticas; los sitios de la v0.2
                     se conservan con activo=false (el visor y el mapa estático los ocultan)

Uso:  python scripts/prepare_data.py
"""

from __future__ import annotations

import csv
import json
from pathlib import Path

import geopandas as gpd
import numpy as np
import rasterio
from PIL import Image
from pyproj import Transformer
from rasterio.features import rasterize
from rasterio.warp import Resampling, reproject
from shapely.geometry import LineString, Point, box, mapping
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
RASTER = ROOT / "data" / "LST_SMW_2022_urb.tif"
GEE = ROOT / "data" / "gee"
DER = ROOT / "data" / "derivados"   # UTFVI y DI continuos (GeoTIFF) para QGIS
DEM = DER / "DEM_30m.tif"           # elevación (scripts/dem_terrarium.py)
ERA5 = ROOT / "data" / "era5land" / "hr_2022_primavera_18utc.csv"
AOI = ROOT / "data" / "aoi"
VEC = ROOT / "data" / "vector"
OUT = ROOT / "web" / "public" / "data"
UTM = "EPSG:32614"

Q = 0.15  # °C por nivel de cuantización
LST_OFF = 10.0
DI_OFF = 5.0

# Tabla 1 del artículo (Sobrino e Irakulis, 2020)
UTFVI_UMBRALES = [0.0, 0.005, 0.010, 0.015, 0.020]
UTFVI_ICU = ["Sin efecto", "Débil", "Moderado", "Fuerte", "Muy fuerte", "Extremo"]
UTFVI_ECO = ["Óptimo", "Bueno", "Normal", "Desfavorable", "Muy desfavorable", "Extremo"]
UTFVI_PALETA = ["#2b83ba", "#abdda4", "#fdae61", "#f46d43", "#d7191c", "#7f0000"]
# Tabla 2 del artículo
DI_UMBRALES = [21.0, 24.0, 27.0, 29.0, 32.0]
DI_CLASES = [
    "Sin disconfort",
    "Menos del 50 % siente disconfort",
    "Más del 50 % siente disconfort",
    "La mayoría sufre disconfort",
    "Todos sufren estrés térmico severo",
    "Emergencia médica",
]
DI_PALETA = ["#2b83ba", "#abdda4", "#ffffbf", "#fdae61", "#d7191c", "#7f0000"]
LST_PALETA = ["#0000ff", "#04824b", "#ffff00", "#ffae00", "#ff0000"]  # código LST, min 10 max 45

# Zonas de análisis (fichas temáticas del artículo, dic-2026). Cada zona es la intersección del
# núcleo urbano con unas alcaldías/municipios y un criterio de altitud (DEM_30m.tif):
#   adm     alcaldías o municipios (campo NOMGEO de data/vector)
#   z_min / z_max  altitud mínima / máxima en m s. n. m.
#   lon_max / lat_max  límites geográficos opcionales
# lon/lat: punto de la etiqueta y centro de la cámara del visor.
ZONAS = [
    dict(id="poniente", n=1, nombre="Área montañosa del poniente", tipo="zona · relieve",
         z_min=2350, lon_max=-99.17, lat_max=19.62, lon=-99.262, lat=19.362,
         criterio="núcleo urbano a 2350 m o más, al oeste de 99.17° O (Sierra de las Cruces)"),
    dict(id="centro", n=2, nombre="Zona central", tipo="zona · amortiguamiento",
         adm=["Benito Juárez", "Coyoacán", "Miguel Hidalgo"], excluir="poniente", lon=-99.165, lat=19.368,
         criterio="Benito Juárez, Coyoacán y Miguel Hidalgo, sin la parte montañosa"),
    dict(id="oriente", n=3, nombre="Zona oriente", tipo="zona · planicie lacustre",
         adm=["Iztapalapa", "Iztacalco", "Venustiano Carranza", "Nezahualcóyotl"], z_max=2280, lon=-99.045, lat=19.385,
         criterio="Iztapalapa, Iztacalco, Venustiano Carranza y Nezahualcóyotl bajo 2280 m (sin sierras ni cerros)"),
    dict(id="norte", n=4, nombre="Zona norte", tipo="zona · industrial",
         adm=["Tlalnepantla de Baz", "Azcapotzalco"], z_max=2300, lon=-99.19, lat=19.515,
         criterio="Tlalnepantla de Baz y Azcapotzalco bajo 2300 m (sin la Sierra de Guadalupe)"),
]

# Flechas a los focos cálidos más grandes de una zona (capítulo de la ficha en el visor).
# n: cuántos focos; las flechas apuntan hacia el foco desde fuera, alejándose del centro de la zona.
FLECHAS = {"norte": dict(n=4, largo=1600)}

# Sitios de la v0.2 (centro + radio). Se conservan desactivados por si se retoman:
# cambiar ACTIVAR_SITIOS_V02 a True los vuelve a publicar como activos.
ACTIVAR_SITIOS_V02 = False
SITIOS = [
    dict(id="aeropuerto", nombre="Aeropuerto Internacional", lon=-99.072, lat=19.436, r=1500, tipo="antrópico"),
    dict(id="abasto", nombre="Central de Abasto", lon=-99.091, lat=19.372, r=900, tipo="antrópico"),
    # corredor industrial del norte: franja de 1.2 km sobre el eje Tlalnepantla–Vallejo (más cálida que sus lados)
    dict(id="corredor_norte", nombre="Corredor industrial Tlalnepantla–Vallejo", lon=-99.1825, lat=19.519, r=600, tipo="antrópico",
         linea=[(-99.205, 19.560), (-99.160, 19.478)]),
    dict(id="estrella", nombre="Cerro de la Estrella", lon=-99.088, lat=19.342, r=1200, tipo="natural"),
    dict(id="catarina", nombre="Sierra de Santa Catarina", lon=-99.025, lat=19.322, r=1500, tipo="natural"),
    dict(id="bj_coyoacan", nombre="Benito Juárez · Coyoacán", lon=-99.163, lat=19.357, r=2000, tipo="amortiguamiento"),
    dict(id="chapultepec", nombre="Bosque de Chapultepec", lon=-99.193, lat=19.418, r=1300, tipo="sin estrés"),
    dict(id="iztacalco", nombre="Iztacalco · franja de transición", lon=-99.105, lat=19.395, r=1500, tipo="transición"),
    dict(id="ecatepec", nombre="Ecatepec", lon=-99.050, lat=19.600, r=2000, tipo="sin estrés"),
]


# ---------------------------------------------------------------- utilidades
def r1(x, nd=1):
    return None if x is None or not np.isfinite(x) else round(float(x), nd)


def round_coords(geom, nd=5):
    def rc(c):
        if isinstance(c[0], (list, tuple)):
            return [rc(x) for x in c]
        return [round(c[0], nd), round(c[1], nd)]

    m = mapping(geom)
    return {"type": m["type"], "coordinates": rc(m["coordinates"])}


def write_fc(name: str, feats: list[dict]) -> None:
    p = OUT / name
    p.write_text(json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"  {name:22s} {p.stat().st_size/1024:7.0f} KB  ({len(feats)})")


def quantize(a: np.ndarray, off: float) -> np.ndarray:
    q = np.zeros(a.shape, dtype="uint8")
    ok = np.isfinite(a)
    q[ok] = np.clip(np.round((a[ok] - off) / Q) + 1, 1, 255).astype("uint8")
    return q


def load_on_grid(path: Path, shape, transform, crs) -> np.ndarray:
    """Lee un ráster y lo lleva a la rejilla de referencia (vecino más cercano)."""
    with rasterio.open(path) as s:
        src = s.read(1).astype("float64")
        if s.nodata is not None:
            src[src == s.nodata] = np.nan
        dst = np.full(shape, np.nan)
        reproject(src, dst, src_transform=s.transform, src_crs=s.crs, dst_transform=transform, dst_crs=crs, resampling=Resampling.nearest, src_nodata=np.nan, dst_nodata=np.nan)
    return dst


def classes(a: np.ndarray, umbrales: list[float]) -> np.ndarray:
    c = np.zeros(a.shape, dtype="uint8")
    ok = np.isfinite(a)
    c[ok] = 1 + np.digitize(a[ok], umbrales)
    return c


def main() -> None:
    import sys
    sys.stdout.reconfigure(encoding="utf-8")  # la consola de Windows no muestra ≥, −, etc.
    OUT.mkdir(parents=True, exist_ok=True)
    fuentes = {}

    # ---------- LST (rejilla de referencia)
    with rasterio.open(RASTER) as s:
        lst = s.read(1).astype("float64")
        tr, crs, (H, W), bounds = s.transform, s.crs, (s.height, s.width), s.bounds
    if (GEE / "LST_2022.tif").exists():
        lst = load_on_grid(GEE / "LST_2022.tif", (H, W), tr, crs)
        fuentes["LST"] = "data/gee/LST_2022.tif (exportación GEE)"
    else:
        fuentes["LST"] = "data/LST_SMW_2022_urb.tif"
    valid = np.isfinite(lst)
    v = lst[valid]
    lat_c = (bounds.top + bounds.bottom) / 2
    px_y = abs(tr.e) * 111_320
    px_x = tr.a * 111_320 * np.cos(np.radians(lat_c))
    km2_px = px_x * px_y / 1e6

    # ---------- UTFVI (media en kelvin del área urbana)
    tmean_k = float(v.mean()) + 273.15
    if (GEE / "UTFVI_2022.tif").exists():
        utfvi = load_on_grid(GEE / "UTFVI_2022.tif", (H, W), tr, crs)
        fuentes["UTFVI"] = "data/gee/UTFVI_2022.tif (exportación GEE)"
    else:
        utfvi = (lst + 273.15 - tmean_k) / tmean_k
        fuentes["UTFVI"] = "calculado de LST con la fórmula del código GEE"
    ucls = classes(utfvi, UTFVI_UMBRALES)
    umbrales_c = [round(tmean_k * (1 + u) - 273.15, 2) for u in UTFVI_UMBRALES]

    # ---------- HR y DI
    hr_cells = []
    if (GEE / "HR_2022.tif").exists():
        hr = load_on_grid(GEE / "HR_2022.tif", (H, W), tr, crs)
        hr[~(hr > 0)] = np.nan  # GEE exporta lo enmascarado como 0
        fuentes["HR"] = "data/gee/HR_2022.tif (ERA5-Land vía GEE)"
    else:
        with ERA5.open(encoding="utf-8") as f:
            hr_cells = [dict(lon=float(r["lon"]), lat=float(r["lat"]), hr=float(r["hr"]), ta=float(r["ta"]), td=float(r["td"])) for r in csv.DictReader(f)]
        hr = np.full((H, W), np.nan)
        for c in hr_cells:
            g = box(c["lon"] - 0.05, c["lat"] - 0.05, c["lon"] + 0.05, c["lat"] + 0.05)
            m = rasterize([(g, 1)], out_shape=(H, W), transform=tr, fill=0, dtype="uint8").astype(bool)
            hr[m] = c["hr"]
        fuentes["HR"] = "ERA5-Land horario (Open-Meteo), abr–jun 2022 18 UTC, mediana; scripts/era5_humedad.py"
    if (GEE / "DI_2022.tif").exists():
        di = load_on_grid(GEE / "DI_2022.tif", (H, W), tr, crs)
        fuentes["DI"] = "data/gee/DI_2022.tif (exportación GEE)"
    else:
        di = lst - 0.55 * (1 - 0.01 * hr) * (lst - 14.5)
        fuentes["DI"] = "calculado: LST − 0.55·(1 − 0.01·HR)·(LST − 14.5)"
    di[~valid] = np.nan

    # rásteres continuos para QGIS / mapa estático / paquete de la revista
    DER.mkdir(parents=True, exist_ok=True)
    prof = dict(driver="GTiff", height=H, width=W, count=1, dtype="float32", crs=crs, transform=tr, nodata=np.nan, compress="deflate", predictor=3)
    for nombre, arr in (("UTFVI_2022.tif", np.where(valid, utfvi, np.nan)), ("DI_2022.tif", di)):
        with rasterio.open(DER / nombre, "w", **prof) as dst:
            dst.write(arr.astype("float32"), 1)
    dcls = classes(di, DI_UMBRALES)
    dv = di[valid]
    print(f"LST media {v.mean():.2f} °C · UTFVI umbrales °C {umbrales_c} · DI {np.nanmin(dv):.1f}–{np.nanmax(dv):.1f}")

    Image.fromarray(quantize(lst, LST_OFF), "L").save(OUT / "lst_grid.png", optimize=True)
    Image.fromarray(quantize(di, DI_OFF), "L").save(OUT / "di_grid.png", optimize=True)
    for f in ("lst_grid.png", "di_grid.png"):
        print(f"  {f:22s} {(OUT/f).stat().st_size/1024:7.0f} KB")

    p95, p5 = np.percentile(v, 95), np.percentile(v, 5)  # umbrales de foco cálido / zona fresca

    def stats(mask: np.ndarray) -> dict | None:
        m = mask & valid
        n = int(m.sum())
        if n < 20:
            return None
        t, d = lst[m], di[m]
        uc, dc = ucls[m], dcls[m]
        pct = lambda c: [round(100 * float((c == k).sum()) / n, 1) for k in range(1, 7)]
        return dict(
            n=n,
            km2=r1(n * km2_px),
            lst=r1(t.mean()),
            lst_p10=r1(np.percentile(t, 10)),
            lst_p90=r1(np.percentile(t, 90)),
            lst_max=r1(t.max()),
            dif=r1(t.mean() - v.mean()),
            di=r1(np.nanmean(d)),
            di_p90=r1(np.nanpercentile(d, 90)),
            utfvi=pct(uc),
            dicl=pct(dc),
            icu=r1(sum(pct(uc)[3:])),  # Fuerte + Muy fuerte + Extremo
            di_mayoria=r1(sum(pct(dc)[3:])),  # DI ≥ 27
        )

    # ---------- ámbitos: urbano (con población 2020), periurbano, rural
    def leer(n):
        g = gpd.read_file(AOI / n)
        g["geometry"] = g.geometry.make_valid().buffer(0)
        return g.to_crs(4326)

    urb, peri, rur = leer("Urb_32614.shp"), leer("PeriUrb_32614.shp"), leer("Rur_32614.shp")
    urb_utm = urb.to_crs(UTM)

    def contorno(g, tol):
        """Une los polígonos en un solo contorno: cierra las rendijas entre municipios vecinos
        (±30 m) y quita huecos y fragmentos de menos de 1 km², que en el mapa salían como
        líneas sueltas dentro del polígono."""
        from shapely.geometry import MultiPolygon, Polygon
        u = unary_union(g.to_crs(UTM).geometry.buffer(30)).buffer(-30)
        partes = [Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area >= 1e6])
                  for p in getattr(u, "geoms", [u]) if p.area >= 1e6]
        u = gpd.GeoSeries([MultiPolygon(partes) if len(partes) > 1 else partes[0]], crs=UTM).to_crs(4326).iloc[0]
        return round_coords(u.simplify(tol))

    write_fc("urbano.geojson", [dict(type="Feature", geometry=contorno(urb, 0.0002), properties=dict(nombre="Núcleo urbano"))])
    write_fc("periurbano.geojson", [dict(type="Feature", geometry=contorno(peri, 0.0004), properties=dict(nombre="Periurbano"))])
    write_fc("rural.geojson", [dict(type="Feature", geometry=contorno(rur, 0.0003), properties=dict(nombre="Rural"))])

    feats = []
    for i, r in urb.iterrows():
        m = rasterize([(r.geometry, 1)], out_shape=(H, W), transform=tr, fill=0, dtype="uint8").astype(bool)
        s = stats(m) or {}
        pob = float(r.get("POB1") or 0)
        area = float(urb_utm.geometry.iloc[i].area / 1e6)
        p = r.geometry.representative_point()
        feats.append(
            dict(
                type="Feature",
                geometry=round_coords(r.geometry.simplify(0.0003)),
                properties=dict(nombre=r["NOM_MUN"], ent=r["NOM_ENT"], cvegeo=r["CVEGEO"], pob=int(pob), dens=round(pob / area) if area else None, area=round(area, 1), lx=round(p.x, 5), ly=round(p.y, 5), **s),
            )
        )
    write_fc("unidades.geojson", feats)

    alc = gpd.read_file(VEC / "alcaldias_cdmx.geojson").to_crs(4326)
    write_fc("alcaldias.geojson", [dict(type="Feature", geometry=round_coords(g.simplify(0.0003)), properties=dict(nombre=n)) for g, n in zip(alc.geometry, alc["NOMGEO"])])
    sc = gpd.read_file(VEC / "suelo_conservacion_cdmx.geojson").to_crs(4326)
    region = box(bounds.left - 0.1, bounds.bottom - 0.2, bounds.right + 0.1, bounds.top + 0.1)
    write_fc("conservacion.geojson", [dict(type="Feature", geometry=round_coords(unary_union(sc.geometry).intersection(region).simplify(0.0003)), properties=dict(nombre="Suelo de Conservación"))])

    if hr_cells:
        write_fc(
            "humedad.geojson",
            [dict(type="Feature", geometry=round_coords(box(c["lon"] - 0.05, c["lat"] - 0.05, c["lon"] + 0.05, c["lat"] + 0.05)), properties=dict(hr=round(c["hr"], 1), ta=round(c["ta"], 1), td=round(c["td"], 1))) for c in hr_cells],
        )

    # ---------- malla de 500 m
    to_utm = Transformer.from_crs(4326, UTM, always_xy=True)
    to_geo = Transformer.from_crs(UTM, 4326, always_xy=True)
    rows, cols = np.nonzero(valid)
    x, y = to_utm.transform(tr.c + (cols + 0.5) * tr.a, tr.f + (rows + 0.5) * tr.e)
    CELL = 500
    x0, y0 = np.floor(x.min() / CELL) * CELL, np.floor(y.min() / CELL) * CELL
    ci, cj = ((x - x0) // CELL).astype(int), ((y - y0) // CELL).astype(int)
    nx = ci.max() + 1
    key = cj * nx + ci
    cnt = np.bincount(key)
    s_t = np.bincount(key, weights=lst[rows, cols])
    s_d = np.bincount(key, weights=np.nan_to_num(di[rows, cols]))
    feats = []
    full = (CELL / px_x) * (CELL / px_y)
    for k in np.nonzero(cnt >= 0.25 * full)[0]:
        i, j = k % nx, k // nx
        xs, ys = [x0 + i * CELL, x0 + (i + 1) * CELL], [y0 + j * CELL, y0 + (j + 1) * CELL]
        lo, la = to_geo.transform([xs[0], xs[1], xs[1], xs[0], xs[0]], [ys[0], ys[0], ys[1], ys[1], ys[0]])
        t, d = s_t[k] / cnt[k], s_d[k] / cnt[k]
        u = (t + 273.15 - tmean_k) / tmean_k
        feats.append(
            dict(
                type="Feature",
                geometry={"type": "Polygon", "coordinates": [[[round(a, 5), round(b, 5)] for a, b in zip(lo, la)]]},
                properties=dict(t=round(t, 1), d=round(d, 1), u=int(1 + np.digitize([u], UTFVI_UMBRALES)[0]), dc=int(1 + np.digitize([d], DI_UMBRALES)[0])),
            )
        )
    write_fc("malla500.geojson", feats)

    # ---------- zonas de análisis (fichas temáticas)
    from rasterio.features import shapes
    from scipy import ndimage
    from shapely.geometry import shape as to_shape

    if not DEM.exists():
        raise SystemExit("Falta data/derivados/DEM_30m.tif: ejecute antes  python scripts/dem_terrarium.py")
    with rasterio.open(DEM) as s:
        dem = s.read(1).astype("float64")
    gy, gx = np.gradient(dem, px_y, px_x)
    pend = np.degrees(np.arctan(np.hypot(gx, gy)))
    lon_px = tr.c + (np.arange(W) + 0.5) * tr.a
    lat_px = tr.f + (np.arange(H) + 0.5) * tr.e
    adm = gpd.GeoDataFrame(
        __import__("pandas").concat([alc[["NOMGEO", "geometry"]], gpd.read_file(VEC / "municipios_edomex_zmvm.geojson").to_crs(4326)[["NOMGEO", "geometry"]]]),
        crs=4326,
    )
    min_foco = max(1, round(0.01 / km2_px))  # foco: ≥ 1 ha continua con LST ≥ P95 urbano

    def extra(m: np.ndarray) -> dict:
        t, e = lst[m], dem[m]
        hot = m & (lst >= p95)
        lab, _ = ndimage.label(hot)
        tam = np.bincount(lab.ravel())[1:]
        tam = tam[tam >= min_foco]
        b = np.polyfit(e, t, 1)[0] * 100 if e.std() > 5 else None
        return dict(
            lst_sd=r1(t.std(), 2),
            lst_iqr=r1(np.subtract(*np.percentile(t, [75, 25])), 2),
            focos_pct=r1(100 * hot.sum() / m.sum()),
            focos_n=int(tam.size),
            foco_max_km2=r1(tam.max() * km2_px, 2) if tam.size else 0,
            frescos_pct=r1(100 * (m & (lst <= p5)).sum() / m.sum()),
            elev=round(float(e.mean())),
            elev_p10=round(float(np.percentile(e, 10))),
            elev_p90=round(float(np.percentile(e, 90))),
            pend=r1(pend[m].mean()),
            grad100=r1(b, 2) if b is not None else None,
        )

    def poligono(m: np.ndarray):
        # contorno legible: bloques de 5×5 píxeles (≈150 m), cierre morfológico y sin piezas < 0.25 km²
        k = 5
        hh, ww = H // k * k, W // k * k
        g = m[:hh, :ww].reshape(hh // k, k, ww // k, k).mean(axis=(1, 3)) >= 0.4
        g = ndimage.binary_fill_holes(ndimage.binary_closing(g, iterations=2))
        trk = tr * rasterio.Affine.scale(k)
        polys = [to_shape(gm) for gm, val in shapes(g.astype("uint8"), mask=g, transform=trk) if val == 1]
        u = unary_union(polys)
        parts = getattr(u, "geoms", [u])
        u = unary_union([q for q in parts if q.area / (abs(trk.a * trk.e)) * km2_px * k * k >= 0.25])
        return u.simplify(0.0006)

    masks = {}
    feats = []
    print(f"   zonas: foco = LST ≥ {p95:.1f} °C (P95 urbano), fresco = LST ≤ {p5:.1f} °C (P5)")
    for z in ZONAS:
        m = valid.copy()
        if "adm" in z:
            g = adm[adm.NOMGEO.isin(z["adm"])].geometry
            assert len(g) == len(z["adm"]), (z["id"], z["adm"])
            m &= rasterize([(x, 1) for x in g], out_shape=(H, W), transform=tr, fill=0, dtype="uint8").astype(bool)
        if "z_min" in z:
            m &= dem >= z["z_min"]
        if "z_max" in z:
            m &= dem < z["z_max"]
        if "lon_max" in z:
            m &= lon_px[None, :] < z["lon_max"]
        if "lat_max" in z:
            m &= lat_px[:, None] < z["lat_max"]
        if "excluir" in z:
            m &= ~masks[z["excluir"]]
        masks[z["id"]] = m
        s, x = stats(m), extra(m)
        props = dict(id=z["id"], num=z["n"], nombre=z["nombre"], tipo=z["tipo"], criterio=z["criterio"], activo=True, lon=z["lon"], lat=z["lat"], **s, **x)
        feats.append(dict(type="Feature", geometry=round_coords(poligono(m)), properties=props))
        print(f"   {z['nombre']:30s} {s['km2']:6} km²  LST {s['lst']:5} ({s['dif']:+.1f})  RIC {x['lst_iqr']:4}  DI {s['di']:5}  DI≥27 {s['di_mayoria']:5}%  "
              f"ICU {s['icu']:5}%  focos {x['focos_pct']:4}% ({x['focos_n']})  frescos {x['frescos_pct']:4}%  z {x['elev']} m  grad {x['grad100']}")
    zonas_tot = extra(valid)

    # ---------- flechas a los focos cálidos (anotaciones del visor)
    anot = []
    for zid, cfg in FLECHAS.items():
        z = next(q for q in ZONAS if q["id"] == zid)
        hot = masks[zid] & (lst >= p95)
        lab, _ = ndimage.label(ndimage.binary_dilation(hot, iterations=3))  # une piezas del mismo predio
        lab = lab * hot
        tam = np.bincount(lab.ravel())
        cx0, cy0 = to_utm.transform(z["lon"], z["lat"])
        for k, i in enumerate(np.argsort(-tam[1:])[: cfg["n"]] + 1, start=1):
            rr, cc = np.nonzero(lab == i)
            lon_f, lat_f = tr.c + (cc.mean() + 0.5) * tr.a, tr.f + (rr.mean() + 0.5) * tr.e
            fx, fy = to_utm.transform(lon_f, lat_f)
            d = np.array([fx - cx0, fy - cy0])
            d = d / (np.linalg.norm(d) or 1)
            tip = np.array([fx, fy]) + 260 * d
            tail = np.array([fx, fy]) + cfg["largo"] * d
            rot = lambda v, a: np.array([v[0] * np.cos(a) - v[1] * np.sin(a), v[0] * np.sin(a) + v[1] * np.cos(a)])
            h1, h2 = tip + 330 * rot(d, np.radians(30)), tip + 330 * rot(d, np.radians(-30))
            g = lambda pts: [list(map(lambda c: round(c, 5), to_geo.transform(*q))) for q in pts]
            props = dict(zona=zid, num=k, lst_max=r1(lst[rr, cc].max()), lst=r1(lst[rr, cc].mean()), km2=r1(len(rr) * km2_px, 2))
            anot.append(dict(type="Feature", geometry={"type": "MultiLineString", "coordinates": [g([tail, tip]), g([h1, tip, h2])]}, properties=dict(tipo="flecha", **props)))
            anot.append(dict(type="Feature", geometry={"type": "Point", "coordinates": g([tail])[0]},
                             properties=dict(tipo="etiqueta", dx=round(float(d[0]), 2), dy=round(float(d[1]), 2), **props)))
            print(f"   foco {zid} {k}: {lon_f:.4f}, {lat_f:.4f}  {props['km2']} km²  LST {props['lst']} (máx {props['lst_max']})")
    write_fc("anotaciones.geojson", anot)

    # ---------- sitios de la v0.2 (desactivados)
    for z in SITIOS:
        if "linea" in z:  # franja alrededor de un eje
            eje = LineString([to_utm.transform(x, y) for x, y in z["linea"]])
            circ = gpd.GeoSeries([eje.buffer(z["r"], 24)], crs=UTM).to_crs(4326).iloc[0]
        else:
            cx, cy = to_utm.transform(z["lon"], z["lat"])
            circ = gpd.GeoSeries([Point(cx, cy).buffer(z["r"], 48)], crs=UTM).to_crs(4326).iloc[0]
        m = rasterize([(circ, 1)], out_shape=(H, W), transform=tr, fill=0, dtype="uint8").astype(bool)
        s = stats(m)
        feats.append(dict(type="Feature", geometry=round_coords(circ), properties=dict(id=z["id"], nombre=z["nombre"], tipo=z["tipo"], activo=ACTIVAR_SITIOS_V02, lon=z["lon"], lat=z["lat"], **s)))
        print(f"   {z['nombre']:36s} LST {s['lst']:5} ({s['dif']:+.1f})  DI {s['di']:5}  ICU(F+) {s['icu']:5}%  DI≥27 {s['di_mayoria']:5}%")
    write_fc("sitios.geojson", feats)

    # ---------- tabla cruzada UTFVI × DI (% del área urbana)
    cross = np.zeros((6, 6))
    for a in range(1, 7):
        for b in range(1, 7):
            cross[a - 1, b - 1] = ((ucls == a) & (dcls == b)).sum()
    cross = (100 * cross / valid.sum()).round(2).tolist()

    # ---------- resumen por entidad
    cdmx = np.zeros((H, W), bool)
    edomex = np.zeros((H, W), bool)
    for g, e in zip(urb.geometry, urb["NOM_ENT"]):
        m = rasterize([(g, 1)], out_shape=(H, W), transform=tr, fill=0, dtype="uint8").astype(bool)
        if "Ciudad" in e:
            cdmx |= m
        else:
            edomex |= m

    def hist(a, lo, hi, step):
        b = np.arange(lo, hi + 1e-9, step)
        n, _ = np.histogram(a[np.isfinite(a)], bins=b)
        return dict(bins=[round(x, 2) for x in b.tolist()], n=n.tolist())

    meta = dict(
        version="0.2",
        fuentes=fuentes,
        periodo="Primavera 2022 (21-mar a 21-jun), Landsat 8 C2 L2, nubosidad < 5 %, mediana",
        bounds=[bounds.left, bounds.bottom, bounds.right, bounds.top],
        width=W,
        height=H,
        q=Q,
        lst_off=LST_OFF,
        di_off=DI_OFF,
        resolucion_m=round(px_y),
        t_media=round(float(v.mean()), 2),
        t_media_k=round(tmean_k, 2),
        lst_rango=[r1(v.min()), r1(v.max())],
        lst_pct=[r1(np.percentile(v, q)) for q in (2, 12, 35, 65, 90, 99)],
        di_rango=[r1(np.nanmin(dv)), r1(np.nanmax(dv))],
        di_media=r1(np.nanmean(dv), 2),
        hr_rango=[r1(np.nanmin(hr[valid])), r1(np.nanmax(hr[valid]))],
        utfvi=dict(umbrales=UTFVI_UMBRALES, umbrales_c=umbrales_c, icu=UTFVI_ICU, eco=UTFVI_ECO, paleta=UTFVI_PALETA),
        di_def=dict(umbrales=DI_UMBRALES, clases=DI_CLASES, paleta=DI_PALETA),
        lst_def=dict(paleta=LST_PALETA, min=10, max=45),
        total=dict(**stats(valid), **zonas_tot),
        focos_umbral=r1(p95),
        frescos_umbral=r1(p5),
        dem="Terrarium (AWS Terrain Tiles), z13, remuestreado a 30 m; scripts/dem_terrarium.py",
        cdmx=stats(cdmx),
        edomex=stats(edomex),
        cruce_utfvi_di=cross,
        hist_lst=hist(lst, 12, 46, 0.5),
        hist_di=hist(di, 10, 34, 0.5),
    )
    (OUT / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    print("  meta.json listo")
    print(json.dumps({k: meta[k] for k in ("total", "cdmx", "edomex", "di_rango", "hr_rango")}, ensure_ascii=False))
    print("cruce (filas UTFVI 1-6, columnas DI 1-6):")
    for row in cross:
        print("   ", row)


if __name__ == "__main__":
    main()
