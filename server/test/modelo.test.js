// Pruebas del modelo publicado sin TensorFlow: se recalcula la red capa por capa desde los archivos
// exportados y se compara con los casos del enunciado y con el 20 % de prueba del dataset.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { CASOS_ENUNCIADO, TOLERANCIA_ACEPTACION } from '../../client/js/ml/casos-enunciado.js';
import {
  desescalar,
  fueraDeRango,
  limpiarFilas,
  prepararDatos,
  vectorizar,
} from '../../client/js/ml/preprocesamiento.js';
import { ENTRADAS_MODELO } from '../../shared/contrato.js';

const CARPETA = path.resolve(import.meta.dirname, '../../client/assets');
const leerJson = (ruta) => JSON.parse(fs.readFileSync(path.join(CARPETA, ruta), 'utf8'));

const norm = leerJson('model/normalizacion.json');
const modelo = leerJson('model/modelo_inmuebles.json');
const pesosBinarios = fs.readFileSync(path.join(CARPETA, 'model/modelo_inmuebles.weights.bin'));

// Capas densas con sus pesos, leídos en el orden del manifiesto: núcleo y sesgo de cada capa
function cargarRed() {
  let desplazamiento = 0;
  const pesos = modelo.weightsManifest[0].weights.map((w) => {
    const cantidad = w.shape.reduce((a, b) => a * b, 1);
    const datos = Float32Array.from({ length: cantidad }, (_, i) => pesosBinarios.readFloatLE(desplazamiento + i * 4));
    desplazamiento += cantidad * 4;
    return { forma: w.shape, datos };
  });
  const capas = modelo.modelTopology.model_config?.config?.layers ?? modelo.modelTopology.config.layers;
  return capas
    .filter((capa) => capa.class_name === 'Dense')
    .map((capa, i) => ({ activacion: capa.config.activation, nucleo: pesos[2 * i], sesgo: pesos[2 * i + 1] }));
}

const red = cargarRed();

function predecirMilesUSD(fila) {
  const salida = red.reduce((entrada, capa) => {
    const [entradas, salidas] = capa.nucleo.forma;
    return Array.from({ length: salidas }, (_, j) => {
      let suma = capa.sesgo.datos[j];
      for (let i = 0; i < entradas; i++) suma += entrada[i] * capa.nucleo.datos[i * salidas + j];
      return capa.activacion === 'relu' ? Math.max(0, suma) : suma;
    });
  }, vectorizar(fila, norm));
  return desescalar(salida[0], 'precio_miles_usd', norm);
}

function leerDataset() {
  const [cabecera, ...lineas] = fs.readFileSync(path.join(CARPETA, 'data/inmuebles.csv'), 'utf8').trim().split(/\r?\n/);
  const columnas = cabecera.split(',');
  return lineas.map((linea) => Object.fromEntries(linea.split(',').map((valor, i) => [columnas[i], valor])));
}

test('la arquitectura es 6 → 16 → 8 → 1 y los pesos ocupan lo que dice el manifiesto', () => {
  assert.deepEqual(red.map((capa) => capa.nucleo.forma), [[6, 16], [16, 8], [8, 1]]);
  assert.deepEqual(red.map((capa) => capa.activacion), ['relu', 'relu', 'linear']);
  const declarados = modelo.weightsManifest[0].weights.reduce((s, w) => s + w.shape.reduce((a, b) => a * b, 1) * 4, 0);
  assert.equal(pesosBinarios.length, declarados);
});

test('la normalización usa las entradas del contrato en el mismo orden', () => {
  assert.deepEqual(norm.entradas, ENTRADAS_MODELO);
  assert.equal(norm.version_modelo, '1.0.0');
});

for (const caso of CASOS_ENUNCIADO) {
  test(`caso del enunciado ${caso.superficie_m2} m², ${caso.num_habitaciones} hab., ${caso.zona}, ${caso.anio_construccion}: dentro de ±10 %`, () => {
    const diferencia = (predecirMilesUSD(caso) - caso.precio_miles_usd) / caso.precio_miles_usd;
    assert.ok(Math.abs(diferencia) <= TOLERANCIA_ACEPTACION, `diferencia de ${(diferencia * 100).toFixed(1)} %`);
  });
}

test('el dataset tiene solo filas válidas', () => {
  const { validas, descartadas } = limpiarFilas(leerDataset());
  assert.equal(descartadas, 0);
  assert.equal(validas.length, 2000);
});

test('la separación 80/20 con la semilla fija reproduce la normalización publicada', () => {
  const { normalizacion, prueba } = prepararDatos(limpiarFilas(leerDataset()).validas);
  assert.equal(prueba.length, 400);
  assert.deepEqual(normalizacion.min, norm.min);
  assert.deepEqual(normalizacion.max, norm.max);
});

test('en el 20 % de prueba el modelo cumple las metas: R² mayor que 0,90 y error menor que 6 %', () => {
  const { prueba } = prepararDatos(limpiarFilas(leerDataset()).validas);
  const reales = prueba.map((f) => f.precio_miles_usd * 1000);
  const predichos = prueba.map((f) => predecirMilesUSD(f) * 1000);
  const media = reales.reduce((a, b) => a + b, 0) / reales.length;
  const errorAbsoluto = reales.reduce((s, r, i) => s + Math.abs(predichos[i] - r), 0) / reales.length;
  const sumaCuadradosError = reales.reduce((s, r, i) => s + (predichos[i] - r) ** 2, 0);
  const sumaCuadradosTotal = reales.reduce((s, r) => s + (r - media) ** 2, 0);

  assert.ok(1 - sumaCuadradosError / sumaCuadradosTotal > 0.9);
  assert.ok((errorAbsoluto / media) * 100 < 6);
  assert.ok(Math.abs(errorAbsoluto - norm.metricas_test.mae_usd) / norm.metricas_test.mae_usd < 0.05, 'el MAE publicado coincide con el recalculado');
});

test('el aviso de baja confianza salta fuera del rango entrenado y no con el año en curso', () => {
  const normal = { superficie_m2: 120, num_habitaciones: 3, anio_construccion: 2008, zona: 'centro' };
  assert.equal(fueraDeRango(normal, norm), false);
  assert.equal(fueraDeRango({ ...normal, superficie_m2: 900 }, norm), true);
  assert.equal(fueraDeRango({ ...normal, anio_construccion: norm.max.anio_construccion + 1 }, norm), false);
  assert.equal(fueraDeRango({ ...normal, anio_construccion: norm.max.anio_construccion + 2 }, norm), true);
});
