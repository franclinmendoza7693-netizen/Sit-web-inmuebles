// La predicción del navegador (prediccion.js con TensorFlow.js de verdad) debe dar lo mismo que la red
// recalculada a mano, y la explicación del precio debe mover el precio en el sentido esperado.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { before, test } from 'node:test';
import { bytesDePesos, modelo, normalizacion, predecirMilesUSD } from './modelo-exportado.js';

const RAIZ = path.resolve(import.meta.dirname, '../..');
const tf = createRequire(import.meta.url)(path.join(RAIZ, 'client/assets/vendor/tensorflow/tf.min.js'));
globalThis.tf = tf;

// El navegador descarga el modelo con una URL: aquí se carga desde el disco con las mismas piezas
const pesos = fs.readFileSync(path.join(RAIZ, 'client/assets/model/modelo_inmuebles.weights.bin'));
const cargarDesdeDisco = () =>
  tf.io.fromMemory({
    modelTopology: modelo.modelTopology,
    weightSpecs: modelo.weightsManifest[0].weights,
    weightData: pesos.buffer.slice(pesos.byteOffset, pesos.byteOffset + bytesDePesos),
  });
const cargarOriginal = tf.loadLayersModel;
tf.loadLayersModel = () => cargarOriginal(cargarDesdeDisco());
globalThis.fetch = async () => ({ ok: true, json: async () => normalizacion });

let predecirPrecio;
let explicarPrecio;
before(async () => {
  ({ predecirPrecio, explicarPrecio } = await import('../../client/js/ml/prediccion.js'));
});

const MIRAFLORES = {
  superficie_m2: 110, num_habitaciones: 3, num_banos: 2, anio_construccion: 2012, zona: 'centro',
  tipo_inmueble: 'departamento', region: 'Lima', provincia: 'Lima', distrito: 'Miraflores',
};

test('TensorFlow.js y el cálculo a mano dan el mismo precio', async () => {
  const { precio_estimado_usd } = await predecirPrecio(MIRAFLORES);
  const aMano = Math.round(predecirMilesUSD(MIRAFLORES) * 1000);
  assert.ok(Math.abs(precio_estimado_usd - aMano) <= 1, `${precio_estimado_usd} frente a ${aMano}`);
});

test('la estimación trae su rango, la versión y de dónde salió la ubicación', async () => {
  const r = await predecirPrecio(MIRAFLORES);
  assert.equal(r.version_modelo, '2.0.0');
  assert.equal(r.ubicacion_basada_en, 'distrito');
  assert.ok(r.rango_min_usd < r.precio_estimado_usd && r.precio_estimado_usd < r.rango_max_usd);
  assert.equal(r.fuera_de_rango, false);
  assert.equal((await predecirPrecio({ ...MIRAFLORES, distrito: 'Lugar inventado' })).ubicacion_basada_en, 'provincia');
});

test('un inmueble mucho más grande que los entrenados avisa que está fuera del rango', async () => {
  assert.equal((await predecirPrecio({ ...MIRAFLORES, superficie_m2: 950 })).fuera_de_rango, true);
});

test('la explicación cambia una característica a la vez y cubre baños y tipo', async () => {
  const { precio_estimado_usd } = await predecirPrecio(MIRAFLORES);
  const efectos = await explicarPrecio(MIRAFLORES, precio_estimado_usd);
  const etiquetas = efectos.map((e) => e.etiqueta);
  assert.ok(etiquetas.includes('Un baño más'));
  assert.ok(etiquetas.includes('Siendo una casa'));
  assert.ok(!etiquetas.includes('Siendo un departamento'), 'no ofrece el tipo que ya tiene');
  assert.ok(efectos.find((e) => e.etiqueta === '10 m² más de superficie').diferencia_usd > 0);
});
