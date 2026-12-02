-- Modelo 2.0.0: baños en inmuebles y predicciones, y tipo y lugar en las predicciones.
-- Para una base que ya existe. Una base nueva ya trae estas columnas desde schema.sql.
-- Los inmuebles y las consultas anteriores quedan con 1 baño y con el lugar «sin dato»:
-- se pueden corregir a mano o volver a cargar con npm run seed.
USE inmo_predict;

ALTER TABLE inmuebles
  ADD COLUMN num_banos TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER num_habitaciones;
ALTER TABLE inmuebles
  ALTER COLUMN num_banos DROP DEFAULT;

ALTER TABLE predicciones
  ADD COLUMN tipo_inmueble ENUM('casa','departamento') NOT NULL DEFAULT 'departamento' AFTER id_usuario,
  ADD COLUMN region        VARCHAR(60) NOT NULL DEFAULT 'sin dato' AFTER tipo_inmueble,
  ADD COLUMN provincia     VARCHAR(60) NOT NULL DEFAULT 'sin dato' AFTER region,
  ADD COLUMN distrito      VARCHAR(60) NOT NULL DEFAULT 'sin dato' AFTER provincia,
  ADD COLUMN num_banos     TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER num_habitaciones;
ALTER TABLE predicciones
  ALTER COLUMN tipo_inmueble DROP DEFAULT,
  ALTER COLUMN region DROP DEFAULT,
  ALTER COLUMN provincia DROP DEFAULT,
  ALTER COLUMN distrito DROP DEFAULT,
  ALTER COLUMN num_banos DROP DEFAULT;
