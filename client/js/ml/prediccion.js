// Inferencia en el navegador con TensorFlow.js (único punto donde el modelo ×1000 pasa a USD)
import { LIMITES, ZONAS } from '/shared/contrato.js';
import { MODELO_URL, NORMALIZACION_URL } from '../config.js';
import { ERROR_PCT_POR_DEFECTO } from './metricas.js';
import { desescalar, fueraDeRango, vectorizar } from './preprocesamiento.js';

let modelo = null;
let norm = null;

export async function cargarModelo() {
  if (!modelo) {
    const [modeloCargado, normCargada] = await Promise.all([
      tf.loadLayersModel(MODELO_URL),
      fetch(NORMALIZACION_URL).then((r) => {
        if (!r.ok) throw new Error(`No se pudo cargar ${NORMALIZACION_URL}`);
        return r.json();
      }),
    ]);
    modelo = modeloCargado;
    norm = normCargada;
  }
  return { modelo, norm };
}

export async function predecirPrecio(d) {
  await cargarModelo();

  const fila = {
    superficie_m2: Number(d.superficie_m2),
    num_habitaciones: Number(d.num_habitaciones),
    anio_construccion: Number(d.anio_construccion),
    zona: String(d.zona ?? '').trim().toLowerCase(),
  };

  const vector = vectorizar(fila, norm);

  const salida = tf.tidy(() => {
    const tensorInput = tf.tensor2d([vector]);
    return modelo.predict(tensorInput).dataSync()[0];
  });

  const miles = desescalar(salida, 'precio_miles_usd', norm);
  const precio = Math.round(miles * 1000);
  // El rango es proporcional al precio: el error del modelo es relativo, no una cifra fija
  const errorPct = norm.metricas_test?.error_pct ?? ERROR_PCT_POR_DEFECTO;
  const margen = Math.round((precio * errorPct) / 100);

  return {
    precio_estimado_usd: precio,
    rango_min_usd: Math.max(0, precio - margen),
    rango_max_usd: precio + margen,
    error_pct: errorPct,
    fuera_de_rango: fueraDeRango(fila, norm),
    version_modelo: norm.version_modelo || '1.0.0',
  };
}

// ¿Cuánto cambia el precio si se cambia una sola característica? Responde a «¿por qué este precio?»
// con el propio modelo: se repite la predicción cambiando una variable a la vez.
export async function explicarPrecio(datos, precioBase) {
  const base = {
    superficie_m2: Number(datos.superficie_m2),
    num_habitaciones: Number(datos.num_habitaciones),
    anio_construccion: Number(datos.anio_construccion),
    zona: datos.zona,
  };
  const anioMax = LIMITES.anio_construccion.max;
  const hipotesis = [
    { etiqueta: '10 m² más de superficie', cambio: { superficie_m2: base.superficie_m2 + 10 } },
    { etiqueta: 'Una habitación más', cambio: { num_habitaciones: base.num_habitaciones + 1 } },
    {
      etiqueta: '5 años más nuevo',
      cambio: { anio_construccion: Math.min(base.anio_construccion + 5, anioMax) },
    },
    ...ZONAS.filter((zona) => zona !== base.zona).map((zona) => ({
      etiqueta: `Ubicado en zona ${zona}`,
      cambio: { zona },
    })),
  ].filter(({ cambio }) => Object.entries(cambio).some(([campo, valor]) => valor !== base[campo]));

  const resultados = [];
  for (const { etiqueta, cambio } of hipotesis) {
    const { precio_estimado_usd } = await predecirPrecio({ ...base, ...cambio });
    resultados.push({ etiqueta, diferencia_usd: precio_estimado_usd - precioBase });
  }
  return resultados;
}
