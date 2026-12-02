// =====================================================================
// client/js/ml/preprocesamiento.js
// ---------------------------------------------------------------------
// Funciones PURAS (sin TensorFlow) para preparar los datos del modelo.
// Las usan el entrenamiento (admin y script) y la predicción del navegador:
// así entrenar y predecir transforman los datos EXACTAMENTE igual.
//
//   limpiarFilas → dividir (80/20) → completar faltantes → nivel de ubicación
//   → calcularNormalizacion → vectorizar
// =====================================================================
import { ENTRADAS_MODELO, LIMITES, TIPOS_INMUEBLE, ZONAS } from '/shared/contrato.js';

export const COLUMNAS_NUMERICAS = ['superficie_m2', 'num_habitaciones', 'num_banos', 'anio_construccion'];
export const OBJETIVO = 'precio_miles_usd'; // el modelo trabaja en MILES de USD
export const OBJETIVO_LOG = 'ln_precio_miles_usd'; // y aprende el logaritmo: los precios se reparten de forma muy desigual
export const SEMILLA = 2026; // misma semilla = misma separación 80/20 en cada ejecución

// Cuánto pesa el promedio de la zona más amplia frente al de la más fina cuando hay pocos avisos.
// Un distrito con 3 avisos no puede mandar solo: se mezcla con el promedio de su provincia.
const PESO_PRIOR = { region: 10, provincia: 10, distrito: 5 };

// El dataset llega hasta el año anterior: un inmueble del año en curso no debe disparar el aviso
const TOLERANCIA_SUPERIOR = { anio_construccion: 1 };

