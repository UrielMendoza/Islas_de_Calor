import type { LayerState } from "./types";

/**
 * RECORRIDO NARRATIVO (v0.2, alineado con el borrador del artículo para Terra Digitalis)
 * ------------------------------------------------------------------
 * Cada capítulo define: cámara, capas visibles y texto.
 * Los textos parten del artículo y de las estadísticas que calcula
 * scripts/prepare_data.py, revisados por los autores. Las cifras de las tarjetas
 * se leen de los datos (no están escritas a mano).
 *
 * Sintaxis de texto: **negritas**, *cursivas* y párrafos como elementos del arreglo.
 * La cámara puede apuntar a un sitio o zona (`sitio`), que aporta el centro.
 *
 * Zonas de análisis (dic-2026): las cuatro fichas temáticas de los autores. Los capítulos de
 * los sitios de la v0.2 están en CAPITULOS_ARCHIVADOS, al final, y no se muestran. Para
 * recuperarlos: ACTIVAR_SITIOS_V02 = True en scripts/prepare_data.py y mover los capítulos
 * de vuelta a CHAPTERS.
 */

export type Card =
  | { kind: "total" }
  | { kind: "area" }
  | { kind: "lst" }
  | { kind: "utfvi" }
  | { kind: "di" }
  | { kind: "cruce" }
  | { kind: "unidades" }
  | { kind: "sitio"; id: string }
  | { kind: "zona"; id: string }
  | { kind: "zonas" }
  | { kind: "cierre" };

export interface ChapterCamera {
  center?: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
}

export interface Chapter {
  id: string;
  kicker: string;
  title: string;
  body: string[];
  camera: ChapterCamera;
  /** Sitio de interés que se resalta y del que se toma el centro de la cámara. */
  sitio?: string;
  layers: Partial<LayerState>;
  card?: Card;
  /** Variable que da color al punto del riel. */
  rail?: "lst" | "di";
}

const BASE: Partial<LayerState> = {
  thermal: "lst",
  compare: null,
  malla: false,
  edificios: false,
  urbano: true,
  periurbano: false,
  rural: false,
  alcaldias: false,
  unidades: false,
  densidad: false,
  sc: false,
  humedad: false,
  sitios: false,
  anotaciones: null,
  verde: false,
  relieve: false,
};

const SITIO = (thermal: LayerState["thermal"], extra: Partial<LayerState> = {}): Partial<LayerState> => ({
  ...BASE,
  thermal,
  sitios: true,
  edificios: true,
  edificiosColor: "temperatura",
  ...extra,
});

const FULL = { center: [-99.12, 19.43] as [number, number], zoom: 10, pitch: 0, bearing: 0 };

