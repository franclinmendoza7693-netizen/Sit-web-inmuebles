// Inferencia en el navegador con TensorFlow.js (único punto donde el modelo ×1000 pasa a USD)
import { LIMITES, TIPOS_INMUEBLE, ZONAS } from '/shared/contrato.js';
import { MODELO_URL, NORMALIZACION_URL } from '../config.js';
import { ERROR_PCT_POR_DEFECTO } from './metricas.js';
import { desescalarPrecio, fueraDeRango, resolverUbicacion, vectorizar } from './preprocesamiento.js';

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

// Los datos que el modelo necesita, con el mismo formato que el entrenamiento
function aFila(d) {
  return {
    superficie_m2: Number(d.superficie_m2),
    num_habitaciones: Number(d.num_habitaciones),
    num_banos: Number(d.num_banos),
    anio_construccion: Number(d.anio_construccion),
    zona: String(d.zona ?? '').trim().toLowerCase(),
    tipo_inmueble: String(d.tipo_inmueble ?? '').trim().toLowerCase(),
    region: d.region,
    provincia: d.provincia,
    distrito: d.distrito,
  };
}

export async function predecirPrecio(d) {
  await cargarModelo();

  const fila = aFila(d);
  const vector = vectorizar(fila, norm);

  const salida = tf.tidy(() => {
    const tensorInput = tf.tensor2d([vector]);
    return modelo.predict(tensorInput).dataSync()[0];
  });

  const precio = Math.round(desescalarPrecio(salida, norm) * 1000);
  // El rango es proporcional al precio: el error del modelo es relativo, no una cifra fija
  const errorPct = norm.metricas_test?.error_pct ?? ERROR_PCT_POR_DEFECTO;
  const margen = Math.round((precio * errorPct) / 100);

  return {
    precio_estimado_usd: precio,
    rango_min_usd: Math.max(0, precio - margen),
    rango_max_usd: precio + margen,
    error_pct: errorPct,
    fuera_de_rango: fueraDeRango(fila, norm),
    // Con qué se calculó la ubicación: «distrito», «provincia», «region» o «general» (no se conoce el lugar)
    ubicacion_basada_en: resolverUbicacion(fila, norm.ubicaciones).origen,
    version_modelo: norm.version_modelo,
  };
}

// ¿Cuánto cambia el precio si se cambia una sola característica? Responde a «¿por qué este precio?»
// con el propio modelo: se repite la predicción cambiando una variable a la vez.
export async function explicarPrecio(datos, precioBase) {
  const base = aFila(datos);
  const anioMax = LIMITES.anio_construccion.max;
  const hipotesis = [
    { etiqueta: '10 m² más de superficie', cambio: { superficie_m2: base.superficie_m2 + 10 } },
    { etiqueta: 'Una habitación más', cambio: { num_habitaciones: base.num_habitaciones + 1 } },
    { etiqueta: 'Un baño más', cambio: { num_banos: base.num_banos + 1 } },
    {
      etiqueta: '5 años más nuevo',
      cambio: { anio_construccion: Math.min(base.anio_construccion + 5, anioMax) },
    },
    ...ZONAS.filter((zona) => zona !== base.zona).map((zona) => ({
      etiqueta: `Ubicado en zona ${zona}`,
      cambio: { zona },
    })),
    ...TIPOS_INMUEBLE.filter((tipo) => tipo !== base.tipo_inmueble).map((tipo) => ({
      etiqueta: `Siendo ${tipo === 'casa' ? 'una casa' : 'un departamento'}`,
      cambio: { tipo_inmueble: tipo },
    })),
  ].filter(({ cambio }) => Object.entries(cambio).some(([campo, valor]) => valor !== base[campo]));

  const resultados = [];
  for (const { etiqueta, cambio } of hipotesis) {
    const { precio_estimado_usd } = await predecirPrecio({ ...base, ...cambio });
    resultados.push({ etiqueta, diferencia_usd: precio_estimado_usd - precioBase });
  }
  return resultados;
}
