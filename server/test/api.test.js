// Pruebas de la API con el servidor real. Solo leen: no escriben en la base de datos.
// Si MySQL no está encendido, las que necesitan datos se omiten y el resto sigue.
import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, test } from 'node:test';
import { LIMITES, POR_PAGINA, ZONAS } from '../../shared/contrato.js';

process.env.JWT_SECRET ||= 'clave-solo-para-las-pruebas-0123456789';

const { default: app } = await import('../app.js');
const { ping, pool } = await import('../config/db.js');
const hayBase = await ping();
const sinBase = hayBase ? false : 'MySQL no está encendido o la base no existe';

let servidor;
let puerto;

before(async () => {
  servidor = http.createServer(app);
  await new Promise((resolver) => servidor.listen(0, resolver));
  puerto = servidor.address().port;
});

after(async () => {
  await new Promise((resolver) => servidor.close(resolver));
  await pool.end();
});

// Petición HTTP sin normalizar la ruta (fetch quitaría los "..")
const pedir = (ruta, { metodo = 'GET', cabeceras = {}, cuerpo } = {}) =>
  new Promise((resolver, rechazar) => {
    const req = http.request({ host: '127.0.0.1', port: puerto, path: ruta, method: metodo, headers: cabeceras }, (res) => {
      let texto = '';
      res.on('data', (d) => { texto += d; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(texto); } catch { /* la respuesta no es JSON */ }
        resolver({ estado: res.statusCode, cabeceras: res.headers, json, texto });
      });
    });
    req.on('error', rechazar);
    if (cuerpo) req.write(cuerpo);
    req.end();
  });

