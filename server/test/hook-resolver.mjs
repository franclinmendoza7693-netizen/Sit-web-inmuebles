// Las páginas importan "/shared/contrato.js" (ruta absoluta del servidor web). Node no sabe qué es:
// este gancho la traduce a la carpeta shared/ del repositorio para poder probar el código del cliente.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const RAIZ = path.resolve(import.meta.dirname, '../..');

export async function resolve(especificador, contexto, siguiente) {
  if (especificador.startsWith('/shared/')) {
    return siguiente(pathToFileURL(path.join(RAIZ, especificador)).href, contexto);
  }
  return siguiente(especificador, contexto);
}
