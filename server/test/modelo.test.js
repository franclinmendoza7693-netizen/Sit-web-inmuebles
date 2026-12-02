// Pruebas del modelo publicado sin TensorFlow: se recalcula la red capa por capa desde los archivos
// exportados y se compara con el 20 % de prueba del dataset real y con los casos del enunciado.
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { CASOS_ENUNCIADO } from '../../client/js/ml/casos-enunciado.js';
import { calcularMetricas, METAS } from '../../client/js/ml/evaluacion.js';
import {
  acumularUbicaciones,
  fueraDeRango,
  limpiarFilas,
  nivelUbicacion,
  OBJETIVO,
  prepararDatos,
  resolverUbicacion,
} from '../../client/js/ml/preprocesamiento.js';
import { ENTRADAS_MODELO } from '../../shared/contrato.js';
import { leerCsv } from '../utils/csv.js';
import { bytesDePesos, modelo, normalizacion as norm, predecirMilesUSD, red } from './modelo-exportado.js';

const CSV = path.resolve(import.meta.dirname, '../../client/assets/data/inmuebles-reales.csv');
const { validas } = limpiarFilas(leerCsv(CSV));

test('la arquitectura es 10 → 16 → 8 → 1 y los pesos ocupan lo que dice el manifiesto', () => {
  assert.deepEqual(red.map((capa) => capa.nucleo.forma), [[10, 16], [16, 8], [8, 1]]);
  assert.deepEqual(red.map((capa) => capa.activacion), ['relu', 'relu', 'linear']);
  const declarados = modelo.weightsManifest[0].weights.reduce((s, w) => s + w.shape.reduce((a, b) => a * b, 1) * 4, 0);
  assert.equal(bytesDePesos, declarados);
});

test('la normalización usa las entradas del contrato en el mismo orden', () => {
  assert.deepEqual(norm.entradas, ENTRADAS_MODELO);
  assert.equal(norm.version_modelo, '2.0.0');
});

test('el dataset real no pierde ninguna fila al limpiarlo', () => {
  assert.equal(validas.length, 13324);
});

test('la separación 80/20 con la semilla fija reproduce la normalización publicada', () => {
  const datos = prepararDatos(validas);
  assert.equal(datos.entrenamiento.length, norm.datos.filas_entrenamiento);
  assert.equal(datos.pruebaCompleta.length, norm.datos.filas_prueba_total);
  assert.equal(datos.prueba.length, norm.metricas_test.filas_prueba);
  assert.deepEqual(datos.normalizacion.min, norm.min);
  assert.deepEqual(datos.normalizacion.max, norm.max);
  assert.deepEqual(datos.normalizacion.ubicaciones, norm.ubicaciones);
});

test('en el 20 % de prueba el modelo cumple las metas y sus métricas publicadas son las recalculadas', () => {
  const { prueba } = prepararDatos(validas);
  const reales = prueba.map((f) => Math.round(f[OBJETIVO] * 1000));
  const predichos = prueba.map((f) => Math.round(predecirMilesUSD(f) * 1000));
  const metricas = calcularMetricas(reales, predichos);

  assert.ok(metricas.r2 > METAS.r2_min, `R² ${metricas.r2}`);
  assert.ok(metricas.errorPct < METAS.error_pct_max, `error ${metricas.errorPct} %`);
  assert.equal(metricas.r2, norm.metricas_test.r2, 'el R² publicado coincide con el recalculado');
  assert.ok(Math.abs(metricas.mae - norm.metricas_test.mae_usd) / norm.metricas_test.mae_usd < 0.01, 'el MAE publicado coincide con el recalculado');
});

test('el modelo supera la referencia sin red en la prueba', () => {
  const { prueba, entrenamiento } = prepararDatos(validas);
  const porM2 = {};
  for (const f of entrenamiento) (porM2[`${f.region}|${f.zona}|${f.tipo_inmueble}`] ??= []).push((f[OBJETIVO] * 1000) / f.superficie_m2);
  const mediana = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
  const enContexto = prueba.filter((f) => porM2[`${f.region}|${f.zona}|${f.tipo_inmueble}`]);
  const reales = enContexto.map((f) => f[OBJETIVO] * 1000);
  const referencia = calcularMetricas(reales, enContexto.map((f) => mediana(porM2[`${f.region}|${f.zona}|${f.tipo_inmueble}`]) * f.superficie_m2));
  const modelo = calcularMetricas(reales, enContexto.map((f) => predecirMilesUSD(f) * 1000));
  assert.ok(modelo.r2 > referencia.r2, `red ${modelo.r2} frente a referencia ${referencia.r2}`);
});

