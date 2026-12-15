"""Figuras para el texto del artículo (Terra Digitalis).

  Figura 1  LST de primavera 2022 en el núcleo urbano con las cuatro zonas de análisis
            y detalle de los focos cálidos de la zona norte.
  Figura 2  Cruce píxel a píxel de las clases UTFVI y DI (% del área del núcleo urbano).

Usa los productos ya generados por prepare_data.py (web/public/data) y el ráster LST.
Salida: docs/articulo/figuras/figura{1,2}.png (300 ppp) y .pdf.

    python scripts/figuras_articulo.py
"""
import json
import math
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patheffects as pe
import numpy as np
import rasterio
from matplotlib.colors import LinearSegmentedColormap
from matplotlib.patches import Rectangle

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "web" / "public" / "data"
OUT = ROOT / "docs" / "articulo" / "figuras"
OUT.mkdir(parents=True, exist_ok=True)

META = json.loads((DATA / "meta.json").read_text(encoding="utf-8"))
AZUL = "#1557d6"
TINTA = "#1d1d1f"
GRIS = "#6b6b6b"

plt.rcParams.update({
    "font.family": "Arial",
    "font.size": 7,
    "axes.linewidth": 0.5,
    "xtick.major.width": 0.4,
    "ytick.major.width": 0.4,
    "xtick.labelsize": 5.5,
    "ytick.labelsize": 5.5,
    "pdf.fonttype": 42,
})
CM = 1 / 2.54
LAT0 = 19.45
ASPECTO = 1 / math.cos(math.radians(LAT0))
HALO = [pe.withStroke(linewidth=2.2, foreground="white")]


def gj(nombre):
    return json.loads((DATA / nombre).read_text(encoding="utf-8"))["features"]


def anillos(geom):
    t = geom["type"]
    if t == "Polygon":
        return [geom["coordinates"][0]]
    if t == "MultiPolygon":
        return [p[0] for p in geom["coordinates"]]
    return []


def lineas(geom):
    t = geom["type"]
    if t == "LineString":
        return [geom["coordinates"]]
    if t == "MultiLineString":
        return geom["coordinates"]
    return []


def contorno(ax, feats, **kw):
    for f in feats:
        for r in anillos(f["geometry"]):
            a = np.asarray(r)
            ax.plot(a[:, 0], a[:, 1], **kw)


def zonas_contorno(ax, zonas, lw=0.9):
    for f in zonas:
        for r in anillos(f["geometry"]):
            a = np.asarray(r)
            ax.plot(a[:, 0], a[:, 1], color="white", lw=lw + 1.6, alpha=0.9, solid_joinstyle="round", zorder=4)
            ax.plot(a[:, 0], a[:, 1], color=AZUL, lw=lw, solid_joinstyle="round", zorder=5)


def barra_escala(ax, km, x0, y0, alto=0.0035):
    """Barra de escala en un eje lon/lat; x0, y0 en grados."""
    dlon = km / (111.32 * math.cos(math.radians(y0)))
    ax.add_patch(Rectangle((x0, y0), dlon / 2, alto, fc=TINTA, ec=TINTA, lw=0.4, zorder=8))
    ax.add_patch(Rectangle((x0 + dlon / 2, y0), dlon / 2, alto, fc="white", ec=TINTA, lw=0.4, zorder=8))
    for x, t in ((x0, "0"), (x0 + dlon, f"{km:g} km")):
        ax.text(x, y0 + alto * 1.8, t, ha="center", va="bottom", fontsize=5.5, color=TINTA, path_effects=HALO, zorder=8)


def norte(ax, x, y, h=0.035):
    ax.annotate("", xy=(x, y + h), xytext=(x, y), arrowprops=dict(arrowstyle="-|>", lw=0.8, color=TINTA, mutation_scale=7), zorder=8)
    ax.text(x, y + h * 1.15, "N", ha="center", va="bottom", fontsize=6.5, fontweight="bold", color=TINTA, path_effects=HALO, zorder=8)


def ejes_geo(ax, paso):
    ax.set_aspect(ASPECTO)
    x0, x1 = ax.get_xlim()
    y0, y1 = ax.get_ylim()
    xs = np.arange(math.ceil(x0 / paso) * paso, x1, paso)
    ys = np.arange(math.ceil(y0 / paso) * paso, y1, paso)
    ax.set_xticks(xs)
    ax.set_yticks(ys)
    ax.set_xticklabels([f"{abs(v):.2f}° O" for v in xs])
    ax.set_yticklabels([f"{v:.2f}° N" for v in ys], rotation=90, va="center")
    ax.tick_params(length=2, pad=1.5, colors=GRIS)
    for s in ax.spines.values():
        s.set_color("#999999")


