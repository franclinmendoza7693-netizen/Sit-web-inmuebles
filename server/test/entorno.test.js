import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { configuracionJwt, revisarEntorno } from '../config/entorno.js';

const original = { ...process.env };
afterEach(() => {
  process.env.JWT_SECRET = original.JWT_SECRET;
  process.env.JWT_EXPIRA = original.JWT_EXPIRA;
  if (original.JWT_SECRET === undefined) delete process.env.JWT_SECRET;
  if (original.JWT_EXPIRA === undefined) delete process.env.JWT_EXPIRA;
});

test('sin JWT_SECRET el servidor no debe arrancar', () => {
  delete process.env.JWT_SECRET;
  const { errores } = revisarEntorno();
  assert.equal(errores.length, 1);
  assert.match(errores[0], /JWT_SECRET/);
});

test('una clave corta avisa pero no impide arrancar', () => {
  process.env.JWT_SECRET = 'corta';
  const { errores, avisos } = revisarEntorno();
  assert.equal(errores.length, 0);
  assert.equal(avisos.length, 1);
});

test('con una clave larga no hay nada que corregir', () => {
  process.env.JWT_SECRET = 'una-clave-bastante-larga-y-al-azar';
  assert.deepEqual(revisarEntorno(), { errores: [], avisos: [] });
});

test('la duración de la sesión es de 2 h si no se configura', () => {
  delete process.env.JWT_EXPIRA;
  assert.equal(configuracionJwt().expira, '2h');
  process.env.JWT_EXPIRA = '30m';
  assert.equal(configuracionJwt().expira, '30m');
});
