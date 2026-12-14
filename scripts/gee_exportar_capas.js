/**
 * =========================================================================
 * EXPORTAR CAPAS DEL GEOPORTAL DESDE GOOGLE EARTH ENGINE
 * Proyecto PAPIIT 2026 · Islas de calor · CDMX y área conurbada
 *
 * El geoportal YA FUNCIONA sin este script: scripts/prepare_data.py calcula
 * UTFVI y DI a partir de data/LST_SMW_2022_urb.tif con las mismas fórmulas.
 * Este script sirve para dos cosas:
 *
 *   MODO 'HR'    (por defecto; funciona desde cualquier cuenta)
 *       Exporta sólo la humedad relativa de ERA5-Land (abr–jun 2022, 18 UTC,
 *       mediana), igual que en el script del DI del equipo. Con ella,
 *       prepare_data.py recalcula el DI con la HR "oficial" de GEE.
 *
 *   MODO 'TODO'  (requiere acceso al ráster LST como asset)
 *       Exporta LST, UTFVI, DI y HR calculados en GEE. Hace falta que el asset
 *       de LST_ASSET sea legible desde tu cuenta: pedir a quien lo subió que lo
 *       comparta, o subir data/LST_SMW_2022_urb.tif como asset propio
 *       (Assets → NEW → Image upload) y poner aquí su ruta.
 *
 * Después de exportar: descargar de Drive (carpeta _GEE), copiar a data/gee/
 * (HR_2022.tif y, en modo TODO, LST_2022.tif, UTFVI_2022.tif, DI_2022.tif) y
 * ejecutar:  python scripts/prepare_data.py
 * =========================================================================
 */

// ---------- CONFIGURACIÓN
var MODO = 'HR';                                                       // 'HR' o 'TODO'
var LST_ASSET = 'projects/ee-urielzan/assets/LST_SMW_2022_urb';        // sólo para MODO 'TODO'
// Extensión del ráster LST del núcleo urbano (de web/public/data/meta.json), con margen
var BBOX = ee.Geometry.Rectangle([-99.40, 19.15, -98.90, 19.78], null, false);

// ---------- HR ERA5-Land (abr–jun 2022, 18 UTC, mediana) · igual que el script del DI
var clima = ee.ImageCollection('ECMWF/ERA5_LAND/MONTHLY_BY_HOUR')
  .filterDate('2022-03-21', '2022-06-21').filter(ee.Filter.eq('hour', 18)).median();
var Ta = clima.select('temperature_2m').subtract(273.15);
var Td = clima.select('dewpoint_temperature_2m').subtract(273.15);
var HR = Td.multiply(17.625).divide(Td.add(243.04)).exp()
  .divide(Ta.multiply(17.625).divide(Ta.add(243.04)).exp())
  .multiply(100).clamp(0, 100).rename('HR');

var exportar = function (img, nombre, region, escala) {
  Export.image.toDrive({
    image: img.toFloat(), description: nombre, fileNamePrefix: nombre, folder: '_GEE',
    region: region, scale: escala, crs: 'EPSG:4326', maxPixels: 1e13
  });
};

Map.centerObject(BBOX, 10);
Map.addLayer(HR.clip(BBOX), {min: 20, max: 40, palette: ['#f7fbff', '#6baed6', '#08306b']}, 'HR ERA5-Land (%)');
print('HR en la extensión (min/max %)', HR.reduceRegion({
  reducer: ee.Reducer.minMax(), geometry: BBOX, scale: 11132, maxPixels: 1e9
}));

if (MODO === 'HR') {
  // Resolución nativa de ERA5-Land (≈ 0.1°); prepare_data.py la remuestrea a 30 m
  exportar(HR.clip(BBOX), 'HR_2022', BBOX, 11132);
} else {
  var LST = ee.Image(LST_ASSET);
  var AOI = LST.geometry();     // el ráster ya está recortado al núcleo urbano
  var MASCARA = LST.mask();

  // UTFVI (Sobrino e Irakulis, 2020), en kelvin, media del área urbana
  var lstK = LST.add(273.15).rename('LST_K');
  var mediaK = ee.Number(lstK.reduceRegion({
    reducer: ee.Reducer.mean(), geometry: AOI, scale: 30, crs: 'EPSG:32614', maxPixels: 1e13
  }).get('LST_K'));
  print('LST media (K)', mediaK);
  var UTFVI = lstK.subtract(mediaK).divide(mediaK).rename('UTFVI');

  // DI (Thom, 1959; Sobrino e Irakulis, 2020)
  var DI = LST.subtract(ee.Image(1).subtract(HR.multiply(0.01)).multiply(0.55).multiply(LST.subtract(14.5)))
    .updateMask(MASCARA).rename('DI');

  exportar(LST.rename('LST'), 'LST_2022', AOI, 30);
  exportar(UTFVI.updateMask(MASCARA), 'UTFVI_2022', AOI, 30);
  exportar(DI, 'DI_2022', AOI, 30);
  exportar(HR.clip(BBOX), 'HR_2022', BBOX, 11132);

  Map.addLayer(LST, {min: 10, max: 45, palette: ['#0000ff', '#04824b', '#ffff00', '#ffae00', '#ff0000']}, 'LST');
  Map.addLayer(DI, {min: 12, max: 34, palette: ['#2b83ba', '#abdda4', '#ffffbf', '#fdae61', '#d7191c', '#7f0000']}, 'DI', false);
}
