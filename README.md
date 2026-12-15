# Calor urbano en la ZMVM · LST, isla de calor y disconfort

Geoportal (atlas web interactivo) que acompaña el artículo para **Terra Digitalis** sobre el calor urbano en el núcleo urbano de la Zona Metropolitana del Valle de México en la primavera de 2022. El visor compara tres variables que suelen confundirse:

| Variable | Qué mide | Cálculo |
|---|---|---|
| **LST** | Temperatura de superficie terrestre (°C) | Landsat 8 C2 L2, 21 mar–21 jun 2022, nubosidad < 5 %, mediana, método *Statistical Mono-Window* (GEE) |
| **UTFVI** | Efecto de isla de calor (relativo a la media urbana) | `(LST_K − media_K) / media_K`, 6 clases (Sobrino e Irakulis, 2020) |
| **DI** | Disconfort térmico de la población (índice de Thom) | `DI = LST − 0.55 · (1 − 0.01 · HR) · (LST − 14.5)`; HR de ERA5-Land (GEE) a las 18 UTC, mediana abr–jun |

> **Geoportal:** `https://urielmendoza.github.io/Islas_de_Calor/` (versión 0.2; se publica con GitHub Actions).
> Los textos del recorrido son borradores para revisión de los autores.

Material para el manuscrito (textos de *Software* y *Diseño del mapa*, pies de figura en español e inglés, capturas en alta resolución, estilos SLD y lista de requisitos de la revista): [`docs/articulo/`](docs/articulo/).

---

## Área de estudio

El área urbana se delimitó con un enfoque multicriterio (localidades urbanas del Censo 2020). Las zonas **periurbana** y **rural** se excluyen del análisis porque en suelo desnudo y cultivos la LST de primavera genera falsos positivos de isla de calor. Los polígonos están en `data/aoi/` (`Urb_32614`, `PeriUrb_32614`, `Rur_32614`).

## Resultados principales (calculados por `scripts/prepare_data.py`)

| | Núcleo urbano |
|---|---|
| LST media | 33.2 °C (rango 11.6–45.7) |
| DI medio | 25.7 °C |
| Área con efecto ICU fuerte o mayor | 10.3 % |
| Área con DI ≥ 27 °C (la mayoría sufre disconfort) | 21.1 % |

Zonas de análisis (fichas temáticas; delimitación en `ZONAS` de `scripts/prepare_data.py`):

| Zona | km² | LST °C (vs media) | RIC LST | DI ≥ 27 | ICU fuerte+ | Focos* |
|---|---|---|---|---|---|---|
| 1 Área montañosa del poniente | 254 | 30.3 (−2.9) | 4.1 | 3 % | 2 % | 0.9 % |
| 2 Zona central | 117 | 32.6 (−0.7) | 2.3 | 7 % | 2 % | 1.0 % |
| 3 Zona oriente | 203 | 36.0 (+2.8) | 1.4 | 69 % | 32 % | 15.5 % |
| 4 Zona norte | 84 | 34.5 (+1.2) | 1.8 | 22 % | 13 % | 7.1 % |

\* Área con LST ≥ 37.1 °C (el 5 % más caliente del núcleo urbano). En el poniente la LST baja 1.4 °C por cada 100 m de altitud. Los sitios de la v0.2 (aeropuerto, Central de Abasto, cerros, etc.) se conservan desactivados (`ACTIVAR_SITIOS_V02`). El cruce UTFVI × DI muestra que dos tercios (67 %) del área **sin efecto de isla de calor** está en la clase de DI en que *más del 50 % de la población siente disconfort*.

---

## El geoportal

React 18 + TypeScript + Vite con **MapLibre GL JS 5**.

**Recorrido** (13 capítulos): las tres variables; el área de estudio; la LST, el UTFVI y el DI; el comparador UTFVI × DI; las cuatro fichas temáticas (poniente, centro, oriente, norte) y su comparación; y una síntesis por localidad.

**Explorar**:
- Variable térmica: LST (escala GEE de 10–45 °C o por percentiles), UTFVI (6 clases), DI (6 clases o continuo de 12–34).
- **Comparador deslizante** entre dos variables.
- Lectura de LST, UTFVI y DI bajo el cursor.
- Filtro por rango de valores y opacidad.
- Malla de 500 m extruida y **edificios 3D** de OSM coloreados con la variable activa.
- Capas de área de estudio (núcleo urbano, periurbano y rural excluidos, localidades con ficha y población del Censo 2020, densidad, alcaldías).
- Capas de contexto (HR de ERA5-Land, sitios del artículo, Suelo de Conservación, parques OSM, relieve 3D).
- Mapas base oscuro, claro, calles, OSM y satélite; tema claro u oscuro.
- Parámetros de URL para capturas: `?cap=<id del capítulo>&tema=claro|oscuro&base=positron`, o `?modo=explorar`.

### Estructura

