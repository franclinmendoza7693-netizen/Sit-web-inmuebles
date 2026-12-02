// Arquitectura y entrenamiento de la red. Los usan la página admin/entrenamiento.html (navegador)
// y server/scripts/entrenar-modelo.js (Node): tf llega como global en los dos.
import { ENTRADAS_MODELO } from '/shared/contrato.js';

export const CAPAS_OCULTAS = [16, 8];
export const TASA_APRENDIZAJE = 0.005;
export const EPOCAS_MAX = 200;
export const TAMANO_LOTE = 64;
export const FRACCION_VALIDACION = 0.15;
export const PACIENCIA = 20; // épocas seguidas sin mejorar antes de parar

// Devuelve el modelo compilado: entradas → 16 → 8 → 1 (ReLU, ReLU, lineal)
export function crearRed(semilla = 7) {
  const red = tf.sequential();
  CAPAS_OCULTAS.forEach((unidades, i) => {
    red.add(
      tf.layers.dense({
        units: unidades,
        activation: 'relu',
        inputShape: i === 0 ? [ENTRADAS_MODELO.length] : undefined,
        kernelInitializer: tf.initializers.glorotUniform({ seed: semilla + i }),
      }),
    );
  });
  red.add(tf.layers.dense({ units: 1, activation: 'linear', kernelInitializer: tf.initializers.glorotUniform({ seed: semilla + 99 }) }));
  red.compile({ optimizer: tf.train.adam(TASA_APRENDIZAJE), loss: 'meanSquaredError', metrics: ['mae'] });
  return red;
}

// Entrena con parada temprana: corta cuando val_loss lleva PACIENCIA épocas sin mejorar.
// Devuelve la época en que paró, o null si completó todas.
export async function entrenarRed(red, xs, ys, { callbacks = [], verbose = 0 } = {}) {
  let mejorPerdida = Infinity;
  let sinMejora = 0;
  let epocaDeParada = null;

  const parada = {
    onEpochEnd: async (epoca, logs) => {
      if (logs.val_loss < mejorPerdida) {
        mejorPerdida = logs.val_loss;
        sinMejora = 0;
      } else if (++sinMejora >= PACIENCIA) {
        epocaDeParada = epoca + 1;
        red.stopTraining = true;
      }
    },
  };

  await red.fit(xs, ys, {
    epochs: EPOCAS_MAX,
    batchSize: TAMANO_LOTE,
    validationSplit: FRACCION_VALIDACION,
    shuffle: true,
    verbose,
    callbacks: [...callbacks, parada],
  });
  return epocaDeParada;
}
