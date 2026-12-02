// Sugerencias de región, provincia y distrito a partir de los lugares con los que se entrenó el modelo.
// Escribir un lugar que el modelo conoce da una estimación más precisa; los demás se aceptan igual.
import { normalizarTexto } from '../ml/preprocesamiento.js';

const PALABRAS_MENORES = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e']);

const paraMostrar = (texto) =>
  texto
    .split(' ')
    .map((palabra, i) => (i > 0 && PALABRAS_MENORES.has(palabra) ? palabra : palabra.charAt(0).toUpperCase() + palabra.slice(1)))
    .join(' ');

function llenar(lista, nombres) {
  lista.replaceChildren(
    ...[...new Set(nombres)].sort().map((nombre) => {
      const opcion = document.createElement('option');
      opcion.value = paraMostrar(nombre);
      return opcion;
    }),
  );
}

// ubicaciones: la tabla guardada en normalizacion.json. form: el formulario con region, provincia y distrito.
export function activarSugerenciasUbicacion(form, ubicaciones) {
  const { region, provincia, distrito } = form.elements;
  const listas = {
    regiones: form.querySelector('#lista-regiones'),
    provincias: form.querySelector('#lista-provincias'),
    distritos: form.querySelector('#lista-distritos'),
  };

  const actualizar = () => {
    const r = normalizarTexto(region.value);
    const p = normalizarTexto(provincia.value);
    llenar(listas.regiones, Object.keys(ubicaciones.regiones));
    llenar(listas.provincias, Object.keys(ubicaciones.provincias).filter((k) => !r || k.startsWith(`${r}|`)).map((k) => k.split('|')[1]));
    llenar(
      listas.distritos,
      Object.keys(ubicaciones.distritos)
        .filter((k) => (!r || k.startsWith(`${r}|`)) && (!p || k.startsWith(`${r}|${p}|`) || (!r && k.split('|')[1] === p)))
        .map((k) => k.split('|')[2]),
    );
  };

  actualizar();
  region.addEventListener('input', actualizar);
  provincia.addEventListener('input', actualizar);
}
