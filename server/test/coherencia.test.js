// Que el contrato, la base, los datos de prueba, el HTML y el README digan lo mismo
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  ESTADOS_INMUEBLE,
  LIMITES,
  MONEDAS,
  ROLES,
  TIPOS_INMUEBLE,
  VERSION_CONTRATO,
  ZONAS,
} from '../../shared/contrato.js';
import { INMUEBLES, PREDICCIONES_ANA, USUARIOS } from '../database/datos-prueba.js';
import { predecirMilesUSD } from './modelo-exportado.js';

const RAIZ = path.resolve(import.meta.dirname, '../..');
const leer = (ruta) => fs.readFileSync(path.join(RAIZ, ruta), 'utf8');
const mismos = (a, b) => assert.deepEqual([...a].sort(), [...b].sort());

test('el contrato tiene versión y monedas', () => {
  assert.match(VERSION_CONTRATO, /^\d+\.\d+\.\d+$/);
  assert.deepEqual(MONEDAS, ['USD', 'PEN']);
});

test('los ENUM del esquema SQL son los valores cerrados del contrato', () => {
  const sql = leer('server/database/schema.sql');
  const valores = (columna) =>
    [...sql.matchAll(new RegExp(`${columna}\\s+ENUM\\(([^)]*)\\)`, 'g'))].map((m) => m[1].replace(/'/g, '').split(','));

  valores('zona').forEach((v) => mismos(v, ZONAS));
  valores('tipo_inmueble').forEach((v) => mismos(v, TIPOS_INMUEBLE));
  valores('estado').forEach((v) => mismos(v, ESTADOS_INMUEBLE));
  valores('rol').forEach((v) => mismos(v, ROLES));
});

test('los límites de los formularios HTML son los del contrato', () => {
  for (const pagina of ['predecir.html', 'publicar.html']) {
    const html = leer(`client/${pagina}`);
    for (const campo of ['superficie_m2', 'num_habitaciones', 'num_banos', 'anio_construccion']) {
      const [, min, max] = html.match(new RegExp(`name="${campo}"[^>]*min="(\\d+)"[^>]*max="(\\d+)"`));
      assert.deepEqual([Number(min), Number(max)], [LIMITES[campo].min, LIMITES[campo].max], `${pagina}: ${campo}`);
    }
  }
});

test('las opciones de zona y tipo de los formularios son las del contrato', () => {
  for (const [pagina, campo, esperado] of [
    ['index.html', 'zona', ZONAS],
    ['index.html', 'tipo_inmueble', TIPOS_INMUEBLE],
    ['publicar.html', 'zona', ZONAS],
    ['publicar.html', 'tipo_inmueble', TIPOS_INMUEBLE],
    ['predecir.html', 'zona', ZONAS],
    ['predecir.html', 'tipo_inmueble', TIPOS_INMUEBLE],
  ]) {
    const bloque = leer(`client/${pagina}`).match(new RegExp(`name="${campo}"[^>]*>([\\s\\S]*?)</select>`))[1];
    mismos([...bloque.matchAll(/value="([^"]+)"/g)].map((m) => m[1]).filter(Boolean), esperado);
  }
});

test('el README documenta exactamente las rutas del servidor', () => {
  const montajes = { auth: '/api/auth', inmuebles: '/api/inmuebles', predicciones: '/api/predicciones', dataset: '/api/dataset' };
  const reales = new Set(['GET /api/salud']);
  for (const [archivo, base] of Object.entries(montajes)) {
    for (const m of leer(`server/routes/${archivo}.routes.js`).matchAll(/router\.(get|post|patch|put|delete)\(\s*'([^']*)'/g)) {
      reales.add(`${m[1].toUpperCase()} ${base}${m[2] === '/' ? '' : m[2]}`);
    }
  }
  const normalizar = (ruta) => ruta.replace(/\/:\w+/g, '/:id');
  const enReadme = new Set(
    [...leer('README.md').matchAll(/^\| (GET|POST|PATCH|PUT|DELETE) \| `([^`]+)`/gm)].map((m) => normalizar(`${m[1]} ${m[2]}`)),
  );
  mismos(enReadme, [...reales].map(normalizar));
});

test('la colección de Postman cubre todas las rutas', () => {
  const coleccion = JSON.parse(leer('server/postman/InmoPredict.postman_collection.json'));
  const cubiertas = new Set(
    coleccion.item.flatMap((carpeta) =>
      carpeta.item.map((peticion) =>
        `${peticion.request.method} ${peticion.request.url.replace('{{base}}', '/api').split('?')[0]}`
          .replace('{{id_inmueble}}', ':id')
          .replace(/\/\d+/, '/:id'),
      ),
    ),
  );
  const readme = [...leer('README.md').matchAll(/^\| (GET|POST|PATCH|PUT|DELETE) \| `([^`]+)`/gm)].map((m) => `${m[1]} ${m[2].replace(/:\w+/g, ':id')}`);
  for (const ruta of readme) assert.ok(cubiertas.has(ruta), `falta en Postman: ${ruta}`);
});

test('los datos de prueba cumplen las reglas de la API', () => {
  assert.equal(INMUEBLES.length, 24);
  for (const inmueble of INMUEBLES) {
    assert.ok(ZONAS.includes(inmueble.zona), inmueble.titulo);
    assert.ok(TIPOS_INMUEBLE.includes(inmueble.tipo_inmueble), inmueble.titulo);
    assert.ok(ESTADOS_INMUEBLE.includes(inmueble.estado), inmueble.titulo);
    for (const campo of ['superficie_m2', 'num_habitaciones', 'num_banos', 'anio_construccion']) {
      assert.ok(inmueble[campo] >= LIMITES[campo].min && inmueble[campo] <= LIMITES[campo].max, `${inmueble.titulo}: ${campo}`);
    }
    assert.ok(inmueble.titulo.length <= 120);
  }
  assert.ok(PREDICCIONES_ANA.every((p) => ZONAS.includes(p.zona) && TIPOS_INMUEBLE.includes(p.tipo_inmueble)));
  assert.equal(USUARIOS.filter((u) => u.rol === 'admin').length, 1);
});

test('el precio estimado de cada dato de prueba es el que tasa el modelo publicado', () => {
  for (const dato of [...INMUEBLES, ...PREDICCIONES_ANA]) {
    const tasado = Math.round(predecirMilesUSD(dato) * 1000);
    assert.equal(dato.precio_estimado_usd, tasado, `${dato.titulo ?? dato.distrito}: el modelo tasa ${tasado}`);
  }
});

test('cada inmueble de prueba tiene fotos que existen y que corresponden a su tipo', () => {
  for (const inmueble of INMUEBLES) {
    assert.ok(inmueble.fotos.length >= 1 && inmueble.fotos.length <= LIMITES.fotos.max, inmueble.titulo);
    const prefijo = inmueble.tipo_inmueble === 'casa' ? 'casa-' : 'depa-';
    for (const foto of inmueble.fotos) {
      assert.ok(foto.startsWith(prefijo), `${inmueble.titulo}: ${foto} no es de un/a ${inmueble.tipo_inmueble}`);
      const ruta = path.join(RAIZ, `client/assets/img/seed/${foto}.jpg`);
      assert.ok(fs.existsSync(ruta), `no existe ${foto}.jpg`);
      assert.ok(fs.statSync(ruta).size <= 200 * 1024, `${foto}.jpg pesa más de 200 KB`);
    }
  }
});

test('ninguna página carga recursos de internet', () => {
  const carpetas = [path.join(RAIZ, 'client'), path.join(RAIZ, 'client/admin')];
  for (const carpeta of carpetas) {
    for (const archivo of fs.readdirSync(carpeta).filter((f) => f.endsWith('.html'))) {
      const externos = [...fs.readFileSync(path.join(carpeta, archivo), 'utf8').matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]);
      assert.deepEqual(externos, [], `${archivo} depende de ${externos.join(', ')}`);
    }
  }
});