export const CHAPTERS: Chapter[] = [
  {
    id: "intro",
    kicker: "ZMVM · primavera 2022",
    title: "Tres mapas del calor urbano que no dicen lo mismo",
    body: [
      "Es habitual leer un mapa de **temperatura superficial (LST)** como si fuera un mapa de **isla de calor** o de **riesgo para la población**. No lo es. El rojo de un mapa de LST indica superficies calientes, que no son necesariamente urbanas ni necesariamente nocivas para quien vive ahí.",
      "Este visor acompaña el artículo y pone lado a lado las tres variables con las que se hizo el análisis de la Zona Metropolitana del Valle de México: la **LST** (Landsat 8, método *Statistical Mono-Window*), el índice de **campo térmico UTFVI**, que mide el efecto de isla de calor, y el **índice de disconfort DI** de Thom, que añade la humedad del aire.",
    ],
    camera: FULL,
    layers: { ...BASE },
    card: { kind: "total" },
  },
  {
    id: "area",
    kicker: "Área de estudio",
    title: "Sólo el núcleo urbano",
    body: [
      "El área urbana se delimitó con un **enfoque multicriterio** a partir de las localidades urbanas del Censo 2020. Las zonas **periurbanas** y **rurales** se trazaron, pero se **excluyeron del análisis**.",
      "La razón es metodológica. En suelo desnudo, en tierras de cultivo en barbecho y en pastizales secos, la LST de primavera alcanza valores tan altos como los del asfalto. Incluirlas generaría **falsos positivos** de isla de calor, porque se marcarían como «calor urbano» superficies que no lo son.",
    ],
    camera: { center: [-99.1, 19.5], zoom: 9.1, pitch: 0, bearing: 0 },
    layers: { ...BASE, thermal: "none", periurbano: true, rural: true },
    card: { kind: "area" },
  },
  {
    id: "lst",
    kicker: "Variable 1 · LST",
    title: "La temperatura de la superficie",
    body: [
      "La LST es la mediana de las escenas Landsat 8 (Colección 2, nivel 2) **sin nubes** entre el 21 de marzo y el 21 de junio de 2022, con la emisividad estimada a partir del NDVI. El rango va de unos 12 °C a 45 °C.",
      "Los valores más altos aparecen en **bodegas con techos de lámina** del norte y el oriente, en **canchas de pasto sintético** y en **parques con suelo desnudo**. Los más bajos, en las zonas arboladas y en las laderas del poniente.",
    ],
    camera: FULL,
    layers: { ...BASE, unidades: true },
    card: { kind: "lst" },
  },
  {
    id: "utfvi",
    kicker: "Variable 2 · UTFVI",
    title: "El efecto de isla de calor",
    body: [
      "El **índice de varianza del campo térmico urbano (UTFVI)** compara cada píxel con la temperatura media del área urbana: *UTFVI = (LST − LST media) / LST media*, con temperaturas en kelvin. El signo indica si el píxel está por encima o por debajo de la media; la magnitud, cuánto.",
      "Se clasifica en seis clases según Sobrino e Irakulis (2020). Cada clase tiene un nivel de **efecto de isla de calor** y una **calidad ecológica** asociada. Como el índice es relativo a la media, un píxel puede tener una LST alta y, aun así, **no tener efecto de isla de calor**.",
    ],
    camera: FULL,
    layers: { ...BASE, thermal: "utfvi", sitios: true },
    card: { kind: "utfvi" },
  },
  {
    id: "di",
    kicker: "Variable 3 · DI",
    title: "El disconfort de la población",
    body: [
      "El **índice de disconfort de Thom (DI)** combina la temperatura con la **humedad relativa (HR)**: *DI = T − 0.55 · (1 − 0.01 · HR) · (T − 14.5)*. Aquí T es la LST y la HR proviene de **ERA5-Land**, a las 18 UTC (13 h local, con el horario de verano vigente en 2022), con la mediana de abril a junio de 2022.",
      "Las celdas de HR, de unos 9 km, se muestran sobre el mapa. Como la primavera del valle es seca, el DI queda en promedio unos 7.5 °C por debajo de la LST y amortigua sus picos; pero como la HR varía poco de un lugar a otro, conserva el patrón espacial de la LST. Lo que cambia es la lectura: el DI se interpreta en **clases de efecto sobre la población**.",
    ],
    camera: { ...FULL, zoom: 9.8 },
    layers: { ...BASE, thermal: "di", humedad: true },
    card: { kind: "di" },
    rail: "di",
  },
  {
    id: "cruce",
    kicker: "Comparación",
    title: "Sin isla de calor no significa sin disconfort",
    body: [
      "Arrastre el divisor para comparar el **UTFVI** (izquierda) con el **DI** (derecha). La matriz cruza ambas clasificaciones píxel a píxel.",
      "El hallazgo central es que una buena parte del área **sin efecto de isla de calor** está en la clase de DI en la que **más del 50 % de la población siente disconfort**. El UTFVI es relativo a la media urbana; el DI se lee en valores absolutos. Por eso un mapa de isla de calor no sustituye a uno de disconfort.",
    ],
    camera: { center: [-99.12, 19.4], zoom: 10.6, pitch: 0, bearing: 0 },
    layers: { ...BASE, thermal: "utfvi", compare: "di" },
    card: { kind: "cruce" },
    rail: "di",
  },
  {
    id: "poniente",
    kicker: "Ficha temática 1",
    title: "Área montañosa del poniente",
    body: [
      "Este sector de la CDMX y del área conurbada presenta las **mayores altitudes** y un **relieve abrupto**. Los índices UTFVI y DI presentan aquí las clases más estables, o normales, en comparación con el resto de la cuenca.",
      "La elevación topográfica y las cubiertas forestales favorecen el equilibrio térmico de la superficie terrestre. Se establece un entorno térmico muy bien delimitado por los bordes de la sierra.",
    ],
    sitio: "poniente",
    camera: { zoom: 11.4, pitch: 60, bearing: 60 },
    layers: SITIO("di", { relieve: true, edificios: false }),
    card: { kind: "zona", id: "poniente" },
    rail: "di",
  },
  {
    id: "centro",
    kicker: "Ficha temática 2",
    title: "Zona central",
    body: [
      "En las alcaldías de la zona centro (Coyoacán, Benito Juárez y algunos sitios de Miguel Hidalgo) existe una **zona urbana densa** intercalada con vialidades y presencia de **áreas verdes**.",
      "El patrón térmico de la zona urbana se puede contrastar con la **atenuación de la LST** debida a la cobertura vegetal local. Esta característica genera un sitio térmico homogéneo en la zona centro de la CDMX.",
    ],
    sitio: "centro",
    camera: { zoom: 11.5, pitch: 45, bearing: -10 },
    layers: SITIO("lst", { verde: true, edificios: false }),
    card: { kind: "zona", id: "centro" },
  },
  {
    id: "oriente",
    kicker: "Ficha temática 3",
    title: "Zona oriente",
    body: [
      "Este sector concentra las **estimaciones más altas de UTFVI y DI**. Es una extensión amplia que comprende la **planicie lacustre** de la cuenca.",
      "En este sitio se presenta la mayor exposición solar debido a las áreas amplias sin cobertura vegetal. Las estimaciones de temperatura superficial ponen en evidencia una mayor **acumulación y liberación de calor**, relacionadas con las características del suelo y el tipo de cobertura.",
    ],
    sitio: "oriente",
    camera: { zoom: 11.6, pitch: 50, bearing: -25 },
    layers: SITIO("di", { edificios: false }),
    card: { kind: "zona", id: "oriente" },
    rail: "di",
  },
  {
    id: "norte",
    kicker: "Ficha temática 4",
    title: "Zona norte",
    body: [
      "En el **corredor industrial** y el **relleno sanitario de Tlalnepantla** existen focos de anomalías térmicas. Este resultado se origina por la convergencia de naves industriales, superficies pavimentadas y escasa vegetación.",
      "Existe un **núcleo antrópico-productivo focalizado**. Este fenómeno es distinto al que se experimenta en la zona oriente.",
      "Las flechas señalan los **cuatro focos cálidos más grandes** de la zona: superficies continuas en el 5 % más caliente del núcleo urbano.",
    ],
    sitio: "norte",
    camera: { zoom: 11.7, pitch: 50, bearing: -25 },
    layers: SITIO("lst", { edificios: false, anotaciones: "norte" }),
    card: { kind: "zona", id: "norte" },
  },
  {
    id: "zonas",
    kicker: "Comparación de zonas",
    title: "Cuatro entornos térmicos",
    body: [
      "La tabla resume las cuatro zonas frente a todo el núcleo urbano. El **oriente** es cálido de forma **extensa**: casi no tiene superficies frescas y la mayor parte de su área está en la clase de DI en que la mayoría de la población sufre disconfort.",
      "El **norte** es menos cálido en promedio, pero reúne **focos** (superficies continuas en el 5 % más caliente de la ciudad) alrededor de naves y patios industriales. El **poniente** se enfría con la altitud y el **centro** queda cerca de la media, con poco efecto de isla de calor.",
    ],
    camera: { center: [-99.15, 19.42], zoom: 10.3, pitch: 0, bearing: 0 },
    layers: { ...BASE, thermal: "lst", sitios: true },
    card: { kind: "zonas" },
  },
  {
    id: "unidades",
    kicker: "Síntesis por localidad",
    title: "Dónde coinciden calor, isla de calor y población",
    body: [
      "La malla de 500 m en 3D resume el DI: la altura y el color crecen con el disconfort. Las localidades urbanas del oriente, como Venustiano Carranza, Nezahualcóyotl e Iztapalapa, combinan la mayor proporción de área con efecto de isla de calor fuerte o mayor y **alta densidad de población**.",
      "Haga clic en cualquier localidad para ver su ficha con las tres variables y su población (Censo 2020).",
    ],
    camera: { center: [-99.08, 19.4], zoom: 10.4, pitch: 55, bearing: -20 },
    layers: { ...BASE, thermal: "dic", malla: true, unidades: true },
    card: { kind: "unidades" },
    rail: "di",
  },
  {
    id: "cierre",
    kicker: "Usar el visor",
    title: "Explore por su cuenta",
    body: [
      "En **Explorar** puede cambiar de variable, activar el comparador, filtrar por rango de valores, colorear los edificios 3D con cualquiera de las tres variables y consultar el valor de cada píxel con el cursor.",
      "Los datos y los scripts de procesamiento (Google Earth Engine y Python) están en el repositorio del proyecto.",
    ],
    camera: FULL,
    layers: { ...BASE, sitios: true, unidades: true },
    card: { kind: "cierre" },
  },
];

