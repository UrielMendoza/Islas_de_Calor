"""
Humedad relativa ERA5-Land para el Índice de Disconfort (DI).

Replica, fuera de Google Earth Engine, el paso del script DI del proyecto:
  ECMWF/ERA5_LAND/MONTHLY_BY_HOUR, filterDate('2022-03-21','2022-06-21'), hour == 18
  -> imágenes mensuales de abril, mayo y junio a las 18 UTC -> mediana
  -> HR (Magnus-Tetens, Alduchov y Eskridge 1996) con Ta y Td de la mediana

Fuente: ERA5-Land horario vía Open-Meteo (https://open-meteo.com, mismo reanálisis y
rejilla de 0.1°). Para cada celda: media mensual de las 18 UTC (abr, may, jun) de Ta y Td,
y mediana de los tres meses, igual que median() sobre la colección mensual.

Salida: data/era5land/hr_2022_primavera_18utc.csv  (lon, lat, ta, td, hr)
Si los autores exportan la HR desde GEE, basta colocarla en data/gee/HR_2022.tif:
prepare_data.py la usará en lugar de esta tabla.
"""

from __future__ import annotations

import csv
import math
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "era5land" / "hr_2022_primavera_18utc.csv"

# Centros de la rejilla ERA5-Land (0.1°) que cubren el ráster con un margen
LONS = [round(-99.4 + 0.1 * i, 1) for i in range(6)]  # -99.4 … -98.9
LATS = [round(19.1 + 0.1 * j, 1) for j in range(8)]  # 19.1 … 19.8
MESES = ["2022-04", "2022-05", "2022-06"]


def magnus(t: float) -> float:
    return math.exp(17.625 * t / (t + 243.04))


def fetch(lats: list[float], lons: list[float]) -> list[dict]:
    r = requests.get(
        "https://archive-api.open-meteo.com/v1/archive",
        params=dict(
            latitude=",".join(map(str, lats)),
            longitude=",".join(map(str, lons)),
            start_date="2022-04-01",
            end_date="2022-06-30",
            hourly="temperature_2m,dew_point_2m",
            models="era5_land",
            timezone="GMT",
        ),
        timeout=120,
    )
    r.raise_for_status()
    d = r.json()
    return d if isinstance(d, list) else [d]


def main() -> None:
    pts = [(la, lo) for la in LATS for lo in LONS]
    rows = []
    for k in range(0, len(pts), 12):
        chunk = pts[k : k + 12]
        res = fetch([p[0] for p in chunk], [p[1] for p in chunk])
        for (la, lo), d in zip(chunk, res):
            h = d["hourly"]
            med = {}
            for var in ("temperature_2m", "dew_point_2m"):
                mensual = []
                for m in MESES:
                    v = [x for t, x in zip(h["time"], h[var]) if t.startswith(m) and t.endswith("T18:00") and x is not None]
                    mensual.append(sum(v) / len(v))
                mensual.sort()
                med[var] = mensual[1]  # mediana de 3 meses
            ta, td = med["temperature_2m"], med["dew_point_2m"]
            hr = max(0.0, min(100.0, 100 * magnus(td) / magnus(ta)))
            rows.append(dict(lon=lo, lat=la, ta=round(ta, 3), td=round(td, 3), hr=round(hr, 3), lon_era=d["longitude"], lat_era=d["latitude"]))
        time.sleep(1)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    hrs = [r["hr"] for r in rows]
    print(f"{len(rows)} celdas · HR {min(hrs):.1f}–{max(hrs):.1f} % -> {OUT}")


if __name__ == "__main__":
    main()
