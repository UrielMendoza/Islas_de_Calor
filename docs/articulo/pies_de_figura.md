# Capturas del visor y pies de figura (español / inglés)

Las capturas están en [`capturas/`](capturas/): PNG de 3200 × 2000 px (pantalla 1600 × 1000 a 2×), tema claro.

Para regenerarlas, abra el visor con `?cap=<id>&tema=claro`. Los `id` son los capítulos de [`web/src/story.ts`](../../web/src/story.ts). Ejemplo: `https://urielmendoza.github.io/Islas_de_Calor/?cap=cruce&tema=claro`. Con `?modo=explorar` se abre el modo libre con el panel de capas.

Terra Digitalis pide los pies de figura en español e inglés.

| Archivo | Español | English |
|---|---|---|
| `01_lst.png` | Temperatura de superficie terrestre (LST) del núcleo urbano de la ZMVM, primavera de 2022 (Landsat 8, método SMW). La lectura superior da LST, clase UTFVI y DI del píxel bajo el cursor. | Land surface temperature (LST) of the urban core of the Mexico City Metropolitan Area, spring 2022 (Landsat 8, SMW method). The top readout shows LST, UTFVI class and DI for the pixel under the cursor. |
| `02_area_estudio.png` | Delimitación del área de estudio: núcleo urbano analizado y zonas periurbana y rural excluidas del análisis. | Study area: analysed urban core, and peri-urban and rural zones excluded from the analysis. |
| `03_utfvi.png` | Índice de varianza del campo térmico urbano (UTFVI) en seis clases de efecto de isla de calor, según Sobrino e Irakulis (2020). | Urban Thermal Field Variance Index (UTFVI) in six urban heat island classes, after Sobrino and Irakulis (2020). |
| `04_di.png` | Índice de disconfort de Thom (DI) con la humedad relativa de ERA5-Land superpuesta en celdas de 0.1°. | Thom's discomfort index (DI), with ERA5-Land relative humidity overlaid on 0.1° cells. |
| `05_comparador_utfvi_di.png` | Comparador deslizante UTFVI (izquierda) frente a DI (derecha) y matriz de coincidencia de clases (% del área urbana). | Swipe comparison of UTFVI (left) and DI (right), with class co-occurrence matrix (% of urban area). |
| `06_abasto_edificios3d.png` | Central de Abasto en 3D: los edificios de OpenStreetMap se colorean con la LST del píxel que ocupan. | Central de Abasto in 3D: OpenStreetMap buildings coloured by the LST of the pixel they occupy. |
| `07_santa_catarina_relieve.png` | Sierra de Santa Catarina con relieve 3D: contacto entre la ladera y la urbanización. | Sierra de Santa Catarina with 3D terrain: contact between hillslope and urban fabric. |
| `08_malla3d_di.png` | Malla de 500 m extruida según el DI medio y ranking de localidades urbanas por DI. | 500 m grid extruded by mean DI, with urban localities ranked by DI. |
| `09_panel_capas.png` | Modo de exploración con el panel de capas: variable térmica, comparador, 3D, área de estudio, contexto y mapa base. | Exploration mode with the layer panel: thermal variable, comparison, 3D, study area, context layers and basemap. |
