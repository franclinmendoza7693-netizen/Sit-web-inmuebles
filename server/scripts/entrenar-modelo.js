// =====================================================================
// Entrena el modelo con los avisos reales y escribe los 3 archivos que usa el navegador.
//
//   npm run entrenar              → entrena y publica en client/assets/model/
//   npm run entrenar -- --validar → solo mide: repite el entrenamiento con 5 separaciones distintas
//
// Usa el mismo preprocesamiento, la misma red y las mismas métricas que la página de administración,
// pero corre en Node y con semillas fijas: el resultado se puede repetir.
// =====================================================================
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { calcularMetricas } from '../../client/js/ml/evaluacion.js';
import {
  crearAleatorio,
  desescalarPrecio,
  limpiarFilas,
  OBJETIVO,
  prepararDatos,
} from '../../client/js/ml/preprocesamiento.js';
import { crearRed, entrenarRed } from '../../client/js/ml/red.js';
import { leerCsv } from '../utils/csv.js';

const RAIZ = path.resolve(import.meta.dirname, '../..');
const CSV = path.join(RAIZ, 'client/assets/data/inmuebles-reales.csv');
const MODELO = path.join(RAIZ, 'client/assets/model');
const VERSION_MODELO = '2.0.0';
const SEMILLAS_VALIDACION = [2026, 11, 22, 33, 44];

// tf (TensorFlow.js) es global en el navegador; aquí se carga la misma copia que sirve el servidor
globalThis.tf = createRequire(import.meta.url)(path.join(RAIZ, 'client/assets/vendor/tensorflow/tf.min.js'));

// Las funciones de tf que barajan usan Math.random: se fija para que cada corrida dé lo mismo
function fijarAzar(semilla) {
  Math.random = crearAleatorio(semilla);
}

async function entrenar(filas, semilla) {
  fijarAzar(semilla);
  const datos = prepararDatos(filas, { semilla });
  const xs = tf.tensor2d(datos.xEntrenamiento);
  const ys = tf.tensor2d(datos.yEntrenamiento);
  const red = crearRed();
  const epocaDeParada = await entrenarRed(red, xs, ys);
  xs.dispose();
  ys.dispose();
  return { red, datos, epocaDeParada };
}

function evaluar(red, datos) {
  const xt = tf.tensor2d(datos.xPrueba);
  const salida = Array.from(red.predict(xt).dataSync());
  xt.dispose();
  const predichos = salida.map((s) => Math.round(desescalarPrecio(s, datos.normalizacion) * 1000));
  const reales = datos.prueba.map((f) => Math.round(f[OBJETIVO] * 1000));
  return calcularMetricas(reales, predichos);
}

// Lo mínimo que un modelo debe superar: el precio por m² típico de la región, la zona y el tipo, por la superficie
function evaluarReferencia(datos) {
  const medianas = {};
  const grupos = {};
  for (const f of datos.entrenamiento) {
    for (const clave of [`${f.region}|${f.zona}|${f.tipo_inmueble}`, `${f.zona}|${f.tipo_inmueble}`]) {
      (grupos[clave] ??= []).push((f[OBJETIVO] * 1000) / f.superficie_m2);
    }
  }
  for (const [clave, valores] of Object.entries(grupos)) medianas[clave] = valores.sort((a, b) => a - b)[Math.floor(valores.length / 2)];
  const predichos = datos.prueba.map((f) => Math.round((medianas[`${f.region}|${f.zona}|${f.tipo_inmueble}`] ?? medianas[`${f.zona}|${f.tipo_inmueble}`]) * f.superficie_m2));
  return calcularMetricas(datos.prueba.map((f) => Math.round(f[OBJETIVO] * 1000)), predichos);
}

// Guarda el modelo en el mismo formato que el botón «Exportar» de la página de administración
async function guardarModelo(red) {
  await red.save(
    tf.io.withSaveHandler(async (artefactos) => {
      const manifiesto = {
        modelTopology: artefactos.modelTopology,
        format: 'layers-model',
        generatedBy: artefactos.generatedBy,
        convertedBy: null,
        weightsManifest: [{ paths: ['./modelo_inmuebles.weights.bin'], weights: artefactos.weightSpecs }],
      };
      fs.writeFileSync(path.join(MODELO, 'modelo_inmuebles.json'), JSON.stringify(manifiesto));
      fs.writeFileSync(path.join(MODELO, 'modelo_inmuebles.weights.bin'), Buffer.from(artefactos.weightData));
      return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } };
    }),
  );
}

function resumenValidacion(resultados) {
  const campos = ['r2', 'errorPct', 'mapePct', 'aciertoPct'];
  return Object.fromEntries(
    campos.map((campo) => {
      const valores = resultados.map((r) => r[campo]);
      const media = valores.reduce((a, b) => a + b, 0) / valores.length;
      const desvio = Math.sqrt(valores.reduce((s, v) => s + (v - media) ** 2, 0) / valores.length);
      return [campo, `${media.toFixed(2)} ± ${desvio.toFixed(2)}`];
    }),
  );
}

const { validas, descartadas } = limpiarFilas(leerCsv(CSV));
console.log(`Avisos: ${validas.length} válidos, ${descartadas} descartados`);

if (process.argv.includes('--validar')) {
  const resultados = [];
  const referencias = [];
  for (const semilla of SEMILLAS_VALIDACION) {
    const { red, datos } = await entrenar(validas, semilla);
    resultados.push(evaluar(red, datos));
    referencias.push(evaluarReferencia(datos));
    console.log(`  semilla ${semilla}: ${JSON.stringify(resultados.at(-1))}`);
  }
  console.log('Promedio ± desvío de 5 separaciones 80/20:');
  console.table(resumenValidacion(resultados));
  console.log('Referencia sin red (precio por m² típico de la región, zona y tipo):');
  console.table(resumenValidacion(referencias));
} else {
  const { red, datos, epocaDeParada } = await entrenar(validas, SEMILLAS_VALIDACION[0]);
  const metricas = evaluar(red, datos);
  console.log(`Entrenamiento ${datos.entrenamiento.length} · prueba ${datos.prueba.length} · paró en la época ${epocaDeParada ?? 'final'}`);
  console.log(metricas);

  await guardarModelo(red);
  const { entradas, min, max, ubicaciones } = datos.normalizacion;
  const normalizacion = {
    version_modelo: VERSION_MODELO,
    entradas,
    min,
    max,
    ubicaciones,
    metricas_test: {
      mse: metricas.mse,
      mae_usd: metricas.mae,
      rmse_usd: metricas.rmse,
      r2: metricas.r2,
      error_pct: metricas.errorPct,
      mape_pct: metricas.mapePct,
      acierto_pct: metricas.aciertoPct,
      filas_prueba: metricas.n,
    },
    datos: {
      filas_entrenamiento: datos.entrenamiento.length,
      filas_prueba_total: datos.pruebaCompleta.length,
    },
  };
  fs.writeFileSync(path.join(MODELO, 'normalizacion.json'), `${JSON.stringify(normalizacion)}\n`);
  console.log(`Modelo ${VERSION_MODELO} escrito en ${path.relative(process.cwd(), MODELO)}`);
}
