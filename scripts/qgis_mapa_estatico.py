"""
MAPA ESTÁTICO A3 (Terra Digitalis) con QGIS
============================================
Genera un proyecto de QGIS con el diseño de impresión y exporta el PDF vectorial.

    "C:\\Program Files\\QGIS 3.40.14\\bin\\python-qgis-ltr.bat" scripts/qgis_mapa_estatico.py

Salidas (docs/articulo/mapa_estatico/):
    ZMVM_calor_urbano_2022.qgz        proyecto editable (rutas relativas)
    ZMVM_calor_urbano_2022_A3.pdf     PDF vectorial, 300 dpi, A3 horizontal
    ZMVM_calor_urbano_2022_A3.png     vista previa

Requiere haber ejecutado scripts/prepare_data.py (crea data/derivados/UTFVI_2022.tif
y DI_2022.tif). Autores y afiliaciones en las constantes AUTORES, AUTORES_SUP y AFILIACION.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

from qgis.core import (
    Qgis,
    QgsApplication,
    QgsColorRampLegendNodeSettings,
    QgsColorRampShader,
    QgsCoordinateReferenceSystem,
    QgsCoordinateTransform,
    QgsFillSymbol,
    QgsLayerTreeLayer,
    QgsLayout,
    QgsLayoutExporter,
    QgsLayoutItemLabel,
    QgsLayoutItemLegend,
    QgsLayoutItemMap,
    QgsLayoutItemMapGrid,
    QgsLayoutItemMapOverview,
    QgsLayoutItemPage,
    QgsLayoutItemPicture,
    QgsLayoutItemScaleBar,
    QgsLayoutItemShape,
    QgsLayoutMeasurement,
    QgsLayoutPoint,
    QgsLayoutSize,
    QgsLegendStyle,
    QgsSimpleLineSymbolLayer,
    QgsPointXY,
    QgsMapLayerLegendUtils,
    QgsLineSymbol,
    QgsPalLayerSettings,
    QgsPrintLayout,
    QgsProject,
    QgsRasterLayer,
    QgsRasterShader,
    QgsRectangle,
    QgsSingleBandPseudoColorRenderer,
    QgsSingleSymbolRenderer,
    QgsTextBackgroundSettings,
    QgsTextBufferSettings,
    QgsTextFormat,
    QgsUnitTypes,
    QgsVectorLayer,
    QgsVectorLayerSimpleLabeling,
)
from qgis.PyQt.QtCore import QSizeF, Qt
from qgis.PyQt.QtGui import QColor, QFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "articulo" / "mapa_estatico"
NOMBRE = "ZMVM_calor_urbano_2022"
META = json.loads((ROOT / "web" / "public" / "data" / "meta.json").read_text(encoding="utf-8"))

AUTORES = "Griselda Berenice Hernández Cruz, Uriel de Jesús Mendoza Castillo, Erik de Valle Salgado y Oliver Xavier López Corona"
AUTORES_SUP = "Griselda Berenice Hernández Cruz¹, Uriel de Jesús Mendoza Castillo², Erik de Valle Salgado¹ y Oliver Xavier López Corona³"
AFILIACION = ("¹ Facultad de Ingeniería · ² Instituto de Geografía · ³ Instituto de Investigaciones en Matemáticas Aplicadas y en Sistemas (IIMAS) · "
              "Universidad Nacional Autónoma de México")

FUENTE = "Segoe UI"
TINTA = QColor("#1d1b18")
GRIS = QColor("#5a564f")

# ---------------------------------------------------------------- geometría de la hoja (mm)
PAGE_W, PAGE_H = 420, 297          # A3 horizontal
MARCO = 10                          # marco de 1 cm
ESCALA = 340_000
MAP_W, MAP_H = 120, 184
MAP_X = [20, 152, 284]
MAP_Y = 46
CRS = QgsCoordinateReferenceSystem("EPSG:32614")


def fmt(size: float, bold: bool = False, color: QColor = TINTA, italic: bool = False) -> QgsTextFormat:
    f = QgsTextFormat()
    font = QFont(FUENTE)
    font.setBold(bold)
    font.setItalic(italic)
    f.setFont(font)
    f.setSize(size)
    f.setSizeUnit(Qgis.RenderUnit.Points)
    f.setColor(color)
    return f


# ---------------------------------------------------------------- capas
def raster(path: Path, nombre: str) -> QgsRasterLayer:
    lyr = QgsRasterLayer(str(path), nombre)
    assert lyr.isValid(), path
    return lyr


def pseudocolor(lyr: QgsRasterLayer, items, discreto: bool, legend: QgsColorRampLegendNodeSettings | None = None):
    sh = QgsColorRampShader(items[0].value, items[-1].value if math.isfinite(items[-1].value) else items[-2].value)
    sh.setColorRampType(QgsColorRampShader.Discrete if discreto else QgsColorRampShader.Interpolated)
    sh.setColorRampItemList(items)
    if legend is not None:
        sh.setLegendSettings(legend)
    rs = QgsRasterShader()
    rs.setRasterShaderFunction(sh)
    r = QgsSingleBandPseudoColorRenderer(lyr.dataProvider(), 1, rs)
    lyr.setRenderer(r)


def capa_lst() -> QgsRasterLayer:
    lyr = raster(ROOT / "data" / "LST_SMW_2022_urb.tif", "LST (°C)")
    pal = META["lst_def"]["paleta"]
    lo, hi = META["lst_def"]["min"], META["lst_def"]["max"]
    items = [QgsColorRampShader.ColorRampItem(lo + (hi - lo) * i / (len(pal) - 1), QColor(c), f"{lo + (hi - lo) * i / (len(pal) - 1):g}") for i, c in enumerate(pal)]
    ls = QgsColorRampLegendNodeSettings()
    ls.setUseContinuousLegend(True)
    ls.setOrientation(Qt.Horizontal)
    ls.setMinimumLabel(f"≤ {lo:g} °C")
    ls.setMaximumLabel(f"≥ {hi:g} °C")
    pseudocolor(lyr, items, False, ls)
    return lyr


def capa_clases(path: Path, nombre: str, umbrales, colores, etiquetas) -> QgsRasterLayer:
    lyr = raster(path, nombre)
    lims = list(umbrales) + [float("inf")]
    items = [QgsColorRampShader.ColorRampItem(v, QColor(c), e) for v, c, e in zip(lims, colores, etiquetas)]
    pseudocolor(lyr, items, True)
    return lyr


def vector(path: Path, nombre: str, simbolo: dict, linea: bool = False) -> QgsVectorLayer:
    lyr = QgsVectorLayer(str(path), nombre, "ogr")
    assert lyr.isValid(), path
    sym = QgsLineSymbol.createSimple(simbolo) if linea else QgsFillSymbol.createSimple(simbolo)
    lyr.setRenderer(QgsSingleSymbolRenderer(sym))
    return lyr


def rango(u, i, d=3, suf=""):
    if i == 0:
        return f"< {u[0]:.{d}f}{suf}"
    if i == len(u):
        return f"≥ {u[-1]:.{d}f}{suf}"
    return f"{u[i - 1]:.{d}f}–{u[i]:.{d}f}{suf}"


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    proj = QgsProject.instance()
    proj.clear()
    proj.setCrs(CRS)
    proj.setTitle("Calor urbano en la ZMVM · LST, UTFVI y DI · primavera 2022")
    md = proj.metadata()
    md.setTitle("Temperatura de superficie, isla de calor y disconfort térmico en el núcleo urbano de la ZMVM, primavera de 2022")
    md.setAbstract(
        "LST de Landsat 8 (método Statistical Mono-Window), índice de varianza del campo térmico urbano (UTFVI) "
        "e índice de disconfort de Thom (DI, con humedad relativa de ERA5-Land) para el núcleo urbano de la "
        "Zona Metropolitana del Valle de México, 21 de marzo a 21 de junio de 2022. Resolución 30 m."
    )
    md.setAuthor(AUTORES)
    md.setLanguage("spa")
    md.setKeywords({"palabras clave": ["isla de calor urbana", "LST", "UTFVI", "índice de disconfort", "Landsat 8", "ZMVM"]})
    proj.setMetadata(md)

    u = META["utfvi"]
    d = META["di_def"]
    lst = capa_lst()
    utfvi = capa_clases(
        ROOT / "data" / "derivados" / "UTFVI_2022.tif",
        "UTFVI",
        u["umbrales"],
        u["paleta"],
        [f"{a} · {b}  ({rango(u['umbrales'], i)})" for i, (a, b) in enumerate(zip(u["icu"], u["eco"]))],
    )
    di = capa_clases(
        ROOT / "data" / "derivados" / "DI_2022.tif",
        "DI (°C)",
        d["umbrales"],
        d["paleta"],
        [f"{c}  ({rango(d['umbrales'], i, 0)})" for i, c in enumerate(d["clases"])],
    )
    peri = vector(ROOT / "data" / "aoi" / "PeriUrb_32614.shp", "Periurbano (excluido del análisis)", {"color": "#e9e7e2", "outline_style": "no"})
    rur = vector(ROOT / "data" / "aoi" / "Rur_32614.shp", "Rural (excluido del análisis)", {"color": "#dfe6d8", "outline_style": "no"})
    alc = vector(ROOT / "data" / "vector" / "alcaldias_cdmx.geojson", "Límite de alcaldía o municipio", {"color": "#5a564f", "width": "0.12", "line_style": "dash"}, True)
    mun = vector(ROOT / "data" / "vector" / "municipios_edomex_zmvm.geojson", "Municipios Edomex", {"color": "#5a564f", "width": "0.12", "line_style": "dash"}, True)
    urb = vector(ROOT / "web" / "public" / "data" / "urbano.geojson", "Núcleo urbano (área de estudio)", {"color": "0,0,0,0", "outline_color": "#1d1b18", "outline_width": "0.35"})
    loc = vector(ROOT / "web" / "public" / "data" / "unidades.geojson", "Localidades urbanas", {"color": "0,0,0,0", "outline_style": "no"})

    # etiquetas de localidades
    pal = QgsPalLayerSettings()
    pal.fieldName = "nombre"
    pal.placement = Qgis.LabelPlacement.OverPoint
    pal.geometryGeneratorEnabled = True
    pal.geometryGenerator = 'make_point("lx", "ly")'
    pal.geometryGeneratorType = Qgis.GeometryType.Point
    tf = fmt(5.2, color=QColor("#1d1b18"))
    buf = QgsTextBufferSettings()
    buf.setEnabled(True)
    buf.setSize(0.55)
    buf.setColor(QColor(255, 255, 255, 220))
    tf.setBuffer(buf)
    pal.setFormat(tf)
    pal.autoWrapLength = 12
    loc.setLabeling(QgsVectorLayerSimpleLabeling(pal))
    loc.setLabelsEnabled(True)

    # zonas de análisis (fichas temáticas): 1 poniente, 2 centro, 3 oriente, 4 norte.
    # Los sitios de la v0.2 siguen en sitios.geojson con activo = false y no se dibujan.
    ej = vector(ROOT / "web" / "public" / "data" / "sitios.geojson", "Zonas de análisis (1–4)",
                {"color": "0,0,0,0", "outline_color": "#1557d6", "outline_width": "0.45", "outline_style": "dash"})
    ej.setSubsetString("\"activo\" AND \"num\" IS NOT NULL")
    # borde blanco suave bajo la línea azul para que se distinga sobre las clases azules del UTFVI
    halo = QgsSimpleLineSymbolLayer(QColor(255, 255, 255, 190), 0.95)
    ej.renderer().symbol().insertSymbolLayer(0, halo)

    for lyr in (lst, utfvi, di, peri, rur, alc, mun, urb, loc, ej):
        proj.addMapLayer(lyr)

    # ---------------------------------------------------------------- diseño
    lay = QgsPrintLayout(proj)
    lay.initializeDefaults()
    lay.setName("A3")
    lay.pageCollection().page(0).setPageSize(QgsLayoutSize(PAGE_W, PAGE_H))
    proj.layoutManager().addLayout(lay)

    def label(texto, x, y, w, h, f, halign=Qt.AlignLeft, valign=Qt.AlignTop):
        it = QgsLayoutItemLabel(lay)
        it.setText(texto)
        it.setTextFormat(f)
        it.setHAlign(halign)
        it.setVAlign(valign)
        it.setMarginX(0)
        it.setMarginY(0)
        lay.addLayoutItem(it)
        it.attemptMove(QgsLayoutPoint(x, y))
        it.attemptResize(QgsLayoutSize(w, h))
        return it

    # marco de 1 cm
    marco = QgsLayoutItemShape(lay)
    marco.setShapeType(QgsLayoutItemShape.Rectangle)
    marco.setSymbol(QgsFillSymbol.createSimple({"color": "0,0,0,0", "outline_color": "#1d1b18", "outline_width": "0.5"}))
    lay.addLayoutItem(marco)
    marco.attemptMove(QgsLayoutPoint(MARCO, MARCO))
    marco.attemptResize(QgsLayoutSize(PAGE_W - 2 * MARCO, PAGE_H - 2 * MARCO))

    # título
    label(
        "Temperatura de superficie, isla de calor y disconfort térmico\nen el núcleo urbano de la Zona Metropolitana del Valle de México, primavera de 2022",
        20, 14, 250, 14, fmt(13, bold=True),
    )
    label(
        "Land surface temperature, urban heat island and thermal discomfort in the urban core of the Mexico City Metropolitan Area, spring 2022",
        20, 28.4, 250, 5, fmt(7.5, italic=True, color=GRIS),
    )
    label(AUTORES_SUP, 20, 32.4, 250, 4.5, fmt(7, color=TINTA))
    label(AFILIACION, 20, 36.0, 250, 4, fmt(6.2, color=GRIS))
    t = META["total"]
    sin = META["cruce_utfvi_di"][0]
    lectura = (
        "Cómo leer el mapa. (a) La LST es la temperatura de la superficie, no la del aire. "
        f"(b) El UTFVI compara cada píxel con la LST media del núcleo urbano ({META['t_media']:.1f} °C) y mide el efecto de isla de calor. "
        "(c) El DI combina la LST con la humedad relativa y se interpreta como efecto sobre la población. "
        f"El {sin[2] / sum(sin) * 100:.0f} % del área sin efecto de isla de calor está en la clase de DI en que más del 50 % de la población siente disconfort. "
        "Los números 1 a 4 señalan las zonas de análisis (ver clave)."
    )
    # el texto de lectura va bajo las leyendas de los paneles b y c (ver más abajo)

    # mapas
    paneles = [
        ("a) Temperatura de superficie terrestre (LST)", lst),
        ("b) Efecto de isla de calor (UTFVI)", utfvi),
        ("c) Índice de disconfort de Thom (DI)", di),
    ]
    rect_urb = QgsRectangle(464742, 2121712, 503887, 2181588)
    cx, cy = rect_urb.center().x(), rect_urb.center().y()
    ew, eh = MAP_W * ESCALA / 1000, MAP_H * ESCALA / 1000
    mapas = []
    for i, (titulo, capa) in enumerate(paneles):
        x = MAP_X[i]
        label(titulo, x, MAP_Y - 5.2, MAP_W, 4.5, fmt(8, bold=True))
        m = QgsLayoutItemMap(lay)
        m.setCrs(CRS)
        lay.addLayoutItem(m)
        m.attemptMove(QgsLayoutPoint(x, MAP_Y))
        m.attemptResize(QgsLayoutSize(MAP_W, MAP_H))
        m.setLayers([ej, loc, urb, alc, mun, capa, rur, peri])
        m.setKeepLayerSet(True)
        m.setExtent(QgsRectangle(cx - ew / 2, cy - eh / 2, cx + ew / 2, cy + eh / 2))
        m.setScale(ESCALA)
        m.setFrameEnabled(True)
        m.setFrameStrokeWidth(QgsLayoutMeasurement(0.3))
        m.setBackgroundColor(QColor("#ffffff"))

        # cuadrícula UTM (m) cada 10 km
        g = QgsLayoutItemMapGrid("UTM 14N", m)
        m.grids().addGrid(g)
        g.setCrs(CRS)
        g.setIntervalX(10_000)
        g.setIntervalY(10_000)
        g.setStyle(QgsLayoutItemMapGrid.Solid)
        g.setGridLineColor(QColor(0, 0, 0, 55))
        g.setGridLineWidth(0.1)
        g.setFrameStyle(QgsLayoutItemMapGrid.ExteriorTicks)
        g.setFrameWidth(1.2)
        g.setFramePenSize(0.2)
        g.setAnnotationEnabled(True)
        g.setAnnotationFormat(QgsLayoutItemMapGrid.Decimal)
        g.setAnnotationPrecision(0)
        g.setAnnotationTextFormat(fmt(5, color=GRIS))
        g.setAnnotationFrameDistance(0.8)
        for side in (QgsLayoutItemMapGrid.Left, QgsLayoutItemMapGrid.Bottom):
            g.setAnnotationDisplay(QgsLayoutItemMapGrid.ShowAll, side)
            g.setAnnotationPosition(QgsLayoutItemMapGrid.OutsideMapFrame, side)
        for side in (QgsLayoutItemMapGrid.Right, QgsLayoutItemMapGrid.Top):
            g.setAnnotationDisplay(QgsLayoutItemMapGrid.HideAll, side)
            g.setFrameSideFlag(QgsLayoutItemMapGrid.FrameRight if side == QgsLayoutItemMapGrid.Right else QgsLayoutItemMapGrid.FrameTop, False)
        g.setAnnotationDirection(QgsLayoutItemMapGrid.VerticalDescending, QgsLayoutItemMapGrid.Left)
        g.setAnnotationDirection(QgsLayoutItemMapGrid.Horizontal, QgsLayoutItemMapGrid.Bottom)

        # coordenadas geográficas cada 0.1°, en el borde interior
        gg = QgsLayoutItemMapGrid("Geográficas", m)
        m.grids().addGrid(gg)
        gg.setCrs(QgsCoordinateReferenceSystem("EPSG:4326"))
        gg.setIntervalX(0.1)
        gg.setIntervalY(0.1)
        gg.setStyle(QgsLayoutItemMapGrid.FrameAnnotationsOnly)
        gg.setFrameStyle(QgsLayoutItemMapGrid.InteriorTicks)
        gg.setFrameWidth(1.5)
        gg.setFramePenSize(0.2)
        gg.setFramePenColor(TINTA)
        gg.setAnnotationEnabled(True)
        gg.setAnnotationFormat(QgsLayoutItemMapGrid.DegreeMinute)
        gg.setAnnotationPrecision(0)
        gg.setAnnotationTextFormat(fmt(4.8, color=GRIS))
        gg.setAnnotationFrameDistance(1.8)
        for side in (QgsLayoutItemMapGrid.Top, QgsLayoutItemMapGrid.Right):
            gg.setAnnotationDisplay(QgsLayoutItemMapGrid.ShowAll, side)
            gg.setAnnotationPosition(QgsLayoutItemMapGrid.InsideMapFrame, side)
        for side in (QgsLayoutItemMapGrid.Left, QgsLayoutItemMapGrid.Bottom):
            gg.setAnnotationDisplay(QgsLayoutItemMapGrid.HideAll, side)
        gg.setAnnotationDirection(QgsLayoutItemMapGrid.Horizontal, QgsLayoutItemMapGrid.Top)
        gg.setAnnotationDirection(QgsLayoutItemMapGrid.VerticalDescending, QgsLayoutItemMapGrid.Right)
        # número de cada zona (círculo oscuro con dígito blanco en el punto de etiqueta lon/lat)
        ext = m.extent()
        tr_ej = QgsCoordinateTransform(ej.crs(), CRS, proj)
        for f in ej.getFeatures():
            num = str(f["num"])
            top = tr_ej.transform(QgsPointXY(f["lon"], f["lat"]))
            D = 3.6
            px = x + (top.x() - ext.xMinimum()) / ext.width() * MAP_W
            py = MAP_Y + (ext.yMaximum() - top.y()) / ext.height() * MAP_H
            c = QgsLayoutItemShape(lay)
            c.setShapeType(QgsLayoutItemShape.Ellipse)
            c.setSymbol(QgsFillSymbol.createSimple({"color": "#1557d6", "outline_color": "#ffffff", "outline_width": "0.3"}))
            lay.addLayoutItem(c)
            c.attemptMove(QgsLayoutPoint(px - D / 2, py - D / 2))
            c.attemptResize(QgsLayoutSize(D, D))
            label(num, px - D / 2, py - D / 2, D, D, fmt(6.5, bold=True, color=QColor("#ffffff")), Qt.AlignHCenter, Qt.AlignVCenter)
        mapas.append(m)

    # ---------------------------------------------------------------- recuadros de ubicación (3 niveles)
    # nivel 1: México con el recuadro del centro del país; nivel 2: centro de México con el
    # núcleo urbano y el recuadro de los mapas principales; nivel 3: los tres paneles.
    LCC = QgsCoordinateReferenceSystem("EPSG:6372")  # México ITRF2008 / LCC
    est = vector(ROOT / "data" / "vector" / "estados_mexico.geojson", "Estados de México", {"color": "#f1efea", "outline_color": "#9a948a", "outline_width": "0.1"})
    vec = vector(ROOT / "data" / "vector" / "paises_vecinos.geojson", "Países vecinos", {"color": "#fbfaf8", "outline_color": "#c9c4ba", "outline_width": "0.08"})
    est_c = vector(ROOT / "data" / "vector" / "estados_mexico.geojson", "Estados (centro)", {"color": "#f1efea", "outline_color": "#7d776d", "outline_width": "0.15"})
    abrev = {"Mexico": "Méx.", "Morelos": "Mor.", "Hidalgo": "Hgo.", "Puebla": "Pue.", "Tlaxcala": "Tlax.", "Queretaro de Arteaga": "Qro.", "Michoacan de Ocampo": "Mich.", "Guerrero": "Gro."}
    pc = QgsPalLayerSettings()
    pc.isExpression = True
    pc.fieldName = "CASE " + " ".join(f"WHEN \"shapeName\" = '{k}' THEN '{v}'" for k, v in abrev.items()) + " END"
    pc.placement = Qgis.LabelPlacement.OverPoint
    pc.centroidInside = True
    tc = fmt(4.6, color=GRIS)
    bc = QgsTextBufferSettings()
    bc.setEnabled(True)
    bc.setSize(0.4)
    bc.setColor(QColor(255, 255, 255, 230))
    tc.setBuffer(bc)
    pc.setFormat(tc)
    est_c.setLabeling(QgsVectorLayerSimpleLabeling(pc))
    est_c.setLabelsEnabled(True)
    urb_c = vector(ROOT / "web" / "public" / "data" / "urbano.geojson", "Núcleo urbano (ubicación)", {"color": "#c4321a", "outline_style": "no"})
    for lyr in (est, vec, est_c, urb_c):
        proj.addMapLayer(lyr)

    def recuadro(xm, ym, wm, hm, capas, extent_ll, titulo):
        mm = QgsLayoutItemMap(lay)
        mm.setCrs(LCC)
        lay.addLayoutItem(mm)
        mm.attemptMove(QgsLayoutPoint(xm, ym))
        mm.attemptResize(QgsLayoutSize(wm, hm))
        mm.setLayers(capas)
        mm.setKeepLayerSet(True)
        tr_ll = QgsCoordinateTransform(QgsCoordinateReferenceSystem("EPSG:4326"), LCC, proj)
        mm.zoomToExtent(tr_ll.transformBoundingBox(QgsRectangle(*extent_ll)))
        mm.setFrameEnabled(True)
        mm.setFrameStrokeWidth(QgsLayoutMeasurement(0.25))
        mm.setBackgroundColor(QColor("#e4eef2"))  # mar / fondo
        label(titulo, xm + 1.2, ym + hm - 3.6, wm - 2, 3, fmt(5.2, bold=True, color=TINTA))
        return mm

    IY, IH = 13.5, 25
    centro = recuadro(352, IY, 52, IH, [urb_c, est_c], (-100.35, 18.55, -97.85, 20.35), "Centro de México")
    nacional = recuadro(306, IY, 42, IH, [est, vec], (-117.5, 14.2, -86.5, 33.0), "México")
    for chico, grande in ((nacional, centro), (centro, mapas[0])):
        ov = QgsLayoutItemMapOverview("ubicación", chico)
        chico.overviews().addOverview(ov)
        ov.setLinkedMap(grande)
        ov.setFrameSymbol(QgsFillSymbol.createSimple({"color": "196,50,26,40", "outline_color": "#c4321a", "outline_width": "0.35"}))

    # texto de lectura bajo las leyendas de b y c
    label(lectura, MAP_X[1], MAP_Y + MAP_H + 27.5, PAGE_W - MARCO - 6 - MAP_X[1], 13, fmt(6.4, color=TINTA))

    # leyendas bajo cada mapa
    def leyenda(capa, titulo, x, y, w, columnas=1, ancho_simbolo=4.5):
        lg = QgsLayoutItemLegend(lay)
        lg.setAutoUpdateModel(False)
        lay.addLayoutItem(lg)
        root = lg.model().rootGroup()
        root.removeAllChildren()
        node = root.addLayer(capa)
        node.setUseLayerName(False)
        node.setName(titulo)
        # quitar la línea "Band 1 (Gray)" que QGIS antepone a la simbología del ráster
        nodos = lg.model().layerLegendNodes(node)
        quitar = [i for i, n in enumerate(nodos) if "Band" in str(n.data(Qt.DisplayRole) or "")]
        if quitar:
            QgsMapLayerLegendUtils.setLegendNodeOrder(node, [i for i in range(len(nodos)) if i not in quitar])
            lg.model().refreshLayerLegend(node)
        # el título va en una etiqueta aparte para que las dos columnas queden 3 + 3
        node.setCustomProperty("legend/title-style", "hidden")
        label(titulo, x, y, w, 4, fmt(7, bold=True))
        y += 2.5
        lg.setTitle("")
        lg.setColumnCount(columnas)
        lg.setSplitLayer(True)
        lg.setEqualColumnWidth(False)
        lg.setSymbolWidth(ancho_simbolo)
        lg.setSymbolHeight(3)
        lg.setWmsLegendWidth(w)
        lg.rstyle(QgsLegendStyle.Group).setTextFormat(fmt(7, bold=True))
        lg.rstyle(QgsLegendStyle.Subgroup).setTextFormat(fmt(7, bold=True))
        lg.rstyle(QgsLegendStyle.SymbolLabel).setTextFormat(fmt(6.2))
        lg.rstyle(QgsLegendStyle.Subgroup).setMargin(QgsLegendStyle.Bottom, 1.5)
        lg.rstyle(QgsLegendStyle.Symbol).setMargin(QgsLegendStyle.Top, 1.0)
        lg.setColumnSpace(4)
        lg.setBoxSpace(0)
        lg.setBackgroundEnabled(False)
        lg.setFrameEnabled(False)
        lg.setResizeToContents(True)
        lg.attemptMove(QgsLayoutPoint(x, y))
        lg.updateLegend()
        lg.adjustBoxSize()
        return lg

    LY = MAP_Y + MAP_H + 7
    leyenda(lst, "LST (°C) · paleta del código GEE, 10–45 °C", MAP_X[0], LY, MAP_W, ancho_simbolo=70)
    leyenda(utfvi, "UTFVI · ICU · calidad ecológica", MAP_X[1], LY, MAP_W, columnas=2)
    leyenda(di, "DI (°C) · efecto en la población", MAP_X[2], LY, MAP_W, columnas=2)

    # leyenda de contexto (bajo el mapa a, junto a la rampa LST)
    lg = QgsLayoutItemLegend(lay)
    lg.setAutoUpdateModel(False)
    lay.addLayoutItem(lg)
    root = lg.model().rootGroup()
    root.removeAllChildren()
    for c in (urb, ej, alc, peri, rur):
        root.addLayer(c)
    lg.setTitle("")
    lg.setColumnCount(2)
    lg.setSymbolWidth(4.5)
    lg.setSymbolHeight(3)
    lg.rstyle(QgsLegendStyle.Subgroup).setTextFormat(fmt(6.2))
    lg.rstyle(QgsLegendStyle.SymbolLabel).setTextFormat(fmt(6.2))
    lg.setBackgroundEnabled(False)
    lg.setFrameEnabled(False)
    lg.setResizeToContents(True)
    lg.attemptMove(QgsLayoutPoint(MAP_X[0], LY + 13))
    lg.updateLegend()
    lg.adjustBoxSize()

    # escala, norte y metadatos (franja inferior)
    FY = PAGE_H - MARCO - 14
    sb = QgsLayoutItemScaleBar(lay)
    sb.setStyle("Single Box")
    sb.setLinkedMap(mapas[0])
    sb.setUnits(QgsUnitTypes.DistanceKilometers)
    sb.setUnitLabel("km")
    sb.setUnitsPerSegment(2.5)
    sb.setNumberOfSegments(4)
    sb.setNumberOfSegmentsLeft(0)
    sb.setHeight(1.6)
    sb.setTextFormat(fmt(5.5))
    lay.addLayoutItem(sb)
    sb.attemptMove(QgsLayoutPoint(MAP_X[0], FY))
    sb.update()
    label(f"Escala 1:{ESCALA:,}".replace(",", " ") + " (impresión A3)", MAP_X[0], FY + 8, 60, 4, fmt(6, bold=True))

    norte = QgsLayoutItemPicture(lay)
    svg = Path(QgsApplication.pkgDataPath()) / "svg" / "arrows" / "NorthArrow_02.svg"
    norte.setPicturePath(str(svg))
    lay.addLayoutItem(norte)
    norte.attemptMove(QgsLayoutPoint(MAP_X[0] + 50, FY - 1))
    norte.attemptResize(QgsLayoutSize(7, 11))
    norte.setLinkedMap(mapas[0])
    norte.setNorthMode(QgsLayoutItemPicture.TrueNorth)

    # clave de las zonas numeradas (junto a la flecha del norte)
    KX, KY = MAP_X[0] + 64, FY - 6
    label("Zonas de análisis", KX, KY, 60, 3.5, fmt(6.5, bold=True))
    desc = {"poniente": "relieve y cubierta forestal", "centro": "zona de amortiguamiento", "oriente": "planicie lacustre", "norte": "corredor industrial"}
    zonas_ej = sorted(ej.getFeatures(), key=lambda f: f["num"])
    for i, f in enumerate(zonas_ej):
        D = 2.7
        cy = KY + 4.4 + i * 3.4
        c = QgsLayoutItemShape(lay)
        c.setShapeType(QgsLayoutItemShape.Ellipse)
        c.setSymbol(QgsFillSymbol.createSimple({"color": "#1557d6", "outline_color": "#ffffff", "outline_width": "0.25"}))
        lay.addLayoutItem(c)
        c.attemptMove(QgsLayoutPoint(KX, cy))
        c.attemptResize(QgsLayoutSize(D, D))
        label(str(f["num"]), KX, cy, D, D, fmt(5.2, bold=True, color=QColor("#ffffff")), Qt.AlignHCenter, Qt.AlignVCenter)
        label(f"{f['nombre']} · {desc.get(f['id'], '')}", KX + D + 1.5, cy - 0.2, 62, D + 0.4, fmt(6), Qt.AlignLeft, Qt.AlignVCenter)

    metadatos = (
        "Proyección Universal Transversa de Mercator, zona 14 N · Datum y elipsoide WGS 84 (EPSG:32614) · Cuadrícula UTM cada 10 km (m); "
        "coordenadas geográficas cada 0.1° en el borde interior · Resolución espacial 30 m.\n"
        "Fuentes: LST de Landsat 8 Colección 2 Nivel 2 (USGS), 21 mar–21 jun 2022, nubosidad < 5 %, mediana, método Statistical Mono-Window "
        "(Ermida et al., 2020) en Google Earth Engine. HR: ERA5-Land (C3S/ECMWF), 18 UTC, mediana abr–jun 2022. Núcleo urbano: delimitación "
        "multicriterio a partir de localidades urbanas del Censo 2020 (INEGI); las zonas periurbana y rural se excluyen porque la LST de suelo "
        "desnudo genera falsos positivos. Límites: alcaldías (CDMX) y municipios (INEGI). Recuadros de ubicación: estados (INEGI, vía geoBoundaries) "
        "y países (Natural Earth), proyección cónica conforme de Lambert (EPSG:6372); el recuadro rojo marca la extensión del nivel siguiente.\n"
        f"Elaboración: {AUTORES}, 2026 · Licencia CC BY-NC-SA 4.0 · Visor interactivo: https://urielmendoza.github.io/Islas_de_Calor/"
    )
    label(metadatos, MAP_X[1], FY - 2, PAGE_W - MARCO - 6 - MAP_X[1], 15, fmt(5.6, color=GRIS))

    # ---------------------------------------------------------------- guardar y exportar
    qgz = OUT / f"{NOMBRE}.qgz"
    proj.writeEntryBool("Paths", "/Absolute", False)
    proj.write(str(qgz))

    ex = QgsLayoutExporter(lay)
    ps = QgsLayoutExporter.PdfExportSettings()
    ps.dpi = 300
    ps.rasterizeWholeImage = False
    ps.forceVectorOutput = False
    ps.appendGeoreference = True
    ps.exportMetadata = True
    ps.simplifyGeometries = False
    ps.textRenderFormat = Qgis.TextRenderFormat.AlwaysText
    r = ex.exportToPdf(str(OUT / f"{NOMBRE}_A3.pdf"), ps)
    print("PDF:", r == QgsLayoutExporter.Success, ex.errorMessage())
    ims = QgsLayoutExporter.ImageExportSettings()
    ims.dpi = 150
    r = ex.exportToImage(str(OUT / f"{NOMBRE}_A3.png"), ims)
    print("PNG:", r == QgsLayoutExporter.Success)
    print("Proyecto:", qgz)


if __name__ == "__main__":
    app = QgsApplication([], False)
    app.initQgis()
    try:
        main()
    finally:
        app.exitQgis()