test('los casos del enunciado se evalúan con el modelo y dan precios razonables', () => {
  for (const caso of CASOS_ENUNCIADO) {
    const estimado = predecirMilesUSD(caso);
    assert.ok(Number.isFinite(estimado) && estimado > 20 && estimado < 1500, `${caso.superficie_m2} m²: ${estimado}`);
  }
});

test('el modelo reacciona en el sentido correcto cuando cambia una característica', () => {
  const base = { superficie_m2: 100, num_habitaciones: 3, num_banos: 2, anio_construccion: 2010, zona: 'centro', tipo_inmueble: 'departamento', region: 'Lima', provincia: 'Lima', distrito: 'Miraflores' };
  assert.ok(predecirMilesUSD({ ...base, superficie_m2: 160 }) > predecirMilesUSD(base), 'más superficie, más precio');
  assert.ok(predecirMilesUSD({ ...base, distrito: 'Comas' }) < predecirMilesUSD(base), 'Comas es más barato que Miraflores');
  assert.ok(predecirMilesUSD({ ...base, region: 'Tacna', provincia: 'Tacna', distrito: 'Tacna' }) < predecirMilesUSD(base), 'Tacna es más barata que Lima');
});

test('un lugar que el modelo no conoce usa el nivel de la provincia, la región o el general', () => {
  const lima = { region: 'Lima', provincia: 'Lima', distrito: 'Miraflores' };
  assert.equal(resolverUbicacion(lima, norm.ubicaciones).origen, 'distrito');
  assert.equal(resolverUbicacion({ ...lima, distrito: 'Lugar inventado' }, norm.ubicaciones).origen, 'provincia');
  assert.equal(resolverUbicacion({ ...lima, provincia: 'Provincia inventada' }, norm.ubicaciones).origen, 'region');
  assert.equal(resolverUbicacion({ region: 'Atlantida', provincia: '', distrito: '' }, norm.ubicaciones).origen, 'general');
});

test('escribir el lugar con tildes, mayúsculas o espacios de más da el mismo nivel', () => {
  const a = nivelUbicacion({ region: 'Lima', provincia: 'Lima', distrito: 'Jesús María' }, norm.ubicaciones);
  const b = nivelUbicacion({ region: ' LIMA ', provincia: 'lima', distrito: 'jesus  maria' }, norm.ubicaciones);
  assert.equal(a, b);
});

test('el nivel de un aviso de entrenamiento no incluye su propio precio', () => {
  const filas = [
    { region: 'x', provincia: 'y', distrito: 'z', superficie_m2: 100, precio_miles_usd: 100 },
    { region: 'x', provincia: 'y', distrito: 'z', superficie_m2: 100, precio_miles_usd: 400 },
    { region: 'x', provincia: 'y', distrito: 'z', superficie_m2: 100, precio_miles_usd: 200 },
  ];
  const tabla = acumularUbicaciones(filas);
  const propio = Math.log(400_000 / 100);
  assert.notEqual(nivelUbicacion(filas[1], tabla, propio), nivelUbicacion(filas[1], tabla));
});

test('el aviso de baja confianza salta fuera del rango entrenado y no con el año en curso', () => {
  const normal = { superficie_m2: 120, num_habitaciones: 3, num_banos: 2, anio_construccion: 2008 };
  assert.equal(fueraDeRango(normal, norm), false);
  assert.equal(fueraDeRango({ ...normal, superficie_m2: 900 }, norm), true);
  assert.equal(fueraDeRango({ ...normal, anio_construccion: norm.max.anio_construccion + 1 }, norm), false);
  assert.equal(fueraDeRango({ ...normal, anio_construccion: norm.max.anio_construccion + 2 }, norm), true);
  assert.equal(fueraDeRango({ ...normal, num_banos: norm.max.num_banos + 1 }, norm), true);
});
