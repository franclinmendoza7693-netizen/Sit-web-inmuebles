// client/js/ml/casos-enunciado.js
// Son las 5 filas de la tabla del enunciado. Sus precios son ejemplos del enunciado, no precios del
// mercado: el modelo, entrenado con avisos reales, no tiene por qué acercarse a ellos (ver informe-modelo.md).
// Precios en MILES de USD, igual que el dataset.
//
// El enunciado solo da 4 datos por caso. Para que el modelo tenga todas sus entradas se suponen estos:
// un departamento hasta 3 habitaciones y una casa desde 4, con un baño menos que habitaciones (mínimo 1),
// y sin distrito conocido, de modo que la ubicación se toma del promedio de la provincia de Lima.

const UBICACION_SUPUESTA = { region: 'Lima', provincia: 'Lima', distrito: '' };

const completar = (caso) => ({
  ...caso,
  ...UBICACION_SUPUESTA,
  tipo_inmueble: caso.num_habitaciones <= 3 ? 'departamento' : 'casa',
  num_banos: Math.max(1, caso.num_habitaciones - 1),
});

export const CASOS_ENUNCIADO = [
  { superficie_m2: 100, num_habitaciones: 3, zona: 'centro', anio_construccion: 2005, precio_miles_usd: 250 },
  { superficie_m2: 150, num_habitaciones: 4, zona: 'suburbio', anio_construccion: 2010, precio_miles_usd: 400 },
  { superficie_m2: 120, num_habitaciones: 3, zona: 'centro', anio_construccion: 2008, precio_miles_usd: 320 },
  { superficie_m2: 180, num_habitaciones: 5, zona: 'suburbio', anio_construccion: 2015, precio_miles_usd: 500 },
  { superficie_m2: 90, num_habitaciones: 2, zona: 'rural', anio_construccion: 2000, precio_miles_usd: 180 },
].map(completar);

export const TOLERANCIA_ACEPTACION = 0.1; // ±10 %