// ---------- Aleatorio reproducible (mulberry32) ----------
export function crearAleatorio(semilla = SEMILLA) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 1. Limpieza ----------
// «madrid», «Madrid » y «MADRID» son el mismo lugar; las tildes tampoco cuentan
export function normalizarTexto(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Un dato opcional que falta (celda vacía, null o texto) queda en null y se completa después
function numeroOpcional(valor, { min, max }) {
  if (valor === null || valor === undefined || valor === '') return null;
  const numero = Number(valor);
  return Number.isFinite(numero) && numero >= min && numero <= max ? numero : null;
}

// Deja solo filas con superficie y precio válidos, un tipo y una zona del contrato.
// Habitaciones, baños y año pueden faltar: se completan al preparar los datos.
export function limpiarFilas(filas) {
  const validas = [];
  let descartadas = 0;
  for (const f of filas) {
    const fila = {
      superficie_m2: Number(f.superficie_m2),
      num_habitaciones: numeroOpcional(f.num_habitaciones, LIMITES.num_habitaciones),
      num_banos: numeroOpcional(f.num_banos, LIMITES.num_banos),
      anio_construccion: numeroOpcional(f.anio_construccion, LIMITES.anio_construccion),
      zona: String(f.zona ?? '').trim().toLowerCase(),
      tipo_inmueble: String(f.tipo_inmueble ?? '').trim().toLowerCase(),
      region: normalizarTexto(f.region),
      provincia: normalizarTexto(f.provincia),
      distrito: normalizarTexto(f.distrito),
      precio_miles_usd: Number(f.precio_miles_usd),
    };
    const numerosOk = Number.isFinite(fila.superficie_m2) && Number.isFinite(fila[OBJETIVO]) && fila[OBJETIVO] > 0;
    if (numerosOk && ZONAS.includes(fila.zona) && TIPOS_INMUEBLE.includes(fila.tipo_inmueble)) validas.push(fila);
    else descartadas++;
  }
  return { validas, descartadas };
}

// ---------- 2. Separación entrenamiento / prueba ----------
export function mezclar(filas, semilla = SEMILLA) {
  const aleatorio = crearAleatorio(semilla);
  const copia = [...filas];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

export function dividir(filas, { proporcion = 0.8, semilla = SEMILLA } = {}) {
  const mezcladas = mezclar(filas, semilla);
  const corte = Math.round(mezcladas.length * proporcion);
  return { entrenamiento: mezcladas.slice(0, corte), prueba: mezcladas.slice(corte) };
}

// ---------- 3. Datos que faltan ----------
// Los avisos reales casi nunca traen habitaciones y año. En vez de tirar esas filas se completan con la
// mediana de inmuebles parecidos, calculada SOLO con el set de entrenamiento. La fila recuerda qué
// dato era inventado (imputados) para no evaluar el modelo con él.
const tramoSuperficie = (m2) => (m2 < 50 ? 0 : m2 < 80 ? 1 : m2 < 120 ? 2 : m2 < 200 ? 3 : 4);
const claveTamano = (f) => `${f.tipo_inmueble}|${tramoSuperficie(f.superficie_m2)}`;
const claveAntiguedad = (f) => `${f.zona}|${f.tipo_inmueble}`;

function mediana(valores) {
  const orden = [...valores].sort((a, b) => a - b);
  return orden[Math.floor(orden.length / 2)];
}

function agruparMedianas(filas, columna, clave) {
  const grupos = {};
  for (const f of filas) if (f[columna] !== null) (grupos[clave(f)] ??= []).push(f[columna]);
  const medianas = Object.fromEntries(Object.entries(grupos).map(([k, v]) => [k, mediana(v)]));
  const todos = filas.map((f) => f[columna]).filter((v) => v !== null);
  return { porGrupo: medianas, general: todos.length ? mediana(todos) : null };
}

export function ajustarImputacion(filasEntrenamiento) {
  return {
    num_habitaciones: agruparMedianas(filasEntrenamiento, 'num_habitaciones', claveTamano),
    num_banos: agruparMedianas(filasEntrenamiento, 'num_banos', claveTamano),
    anio_construccion: agruparMedianas(filasEntrenamiento, 'anio_construccion', claveAntiguedad),
  };
}

export function completarFaltantes(filas, imputacion) {
  const claves = { num_habitaciones: claveTamano, num_banos: claveTamano, anio_construccion: claveAntiguedad };
  return filas.map((fila) => {
    const completa = { ...fila, imputados: {} };
    for (const [columna, clave] of Object.entries(claves)) {
      if (fila[columna] !== null) continue;
      const { porGrupo, general } = imputacion[columna];
      completa[columna] = porGrupo[clave(fila)] ?? general;
      completa.imputados[columna] = true;
    }
    return completa;
  });
}

// ---------- 4. Nivel de la ubicación ----------
// La ubicación es lo que más pesa en el precio y es un texto: se convierte en un número, el
// logaritmo del precio por m² típico del lugar (región → provincia → distrito, cada nivel
// suavizado con el anterior). Con un distrito que no se conoce se usa el de la provincia o la región.
const precioPorM2Log = (fila) => Math.log((fila[OBJETIVO] * 1000) / fila.superficie_m2);

function clavesUbicacion(f) {
  const region = normalizarTexto(f.region);
  const provincia = region && normalizarTexto(f.provincia);
  const distrito = provincia && normalizarTexto(f.distrito);
  return {
    region: region || null,
    provincia: provincia ? `${region}|${provincia}` : null,
    distrito: distrito ? `${region}|${provincia}|${distrito}` : null,
  };
}

// Guarda, por cada lugar, la suma del logaritmo del precio por m² y cuántos avisos hay
export function acumularUbicaciones(filas) {
  const tabla = { general: [0, 0], regiones: {}, provincias: {}, distritos: {} };
  const sumar = (grupo, clave, valor) => {
    const [suma, cantidad] = grupo[clave] ?? [0, 0];
    grupo[clave] = [suma + valor, cantidad + 1];
  };
  for (const fila of filas) {
    const valor = precioPorM2Log(fila);
    const claves = clavesUbicacion(fila);
    tabla.general = [tabla.general[0] + valor, tabla.general[1] + 1];
    if (claves.region) sumar(tabla.regiones, claves.region, valor);
    if (claves.provincia) sumar(tabla.provincias, claves.provincia, valor);
    if (claves.distrito) sumar(tabla.distritos, claves.distrito, valor);
  }
  const redondear = (grupo) =>
    Object.fromEntries(Object.entries(grupo).map(([k, [suma, n]]) => [k, [Number(suma.toFixed(6)), n]]));
  return {
    general: [Number(tabla.general[0].toFixed(6)), tabla.general[1]],
    regiones: redondear(tabla.regiones),
    provincias: redondear(tabla.provincias),
    distritos: redondear(tabla.distritos),
  };
}

// propio: el logaritmo del propio aviso, que se saca del cálculo cuando es una fila de entrenamiento
// (si no, el nivel «conocería» su propio precio y el modelo haría trampa).
export function resolverUbicacion(fila, tabla, propio = null) {
  const claves = clavesUbicacion(fila);
  const quitar = propio ?? 0;
  const descontar = propio === null ? 0 : 1;
  const promedio = (grupo, clave, anterior, peso) => {
    const [suma, cantidad] = grupo[clave] ?? [0, 0];
    return { valor: (suma - quitar + peso * anterior) / (cantidad - descontar + peso), cantidad: cantidad - descontar };
  };

  let nivel = (tabla.general[0] - quitar) / (tabla.general[1] - descontar);
  let origen = 'general';
  const pasos = [
    ['region', tabla.regiones, 'region'],
    ['provincia', tabla.provincias, 'provincia'],
    ['distrito', tabla.distritos, 'distrito'],
  ];
  for (const [nombre, grupo, llave] of pasos) {
    if (!claves[llave]) break;
    const paso = promedio(grupo, claves[llave], nivel, PESO_PRIOR[nombre]);
    nivel = paso.valor;
    if (paso.cantidad > 0) origen = nombre;
  }
  return { nivel, origen };
}

export const nivelUbicacion = (fila, tabla, propio = null) => resolverUbicacion(fila, tabla, propio).nivel;

// ---------- 5. Normalización min-max ----------
// Se calcula SOLO con el set de entrenamiento (si se usa el de prueba, el modelo "hace trampa").
// Cada fila de entrenamiento ya trae su nivel_ubicacion (calculado sin ella misma).
export function calcularNormalizacion(filasEntrenamiento, ubicaciones) {
  const min = {};
  const max = {};
  const rango = (columna, valores) => {
    min[columna] = Math.min(...valores);
    max[columna] = Math.max(...valores);
  };
  for (const c of [...COLUMNAS_NUMERICAS, 'nivel_ubicacion']) rango(c, filasEntrenamiento.map((f) => f[c]));
  rango(OBJETIVO_LOG, filasEntrenamiento.map((f) => Math.log(f[OBJETIVO])));
  return { entradas: [...ENTRADAS_MODELO], min, max, ubicaciones };
}

export function escalar(valor, columna, norm) {
  const rango = norm.max[columna] - norm.min[columna];
  return rango === 0 ? 0 : (valor - norm.min[columna]) / rango;
}

export function desescalar(valor01, columna, norm) {
  return valor01 * (norm.max[columna] - norm.min[columna]) + norm.min[columna];
}

export const escalarPrecio = (miles, norm) => escalar(Math.log(miles), OBJETIVO_LOG, norm);
export const desescalarPrecio = (valor01, norm) => Math.exp(desescalar(valor01, OBJETIVO_LOG, norm));

// ---------- 6. Vector de entrada (orden de ENTRADAS_MODELO) ----------
// zona_* y tipo_* → one-hot (1 en la zona o el tipo del inmueble, 0 en los demás).
// Una fila de entrenamiento trae su nivel_ubicacion; una consulta nueva se calcula con la tabla guardada.
export function vectorizar(fila, norm) {
  const nivel = fila.nivel_ubicacion ?? nivelUbicacion(fila, norm.ubicaciones);
  return ENTRADAS_MODELO.map((entrada) => {
    if (entrada.startsWith('zona_')) return fila.zona === entrada.slice(5) ? 1 : 0;
    if (entrada.startsWith('tipo_')) return fila.tipo_inmueble === entrada.slice(5) ? 1 : 0;
    if (entrada === 'nivel_ubicacion') return escalar(nivel, entrada, norm);
    return escalar(Number(fila[entrada]), entrada, norm);
  });
}

// ¿El inmueble está dentro del rango con el que se entrenó? (para el aviso de baja confianza)
export function fueraDeRango(fila, norm) {
  return COLUMNAS_NUMERICAS.some((c) => {
    const valor = Number(fila[c]);
    return valor < norm.min[c] || valor > norm.max[c] + (TOLERANCIA_SUPERIOR[c] ?? 0);
  });
}

// ---------- Todo junto ----------
// Devuelve arreglos listos para convertir en tensores con tf.tensor2d.
// La prueba para medir el modelo usa solo avisos con habitaciones y baños reales: son los datos
// que el usuario escribe de verdad al estimar, y medir con datos inventados engañaría.
export function prepararDatos(filas, opciones = {}) {
  const { entrenamiento: crudaEntrenamiento, prueba: crudaPrueba } = dividir(filas, opciones);
  const imputacion = ajustarImputacion(crudaEntrenamiento);
  const completaEntrenamiento = completarFaltantes(crudaEntrenamiento, imputacion);
  const completaPrueba = completarFaltantes(crudaPrueba, imputacion);

  const ubicaciones = acumularUbicaciones(completaEntrenamiento);
  const entrenamiento = completaEntrenamiento.map((f) => ({
    ...f,
    nivel_ubicacion: nivelUbicacion(f, ubicaciones, precioPorM2Log(f)),
  }));
  const prueba = completaPrueba.filter((f) => !f.imputados.num_habitaciones && !f.imputados.num_banos);

  const normalizacion = calcularNormalizacion(entrenamiento, ubicaciones);
  const aX = (lista) => lista.map((f) => vectorizar(f, normalizacion));
  const aY = (lista) => lista.map((f) => [escalarPrecio(f[OBJETIVO], normalizacion)]);
  return {
    normalizacion,
    entrenamiento,
    prueba,
    pruebaCompleta: completaPrueba,
    xEntrenamiento: aX(entrenamiento),
    yEntrenamiento: aY(entrenamiento),
    xPrueba: aX(prueba),
    yPrueba: aY(prueba),
  };
}

// ---------- Resumen para revisar el dataset ----------
export function resumir(filas) {
  const columnas = {};
  for (const c of [...COLUMNAS_NUMERICAS, OBJETIVO]) {
    const v = filas.map((f) => f[c]).filter((x) => x !== null);
    columnas[c] = {
      min: Math.min(...v),
      max: Math.max(...v),
      promedio: v.reduce((a, b) => a + b, 0) / v.length,
      conDato: v.length,
    };
  }
  const zonas = Object.fromEntries(ZONAS.map((z) => [z, filas.filter((f) => f.zona === z).length]));
  const precioPromedioZona = Object.fromEntries(
    ZONAS.map((z) => {
      const deZona = filas.filter((f) => f.zona === z);
      return [z, deZona.reduce((a, f) => a + f[OBJETIVO], 0) / (deZona.length || 1)];
    }),
  );
  return { total: filas.length, columnas, zonas, precioPromedioZona };
}
