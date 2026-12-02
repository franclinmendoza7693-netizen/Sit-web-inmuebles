// Lector de CSV mínimo (comillas dobles y saltos de línea dentro de un campo). Devuelve un objeto por fila.
import fs from 'node:fs';

export function leerCsv(ruta) {
  const filas = [];
  let fila = [];
  let campo = '';
  let entreComillas = false;
  const texto = fs.readFileSync(ruta, 'utf8');
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') entreComillas = false;
      else campo += c;
    } else if (c === '"') entreComillas = true;
    else if (c === ',') {
      fila.push(campo);
      campo = '';
    } else if (c === '\n') {
      fila.push(campo.replace(/\r$/, ''));
      filas.push(fila);
      fila = [];
      campo = '';
    } else campo += c;
  }
  if (campo || fila.length) {
    fila.push(campo);
    filas.push(fila);
  }
  const [cabecera, ...cuerpo] = filas;
  return cuerpo.filter((f) => f.length > 3).map((f) => Object.fromEntries(cabecera.map((k, i) => [k, f[i]])));
}