```
data/
  LST_SMW_2022_urb.tif      LST (exportada de GEE)
  aoi/                      polígonos urbano / periurbano / rural (EPSG:32614)
  era5land/                 HR de ERA5-Land por celda (generada por era5_humedad.py)
  gee/                      (opcional) rásteres oficiales exportados de GEE
  vector/                   alcaldías y Suelo de Conservación
docs/articulo/              apoyo para el manuscrito
scripts/
  gee_exportar_capas.js     exporta LST, UTFVI, DI y HR desde Earth Engine
  era5_humedad.py           reproduce la HR de ERA5-Land (Open-Meteo)
  dem_terrarium.py          elevación a 30 m (Terrarium) para delimitar las zonas
  prepare_data.py           genera los datos del visor
web/
  public/data/              datos procesados (se publican tal cual)
  src/story.ts              ← TEXTOS Y CÁMARAS DEL RECORRIDO
  src/map/                  capas, paletas, rásteres
  src/components/           paneles, tarjetas, gráficas, simbología
```

### Datos generados (`web/public/data/`)

| Archivo | Contenido |
|---|---|
| `lst_grid.png`, `di_grid.png` | LST y DI cuantizados a 8 bits (0 = sin dato; `v → off + (v−1)·0.15` °C, con off = 10 para la LST y 5 para el DI). El navegador los colorea al vuelo; el UTFVI se deriva de la LST |
| `meta.json` | Georreferencia, umbrales y etiquetas, estadísticas, cruce UTFVI × DI, histogramas |
| `urbano`, `periurbano`, `rural.geojson` | Área de estudio y zonas excluidas |
| `unidades.geojson` | 23 localidades urbanas con población, densidad y estadísticas |
| `sitios.geojson` | 9 sitios citados en el artículo, con estadísticas |
| `humedad.geojson` | Celdas de HR de ERA5-Land (0.1°) |
| `malla500.geojson` | Malla de 500 m con LST, DI y clases |
| `alcaldias`, `conservacion.geojson` | Contexto CDMX |

---

## Cómo actualizar los datos

1. **(Opcional) Exportar desde Earth Engine** con [`scripts/gee_exportar_capas.js`](scripts/gee_exportar_capas.js) (pegarlo en el Code Editor y ejecutar las tareas). En `MODO = 'HR'` (por defecto, funciona desde cualquier cuenta) sólo exporta `HR_2022.tif`. En `MODO = 'TODO'` exporta también `LST_2022.tif`, `UTFVI_2022.tif` y `DI_2022.tif`, pero requiere que el asset de LST sea legible desde la cuenta (compartido por quien lo subió, o subido como asset propio).
2. Copiar los `.tif` a `data/gee/`. Si existen, `prepare_data.py` los usa tal cual; si no, calcula el UTFVI a partir de la LST y el DI con la HR de `data/era5land/`.
3. (Sólo sin `HR_2022.tif`) `python scripts/era5_humedad.py`.
4. `python scripts/dem_terrarium.py` (una vez) y `python scripts/prepare_data.py`

Requisitos: Python 3.10+ con `rasterio geopandas numpy shapely pyproj pillow requests`.

## Uso local

```bash
cd web
npm install
npm run dev        # http://localhost:5173/Islas_de_Calor/
npm run build      # compila en web/dist
```

| Quiero… | Dónde |
|---|---|
| Editar textos, orden o cámaras del recorrido | `web/src/story.ts` |
| Cambiar las zonas de análisis | `ZONAS` en `scripts/prepare_data.py` (los sitios de la v0.2 están en `SITIOS`, desactivados) |
| Paletas y escalas | `web/src/map/palette.ts` (y `docs/articulo/estilos/` para QGIS) |
| Mapas base | `web/src/map/basemaps.ts` |

## Publicación

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) compila `web/` y publica en GitHub Pages con cada *push* a `main`. Configuración (una sola vez): **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Autores

- Griselda Berenice Hernández Cruz — Facultad de Ingeniería, UNAM
- Uriel de Jesús Mendoza Castillo — Instituto de Geografía, UNAM
- Erik de Valle Salgado — Facultad de Ingeniería, UNAM
- Oliver Xavier López Corona — Instituto de Investigaciones en Matemáticas Aplicadas y en Sistemas (IIMAS), UNAM

## Fuentes y créditos

- LST: Landsat 8 Collection 2 Level 2 (USGS/NASA), procesada con SMW en Google Earth Engine.
- Humedad relativa: ERA5-Land (Copernicus Climate Change Service / ECMWF), vía Google Earth Engine y Open-Meteo.
- Localidades urbanas y población: Censo de Población y Vivienda 2020, INEGI.
- Alcaldías y Suelo de Conservación: Portal de Datos Abiertos de la CDMX.
- Mapas base: © colaboradores de OpenStreetMap, OpenFreeMap / OpenMapTiles; Esri World Imagery. Elevación: Terrarium (AWS Terrain Tiles).

Licencia del código: [GPL-3.0](LICENSE).
