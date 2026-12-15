"""Modelo de elevación sobre la malla de la LST (30 m) a partir de los mosaicos Terrarium.

Fuente: AWS Terrain Tiles (Mapzen/Tilezen, formato Terrarium), las mismas que usa el visor
para el sombreado. Elevación = R·256 + G + B/256 − 32768 (m). Zoom 13 (~18 m a esta latitud),
remuestreado bilineal a la malla de data/LST_SMW_2022_urb.tif.

Salida: data/derivados/DEM_30m.tif (float32, m s. n. m.). Se usa en prepare_data.py para
delimitar el área montañosa del poniente y describir el relieve de cada zona.

  python scripts/dem_terrarium.py
"""
from __future__ import annotations

import io
import math
import urllib.request
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject

ROOT = Path(__file__).resolve().parents[1]
RASTER = ROOT / "data" / "LST_SMW_2022_urb.tif"
OUT = ROOT / "data" / "derivados" / "DEM_30m.tif"
CACHE = ROOT / "data" / "derivados" / "terrarium"
Z = 13
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"


def tile_xy(lon, lat, z):
    n = 2**z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y


def merc(x, y, z):
    """Esquina noroeste del mosaico (x, y) en EPSG:3857."""
    n = 2**z
    R = 6378137.0
    return (x / n * 2 - 1) * math.pi * R, (1 - y / n * 2) * math.pi * R


def main() -> None:
    import sys
    sys.stdout.reconfigure(encoding="utf-8")
    CACHE.mkdir(parents=True, exist_ok=True)
    with rasterio.open(RASTER) as src:
        b, shape, dst_tr, dst_crs = src.bounds, src.shape, src.transform, src.crs
    x0, y0 = tile_xy(b.left, b.top, Z)
    x1, y1 = tile_xy(b.right, b.bottom, Z)
    xs, ys = range(int(x0), int(x1) + 1), range(int(y0), int(y1) + 1)
    mosaic = np.zeros((256 * len(ys), 256 * len(xs)), "float32")
    for j, ty in enumerate(ys):
        for i, tx in enumerate(xs):
            f = CACHE / f"{Z}_{tx}_{ty}.png"
            if not f.exists():
                req = urllib.request.Request(URL.format(z=Z, x=tx, y=ty), headers={"User-Agent": "islas-de-calor/0.2"})
                f.write_bytes(urllib.request.urlopen(req, timeout=60).read())
            a = np.asarray(Image.open(io.BytesIO(f.read_bytes())).convert("RGB")).astype("float32")
            mosaic[j * 256 : (j + 1) * 256, i * 256 : (i + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    ox, oy = merc(xs[0], ys[0], Z)
    res = 2 * math.pi * 6378137.0 / (256 * 2**Z)
    dem = np.zeros(shape, "float32")
    reproject(mosaic, dem, src_transform=from_origin(ox, oy, res, res), src_crs="EPSG:3857",
              dst_transform=dst_tr, dst_crs=dst_crs, resampling=Resampling.bilinear)
    prof = dict(driver="GTiff", height=shape[0], width=shape[1], count=1, dtype="float32", crs=dst_crs,
                transform=dst_tr, compress="deflate", predictor=3)
    with rasterio.open(OUT, "w", **prof) as d:
        d.write(dem, 1)
    print(f"{len(xs)}×{len(ys)} mosaicos z{Z} → {OUT.name}  {dem.min():.0f}–{dem.max():.0f} m")


if __name__ == "__main__":
    main()
