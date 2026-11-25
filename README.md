# InmoPredict

Sistema web de predicción de precios de venta de inmuebles con redes neuronales.

El propietario se registra con su DNI, obtiene una estimación del precio de su inmueble con un modelo de TensorFlow.js que se ejecuta en el navegador y lo publica en un catálogo público para clientes.

- **Cliente:** recorre el catálogo, lo filtra por tipo, zona, distrito y precio, y contacta al propietario.
- **Propietario:** estima el precio en dólares y soles, publica con fotos, cambia el estado de sus inmuebles y revisa sus consultas.
- **Administrador:** entrena y reentrena el modelo con el dataset y con los inmuebles del catálogo.

## Tecnologías

| Capa | Tecnología |
| --- | --- |
| Frontend (`client/`) | HTML5, CSS3, JavaScript (ES Modules), Bootstrap 5 |
| Modelo | TensorFlow.js (red neuronal densa), tfjs-vis, Papa Parse |
| Backend (`server/`) | Node.js, Express 5 (MVC), JWT, bcryptjs, express-validator, multer, helmet |
| Base de datos | MariaDB / MySQL (XAMPP) |

## Cómo funciona

- `client/` no instala nada: Bootstrap y TensorFlow.js llegan por CDN, por eso no tiene `package.json`.
- `server/` es la aplicación de Node: expone la API en `/api` y entrega los archivos de `client/`. Todo corre en un solo puerto (http://localhost:3000).
- `shared/contrato.js` define los nombres de los campos, los valores permitidos y los límites; lo importan el cliente y el servidor para que los datos se llamen igual en el formulario, en la API y en la base de datos.

## Requisitos

- [Node.js](https://nodejs.org) 22 o superior
- [XAMPP](https://www.apachefriends.org), para la base de datos
- [Git](https://git-scm.com)
- Conexión a internet: Bootstrap y TensorFlow.js se cargan desde jsDelivr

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
6. Cargar los datos de prueba:
   ```bash
   npm run seed
   ```
7. Iniciar el servidor:
   ```bash
   npm run dev
   ```
8. Abrir http://localhost:3000. Para comprobar la conexión, http://localhost:3000/api/salud debe responder `"bd": "conectada"`.

### Configuración (`server/.env`)

| Variable | Para qué sirve | Valor en XAMPP |
| --- | --- | --- |
| `PORT` | Puerto del servidor | `3000` |
| `DB_HOST` · `DB_PORT` | Dirección de la base de datos | `127.0.0.1` · `3306` |
| `DB_USER` · `DB_PASSWORD` | Usuario de la base de datos | `root` · vacío |
| `DB_NAME` | Nombre de la base de datos (el mismo que crea `schema.sql`) | `inmo_predict` |
| `JWT_SECRET` | Clave que firma las sesiones. Obligatoria y privada | la generada en el paso 4 |
| `JWT_EXPIRA` | Duración de la sesión | `2h` |

### Problemas frecuentes

| Mensaje | Solución |
| --- | --- |
| `npm` no se puede cargar porque la ejecución de scripts está deshabilitada | Usar la terminal `cmd` en lugar de PowerShell, o escribir `npm.cmd` en vez de `npm` |
| `No hay conexión con la base de datos` | Encender MySQL en el panel de XAMPP |
| `No existe la base inmo_predict` | Hacer el paso 5 |
| `EADDRINUSE` al iniciar | El puerto 3000 está ocupado: cerrar el otro servidor o cambiar `PORT` en `.env` |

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
| `npm run dev` | Servidor con recarga automática |
| `npm start` | Servidor en modo normal |
| `npm run seed` | Borra los datos y carga 4 usuarios, 24 inmuebles con fotos y 3 consultas |
| `npm run dataset` | Regenera el dataset de entrenamiento (`client/assets/data/inmuebles.csv`) |

## Modelo

Red neuronal densa de 6 entradas (superficie, habitaciones, año de construcción y la zona en tres columnas) con capas de 16 y 8 neuronas y 1 salida: el precio. Se entrena con un dataset **sintético** de 2000 filas calibrado con los casos de ejemplo del enunciado.

El modelo publicado (versión 1.0.0, en `client/assets/model/`) obtiene en los datos de prueba un R² de 0,9869 y un error medio de USD 16 108.

Para reentrenarlo, ingresar como administrador y abrir **Entrenar modelo**: se cargan los datos, se entrena, se compara con una regresión lineal y con la versión publicada, y se descargan los archivos del modelo nuevo.

## Estructura

```text
Sit-web-inmuebles/
├── client/                    frontend: lo que recibe el navegador (HTML, CSS y JS)
│   ├── *.html                 páginas: catálogo, detalle, login, registro, predecir, publicar, panel
│   ├── admin/                 entrenamiento del modelo (solo admin)
│   ├── assets/
│   │   ├── css/               variables.css (sistema visual) y estilos.css
│   │   ├── data/              inmuebles.csv (dataset de entrenamiento)
│   │   ├── img/               imagen de respaldo y fotos de los datos de prueba (seed/)
│   │   └── model/             modelo exportado: JSON, pesos y normalización
│   └── js/
│       ├── api.js · auth.js · config.js   conexión con la API, sesión y configuración
│       ├── components/        piezas reutilizables: navbar, tarjeta, avisos, ver contraseña
│       ├── ml/                predicción y preprocesamiento con TensorFlow.js
│       ├── pages/             un script por página
│       └── utils/             formatos y formularios
├── server/                    backend: API REST con Node.js y Express (MVC)
│   ├── index.js               arranca el servidor
│   ├── app.js                 configura Express: seguridad, archivos estáticos, rutas y errores
│   ├── config/                conexión a la base de datos y puerto
│   ├── routes/                URL → controlador
│   ├── controllers/           lógica de cada endpoint
│   ├── models/                consultas SQL parametrizadas
│   ├── middlewares/           seguridad, autenticación, validación, subida de fotos y errores
│   ├── utils/                 formato único de respuesta
│   ├── database/              schema.sql, seed.js, datos-prueba.js y el diagrama ER
│   ├── postman/               colección para probar la API
│   ├── scripts/               generar-dataset.js (dataset sintético de entrenamiento)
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
| GET | `/api/inmuebles/mios` | Token | Inmuebles del usuario autenticado en todos los estados, los más recientes primero |
| GET | `/api/inmuebles/:id_inmueble` | Público | Detalle de un inmueble publicado, con sus fotos y el contacto del propietario |
| POST | `/api/inmuebles` | Token | Publica un inmueble. Se envía como `multipart/form-data`, con los datos del inmueble y hasta 5 fotos (JPG, PNG o WebP de máximo 2 MB) en el campo `fotos` |
| PATCH | `/api/inmuebles/:id_inmueble/estado` | Dueño | Cambia el `estado` (`publicado`, `pausado` o `vendido`). Devuelve `id_inmueble` y `estado` |
| POST | `/api/predicciones` | Token | Guarda una consulta de precio: `superficie_m2`, `num_habitaciones`, `zona`, `anio_construccion`, `precio_estimado_usd` y `version_modelo`. Devuelve `id_prediccion` |
| GET | `/api/predicciones/mias` | Token | Consultas del usuario autenticado, las más recientes primero |
| GET | `/api/dataset/entrenamiento` | Admin | Filas del catálogo (`superficie_m2`, `num_habitaciones`, `zona`, `anio_construccion`, `precio_venta_usd`) para reentrenar el modelo |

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
