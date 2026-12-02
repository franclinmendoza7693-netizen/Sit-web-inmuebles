// Funciones de presentación del cliente: precios, monedas, fechas y etiquetas
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  aUSD,
  codigoAviso,
  deUSD,
  diferenciaConTasacion,
  diasDesde,
  esBuenPrecio,
  esNuevo,
  formatearPrecio,
  inicial,
  tiempoRelativo,
} from '../../client/js/utils/formato.js';
import { TIPO_CAMBIO } from '../../client/js/config.js';

const haceDias = (dias) => new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();

test('el precio principal sigue la moneda elegida y el otro queda como secundario', () => {
  const usd = formatearPrecio(100000, 'USD');
  assert.match(usd.principal, /^\$100,000$/);
  assert.match(usd.secundario, /370[.,\s]?000/);

  const pen = formatearPrecio(100000, 'PEN');
  assert.match(pen.principal, /370[.,\s]?000/);
  assert.match(pen.secundario, /^\$100,000$/);
});

test('convertir a USD y volver conserva el monto', () => {
  assert.equal(aUSD(100000, 'USD'), 100000);
  assert.equal(deUSD(100000, 'PEN'), 100000 * TIPO_CAMBIO);
  assert.equal(aUSD(deUSD(250000, 'PEN'), 'PEN'), 250000);
});

test('la diferencia con la tasación y la etiqueta de buen precio', () => {
  assert.equal(diferenciaConTasacion(95, 100), -0.05);
  assert.equal(diferenciaConTasacion(100, null), null);
  assert.equal(diferenciaConTasacion(100, 0), null);
  assert.equal(esBuenPrecio(96, 100), true, 'pedir 4 % menos es buen precio');
  assert.equal(esBuenPrecio(99, 100), false, 'pedir 1 % menos no basta');
  assert.equal(esBuenPrecio(120, 100), false);
  assert.equal(esBuenPrecio(100, undefined), false);
});

test('los avisos nuevos son los de la última semana', () => {
  assert.equal(esNuevo(haceDias(0)), true);
  assert.equal(esNuevo(haceDias(6)), true);
  assert.equal(esNuevo(haceDias(8)), false);
  assert.equal(esNuevo('fecha inválida'), false);
});

test('el tiempo transcurrido se escribe en lenguaje natural', () => {
  assert.equal(tiempoRelativo(haceDias(0)), 'hoy');
  assert.equal(tiempoRelativo(haceDias(1)), 'ayer');
  assert.equal(tiempoRelativo(haceDias(4)), 'hace 4 días');
  assert.equal(tiempoRelativo(haceDias(15)), 'hace 2 sem.');
  assert.equal(tiempoRelativo(haceDias(45)), 'hace 1 mes');
  assert.equal(tiempoRelativo(haceDias(90)), 'hace 3 meses');
  assert.equal(tiempoRelativo('nada'), '');
  assert.equal(diasDesde('nada'), null);
});

test('el código del aviso y la inicial del nombre', () => {
  assert.equal(codigoAviso(12), 'COD 00012');
  assert.equal(inicial('luis'), 'L');
  assert.equal(inicial('  ana'), 'A');
  assert.equal(inicial(''), '?');
  assert.equal(inicial(undefined), '?');
});
