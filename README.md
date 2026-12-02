# InmoPredict

Sistema web de predicción de precios de venta de inmuebles con redes neuronales.

El propietario se registra con su DNI, obtiene una estimación del precio de su inmueble con un modelo de TensorFlow.js que se ejecuta en el navegador y lo publica en un catálogo público para clientes.

![Catálogo de InmoPredict](docs/img/01-catalogo.jpg)

- **Cliente:** recorre el catálogo, lo filtra por tipo, zona, distrito y precio, ve los precios en dólares o soles y contacta al propietario.
- **Propietario:** estima el precio con una explicación de qué factores lo mueven, publica con fotos, cambia el estado de sus inmuebles y revisa sus consultas.
- **Administrador:** entrena y reentrena el modelo con el dataset y con los inmuebles del catálogo.

## Tecnologías

| Capa | Tecnología |
| --- | --- |
| Frontend (`client/`) | HTML5, CSS3, JavaScript (ES Modules), Bootstrap 5 con tema claro y oscuro |
| Modelo | TensorFlow.js (red neuronal densa), tfjs-vis, Papa Parse |
| Backend (`server/`) | Node.js, Express 5 (MVC), JWT, bcryptjs, express-validator, multer, helmet |
| Base de datos | MariaDB / MySQL (XAMPP) |

## Cómo funciona

- `client/` no instala nada ni se compila: las librerías de terceros están dentro del proyecto, en `client/assets/vendor`, así que **funciona sin internet** ([licencias](client/assets/vendor/LICENCIAS.md)).
- `server/` es la aplicación de Node: expone la API en `/api` y entrega los archivos de `client/`. Todo corre en un solo puerto (http://localhost:3000).
- `shared/contrato.js` define los nombres de los campos, los valores permitidos y los límites; lo importan el cliente y el servidor para que los datos se llamen igual en el formulario, en la API y en la base de datos.

## Documentación

| Documento | Para qué |
| --- | --- |
| [Informe del modelo](docs/informe-modelo.md) | Dataset, arquitectura, entrenamiento, métricas y límites |
| [Manual de usuario](docs/manual-de-usuario.md) | Cada pantalla, con capturas |
| [Arquitectura](docs/arquitectura.md) | Cómo está construido y por qué |
| [Guion de la demo](docs/guion-demo.md) | Los 7 minutos de la presentación, paso a paso |
| [Preguntas probables](docs/preguntas-frecuentes.md) | Respuestas a lo que puede preguntar el profesor |
| [Presentación](docs/presentacion/index.html) | Diapositivas: se abren con doble clic en el navegador |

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
| `EADDRINUSE` al iniciar | El puerto 3000 está ocupado: cerrar el otro servidor o cambiar el puerto |

## Usuarios de prueba

Se crean con `npm run seed`.

| Rol | Nombre | DNI | Contraseña |
| --- | --- | --- | --- |
| Administrador | Admin | 00000001 | Admin1234 |
| Propietario | Ana | 11111111 | Prueba123 |
| Propietario | Luis | 22222222 | Prueba123 |
| Propietario | María | 33333333 | Prueba123 |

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

## Modelo

Red neuronal densa de 10 entradas con capas de 16 y 8 neuronas y 1 salida: el precio. Las entradas son la superficie, las habitaciones, los baños, el año de construcción, la zona (3 columnas), el tipo de inmueble (2 columnas) y un número que resume el precio por m² típico del lugar (región, provincia y distrito). Se entrena con **avisos de venta reales de Perú**: 13 324 avisos de Properati (2019-2020) y de Ubicasa (2026), con los datos que faltan completados solo para entrenar.

El modelo publicado (versión 2.0.0, en `client/assets/model/`) se mide con avisos que sí traen habitaciones y baños: en promedio de 5 separaciones 80/20 tiene un R² de 0,82 y un error medio del 20 % del precio, frente a 0,78 y 23 % de una referencia sin red. Los 5 precios de ejemplo del enunciado ya no se cumplen a ±10 %: eran precios inventados y el modelo aprende del mercado real. Todo está explicado en el [informe del modelo](docs/informe-modelo.md), y la página **El modelo** de la aplicación los recalcula en vivo.

Para reentrenarlo hay dos caminos. Desde el terminal, `npm run entrenar` (siempre da el mismo resultado). Desde la aplicación, ingresar como administrador y abrir **Entrenar modelo**: se cargan los datos, se entrena, se compara con una regresión lineal y con la versión publicada, y se descargan los archivos del modelo nuevo. Del catálogo solo entran los inmuebles cuyo precio pedido está entre 0,5 y 1,5 veces su tasación.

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
│       ├── ml/                predicción, explicación y preprocesamiento con TensorFlow.js
│       ├── pages/             un script por página
│       └── utils/             formatos, preferencias y formularios
├── server/                    backend: API REST con Node.js y Express (MVC)
│   ├── index.js               arranca el servidor
│   ├── app.js                 configura Express: seguridad, archivos estáticos, rutas y errores
│   ├── config/                conexión a la base de datos, puerto y variables de entorno
│   ├── routes/                URL → controlador
│   ├── controllers/           lógica de cada endpoint
│   ├── models/                consultas SQL parametrizadas
│   ├── middlewares/           seguridad, autenticación, validación, subida de fotos y errores
│   ├── utils/                 formato único de respuesta y lector de CSV
│   ├── database/              schema.sql, seed.js, datos-prueba.js y el diagrama ER
│   ├── postman/               colección para probar la API
│   ├── scripts/               preparar-datos-reales.js y entrenar-modelo.js
│   ├── test/                  pruebas automáticas (npm test)
│   ├── uploads/               fotos subidas (se crea al iniciar; no se versiona)
│   ├── .env.example           plantilla de configuración (el .env real no se sube)
│   └── package.json           dependencias y comandos del servidor
├── shared/
│   └── contrato.js            nombres, valores y límites que usan client y server
├── docs/                      informe, manual, arquitectura, guion, preguntas y presentación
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
| `predicciones` | Las consultas de precio de cada usuario |

El esquema completo está en [`server/database/schema.sql`](server/database/schema.sql).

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
| POST | `/api/inmuebles` | Token | Publica un inmueble. Se envía como `multipart/form-data`, con los datos del inmueble y hasta 5 fotos (JPG, PNG o WebP de máximo 2 MB) en el campo `fotos` |
| PATCH | `/api/inmuebles/:id_inmueble/estado` | Dueño | Cambia el `estado` (`publicado`, `pausado` o `vendido`). Devuelve `id_inmueble` y `estado` |
| POST | `/api/predicciones` | Token | Guarda una consulta de precio: `superficie_m2`, `num_habitaciones`, `zona`, `anio_construccion`, `precio_estimado_usd` y `version_modelo`. Devuelve `id_prediccion` |
| GET | `/api/predicciones/mias` | Token | Consultas del usuario autenticado, las más recientes primero |
| GET | `/api/dataset/entrenamiento` | Admin | Filas del catálogo (`superficie_m2`, `num_habitaciones`, `zona`, `anio_construccion`, `precio_venta_usd`) para reentrenar el modelo. Deja fuera los precios muy alejados de la tasación |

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
