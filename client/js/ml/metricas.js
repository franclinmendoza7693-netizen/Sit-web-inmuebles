// Datos del modelo publicado (versión, métricas de prueba y rango del entrenamiento)
import { NORMALIZACION_URL } from '../config.js';

// Si normalizacion.json no se puede leer, las pantallas que solo necesitan el error siguen con este valor
export const ERROR_PCT_POR_DEFECTO = 4.4;

let cache = null;

export async function leerMetricasModelo() {
  if (!cache) {
    const respuesta = await fetch(NORMALIZACION_URL);
    if (!respuesta.ok) throw new Error(`No se pudo cargar ${NORMALIZACION_URL}`);
    cache = await respuesta.json();
  }
  return cache;
}

export async function leerErrorPorcentual() {
  try {
    const modelo = await leerMetricasModelo();
    return modelo.metricas_test?.error_pct ?? ERROR_PCT_POR_DEFECTO;
  } catch {
    return ERROR_PCT_POR_DEFECTO;
  }
}
