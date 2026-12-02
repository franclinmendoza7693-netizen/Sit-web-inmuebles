// =====================================================================
// Une y limpia las muestras de avisos reales y escribe el dataset de entrenamiento.
//
//   node scripts/preparar-datos-reales.js <properati.csv> <ubicasa.csv>
//
// Entradas : el CSV «ampliado» de Properati (2019-2020) y el CSV de Ubicasa (2026).
// Salida   : ../client/assets/data/inmuebles-reales.csv  (sin ids ni urls de los avisos)
//
// Aquí solo se limpia. Los datos que faltan (habitaciones, baños, año) se dejan en blanco:
// los completa preprocesamiento.js, el mismo código que usan el entrenamiento y la página admin.
// =====================================================================
import fs from 'node:fs';
import path from 'node:path';
import { LIMITES, TIPOS_INMUEBLE, ZONAS } from '../../shared/contrato.js';
import { leerCsv } from '../utils/csv.js';

const SALIDA = path.resolve(import.meta.dirname, '../../client/assets/data/inmuebles-reales.csv');
const COLUMNAS = [
  'fuente', 'tipo_inmueble', 'region', 'provincia', 'distrito', 'zona', 'superficie_m2',
  'num_habitaciones', 'num_banos', 'anio_construccion', 'precio_miles_usd',
];

// Soles por dólar: mediana de las 2 115 filas en soles de Properati que traen también su precio en USD
const SOLES_POR_DOLAR = 3.35;
const SUPERFICIE_MAX = 600; // sobre esto son terrenos o edificios enteros, no una vivienda
const BANOS_MAX = 10;
const PERCENTIL_RECORTE = 0.01; // se descartan los avisos con precio por m² en el 1 % más bajo y más alto de su tipo

const numero = (v) => (v === '' || v === undefined ? null : Number(v));
const entre = (v, { min, max }) => v !== null && Number.isFinite(v) && v >= min && v <= max;

function anioDe(aviso) {
  const anio = numero(aviso.anio_construccion);
  if (entre(anio, LIMITES.anio_construccion)) return anio;
  const antiguedad = numero(aviso.antiguedad_anios);
  if (antiguedad === null) return null;
  const derivado = Number(aviso.fecha_consulta.slice(0, 4)) - antiguedad;
  return entre(derivado, LIMITES.anio_construccion) ? derivado : null;
}

function normalizar(aviso, fuente, precioUsd) {
  if (!ZONAS.includes(aviso.zona_sugerida) || !TIPOS_INMUEBLE.includes(aviso.tipo_inmueble)) return null;
  const superficie = numero(aviso.superficie_m2);
  if (!entre(superficie, { min: LIMITES.superficie_m2.min, max: SUPERFICIE_MAX })) return null;
  if (!entre(precioUsd, LIMITES.precio_venta_usd)) return null;

  // «0 dormitorios» es un monoambiente: el contrato exige al menos 1
  const habitaciones = numero(aviso.num_habitaciones);
  const banos = numero(aviso.num_banos);
  return {
    fuente,
    tipo_inmueble: aviso.tipo_inmueble,
    region: aviso.region,
    provincia: aviso.provincia,
    distrito: aviso.distrito,
    zona: aviso.zona_sugerida,
    superficie_m2: Math.round(superficie),
    num_habitaciones: entre(habitaciones === 0 ? 1 : habitaciones, LIMITES.num_habitaciones) ? Math.max(1, habitaciones) : null,
    num_banos: entre(banos, { min: 1, max: BANOS_MAX }) ? banos : null,
    anio_construccion: anioDe(aviso),
    precio_usd: Math.round(precioUsd),
  };
}

function percentil(ordenados, p) {
  return ordenados[Math.min(ordenados.length - 1, Math.floor(ordenados.length * p))];
}

function quitarDuplicados(avisos) {
  const vistos = new Set();
  return avisos.filter((a) => {
    const clave = [a.tipo_inmueble, a.region, a.provincia, a.distrito, a.zona, a.superficie_m2, a.num_habitaciones, a.num_banos, a.precio_usd].join('|');
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}

// Descarta los precios por m² extremos de cada tipo: son errores de digitación o avisos de otra cosa
function quitarPreciosExtremos(avisos) {
  const limites = {};
  for (const tipo of TIPOS_INMUEBLE) {
    const porM2 = avisos.filter((a) => a.tipo_inmueble === tipo).map((a) => a.precio_usd / a.superficie_m2).sort((a, b) => a - b);
    limites[tipo] = [percentil(porM2, PERCENTIL_RECORTE), percentil(porM2, 1 - PERCENTIL_RECORTE)];
  }
  return avisos.filter((a) => {
    const [min, max] = limites[a.tipo_inmueble];
    const porM2 = a.precio_usd / a.superficie_m2;
    return porM2 >= min && porM2 <= max;
  });
}

function escribir(avisos) {
  const lineas = avisos.map((a) =>
    COLUMNAS.map((c) => (c === 'precio_miles_usd' ? a.precio_usd / 1000 : a[c] ?? '')).join(','),
  );
  fs.writeFileSync(SALIDA, `${[COLUMNAS.join(','), ...lineas].join('\n')}\n`);
}

const [rutaProperati, rutaUbicasa] = process.argv.slice(2);
if (!rutaProperati || !rutaUbicasa) {
  console.error('Uso: node scripts/preparar-datos-reales.js <properati.csv> <ubicasa.csv>');
  process.exit(1);
}

const properati = leerCsv(rutaProperati)
  .filter((a) => a.cumple_requisitos === '1')
  .map((a) => normalizar(a, 'properati', numero(a.precio_usd)));
const ubicasa = leerCsv(rutaUbicasa).map((a) =>
  normalizar(a, 'ubicasa', a.moneda === 'PEN' ? numero(a.precio) / SOLES_POR_DOLAR : numero(a.precio)),
);

const validos = [...properati, ...ubicasa].filter(Boolean);
const sinDuplicados = quitarDuplicados(validos);
const limpios = quitarPreciosExtremos(sinDuplicados);
escribir(limpios);

console.log(`Avisos leídos: ${properati.length + ubicasa.length}`);
console.log(`Válidos: ${validos.length} · sin duplicados: ${sinDuplicados.length} · sin precios extremos: ${limpios.length}`);
for (const campo of ['num_habitaciones', 'num_banos', 'anio_construccion']) {
  console.log(`Con ${campo}: ${limpios.filter((a) => a[campo] !== null).length}`);
}
console.log(`Escrito: ${path.relative(process.cwd(), SALIDA)}`);
