# Descripción del visor (texto breve para el artículo)

Propuesta para la sección *Construcción cartográfica e integración en visualizador multicapa*. Las cifras salen de los datos del visor (`web/public/data/sitios.geojson`).

---

Los resultados se integraron en un visor web interactivo de acceso libre (https://urielmendoza.github.io/Islas_de_Calor/). El visor muestra sobre un mapa base las tres variables del análisis: la temperatura de superficie (LST), el efecto de isla de calor (UTFVI) y el índice de disconfort (DI). Cada variable conserva la paleta y las clases de las Tablas 1 y 2. El usuario puede cambiar de variable, compararlas con un divisor deslizante y consultar con el cursor los tres valores de cualquier píxel. También puede activar los límites del área de estudio, de las localidades y de las alcaldías, y ver la ciudad en 3D con los edificios coloreados por temperatura. Un recorrido guiado presenta los principales hallazgos.

El recorrido se organiza en cuatro zonas de análisis. El área montañosa del poniente (zona 1) es la más fresca: su LST media queda 2.9 °C por debajo de la media urbana y desciende unos 1.4 °C por cada 100 m de altitud. La zona central (2), en Benito Juárez, Coyoacán y Miguel Hidalgo, se mantiene cerca de la media (−0.7 °C), con efecto de isla de calor fuerte o mayor en sólo el 2 % de su superficie. La zona oriente (3), sobre la planicie lacustre, es la más cálida (+2.8 °C) y la más extensa en disconfort: el 69 % de su área tiene un DI de 27 °C o más. La zona norte (4), con el corredor industrial de Tlalnepantla, es menos cálida en promedio (+1.2 °C), pero concentra focos: el 7 % de su área está en el 5 % más caliente del núcleo urbano.

*(≈ 240 palabras)*

---

Las cuatro zonas aparecen numeradas del 1 al 4 en el mapa estático y tienen su ficha en el recorrido del visor, seguida de una tabla comparativa. Su delimitación (alcaldías o municipios más un criterio de altitud) está en `ZONAS`, en `scripts/prepare_data.py`.
