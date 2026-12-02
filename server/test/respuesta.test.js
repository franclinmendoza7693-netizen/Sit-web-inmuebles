import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CODIGOS_ERROR } from '../../shared/contrato.js';
import { fallo } from '../utils/respuesta.js';

const respuestaFalsa = () => {
  const res = { estado: null, cuerpo: null };
  res.status = (estado) => { res.estado = estado; return res; };
  res.json = (cuerpo) => { res.cuerpo = cuerpo; return res; };
  return res;
};

test('todos los códigos del contrato se pueden usar', () => {
  for (const codigo of CODIGOS_ERROR) {
    const res = respuestaFalsa();
    fallo(res, 400, codigo, 'mensaje');
    assert.deepEqual(res.cuerpo, { ok: false, error: { codigo, mensaje: 'mensaje' } });
  }
});

test('un código escrito mal se detecta en lugar de llegar al cliente', () => {
  assert.throws(() => fallo(respuestaFalsa(), 400, 'VALIDASION', 'mensaje'), /fuera del contrato/);
});

test('los campos con error viajan solo cuando existen', () => {
  const res = respuestaFalsa();
  fallo(res, 400, 'VALIDACION', 'Revisa', { dni: 'mal' });
  assert.deepEqual(res.cuerpo.error.campos, { dni: 'mal' });
});