# ------------------------------------------------------------------ Figura 1
def figura1():
    with rasterio.open(ROOT / "data" / "LST_SMW_2022_urb.tif") as r:
        lst = r.read(1).astype("float32")
        b = r.bounds
    lst[~np.isfinite(lst)] = np.nan
    lst[lst < -50] = np.nan
    ext = (b.left, b.right, b.bottom, b.top)

    ld = META["lst_def"]
    cmap = LinearSegmentedColormap.from_list("lst", ld["paleta"])
    cmap.set_bad((0, 0, 0, 0))

    zonas = sorted([f for f in gj("sitios.geojson") if f["properties"].get("num")], key=lambda f: f["properties"]["num"])
    urbano = gj("urbano.geojson")
    anot = [f for f in gj("anotaciones.geojson") if f["properties"].get("zona") == "norte"]

    fig = plt.figure(figsize=(16 * CM, 10.6 * CM))
    gs = fig.add_gridspec(2, 2, width_ratios=[1.0, 1.02], height_ratios=[1, 0.13], wspace=0.16, hspace=0.12,
                          left=0.055, right=0.985, top=0.965, bottom=0.03)
    ax = fig.add_subplot(gs[:, 0])
    bx = fig.add_subplot(gs[0, 1])
    cx = fig.add_subplot(gs[1, 1])

    # (a) núcleo urbano completo
    ax.imshow(lst, extent=ext, cmap=cmap, vmin=ld["min"], vmax=ld["max"], interpolation="nearest", zorder=1)
    contorno(ax, urbano, color="#555555", lw=0.35, zorder=3)
    zonas_contorno(ax, zonas)
    for f in zonas:
        p = f["properties"]
        ax.plot(p["lon"], p["lat"], "o", ms=8.5, mfc=AZUL, mec="white", mew=0.9, zorder=7)
        ax.text(p["lon"], p["lat"], str(p["num"]), ha="center", va="center", color="white", fontsize=6.5, fontweight="bold", zorder=8)
    zx0, zx1, zy0, zy1 = -99.245, -99.125, 19.455, 19.605
    ax.add_patch(Rectangle((zx0, zy0), zx1 - zx0, zy1 - zy0, fill=False, ec=TINTA, lw=0.7, ls=(0, (3, 1.5)), zorder=6))
    ax.text(zx1 - 0.003, zy1 - 0.004, "b", ha="right", va="top", fontsize=7, fontweight="bold", color=TINTA, path_effects=HALO, zorder=8)
    ax.set_xlim(b.left - 0.005, b.right + 0.005)
    ax.set_ylim(b.bottom - 0.005, b.top + 0.005)
    ejes_geo(ax, 0.1)
    barra_escala(ax, 10, b.left + 0.01, b.bottom + 0.012)
    norte(ax, b.right - 0.025, b.top - 0.06)
    ax.text(0.02, 0.985, "a", transform=ax.transAxes, ha="left", va="top", fontsize=9, fontweight="bold", path_effects=HALO)

    # (b) detalle zona norte
    bx.imshow(lst, extent=ext, cmap=cmap, vmin=ld["min"], vmax=ld["max"], interpolation="nearest", zorder=1)
    contorno(bx, urbano, color="#555555", lw=0.5, zorder=3)
    zonas_contorno(bx, [f for f in zonas if f["properties"]["id"] == "norte"], lw=1.2)
    for f in anot:
        p = f["properties"]
        if p.get("tipo") == "flecha":
            for ln in lineas(f["geometry"]):
                a = np.asarray(ln)
                bx.plot(a[:, 0], a[:, 1], color="white", lw=3.2, solid_capstyle="round", zorder=6)
                bx.plot(a[:, 0], a[:, 1], color=TINTA, lw=1.3, solid_capstyle="round", zorder=7)
    for f in anot:
        p = f["properties"]
        if p.get("tipo") == "etiqueta":
            x, y = f["geometry"]["coordinates"]
            ha = "left" if p["dx"] > 0.3 else "right" if p["dx"] < -0.3 else "center"
            va = "bottom" if p["dy"] > 0.3 else "top" if p["dy"] < -0.3 else "center"
            bx.text(x + 0.0015 * p["dx"], y + 0.0015 * p["dy"], f"{p['num']}", ha=ha, va=va, fontsize=7, fontweight="bold",
                    color=TINTA, path_effects=HALO, zorder=8)
    bx.set_xlim(zx0, zx1)
    bx.set_ylim(zy0, zy1)
    ejes_geo(bx, 0.05)
    barra_escala(bx, 2, zx0 + 0.006, zy0 + 0.006, alto=0.0012)
    bx.text(0.03, 0.97, "b", transform=bx.transAxes, ha="left", va="top", fontsize=9, fontweight="bold", path_effects=HALO)
    bx.text(0.03, 0.905, "Zona 4 · norte", transform=bx.transAxes, ha="left", va="top", fontsize=6, color=AZUL,
            fontweight="bold", path_effects=HALO)

    # barra de color + clave
    cx.set_axis_off()
    cax = cx.inset_axes([0.0, 0.62, 1.0, 0.22])
    sm = plt.cm.ScalarMappable(cmap=cmap, norm=plt.Normalize(ld["min"], ld["max"]))
    cb = fig.colorbar(sm, cax=cax, orientation="horizontal")
    cb.outline.set_linewidth(0.4)
    cb.set_ticks(range(10, 46, 5))
    cb.ax.tick_params(labelsize=5.5, length=2, pad=1)
    cb.ax.set_title("LST (°C)", fontsize=6, pad=2, loc="left")
    cx.plot([0.0, 0.06], [0.12, 0.12], color="white", lw=2.6, transform=cx.transAxes, clip_on=False)
    cx.plot([0.0, 0.06], [0.12, 0.12], color=AZUL, lw=1.0, transform=cx.transAxes, clip_on=False)
    cx.text(0.08, 0.12, "Zona de análisis (1 poniente, 2 centro, 3 oriente, 4 norte)", transform=cx.transAxes, va="center", fontsize=5.8)

    for ext_ in ("png", "pdf"):
        fig.savefig(OUT / f"figura1.{ext_}", dpi=300)
    plt.close(fig)


