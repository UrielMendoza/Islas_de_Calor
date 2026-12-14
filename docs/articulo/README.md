# Material de apoyo para el artículo (Terra Digitalis)

| Archivo | Contenido |
|---|---|
| [`descripcion_visor.md`](descripcion_visor.md) | Descripción breve del visor con los tres ejemplos (corredor industrial, Central de Abasto, zonas de amortiguamiento) |
| [`textos_h_k.md`](textos_h_k.md) | Textos breves de las secciones **viii. Software** (h) y **xi. Diseño del mapa** (k) |
| [`pies_de_figura.md`](pies_de_figura.md) | Pies de figura en español e inglés para las capturas |
| [`capturas/`](capturas/) | 9 capturas del visor en alta resolución (3200 × 2000 px) |
| [`mapa_estatico/`](mapa_estatico/) | Mapa estático A3 (PDF vectorial, 300 dpi) y proyecto QGIS editable; se regenera con `scripts/qgis_mapa_estatico.py` |
| [`estilos/`](estilos/) | Estilos SLD (QGIS/GeoServer) de LST, UTFVI y DI con las paletas de GEE |

## Lista de verificación: requisitos de Terra Digitalis para el mapa interactivo

Esta lista resume la guía para autores, revisada en diciembre de 2026. Conviene confirmarla en la página de la revista antes de enviar.

| Requisito | Estado |
|---|---|
| Extensión de 2000–4000 palabras; título, resumen y pies en español e inglés; resumen de ≤ 150 palabras con escala y área; ≤ 6 palabras clave; APA | Pendiente, en el manuscrito |
| Secciones i–xiv (viii Software y xi Diseño del mapa incluidas) | Hay borradores de viii y xi en `textos_h_k.md` |
| Mapa interactivo 2D (modalidad B) con estilos iguales a los del mapa estático | El visor usa las paletas de GEE; los SLD están en `estilos/` |
| Paquete del mapa con rutas relativas | El visor ya usa rutas relativas (`web/public/data`). Falta armar el paquete descargable (ZIP con datos y estilos) |
| Metadatos mínimos (título, resumen, palabras clave, diccionario de datos, idioma) y la hoja de metadatos por capa (.xls) | **Pendiente** |
| Mapa estático en PDF vectorial A3+, 300 dpi, con proyección, datum, cuadrícula, marco de 1 cm y créditos | Hecho en QGIS: [`mapa_estatico/`](mapa_estatico/) (PDF A3 + proyecto `.qgz`). Autores incluidos; falta la afiliación (constante `AFILIACION` del script) |
| Licencia CC BY-NC-SA 4.0 | Falta declararla en el visor y en el repositorio cuando se acepte |

## Puntos que los autores deben revisar

1. **Nombres de las clases UTFVI.** El visor usa los de la Tabla 1 del artículo (Sobrino e Irakulis, 2020): *Sin efecto, Débil, Moderado, Fuerte, Muy fuerte, Extremo*. El código de GEE usa otros (*Inexistente, Normal, Débil, Moderado, Fuerte, Severo*). Conviene unificarlos.
2. **Fórmula del UTFVI.** En el borrador el denominador es la LST del píxel; en el código es la LST media (`T_media`). El visor sigue el código.
3. **Script del DI.** El `Export` usa `region: AOI`, pero `AOI` no está definido en ese script (sí `regionInt`).
4. **Humedad relativa.** El DI del visor usa la HR exportada de GEE (`data/gee/HR_2022.tif`, ERA5-Land, 18 UTC, mediana abr–jun 2022): 23.9–31.8 % en el núcleo urbano. Se comparó con la reproducción independiente vía Open-Meteo y coinciden (diferencia media −0.01 %, r = 0.996).
5. **Textos del recorrido.** Son borradores escritos a partir del artículo. Las cifras de las tarjetas se calculan de los datos.
