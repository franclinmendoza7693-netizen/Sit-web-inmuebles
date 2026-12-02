// Se carga con: node --import ./test/registrar-hook.mjs (lo hace npm test)
import { register } from 'node:module';

register('./hook-resolver.mjs', import.meta.url);
