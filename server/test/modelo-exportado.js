// Recalcula la red publicada capa por capa desde los archivos exportados, sin TensorFlow.
// Sirve para probar que lo que se publicó es lo que se midió, y para fijar los precios de los datos de prueba.
import fs from 'node:fs';
import path from 'node:path';
import { desescalarPrecio, vectorizar } from '../../client/js/ml/preprocesamiento.js';

const CARPETA = path.resolve(import.meta.dirname, '../../client/assets/model');
const leerJson = (nombre) => JSON.parse(fs.readFileSync(path.join(CARPETA, nombre), 'utf8'));

export const normalizacion = leerJson('normalizacion.json');
export const modelo = leerJson('modelo_inmuebles.json');
const pesosBinarios = fs.readFileSync(path.join(CARPETA, 'modelo_inmuebles.weights.bin'));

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

export const red = cargarRed();
export const bytesDePesos = pesosBinarios.length;

export function predecirMilesUSD(fila) {
  const salida = red.reduce((entrada, capa) => {
    const [entradas, salidas] = capa.nucleo.forma;
    return Array.from({ length: salidas }, (_, j) => {
      let suma = capa.sesgo.datos[j];
      for (let i = 0; i < entradas; i++) suma += entrada[i] * capa.nucleo.datos[i * salidas + j];
      return capa.activacion === 'relu' ? Math.max(0, suma) : suma;
    });
  }, vectorizar(fila, normalizacion));
  return desescalarPrecio(salida[0], normalizacion);
}
