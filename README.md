# InmoPredict

**Sistema web que estima el precio de venta de una casa o un departamento con una red neuronal que corre en el navegador, y lo publica en un catálogo público.**

Proyecto final del curso, Caso propuesto 01. Node.js + Express · MariaDB · TensorFlow.js · Bootstrap 5.

- [Qué hace](#qué-hace) · [Pantallas](#pantallas)
- [El modelo de IA](#el-modelo-de-ia)
- [Tecnologías](#tecnologías) · [Arquitectura](#arquitectura) · [Seguridad](#seguridad)
- [Instalación desde cero](#instalación-desde-cero) · [Usuarios de prueba](#usuarios-de-prueba)
- [Comandos](#comandos) · [Pruebas](#pruebas)
- [Estructura del proyecto](#estructura) · [Base de datos](#base-de-datos) · [API](#api) · [Postman](#colección-de-postman)
- [Equipo](#equipo)

## Qué hace

| Rol | Qué puede hacer |
| --- | --- |
| **Cliente** (sin cuenta) | Recorre el catálogo, lo filtra por tipo, zona, distrito y precio, ve los precios en dólares o soles y contacta al propietario por WhatsApp. |
| **Propietario** (con DNI) | Estima el precio de su inmueble y ve qué factores lo mueven, lo publica con fotos, cambia su estado (publicado, pausado, vendido) y revisa sus consultas. |
| **Administrador** | Entrena y reentrena el modelo con el dataset real y con los inmuebles del catálogo, y lo compara con la versión publicada. |

### Pantallas

| Pantalla | Qué ofrece |
| --- | --- |
| **Catálogo** (`/`) | Buscador por tipo, zona, distrito y rango de precio; precios en USD o S/ (se recuerda la elección); vista en cuadrícula o lista; orden por recientes o por precio; 12 inmuebles por página; etiquetas «Nuevo» y «Bajo la tasación». |
| **Detalle** | Galería de fotos con ampliación, tasación de la IA frente al precio pedido (medidor de −20 % a +20 %), contacto por WhatsApp, enlace para copiar e inmuebles similares. |
| **Registro e inicio de sesión** | Cuenta con DNI de 8 dígitos y contraseña segura, con los errores bajo cada campo. |
| **Estimar precio** | Precio estimado en USD y S/ con su rango, «¿Por qué este precio?» (cuánto mueve cada característica), curva de precio según la superficie, avisos de baja confianza e inmuebles parecidos del catálogo. Guarda un historial de consultas. |
| **Publicar** | Formulario con hasta 5 fotos (arrastrar o elegir), comparación del precio pedido con la estimación del modelo y alerta si se aleja más de 20 %. |
| **Panel** | Resumen de los inmuebles del propietario, cambio de estado (publicado, pausado, vendido) y su historial de consultas. |
| **El modelo** | Explica la red, sus métricas y la recalcula en vivo en el navegador. |
| **Entrenar modelo** (admin) | Carga los datos, entrena, evalúa frente a una regresión lineal y a la versión publicada, y exporta los archivos. |

La interfaz es responsive, tiene modo claro y oscuro y funciona sin internet.

## El modelo de IA

Una **red neuronal densa** (10 entradas → 16 → 8 → 1) que se descarga una vez y predice en el navegador con TensorFlow.js: los datos del inmueble no viajan al servidor.

```mermaid
flowchart LR
    A["Datos del inmueble<br/>superficie · habitaciones · baños<br/>año · zona · tipo"] --> C
    B["Región, provincia y distrito<br/>→ precio por m² típico del lugar"] --> C
    C["Red neuronal<br/>10 → 16 → 8 → 1"] --> D["Precio estimado<br/>± error medio del modelo"]
```

**Datos.** Se entrena con **13 324 avisos de venta reales de Perú**: Properati (2019-2020) y Ubicasa (2026). Se pasan los soles a dólares y se quitan duplicados y precios extremos. Muchos avisos no traen habitaciones ni año; esos datos se completan con la mediana de inmuebles parecidos **solo para entrenar**, y el modelo se mide únicamente con avisos que sí traen habitaciones y baños.

**El lugar como número.** La región, la provincia y el distrito son texto y la red solo entiende números. Se convierten en el precio por m² típico del lugar, calculado con los avisos reales: cada nivel se mezcla con el anterior, de modo que un distrito con pocos avisos se apoya en su provincia. Si el distrito no se conoce, se usa el de la provincia o la región y la pantalla avisa. Fue lo que más mejoró el modelo: el error bajó de 31 % a 20 %.

**Resultados** (versión 2.0.0, promedio de 5 separaciones 80/20, medido con avisos con habitaciones y baños reales):

| | Red neuronal | Referencia sin red* |
| --- | --- | --- |
| R² | **0,82** | 0,78 |
| Error medio (% del precio) | **20 %** | 23 % |
| Estimaciones a menos de 20 % del precio real | **60 %** | 52 % |

\* Precio por m² típico de la misma región, zona y tipo, por la superficie. Cada predicción se compara con el precio real de avisos que el modelo no vio al entrenar.

**Qué hay que saber.**

- El 82 % de los avisos es de Lima y Callao: en provincias la estimación es menos precisa.
- Solo el 16 % de los avisos trae el año de construcción, así que el modelo aprendió poco sobre su efecto.
- Son precios pedidos por el vendedor, no precios de cierre.
- El rango ± que muestra la pantalla es el error medio del modelo, no un intervalo de confianza estadístico.

**Reentrenar.** Desde el terminal, `npm run entrenar` (da siempre los mismos pesos). Desde la aplicación, entrar como administrador y abrir **Entrenar modelo**: se cargan los datos, se entrena, se compara con una regresión lineal y con la versión publicada, y se descargan los archivos del modelo nuevo. Del catálogo solo entran los inmuebles cuyo precio pedido está entre 0,5 y 1,5 veces su tasación.

## Tecnologías

| Capa | Tecnología |
| --- | --- |
| Frontend (`client/`) | HTML5, CSS3, JavaScript (ES Modules), Bootstrap 5 con tema claro y oscuro |
| Modelo | TensorFlow.js (red neuronal densa), tfjs-vis, Papa Parse |
| Backend (`server/`) | Node.js, Express 5 (MVC), JWT, bcryptjs, express-validator, multer, helmet |
| Base de datos | MariaDB / MySQL (XAMPP) |

- `client/` no instala nada ni se compila: las librerías de terceros están dentro del proyecto, en `client/assets/vendor`, así que **funciona sin internet** ([licencias](client/assets/vendor/LICENCIAS.md)).
- `server/` expone la API en `/api` y entrega los archivos de `client/`. Todo corre en un solo puerto (http://localhost:3000).
- `shared/contrato.js` define los nombres de los campos, los valores permitidos y los límites; lo importan el cliente y el servidor para que los datos se llamen igual en el formulario, en la API y en la base de datos.

## Arquitectura

Una petición recorre el servidor siempre en el mismo orden, y cada capa hace una sola cosa:

```text
Navegador → routes/ (URL y validación) → controllers/ (qué hacer) → models/ (SQL parametrizado) → MariaDB
              ↑                                                                                        
        shared/contrato.js: los mismos nombres, valores y límites en cliente, servidor y base de datos
```

- **Un dato se llama igual en todas partes:** el `name` del formulario, el campo JSON y la columna de la base (`superficie_m2`, `num_habitaciones`, `anio_construccion`…). `shared/contrato.js` es la única fuente de esos nombres, de los valores cerrados (zonas, tipos, estados, roles) y de los límites.
- **Respuestas uniformes:** toda la API responde con el mismo formato y los errores traen los campos con el mismo nombre que los inputs.
- **Dinero:** siempre en USD completos; el modelo trabaja en miles de USD y el paso a dólares está en un solo lugar. Los soles se calculan en pantalla.
- **Sin compilación ni dependencias de internet:** el frontend son módulos de JavaScript servidos tal cual, con las librerías copiadas dentro del proyecto.

## Seguridad

- **Contraseñas** cifradas con bcrypt; nunca se guardan en claro ni salen en una respuesta.
- **Sesión** con token JWT firmado con una clave propia que el servidor exige al arrancar.
- **Ingreso:** mensaje único para un DNI inexistente o una contraseña incorrecta, y bloqueo temporal tras 5 intentos fallidos.
- **SQL** siempre parametrizado; los datos del usuario se muestran con `textContent`, nunca como HTML.
- **Validación** de cada ruta en el servidor con los mismos límites del contrato, además de la del navegador.
- **Cabeceras de seguridad** (helmet) y una política de contenido (CSP) que solo permite recursos propios.
- **Fotos:** tipos JPG, PNG o WebP, máximo 2 MB y 5 por inmueble; el servidor no entrega archivos internos ni de git.
- **Permisos:** solo el dueño cambia el estado de su inmueble; el entrenamiento es solo para el administrador.

## Requisitos

- [Node.js](https://nodejs.org) 22 o superior
- [XAMPP](https://www.apachefriends.org), para la base de datos
- [Git](https://git-scm.com)

## Instalación desde cero

Los comandos son para Windows.

1. Clonar el repositorio:
   ```bash
   git clone https://github.com/franclinmendoza7693-netizen/Sit-web-inmuebles.git
   cd Sit-web-inmuebles
   ```
2. Entrar a la carpeta del servidor e instalar las dependencias. Los pasos siguientes se ejecutan desde esta carpeta:
   ```bash
   cd server
   npm install
   ```
3. Crear el archivo de configuración:
   ```bash
   copy .env.example .env
   ```
4. Generar una clave para firmar las sesiones y pegarla en `.env`, en la línea `JWT_SECRET=`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
5. Encender **MySQL** en el panel de XAMPP y crear la base de datos. Atención: este paso borra la base `inmo_predict` si ya existe. Elegir una de las dos formas:
   - **phpMyAdmin** (requiere encender también Apache): abrir http://localhost/phpmyadmin, sin seleccionar ninguna base entrar a la pestaña **Importar** y elegir `server/database/schema.sql`.
   - **Terminal** (cambiar la ruta si XAMPP no está en `C:\xampp`):
     ```bash
     cmd /c "C:\xampp\mysql\bin\mysql.exe -u root < database\schema.sql"
     ```
6. Cargar los datos de prueba y encender el servidor. `npm run demo` hace las dos cosas; por separado serían `npm run seed` y `npm run dev`:
   ```bash
   npm run demo
   ```
7. Abrir http://localhost:3000. Para comprobar la conexión, http://localhost:3000/api/salud debe responder `"bd": "conectada"`.

Si el puerto 3000 está ocupado por otro programa, cambiar `PORT` en `.env` o abrir con otro puerto: `$env:PORT=3050; npm run demo`.

**¿Ya tenías la base de una versión anterior?** La versión 2.0.0 agrega columnas (`num_banos`, y tipo y lugar en `predicciones`). Para conservar tus datos, aplicar [`server/database/migrations/002_modelo_v2.sql`](server/database/migrations/002_modelo_v2.sql); si no importa perderlos, repetir el paso 5 y luego `npm run seed`.

### Configuración (`server/.env`)

| Variable | Para qué sirve | Valor en XAMPP |
| --- | --- | --- |
| `PORT` | Puerto del servidor | `3000` |
| `DB_HOST` · `DB_PORT` | Dirección de la base de datos | `127.0.0.1` · `3306` |
| `DB_USER` · `DB_PASSWORD` | Usuario de la base de datos | `root` · vacío |
| `DB_NAME` | Nombre de la base de datos (el mismo que crea `schema.sql`) | `inmo_predict` |
| `JWT_SECRET` | Clave que firma las sesiones. **Obligatoria**: sin ella el servidor no arranca | la generada en el paso 4 |
| `JWT_EXPIRA` | Duración de la sesión (opcional) | `2h` |

Todo esto es para desarrollo y presentaciones en tu propio equipo: el usuario `root` sin contraseña de XAMPP no debe usarse en un servidor real.

### Problemas frecuentes

| Mensaje | Solución |
| --- | --- |
| `npm` no se puede cargar porque la ejecución de scripts está deshabilitada | Usar la terminal `cmd` en lugar de PowerShell, o escribir `npm.cmd` en vez de `npm` |
| `No se puede iniciar el servidor: Falta JWT_SECRET` | Hacer los pasos 3 y 4 |
| `No hay conexión con la base de datos` | Encender MySQL en el panel de XAMPP |
| `No existe la base inmo_predict` | Hacer el paso 5 |
| `Unknown column 'num_banos'` | La base es de una versión anterior: aplicar la migración 002 o repetir el paso 5 |
| `EADDRINUSE` al iniciar | El puerto 3000 está ocupado: cerrar el otro servidor o cambiar el puerto |

## Usuarios de prueba

Se crean con `npm run seed`.

| Rol | Nombre | DNI | Contraseña |
| --- | --- | --- | --- |
| Administrador | Admin | 00000001 | Admin1234 |
| Propietario | Ana | 11111111 | Prueba123 |
| Propietario | Luis | 22222222 | Prueba123 |
| Propietario | María | 33333333 | Prueba123 |

Para probar la estimación: con Ana, **Estimar precio** → departamento, zona Centro, Lima · Lima · Miraflores, 120 m², 3 habitaciones, 2 baños, año 2008 → **US$ 236 567**.

## Comandos

Se ejecutan dentro de `server/`.

| Comando | Descripción |
| --- | --- |
| `npm run demo` | Carga los datos de prueba y enciende el servidor |
| `npm run dev` | Servidor con recarga automática |
| `npm start` | Servidor en modo normal |
| `npm run seed` | Borra los datos y carga 4 usuarios, 24 inmuebles con fotos y 3 consultas. No se ejecuta con `NODE_ENV=production` |
| `npm run datos-reales -- <properati.csv> <ubicasa.csv>` | Une y limpia los avisos reales y escribe el dataset de entrenamiento (`client/assets/data/inmuebles-reales.csv`) |
| `npm run entrenar` | Entrena el modelo con ese dataset y publica los archivos en `client/assets/model/`. Con `-- --validar` solo mide, repitiendo el entrenamiento con 5 separaciones |
| `npm test` | Ejecuta las pruebas automáticas |

## Pruebas

`npm test` usa el ejecutor de pruebas integrado de Node: no instala nada. Comprueba:

- **El modelo:** recalcula la red sin TensorFlow desde los archivos exportados y verifica el R² y el error en el 20 % de prueba, que supere la referencia sin red y que reaccione bien a cada característica. Otra prueba ejecuta TensorFlow.js de verdad y comprueba que dé lo mismo.
- **La coherencia:** que el esquema SQL, los formularios HTML, el README, la colección de Postman y los datos de prueba coincidan con el contrato.
- **La API:** cabeceras de seguridad, rutas protegidas, validaciones, filtros, comparables y el bloqueo del ingreso. Solo lee de la base de datos; se omite si MySQL no está encendido.
- **El cliente:** las funciones de precios, monedas y fechas, y la predicción con su explicación.

## Estructura

```text
Sit-web-inmuebles/
├── client/                    frontend: lo que recibe el navegador (HTML, CSS y JS)
│   ├── *.html                 páginas: catálogo, detalle, login, registro, estimar, publicar, panel y modelo
│   ├── admin/                 entrenamiento del modelo (solo admin)
│   ├── assets/
│   │   ├── css/               variables.css (colores, fuentes, tema oscuro) y estilos.css
│   │   ├── data/              inmuebles-reales.csv (avisos reales de entrenamiento)
│   │   ├── img/               ícono, silueta de la portada, imagen de respaldo y fotos de los datos de prueba
│   │   ├── model/             modelo exportado: JSON, pesos y normalización
│   │   └── vendor/            Bootstrap, iconos, fuentes, TensorFlow.js y Papa Parse, copiados para trabajar sin internet
│   └── js/
│       ├── api.js · auth.js · config.js · tema.js   conexión con la API, sesión, configuración y tema
│       ├── components/        piezas reutilizables: navbar, pie, tarjeta, galería de imágenes, avisos
│       ├── ml/                preprocesamiento, red, evaluación, predicción y explicación con TensorFlow.js
│       ├── pages/             un script por página
│       └── utils/             formatos, preferencias, formularios y sugerencias de lugares
├── server/                    backend: API REST con Node.js y Express (MVC)
│   ├── index.js               arranca el servidor
│   ├── app.js                 configura Express: seguridad, archivos estáticos, rutas y errores
│   ├── config/                conexión a la base de datos, puerto y variables de entorno
│   ├── routes/                URL → controlador
│   ├── controllers/           lógica de cada endpoint
│   ├── models/                consultas SQL parametrizadas
│   ├── middlewares/           seguridad, autenticación, validación, subida de fotos y errores
│   ├── utils/                 formato único de respuesta y lector de CSV
│   ├── database/              schema.sql, migrations/, seed.js, datos-prueba.js y el diagrama ER
│   ├── postman/               colección para probar la API
│   ├── scripts/               preparar-datos-reales.js y entrenar-modelo.js
│   ├── test/                  pruebas automáticas (npm test)
│   ├── uploads/               fotos subidas (se crea al iniciar; no se versiona)
│   ├── .env.example           plantilla de configuración (el .env real no se sube)
│   └── package.json           dependencias y comandos del servidor
├── shared/
│   └── contrato.js            nombres, valores y límites que usan client y server
├── .editorconfig · .prettierrc · .gitattributes   mismo formato de código en las 3 PCs
└── .gitignore · README.md
```

## Base de datos

![Diagrama entidad-relación de InmoPredict](server/database/diagrama-er.png)

| Tabla | Guarda |
| --- | --- |
| `usuarios` | Propietarios y administrador, con la contraseña cifrada |
| `inmuebles` | Los inmuebles publicados, con su precio de venta, el estimado y su estado |
| `fotos_inmueble` | Las fotos de cada inmueble |
| `predicciones` | Las consultas de precio de cada usuario, con el tipo y el lugar consultados |

El esquema completo está en [`server/database/schema.sql`](server/database/schema.sql). Los cambios posteriores van como migraciones en [`server/database/migrations/`](server/database/migrations/).

## API

Todas las respuestas tienen la forma `{ ok, data, mensaje }` o `{ ok: false, error: { codigo, mensaje, campos } }`. Las rutas con token reciben la cabecera `Authorization: Bearer <token>`.

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| GET | `/api/salud` | Público | Estado del servidor y de la base de datos |
| POST | `/api/auth/registro` | Público | Registro de propietario con DNI y contraseña |
| POST | `/api/auth/login` | Público | Inicio de sesión; devuelve un token JWT |
| GET | `/api/auth/perfil` | Token | Datos del usuario autenticado |
| GET | `/api/inmuebles` | Público | Catálogo de inmuebles publicados. Filtros opcionales: `tipo_inmueble`, `zona`, `distrito`, `precio_min`, `precio_max`; `orden` (`recientes`, `precio_asc`, `precio_desc`) y `pagina`. Devuelve `items`, `pagina`, `por_pagina` y `total` |
| GET | `/api/inmuebles/comparables` | Público | Hasta 3 inmuebles publicados de la misma `zona` y con `superficie_m2` parecida (±25 %). Acepta `excluir` con el id de un inmueble |
| GET | `/api/inmuebles/mios` | Token | Inmuebles del usuario autenticado en todos los estados, los más recientes primero |
| GET | `/api/inmuebles/:id_inmueble` | Público | Detalle de un inmueble publicado, con sus fotos y el contacto del propietario |
| POST | `/api/inmuebles` | Token | Publica un inmueble. Se envía como `multipart/form-data`, con los datos del inmueble (incluidos `num_banos`, `tipo_inmueble`, `region`, `provincia` y `distrito`) y hasta 5 fotos (JPG, PNG o WebP de máximo 2 MB) en el campo `fotos` |
| PATCH | `/api/inmuebles/:id_inmueble/estado` | Dueño | Cambia el `estado` (`publicado`, `pausado` o `vendido`). Devuelve `id_inmueble` y `estado` |
| POST | `/api/predicciones` | Token | Guarda una consulta de precio: `tipo_inmueble`, `region`, `provincia`, `distrito`, `superficie_m2`, `num_habitaciones`, `num_banos`, `zona`, `anio_construccion`, `precio_estimado_usd` y `version_modelo`. Devuelve `id_prediccion` |
| GET | `/api/predicciones/mias` | Token | Consultas del usuario autenticado, las más recientes primero |
| GET | `/api/dataset/entrenamiento` | Admin | Filas del catálogo (superficie, habitaciones, baños, zona, tipo, lugar, año y `precio_venta_usd`) para reentrenar el modelo. Deja fuera los precios muy alejados de la tasación |

## Colección de Postman

El archivo [`server/postman/InmoPredict.postman_collection.json`](server/postman/InmoPredict.postman_collection.json) prueba todos los endpoints, incluidos los casos de error.

1. Con el servidor encendido, recargar los datos de prueba: `npm run seed`.
2. En Postman, pulsar **Import** y elegir el archivo.
3. Ejecutar la colección completa y en orden con **Run collection**. Las peticiones de inicio de sesión guardan el token para las siguientes.
4. Para publicar con fotos, activar la fila `fotos` de la petición **Publicar inmueble** y elegir los archivos.

Si el servidor usa otro puerto, cambiar la variable `base` de la colección.

## Equipo

| Integrante | Responsabilidad |
| --- | --- |
| Franclin | Backend y base de datos |
| Miguel | Modelo de Machine Learning |
| Robert | Frontend y experiencia de usuario |
