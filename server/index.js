// Punto de entrada: carga la configuración (.env) y arranca el servidor
import 'dotenv/config';
import app from './app.js';
import { revisarEntorno } from './config/entorno.js';
import { PUERTO } from './config/puerto.js';

const { errores, avisos } = revisarEntorno();
avisos.forEach((aviso) => console.warn(`Aviso: ${aviso}`));
if (errores.length > 0) {
  console.error('No se puede iniciar el servidor:');
  errores.forEach((error) => console.error(`  - ${error}`));
  console.error('Revisa server/.env (se crea copiando .env.example).');
  process.exit(1);
}

app.listen(PUERTO, () => {
  console.log(`InmoPredict corriendo en http://localhost:${PUERTO}`);
});