const enviarJson = (ruta, datos) =>
  pedir(ruta, { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json' }, cuerpo: JSON.stringify(datos) });

describe('estado del servidor', () => {
  test('/api/salud informa que la base está conectada', { skip: sinBase }, async () => {
    const { estado, json } = await pedir('/api/salud');
    assert.equal(estado, 200);
    assert.equal(json.data.bd, 'conectada');
  });

  test('las respuestas llevan las cabeceras de seguridad y la CSP no admite CDN', async () => {
    const { cabeceras } = await pedir('/index.html');
    assert.ok(cabeceras['content-security-policy']);
    assert.doesNotMatch(cabeceras['content-security-policy'], /jsdelivr|unpkg|cdnjs/);
    assert.equal(cabeceras['x-content-type-options'], 'nosniff');
    assert.equal(cabeceras['x-powered-by'], undefined);
  });

  test('solo las páginas con modelo admiten unsafe-eval', async () => {
    assert.match((await pedir('/predecir.html')).cabeceras['content-security-policy'], /unsafe-eval/);
    assert.match((await pedir('/modelo.html')).cabeceras['content-security-policy'], /unsafe-eval/);
    assert.doesNotMatch((await pedir('/index.html')).cabeceras['content-security-policy'], /unsafe-eval/);
  });

  test('no se sirven archivos del servidor ni de git', async () => {
    for (const ruta of ['/.env', '/server/.env', '/../server/.env', '/%2e%2e/server/.env', '/.git/config', '/package.json', '/server/package.json', '/uploads/../../.env']) {
      assert.equal((await pedir(ruta)).estado, 404, ruta);
    }
  });

  test('una ruta de la API que no existe responde 404 en el formato del contrato', async () => {
    const { estado, json } = await pedir('/api/usuarios');
    assert.equal(estado, 404);
    assert.equal(json.error.codigo, 'NO_ENCONTRADO');
  });
});

describe('sin sesión', () => {
  const protegidas = [
    ['GET', '/api/auth/perfil'],
    ['GET', '/api/inmuebles/mios'],
    ['POST', '/api/inmuebles'],
    ['PATCH', '/api/inmuebles/1/estado'],
    ['POST', '/api/predicciones'],
    ['GET', '/api/predicciones/mias'],
    ['GET', '/api/dataset/entrenamiento'],
  ];
  for (const [metodo, ruta] of protegidas) {
    test(`${metodo} ${ruta} pide iniciar sesión`, async () => {
      const { estado, json } = await pedir(ruta, { metodo });
      assert.equal(estado, 401);
      assert.equal(json.error.codigo, 'NO_AUTENTICADO');
    });
  }

  test('un token inventado no vale', async () => {
    const { estado } = await pedir('/api/auth/perfil', { cabeceras: { Authorization: 'Bearer inventado' } });
    assert.equal(estado, 401);
  });
});

describe('validación', () => {
  test('el DNI de 7 dígitos se rechaza con el error en su campo', async () => {
    const { estado, json } = await enviarJson('/api/auth/registro', { dni: '1234567', nombres: 'A', apellidos: 'B', password: 'Prueba123' });
    assert.equal(estado, 400);
    assert.ok(json.error.campos.dni);
  });

  test('una contraseña débil se rechaza', async () => {
    const { estado, json } = await enviarJson('/api/auth/registro', { dni: '12345678', nombres: 'A', apellidos: 'B', password: 'abc' });
    assert.equal(estado, 400);
    assert.ok(json.error.campos.password);
  });

  test('un JSON roto es un error del cliente, no del servidor', async () => {
    const { estado, json } = await pedir('/api/auth/login', { metodo: 'POST', cabeceras: { 'Content-Type': 'application/json' }, cuerpo: '{"dni": ' });
    assert.equal(estado, 400);
    assert.equal(json.error.codigo, 'VALIDACION');
  });

  test('un valor que no es simple (objeto o lista) se rechaza', async () => {
    const { estado } = await enviarJson('/api/auth/login', { dni: { $ne: '' }, password: 'x' });
    assert.equal(estado, 400);
  });

  test('el catálogo rechaza filtros fuera del contrato', async () => {
    for (const consulta of ['zona=luna', 'tipo_inmueble=castillo', 'orden=azar', 'pagina=0', 'precio_min=500&precio_max=100', 'precio_min=-1']) {
      const { estado, json } = await pedir(`/api/inmuebles?${consulta}`);
      assert.equal(estado, 400, consulta);
      assert.equal(json.error.codigo, 'VALIDACION');
    }
  });

  test('los comparables exigen zona y superficie válidas', async () => {
    assert.equal((await pedir('/api/inmuebles/comparables')).estado, 400);
    assert.equal((await pedir('/api/inmuebles/comparables?zona=luna&superficie_m2=100')).estado, 400);
    assert.equal((await pedir(`/api/inmuebles/comparables?zona=centro&superficie_m2=${LIMITES.superficie_m2.max + 1}`)).estado, 400);
  });

  test('el id de un inmueble debe ser un entero positivo', async () => {
    assert.equal((await pedir('/api/inmuebles/abc')).estado, 400);
    assert.equal((await pedir('/api/inmuebles/0')).estado, 400);
  });
});

describe('catálogo', () => {
  test('el listado entrega una página con su paginación', { skip: sinBase }, async () => {
    const { estado, json } = await pedir('/api/inmuebles');
    assert.equal(estado, 200);
    const { items, pagina, por_pagina, total } = json.data;
    assert.equal(pagina, 1);
    assert.equal(por_pagina, POR_PAGINA);
    assert.ok(items.length <= POR_PAGINA && items.length <= total);
    for (const inmueble of items) {
      assert.equal(inmueble.estado, 'publicado');
      assert.equal('password_hash' in inmueble || 'dni' in inmueble || 'telefono' in inmueble, false, 'no debe salir información privada del dueño');
    }
  });

  test('ordenar por precio ordena de verdad', { skip: sinBase }, async () => {
    const asc = (await pedir('/api/inmuebles?orden=precio_asc')).json.data.items.map((i) => i.precio_venta_usd);
    assert.deepEqual(asc, [...asc].sort((a, b) => a - b));
    const desc = (await pedir('/api/inmuebles?orden=precio_desc')).json.data.items.map((i) => i.precio_venta_usd);
    assert.deepEqual(desc, [...desc].sort((a, b) => b - a));
  });

  test('un filtro de zona devuelve solo esa zona', { skip: sinBase }, async () => {
    for (const zona of ZONAS) {
      const { items } = (await pedir(`/api/inmuebles?zona=${zona}`)).json.data;
      assert.ok(items.every((i) => i.zona === zona), zona);
    }
  });

  test('un inmueble inexistente responde 404', { skip: sinBase }, async () => {
    const { estado, json } = await pedir('/api/inmuebles/999999999');
    assert.equal(estado, 404);
    assert.equal(json.error.codigo, 'NO_ENCONTRADO');
  });

  test('el detalle trae fotos y el contacto del dueño sin datos privados', { skip: sinBase }, async () => {
    const [primero] = (await pedir('/api/inmuebles')).json.data.items;
    if (!primero) return;
    const { estado, json } = await pedir(`/api/inmuebles/${primero.id_inmueble}`);
    assert.equal(estado, 200);
    assert.ok(Array.isArray(json.data.fotos));
    assert.deepEqual(Object.keys(json.data.contacto).sort(), ['nombres', 'telefono']);
  });

  test('los comparables son de la misma zona, con superficie parecida y sin el propio inmueble', { skip: sinBase }, async () => {
    const [primero] = (await pedir('/api/inmuebles')).json.data.items;
    if (!primero) return;
    const consulta = `zona=${primero.zona}&superficie_m2=${primero.superficie_m2}&excluir=${primero.id_inmueble}`;
    const { estado, json } = await pedir(`/api/inmuebles/comparables?${consulta}`);
    assert.equal(estado, 200);
    assert.ok(json.data.items.length <= 3);
    for (const similar of json.data.items) {
      assert.equal(similar.zona, primero.zona);
      assert.notEqual(similar.id_inmueble, primero.id_inmueble);
      assert.ok(Math.abs(similar.superficie_m2 - primero.superficie_m2) <= primero.superficie_m2 * 0.25 + 0.01);
    }
  });
});

describe('inicio de sesión', () => {
  test('credenciales incorrectas dan 401 genérico y el sexto intento seguido se bloquea', { skip: sinBase }, async () => {
    for (let intento = 1; intento <= 5; intento++) {
      const { estado, json } = await enviarJson('/api/auth/login', { dni: '99999999', password: 'Equivocada1' });
      assert.equal(estado, 401, `intento ${intento}`);
      assert.equal(json.error.codigo, 'CREDENCIALES_INVALIDAS');
      assert.equal(json.error.mensaje, 'DNI o contraseña incorrectos');
    }
    const bloqueado = await enviarJson('/api/auth/login', { dni: '99999999', password: 'Equivocada1' });
    assert.equal(bloqueado.estado, 429);
    assert.equal(bloqueado.json.error.codigo, 'DEMASIADOS_INTENTOS');
  });
});
