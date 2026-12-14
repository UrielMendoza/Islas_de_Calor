# Textos breves para la parte cartográfica (Terra Digitalis)

La guía para autores de Terra Digitalis enumera las secciones del manuscrito de la i a la xiv. En la lista, el octavo lugar (h) es **viii. Software** y el undécimo (k) es **xi. Diseño del mapa**. Las dos se refieren a la parte cartográfica y piden algo breve. Abajo hay una propuesta para cada una; ajústenla con lo que haya hecho cada autor.

> Si en el documento de trabajo «h» y «k» se refieren a otra lista, avisen y se reescriben.

---

## viii. Software

El procesamiento de las imágenes satelitales se hizo en **Google Earth Engine** (API de JavaScript). Ahí se calcularon la temperatura de superficie terrestre (LST) con el método *Statistical Mono-Window*, el índice UTFVI y el índice de disconfort (DI). La preparación de las capas para el visor se hizo en **Python 3.12** con *rasterio*, *GeoPandas*, *NumPy*, *Shapely*, *pyproj* y *Pillow*. La humedad relativa de ERA5-Land se consultó mediante el servicio de **Open-Meteo**.

El mapa interactivo se construyó con **MapLibre GL JS 5** sobre **React 18** y **TypeScript**, empaquetado con **Vite**. Se publica en **GitHub Pages** mediante **GitHub Actions**. Los mapas base provienen de **OpenStreetMap** (servidos por OpenFreeMap) y el relieve, del modelo de elevación Terrarium (AWS Open Data). Todo el software empleado es libre o de acceso gratuito.

*(≈ 120 palabras)*

---

## xi. Diseño del mapa *(párrafo para el editor)*

El mapa se diseñó para comparar tres variables que suelen confundirse: la LST, el efecto de isla de calor (UTFVI) y el disconfort de la población (DI). Cada variable conserva la paleta usada en el procesamiento original para que el visor coincida con el análisis. La LST usa una rampa continua de azul a rojo entre 10 y 45 °C. El UTFVI y el DI usan seis clases que van del azul (sin efecto o sin disconfort) al rojo oscuro (extremo o emergencia médica), con las etiquetas de las Tablas 1 y 2 del artículo.

Para facilitar la comparación, el visor incluye un divisor deslizante que muestra dos variables sobre el mismo territorio. Además, una lectura bajo el cursor da los tres valores del píxel. Las zonas periurbanas y rurales se dibujan con un tono tenue y se rotulan como excluidas del análisis, para que no se confundan con el área de estudio. Se ofrece un mapa base oscuro, que hace resaltar los colores térmicos, y uno claro para impresión. Los edificios 3D y la malla extruida se colorean con la variable activa. El recorrido narrativo guía la lectura, pero el mapa puede entenderse sin el artículo gracias a la simbología y a las fichas de cada localidad.

*(≈ 200 palabras)*
