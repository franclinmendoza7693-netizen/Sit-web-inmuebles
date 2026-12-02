import { TIPO_CAMBIO } from '../config.js';
import { DIAS_NUEVO, ETIQUETAS, UMBRAL_BUEN_PRECIO } from '/shared/contrato.js';

const MILISEGUNDOS_POR_DIA = 24 * 60 * 60 * 1000;

export function formatearUSD(monto) {
  const num = Number(monto) || 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatearPEN(montoUSD) {
  const num = Number(montoUSD) || 0;
  const enSoles = Math.round(num * TIPO_CAMBIO);
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    maximumFractionDigits: 0,
  }).format(enSoles);
}

// Devuelve el precio en la moneda elegida como principal y en la otra como secundario
export function formatearPrecio(montoUSD, moneda = 'USD') {
  const usd = formatearUSD(montoUSD);
  const pen = formatearPEN(montoUSD);
  return moneda === 'PEN' ? { principal: pen, secundario: usd } : { principal: usd, secundario: pen };
}

// Pasa un monto escrito en la moneda elegida a USD, que es como lo guarda la API
export const aUSD = (monto, moneda = 'USD') =>
  moneda === 'PEN' ? Math.round(Number(monto) / TIPO_CAMBIO) : Math.round(Number(monto));

// Lo contrario de aUSD: pasa un monto en USD a la moneda elegida
export const deUSD = (usd, moneda = 'USD') =>
  moneda === 'PEN' ? Math.round(Number(usd) * TIPO_CAMBIO) : Math.round(Number(usd));

export function formatearFecha(isoString) {
  if (!isoString) return '-';
  const fecha = new Date(isoString);
  if (Number.isNaN(fecha.getTime())) return '-';
  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(fecha);
}

export function etiqueta(clave) {
  if (!clave) return '';
  return ETIQUETAS[clave] || clave.charAt(0).toUpperCase() + clave.slice(1);
}

// Días enteros desde la fecha dada hasta hoy; null si la fecha no es válida
export function diasDesde(isoString) {
  const fecha = new Date(isoString);
  if (Number.isNaN(fecha.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - fecha.getTime()) / MILISEGUNDOS_POR_DIA));
}

export function tiempoRelativo(isoString) {
  const dias = diasDesde(isoString);
  if (dias === null) return '';
  if (dias === 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias < 7) return `hace ${dias} días`;
  if (dias < 30) return `hace ${Math.floor(dias / 7)} sem.`;
  return `hace ${Math.floor(dias / 30)} mes${dias >= 60 ? 'es' : ''}`;
}

export const esNuevo = (isoString) => {
  const dias = diasDesde(isoString);
  return dias !== null && dias < DIAS_NUEVO;
};

// Diferencia entre el precio pedido y la tasación del modelo: negativa si piden menos.
// Devuelve null cuando el inmueble no tiene tasación.
export function diferenciaConTasacion(pedido, estimado) {
  const p = Number(pedido);
  const e = Number(estimado);
  if (!Number.isFinite(p) || !Number.isFinite(e) || e <= 0) return null;
  return (p - e) / e;
}

export const esBuenPrecio = (pedido, estimado) => {
  const diferencia = diferenciaConTasacion(pedido, estimado);
  return diferencia !== null && diferencia <= -UMBRAL_BUEN_PRECIO;
};

export const codigoAviso = (id) => `COD ${String(id).padStart(5, '0')}`;

export const inicial = (nombre) => (String(nombre ?? '').trim().charAt(0) || '?').toUpperCase();