# ------------------------------------------------------------------ Figura 2
def figura2():
    m = np.array(META["cruce_utfvi_di"], dtype=float)   # filas UTFVI, columnas DI, % del área
    ufil = META["utfvi"]["icu"]
    upal = META["utfvi"]["paleta"]
    uu = META["utfvi"]["umbrales"]
    urng = [f"< {uu[0]:.3f}"] + [f"{uu[i]:.3f}–{uu[i + 1]:.3f}" for i in range(len(uu) - 1)] + [f"> {uu[-1]:.3f}"]
    du = META["di_def"]["umbrales"]
    dpal = META["di_def"]["paleta"]
    dcol = [f"< {du[0]:g}"] + [f"{du[i]:g}–{du[i + 1]:g}" for i in range(len(du) - 1)] + [f"> {du[-1]:g}"]

    cmap = LinearSegmentedColormap.from_list("gris", ["#f4f4f4", "#3a3a3a"])
    fig = plt.figure(figsize=(16 * CM, 7.4 * CM))
    ax = fig.add_axes([0.25, 0.17, 0.60, 0.66])
    n = m.shape[0]
    vmax = m.max()
    for i in range(n):
        for j in range(n):
            v = m[i, j]
            if v <= 0.005:
                ax.add_patch(Rectangle((j, i), 1, 1, fc="white", ec="#e2e2e2", lw=0.5))
                continue
            c = cmap(math.sqrt(v / vmax))
            ax.add_patch(Rectangle((j + 0.03, i + 0.03), 0.94, 0.94, fc=c, ec="white", lw=1.0))
            lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]
            ax.text(j + 0.5, i + 0.5, f"{v:.1f}" if v >= 0.1 else "<0.1", ha="center", va="center", fontsize=6.5,
                    color="white" if lum < 0.5 else TINTA)
    ax.add_patch(Rectangle((2, 0), 1, 1, fill=False, ec=TINTA, lw=1.4, zorder=5))
    ax.set_xlim(0, n)
    ax.set_ylim(n, 0)
    ax.set_xticks([])
    ax.set_yticks([])
    for s in ax.spines.values():
        s.set_visible(False)

    # rótulos de filas (UTFVI) con su color de clase
    for i in range(n):
        ax.add_patch(Rectangle((-0.32, i + 0.3), 0.22, 0.4, fc=upal[i], ec="none", clip_on=False))
        ax.text(-0.42, i + 0.5, f"{ufil[i]}  ({urng[i]})", ha="right", va="center", fontsize=6.2)
        ax.text(n + 0.15, i + 0.5, f"{m[i].sum():.1f}", ha="left", va="center", fontsize=6.2, color=GRIS)
    # rótulos de columnas (DI)
    for j in range(n):
        ax.add_patch(Rectangle((j + 0.3, -0.32), 0.4, 0.22, fc=dpal[j], ec="#bbbbbb", lw=0.3, clip_on=False))
        ax.text(j + 0.5, -0.42, dcol[j], ha="center", va="bottom", fontsize=6.2)
        t = m[:, j].sum()
        ax.text(j + 0.5, n + 0.12, f"{t:.1f}" if t >= 0.1 or t == 0 else "<0.1", ha="center", va="top", fontsize=6.2, color=GRIS)
    ax.text(n / 2, -0.95, "DI (°C)", ha="center", va="bottom", fontsize=7, fontweight="bold")
    ax.text(-0.42, -0.42, "UTFVI · efecto de isla de calor", ha="right", va="bottom", fontsize=7, fontweight="bold")
    ax.text(n + 0.15, -0.42, "Total", ha="left", va="bottom", fontsize=6.2, color=GRIS)
    ax.text(-0.42, n + 0.12, "Total", ha="right", va="top", fontsize=6.2, color=GRIS)

    for ext_ in ("png", "pdf"):
        fig.savefig(OUT / f"figura2.{ext_}", dpi=300, bbox_inches="tight", pad_inches=0.04)
    plt.close(fig)


if __name__ == "__main__":
    figura1()
    figura2()
    print("figuras en", OUT)