/**
 * Capítulos de los sitios de la v0.2 (aeropuerto, Central de Abasto, corredor, cerros,
 * Benito Juárez–Coyoacán, Chapultepec, Iztacalco, Ecatepec). No se muestran; se conservan
 * para poder reactivarlos (ver nota al inicio del archivo).
 */
export const CAPITULOS_ARCHIVADOS: Chapter[] = [
  {
    id: "aeropuerto",
    kicker: "Punto caliente antrópico",
    title: "Aeropuerto Internacional",
    body: [
      "Es el foco de calor antrópico más grande del área de estudio. Concentra pistas, plataformas de concreto y grandes cubiertas metálicas, con muy poca vegetación.",
      "Aquí coinciden las tres variables: LST alta, efecto de isla de calor de **fuerte a extremo** y un disconfort que alcanza a **la mayoría de la población**.",
    ],
    sitio: "aeropuerto",
    camera: { zoom: 13.3, pitch: 55, bearing: -25 },
    layers: SITIO("lst"),
    card: { kind: "sitio", id: "aeropuerto" },
    rail: "lst",
  },
  {
    id: "abasto",
    kicker: "Punto caliente antrópico",
    title: "Central de Abasto",
    body: [
      "Es el segundo gran foco antrópico. La Central de Abasto es una retícula de naves con techo de lámina, patios de maniobra y estacionamientos.",
      "Los edificios del mapa se colorean con la LST del píxel que ocupan. Las naves comerciales destacan sobre el tejido habitacional que las rodea.",
    ],
    sitio: "abasto",
    camera: { zoom: 14.2, pitch: 58, bearing: 20 },
    layers: SITIO("lst"),
    card: { kind: "sitio", id: "abasto" },
  },
  {
    id: "corredor",
    kicker: "Corredor industrial",
    title: "La línea cálida del norte: Tlalnepantla–Vallejo",
    body: [
      "En el norte de la ciudad se distingue una **línea cálida** que baja de Tlalnepantla a la zona industrial de Vallejo. Es el **corredor industrial**: naves con techo de lámina, patios de maniobra y vías férreas, con muy poca vegetación.",
      "La franja es más cálida que la media urbana y que los barrios que la flanquean, y concentra efecto de isla de calor fuerte o mayor. Se reconoce igual en la LST, en el UTFVI y en el DI.",
    ],
    sitio: "corredor_norte",
    camera: { zoom: 12.4, pitch: 50, bearing: -25 },
    layers: SITIO("lst"),
    card: { kind: "sitio", id: "corredor_norte" },
  },
  {
    id: "estrella",
    kicker: "Punto caliente natural",
    title: "Bordes del Cerro de la Estrella",
    body: [
      "No todo el calor es urbano. En el borde del Cerro de la Estrella, las laderas con **pastizal seco y suelo expuesto** alcanzan temperaturas superficiales comparables a las de la ciudad que lo rodea.",
      "Son **puntos calientes de origen natural**. Por eso conviene separar la LST del efecto de isla de calor.",
    ],
    sitio: "estrella",
    camera: { zoom: 13.4, pitch: 60, bearing: 35 },
    layers: SITIO("lst", { relieve: true, edificios: false }),
    card: { kind: "sitio", id: "estrella" },
  },
  {
    id: "catarina",
    kicker: "Punto caliente natural",
    title: "Sierra de Santa Catarina",
    body: [
      "La Sierra de Santa Catarina repite el patrón a mayor escala. Sus conos volcánicos tienen poca vegetación en primavera y quedan rodeados por la urbanización densa de Iztapalapa y Tláhuac.",
      "Con el relieve activado se aprecia que la sierra queda fuera del núcleo urbano. Los valores altos aparecen en el contacto entre la ladera y la urbanización.",
    ],
    sitio: "catarina",
    camera: { zoom: 12.6, pitch: 62, bearing: -30 },
    layers: SITIO("lst", { relieve: true, edificios: false }),
    card: { kind: "sitio", id: "catarina" },
  },
  {
    id: "bj",
    kicker: "Zona de amortiguamiento",
    title: "Benito Juárez y Coyoacán",
    body: [
      "La clase **sin efecto** (UTFVI < 0) domina cerca de las sierras del poniente y del sur y desde ahí se extiende hacia el centro, hasta **Benito Juárez y Coyoacán**. En estas colonias consolidadas, el arbolado de calles y camellones mantiene la superficie por debajo de la media urbana.",
      "Entre los focos calientes del oriente y del norte, estas alcaldías del centro funcionan como **zonas de amortiguamiento** térmico.",
    ],
    sitio: "bj_coyoacan",
    camera: { zoom: 12.6, pitch: 45, bearing: -10 },
    layers: SITIO("utfvi"),
    card: { kind: "sitio", id: "bj_coyoacan" },
    rail: "lst",
  },
  {
    id: "chapultepec",
    kicker: "Sin estrés térmico",
    title: "Bosque de Chapultepec",
    body: [
      "Los grandes parques arbolados son las **islas frescas** más claras del mapa. En el Bosque de Chapultepec casi toda la superficie queda en la clase sin efecto, con condición ecológica óptima.",
    ],
    sitio: "chapultepec",
    camera: { zoom: 13.4, pitch: 55, bearing: 15 },
    layers: SITIO("utfvi", { verde: true }),
    card: { kind: "sitio", id: "chapultepec" },
  },
  {
    id: "iztacalco",
    kicker: "Franja de transición",
    title: "Una banda noroeste–sureste",
    body: [
      "Entre las zonas sin efecto y los focos calientes aparece una **franja de transición** de efecto débil a moderado, orientada de **noroeste a sureste**. Abarca **Cuauhtémoc, Iztacalco, Xochimilco** y parte de **Iztapalapa**.",
      "Es el borde térmico interno de la ciudad. Aquí, pequeños cambios de cobertura, como perder arbolado o sumar techos metálicos, pueden mover un barrio de clase.",
    ],
    sitio: "iztacalco",
    camera: { center: [-99.1, 19.37], zoom: 11.3, pitch: 40, bearing: -35 },
    layers: SITIO("utfvi", { edificios: false, unidades: true }),
    card: { kind: "sitio", id: "iztacalco" },
  },
  {
    id: "ecatepec",
    kicker: "Sin estrés térmico, disperso",
    title: "Gustavo A. Madero y Ecatepec",
    body: [
      "En el norte, la clase sin efecto aparece **dispersa** en Gustavo A. Madero y Ecatepec. Son manchas pequeñas, rodeadas de tejido más caliente.",
    ],
    sitio: "ecatepec",
    camera: { zoom: 12.4, pitch: 45, bearing: 10 },
    layers: SITIO("utfvi", { edificios: false }),
    card: { kind: "sitio", id: "ecatepec" },
  },
];
