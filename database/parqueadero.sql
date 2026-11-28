-- =====================================================================
-- Parqueadero LPR: script SQL completo de la base de datos
-- Tablas, tipos, índices, restricciones y datos base (sede, carriles,
-- 15 espacios, tarifas v1 y usuarios de prueba). No necesita internet.
--
-- Uso (con Docker encendido), desde la raíz del proyecto:
--   .\scripts\restaurar.ps1 -Archivo database\parqueadero.sql
-- o a mano:
--   docker cp database/parqueadero.sql parqueadero-db:/tmp/parqueadero.sql
--   docker exec parqueadero-db psql -U <POSTGRES_USER> -d <POSTGRES_DB> -f /tmp/parqueadero.sql
--
-- Borra y vuelve a crear todas las tablas: úselo solo en una base de desarrollo o demo.
-- Usuarios: admin@parqueadero.local / Admin123*  ·  operador@parqueadero.local / Operador123*
-- Se generó con pg_dump a partir de las migraciones de Prisma + prisma/seed.ts.
-- =====================================================================

--
-- PostgreSQL database dump
--

\restrict my0TmtXXgYAgdh2BvURPKH4cidnBXHmk5UXAYJrSPN5kFgAiwIVLxr0GWfw4Snq

-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE IF EXISTS ONLY public.tarifas DROP CONSTRAINT IF EXISTS tarifas_sede_id_fkey;
ALTER TABLE IF EXISTS ONLY public.permanencias DROP CONSTRAINT IF EXISTS permanencias_vehiculo_id_fkey;
ALTER TABLE IF EXISTS ONLY public.permanencias DROP CONSTRAINT IF EXISTS permanencias_evento_salida_id_fkey;
ALTER TABLE IF EXISTS ONLY public.permanencias DROP CONSTRAINT IF EXISTS permanencias_evento_ingreso_id_fkey;
ALTER TABLE IF EXISTS ONLY public.permanencias DROP CONSTRAINT IF EXISTS permanencias_espacio_id_fkey;
ALTER TABLE IF EXISTS ONLY public.pagos DROP CONSTRAINT IF EXISTS pagos_registrado_por_id_fkey;
ALTER TABLE IF EXISTS ONLY public.pagos DROP CONSTRAINT IF EXISTS pagos_cobro_id_fkey;
ALTER TABLE IF EXISTS ONLY public.eventos_acceso DROP CONSTRAINT IF EXISTS eventos_acceso_vehiculo_id_fkey;
ALTER TABLE IF EXISTS ONLY public.eventos_acceso DROP CONSTRAINT IF EXISTS eventos_acceso_sede_id_fkey;
ALTER TABLE IF EXISTS ONLY public.eventos_acceso DROP CONSTRAINT IF EXISTS eventos_acceso_espacio_id_fkey;
ALTER TABLE IF EXISTS ONLY public.eventos_acceso DROP CONSTRAINT IF EXISTS eventos_acceso_deteccion_id_fkey;
ALTER TABLE IF EXISTS ONLY public.eventos_acceso DROP CONSTRAINT IF EXISTS eventos_acceso_carril_id_fkey;
ALTER TABLE IF EXISTS ONLY public.espacios DROP CONSTRAINT IF EXISTS espacios_sede_id_fkey;
ALTER TABLE IF EXISTS ONLY public.detecciones DROP CONSTRAINT IF EXISTS detecciones_corregida_por_id_fkey;
ALTER TABLE IF EXISTS ONLY public.detecciones DROP CONSTRAINT IF EXISTS detecciones_carril_id_fkey;
ALTER TABLE IF EXISTS ONLY public.cobros DROP CONSTRAINT IF EXISTS cobros_vehiculo_id_fkey;
ALTER TABLE IF EXISTS ONLY public.cobros DROP CONSTRAINT IF EXISTS cobros_tarifa_id_fkey;
ALTER TABLE IF EXISTS ONLY public.cobros DROP CONSTRAINT IF EXISTS cobros_sede_id_fkey;
ALTER TABLE IF EXISTS ONLY public.carriles DROP CONSTRAINT IF EXISTS carriles_sede_id_fkey;
ALTER TABLE IF EXISTS ONLY public.auditoria DROP CONSTRAINT IF EXISTS auditoria_usuario_id_fkey;
ALTER TABLE IF EXISTS ONLY public.alertas DROP CONSTRAINT IF EXISTS alertas_sede_id_fkey;
ALTER TABLE IF EXISTS ONLY public.alertas DROP CONSTRAINT IF EXISTS alertas_resuelta_por_id_fkey;
ALTER TABLE IF EXISTS ONLY public.alertas DROP CONSTRAINT IF EXISTS alertas_deteccion_id_fkey;
DROP INDEX IF EXISTS public.vehiculos_placa_key;
DROP INDEX IF EXISTS public.usuarios_email_key;
DROP INDEX IF EXISTS public.tarifas_sede_id_tipo_vehiculo_franja_version_key;
DROP INDEX IF EXISTS public.sedes_nombre_key;
DROP INDEX IF EXISTS public.permanencias_vehiculo_activo_id_key;
DROP INDEX IF EXISTS public.permanencias_evento_salida_id_key;
DROP INDEX IF EXISTS public.permanencias_evento_ingreso_id_key;
DROP INDEX IF EXISTS public.permanencias_espacio_activo_id_key;
DROP INDEX IF EXISTS public.pagos_referencia_key;
DROP INDEX IF EXISTS public.pagos_cobro_id_key;
DROP INDEX IF EXISTS public.eventos_acceso_placa_ocurrido_en_idx;
DROP INDEX IF EXISTS public.espacios_sede_id_codigo_key;
DROP INDEX IF EXISTS public.detecciones_placa_leida_idx;
DROP INDEX IF EXISTS public.cobros_placa_sede_id_dia_operativo_key;
DROP INDEX IF EXISTS public.carriles_sede_id_nombre_key;
DROP INDEX IF EXISTS public.auditoria_entidad_entidad_id_idx;
DROP INDEX IF EXISTS public.alertas_estado_idx;
ALTER TABLE IF EXISTS ONLY public.vehiculos DROP CONSTRAINT IF EXISTS vehiculos_pkey;
ALTER TABLE IF EXISTS ONLY public.usuarios DROP CONSTRAINT IF EXISTS usuarios_pkey;
ALTER TABLE IF EXISTS ONLY public.tarifas DROP CONSTRAINT IF EXISTS tarifas_pkey;
ALTER TABLE IF EXISTS ONLY public.sedes DROP CONSTRAINT IF EXISTS sedes_pkey;
ALTER TABLE IF EXISTS ONLY public.permanencias DROP CONSTRAINT IF EXISTS permanencias_pkey;
ALTER TABLE IF EXISTS ONLY public.pagos DROP CONSTRAINT IF EXISTS pagos_pkey;
ALTER TABLE IF EXISTS ONLY public.eventos_acceso DROP CONSTRAINT IF EXISTS eventos_acceso_pkey;
ALTER TABLE IF EXISTS ONLY public.espacios DROP CONSTRAINT IF EXISTS espacios_pkey;
ALTER TABLE IF EXISTS ONLY public.detecciones DROP CONSTRAINT IF EXISTS detecciones_pkey;
ALTER TABLE IF EXISTS ONLY public.cobros DROP CONSTRAINT IF EXISTS cobros_pkey;
ALTER TABLE IF EXISTS ONLY public.carriles DROP CONSTRAINT IF EXISTS carriles_pkey;
ALTER TABLE IF EXISTS ONLY public.auditoria DROP CONSTRAINT IF EXISTS auditoria_pkey;
ALTER TABLE IF EXISTS ONLY public.alertas DROP CONSTRAINT IF EXISTS alertas_pkey;
DROP TABLE IF EXISTS public.vehiculos;
DROP TABLE IF EXISTS public.usuarios;
DROP TABLE IF EXISTS public.tarifas;
DROP TABLE IF EXISTS public.sedes;
DROP TABLE IF EXISTS public.permanencias;
DROP TABLE IF EXISTS public.pagos;
DROP TABLE IF EXISTS public.eventos_acceso;
DROP TABLE IF EXISTS public.espacios;
DROP TABLE IF EXISTS public.detecciones;
DROP TABLE IF EXISTS public.cobros;
DROP TABLE IF EXISTS public.carriles;
DROP TABLE IF EXISTS public.auditoria;
DROP TABLE IF EXISTS public.alertas;
DROP TYPE IF EXISTS public."TipoVehiculo";
DROP TYPE IF EXISTS public."TipoEvento";
DROP TYPE IF EXISTS public."TipoAlerta";
DROP TYPE IF EXISTS public."SentidoCarril";
DROP TYPE IF EXISTS public."Rol";
DROP TYPE IF EXISTS public."OrigenLectura";
DROP TYPE IF EXISTS public."MedioPago";
DROP TYPE IF EXISTS public."Franja";
DROP TYPE IF EXISTS public."EstadoEspacio";
DROP TYPE IF EXISTS public."EstadoDeteccion";
DROP TYPE IF EXISTS public."EstadoCobro";
DROP TYPE IF EXISTS public."EstadoAlerta";
--
-- Name: EstadoAlerta; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."EstadoAlerta" AS ENUM (
    'ABIERTA',
    'RESUELTA'
);


--
-- Name: EstadoCobro; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."EstadoCobro" AS ENUM (
    'PENDIENTE',
    'PAGADO',
    'ANULADO',
    'VENCIDO'
);


--
-- Name: EstadoDeteccion; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."EstadoDeteccion" AS ENUM (
    'ACEPTADA',
    'PENDIENTE_REVISION',
    'CORREGIDA'
);


--
-- Name: EstadoEspacio; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."EstadoEspacio" AS ENUM (
    'DISPONIBLE',
    'OCUPADO',
    'FUERA_DE_SERVICIO'
);


--
-- Name: Franja; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Franja" AS ENUM (
    'DIURNA',
    'NOCTURNA'
);


--
-- Name: MedioPago; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."MedioPago" AS ENUM (
    'EFECTIVO',
    'TARJETA',
    'PSE',
    'NEQUI'
);


--
-- Name: OrigenLectura; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."OrigenLectura" AS ENUM (
    'SIMULADOR',
    'OCR',
    'MANUAL'
);


--
-- Name: Rol; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Rol" AS ENUM (
    'ADMINISTRADOR',
    'OPERADOR'
);


--
-- Name: SentidoCarril; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."SentidoCarril" AS ENUM (
    'ENTRADA',
    'SALIDA'
);


--
-- Name: TipoAlerta; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TipoAlerta" AS ENUM (
    'ANTI_PASSBACK',
    'DISCREPANCIA_TIPO',
    'BAJA_CONFIANZA',
    'FALLA_CAMARA'
);


--
-- Name: TipoEvento; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TipoEvento" AS ENUM (
    'INGRESO',
    'SALIDA',
    'INGRESO_DENEGADO',
    'SALIDA_DENEGADA'
);


--
-- Name: TipoVehiculo; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."TipoVehiculo" AS ENUM (
    'CARRO',
    'MOTO'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: alertas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.alertas (
    id text NOT NULL,
    sede_id text NOT NULL,
    tipo public."TipoAlerta" NOT NULL,
    estado public."EstadoAlerta" DEFAULT 'ABIERTA'::public."EstadoAlerta" NOT NULL,
    placa text,
    detalle text NOT NULL,
    deteccion_id text,
    resuelta_por_id text,
    resolucion text,
    creada_en timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    resuelta_en timestamp(3) with time zone
);


--
-- Name: auditoria; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auditoria (
    id text NOT NULL,
    usuario_id text,
    accion text NOT NULL,
    entidad text NOT NULL,
    entidad_id text,
    datos_anteriores jsonb,
    datos_nuevos jsonb,
    ocurrida_en timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: carriles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.carriles (
    id text NOT NULL,
    sede_id text NOT NULL,
    nombre text NOT NULL,
    sentido public."SentidoCarril" NOT NULL
);


--
-- Name: cobros; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cobros (
    id text NOT NULL,
    sede_id text NOT NULL,
    vehiculo_id text NOT NULL,
    placa text NOT NULL,
    dia_operativo date NOT NULL,
    franja public."Franja" NOT NULL,
    tarifa_id text NOT NULL,
    valor numeric(12,2) NOT NULL,
    estado public."EstadoCobro" DEFAULT 'PENDIENTE'::public."EstadoCobro" NOT NULL,
    generado_en timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: detecciones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.detecciones (
    id text NOT NULL,
    carril_id text NOT NULL,
    placa_leida text NOT NULL,
    placa_final text,
    confianza double precision NOT NULL,
    tipo_visual public."TipoVehiculo",
    estado public."EstadoDeteccion" NOT NULL,
    lectura_manual boolean DEFAULT false NOT NULL,
    corregida_por_id text,
    motivo_correccion text,
    foto_url text,
    ocurrida_en timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    origen public."OrigenLectura" DEFAULT 'SIMULADOR'::public."OrigenLectura" NOT NULL
);


--
-- Name: espacios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.espacios (
    id text NOT NULL,
    sede_id text NOT NULL,
    codigo text NOT NULL,
    zona text NOT NULL,
    tipo_compatible public."TipoVehiculo" NOT NULL,
    estado public."EstadoEspacio" DEFAULT 'DISPONIBLE'::public."EstadoEspacio" NOT NULL
);


--
-- Name: eventos_acceso; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.eventos_acceso (
    id text NOT NULL,
    sede_id text NOT NULL,
    carril_id text NOT NULL,
    placa text NOT NULL,
    vehiculo_id text,
    tipo public."TipoEvento" NOT NULL,
    motivo text,
    espacio_id text,
    deteccion_id text,
    ocurrido_en timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: pagos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pagos (
    id text NOT NULL,
    cobro_id text NOT NULL,
    medio public."MedioPago" NOT NULL,
    valor numeric(12,2) NOT NULL,
    referencia text NOT NULL,
    registrado_por_id text,
    pagado_en timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: permanencias; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.permanencias (
    id text NOT NULL,
    vehiculo_id text NOT NULL,
    espacio_id text NOT NULL,
    evento_ingreso_id text NOT NULL,
    evento_salida_id text,
    ingreso_en timestamp(3) with time zone NOT NULL,
    salida_en timestamp(3) with time zone,
    vehiculo_activo_id text,
    espacio_activo_id text
);


--
-- Name: sedes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sedes (
    id text NOT NULL,
    nombre text NOT NULL,
    zona_horaria text DEFAULT 'America/Bogota'::text NOT NULL,
    inicio_dia_operativo text DEFAULT '06:00'::text NOT NULL,
    inicio_franja_diurna text DEFAULT '06:00'::text NOT NULL,
    inicio_franja_nocturna text DEFAULT '18:00'::text NOT NULL,
    umbral_confianza double precision DEFAULT 0.8 NOT NULL
);


--
-- Name: tarifas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tarifas (
    id text NOT NULL,
    sede_id text NOT NULL,
    tipo_vehiculo public."TipoVehiculo" NOT NULL,
    franja public."Franja" NOT NULL,
    valor numeric(12,2) NOT NULL,
    version integer NOT NULL,
    vigente_desde timestamp(3) with time zone NOT NULL,
    vigente_hasta timestamp(3) with time zone
);


--
-- Name: usuarios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuarios (
    id text NOT NULL,
    nombre text NOT NULL,
    email text NOT NULL,
    password_hash text NOT NULL,
    rol public."Rol" NOT NULL,
    activo boolean DEFAULT true NOT NULL,
    creado_en timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: vehiculos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.vehiculos (
    id text NOT NULL,
    placa text NOT NULL,
    tipo public."TipoVehiculo" NOT NULL,
    creado_en timestamp(3) with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Data for Name: alertas; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: auditoria; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: carriles; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.carriles VALUES ('e1752154-03cf-4bae-b762-9e82f4413c1a', '51eed210-2116-4b0d-a83b-3a2240072173', 'Entrada 1', 'ENTRADA');
INSERT INTO public.carriles VALUES ('07008204-bb35-43e8-8663-217963f309cb', '51eed210-2116-4b0d-a83b-3a2240072173', 'Salida 1', 'SALIDA');


--
-- Data for Name: cobros; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: detecciones; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: espacios; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.espacios VALUES ('bd4808e0-6eed-46f9-9651-ee66d421d328', '51eed210-2116-4b0d-a83b-3a2240072173', 'A-01', 'A', 'CARRO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('240cd29d-06ea-4aba-a08a-bd96def327d4', '51eed210-2116-4b0d-a83b-3a2240072173', 'A-02', 'A', 'CARRO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('0c33f1d6-dbdc-46a1-892f-97ead6a75058', '51eed210-2116-4b0d-a83b-3a2240072173', 'A-03', 'A', 'CARRO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('c2521037-6905-4c46-974f-6464476a6984', '51eed210-2116-4b0d-a83b-3a2240072173', 'A-04', 'A', 'CARRO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('15f23264-982d-4e01-ac9d-ccb9a7ae2c81', '51eed210-2116-4b0d-a83b-3a2240072173', 'A-05', 'A', 'CARRO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('296a4195-ff63-48f9-828c-41539b436230', '51eed210-2116-4b0d-a83b-3a2240072173', 'A-06', 'A', 'CARRO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('1e8c7fd2-9e2e-4667-8cec-17a2cb31eb13', '51eed210-2116-4b0d-a83b-3a2240072173', 'A-07', 'A', 'CARRO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('53d13195-f064-40cb-8bae-de0ecf3a72cf', '51eed210-2116-4b0d-a83b-3a2240072173', 'A-08', 'A', 'CARRO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('127ab9a6-2c39-49bd-a08c-a13976cdc740', '51eed210-2116-4b0d-a83b-3a2240072173', 'A-09', 'A', 'CARRO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('a1863a2f-7941-4261-9acc-2e4c61e35382', '51eed210-2116-4b0d-a83b-3a2240072173', 'A-10', 'A', 'CARRO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('b8c143f6-455f-478c-a9e2-6f11ccb9b901', '51eed210-2116-4b0d-a83b-3a2240072173', 'M-01', 'M', 'MOTO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('827725c2-a554-4736-af89-f1df02a91bf3', '51eed210-2116-4b0d-a83b-3a2240072173', 'M-02', 'M', 'MOTO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('309184de-caec-444e-b59f-088db56880a2', '51eed210-2116-4b0d-a83b-3a2240072173', 'M-03', 'M', 'MOTO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('4b702144-08bd-469f-96f2-882caff090a3', '51eed210-2116-4b0d-a83b-3a2240072173', 'M-04', 'M', 'MOTO', 'DISPONIBLE');
INSERT INTO public.espacios VALUES ('c3361425-57ba-4739-9fe5-f0b84f1f5f29', '51eed210-2116-4b0d-a83b-3a2240072173', 'M-05', 'M', 'MOTO', 'DISPONIBLE');


--
-- Data for Name: eventos_acceso; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: pagos; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: permanencias; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: sedes; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.sedes VALUES ('51eed210-2116-4b0d-a83b-3a2240072173', 'Sede Principal', 'America/Bogota', '06:00', '06:00', '18:00', 0.8);


--
-- Data for Name: tarifas; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.tarifas VALUES ('c922f742-74f2-434b-bfa7-70c3c3791152', '51eed210-2116-4b0d-a83b-3a2240072173', 'CARRO', 'DIURNA', 8000.00, 1, '2026-01-01 05:00:00+00', NULL);
INSERT INTO public.tarifas VALUES ('d26b9009-7849-4286-9c4c-0b3f6c1cc480', '51eed210-2116-4b0d-a83b-3a2240072173', 'CARRO', 'NOCTURNA', 5000.00, 1, '2026-01-01 05:00:00+00', NULL);
INSERT INTO public.tarifas VALUES ('b466a17b-e2d9-475a-8e67-424efe9b2a1c', '51eed210-2116-4b0d-a83b-3a2240072173', 'MOTO', 'DIURNA', 0.00, 1, '2026-01-01 05:00:00+00', NULL);
INSERT INTO public.tarifas VALUES ('2d4ca867-a28c-4377-b132-36109ccea691', '51eed210-2116-4b0d-a83b-3a2240072173', 'MOTO', 'NOCTURNA', 0.00, 1, '2026-01-01 05:00:00+00', NULL);


--
-- Data for Name: usuarios; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.usuarios VALUES ('6831aaa9-fd50-4d5a-adb0-cccfcf44c5c8', 'Administrador', 'admin@parqueadero.local', '$2b$10$VM8dboZGqP4byQVNYZQTqOP31qkaid9ttN6gbh1abegyZl4Eyg4KC', 'ADMINISTRADOR', true, '2026-11-28 20:44:28.464+00');
INSERT INTO public.usuarios VALUES ('e5273236-29ab-4177-88db-3456288bc4ee', 'Operador', 'operador@parqueadero.local', '$2b$10$IdSEetaEBQdXhlikV3B9e.QQDiC5B/5Q9lzK/iV6xR.uyk49yLVWK', 'OPERADOR', true, '2026-11-28 20:44:28.548+00');


--
-- Data for Name: vehiculos; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Name: alertas alertas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alertas
    ADD CONSTRAINT alertas_pkey PRIMARY KEY (id);


--
-- Name: auditoria auditoria_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auditoria
    ADD CONSTRAINT auditoria_pkey PRIMARY KEY (id);


--
-- Name: carriles carriles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carriles
    ADD CONSTRAINT carriles_pkey PRIMARY KEY (id);


--
-- Name: cobros cobros_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cobros
    ADD CONSTRAINT cobros_pkey PRIMARY KEY (id);


--
-- Name: detecciones detecciones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.detecciones
    ADD CONSTRAINT detecciones_pkey PRIMARY KEY (id);


--
-- Name: espacios espacios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.espacios
    ADD CONSTRAINT espacios_pkey PRIMARY KEY (id);


--
-- Name: eventos_acceso eventos_acceso_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.eventos_acceso
    ADD CONSTRAINT eventos_acceso_pkey PRIMARY KEY (id);


--
-- Name: pagos pagos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pagos
    ADD CONSTRAINT pagos_pkey PRIMARY KEY (id);


--
-- Name: permanencias permanencias_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permanencias
    ADD CONSTRAINT permanencias_pkey PRIMARY KEY (id);


--
-- Name: sedes sedes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sedes
    ADD CONSTRAINT sedes_pkey PRIMARY KEY (id);


--
-- Name: tarifas tarifas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tarifas
    ADD CONSTRAINT tarifas_pkey PRIMARY KEY (id);


--
-- Name: usuarios usuarios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_pkey PRIMARY KEY (id);


--
-- Name: vehiculos vehiculos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.vehiculos
    ADD CONSTRAINT vehiculos_pkey PRIMARY KEY (id);


--
-- Name: alertas_estado_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX alertas_estado_idx ON public.alertas USING btree (estado);


--
-- Name: auditoria_entidad_entidad_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX auditoria_entidad_entidad_id_idx ON public.auditoria USING btree (entidad, entidad_id);


--
-- Name: carriles_sede_id_nombre_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX carriles_sede_id_nombre_key ON public.carriles USING btree (sede_id, nombre);


--
-- Name: cobros_placa_sede_id_dia_operativo_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX cobros_placa_sede_id_dia_operativo_key ON public.cobros USING btree (placa, sede_id, dia_operativo);


--
-- Name: detecciones_placa_leida_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX detecciones_placa_leida_idx ON public.detecciones USING btree (placa_leida);


--
-- Name: espacios_sede_id_codigo_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX espacios_sede_id_codigo_key ON public.espacios USING btree (sede_id, codigo);


--
-- Name: eventos_acceso_placa_ocurrido_en_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX eventos_acceso_placa_ocurrido_en_idx ON public.eventos_acceso USING btree (placa, ocurrido_en);


--
-- Name: pagos_cobro_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX pagos_cobro_id_key ON public.pagos USING btree (cobro_id);


--
-- Name: pagos_referencia_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX pagos_referencia_key ON public.pagos USING btree (referencia);


--
-- Name: permanencias_espacio_activo_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX permanencias_espacio_activo_id_key ON public.permanencias USING btree (espacio_activo_id);


--
-- Name: permanencias_evento_ingreso_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX permanencias_evento_ingreso_id_key ON public.permanencias USING btree (evento_ingreso_id);


--
-- Name: permanencias_evento_salida_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX permanencias_evento_salida_id_key ON public.permanencias USING btree (evento_salida_id);


--
-- Name: permanencias_vehiculo_activo_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX permanencias_vehiculo_activo_id_key ON public.permanencias USING btree (vehiculo_activo_id);


--
-- Name: sedes_nombre_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sedes_nombre_key ON public.sedes USING btree (nombre);


--
-- Name: tarifas_sede_id_tipo_vehiculo_franja_version_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tarifas_sede_id_tipo_vehiculo_franja_version_key ON public.tarifas USING btree (sede_id, tipo_vehiculo, franja, version);


--
-- Name: usuarios_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX usuarios_email_key ON public.usuarios USING btree (email);


--
-- Name: vehiculos_placa_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX vehiculos_placa_key ON public.vehiculos USING btree (placa);


--
-- Name: alertas alertas_deteccion_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alertas
    ADD CONSTRAINT alertas_deteccion_id_fkey FOREIGN KEY (deteccion_id) REFERENCES public.detecciones(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: alertas alertas_resuelta_por_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alertas
    ADD CONSTRAINT alertas_resuelta_por_id_fkey FOREIGN KEY (resuelta_por_id) REFERENCES public.usuarios(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: alertas alertas_sede_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alertas
    ADD CONSTRAINT alertas_sede_id_fkey FOREIGN KEY (sede_id) REFERENCES public.sedes(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: auditoria auditoria_usuario_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auditoria
    ADD CONSTRAINT auditoria_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: carriles carriles_sede_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.carriles
    ADD CONSTRAINT carriles_sede_id_fkey FOREIGN KEY (sede_id) REFERENCES public.sedes(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: cobros cobros_sede_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cobros
    ADD CONSTRAINT cobros_sede_id_fkey FOREIGN KEY (sede_id) REFERENCES public.sedes(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: cobros cobros_tarifa_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cobros
    ADD CONSTRAINT cobros_tarifa_id_fkey FOREIGN KEY (tarifa_id) REFERENCES public.tarifas(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: cobros cobros_vehiculo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cobros
    ADD CONSTRAINT cobros_vehiculo_id_fkey FOREIGN KEY (vehiculo_id) REFERENCES public.vehiculos(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: detecciones detecciones_carril_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.detecciones
    ADD CONSTRAINT detecciones_carril_id_fkey FOREIGN KEY (carril_id) REFERENCES public.carriles(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: detecciones detecciones_corregida_por_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.detecciones
    ADD CONSTRAINT detecciones_corregida_por_id_fkey FOREIGN KEY (corregida_por_id) REFERENCES public.usuarios(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: espacios espacios_sede_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.espacios
    ADD CONSTRAINT espacios_sede_id_fkey FOREIGN KEY (sede_id) REFERENCES public.sedes(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: eventos_acceso eventos_acceso_carril_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.eventos_acceso
    ADD CONSTRAINT eventos_acceso_carril_id_fkey FOREIGN KEY (carril_id) REFERENCES public.carriles(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: eventos_acceso eventos_acceso_deteccion_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.eventos_acceso
    ADD CONSTRAINT eventos_acceso_deteccion_id_fkey FOREIGN KEY (deteccion_id) REFERENCES public.detecciones(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: eventos_acceso eventos_acceso_espacio_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.eventos_acceso
    ADD CONSTRAINT eventos_acceso_espacio_id_fkey FOREIGN KEY (espacio_id) REFERENCES public.espacios(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: eventos_acceso eventos_acceso_sede_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.eventos_acceso
    ADD CONSTRAINT eventos_acceso_sede_id_fkey FOREIGN KEY (sede_id) REFERENCES public.sedes(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: eventos_acceso eventos_acceso_vehiculo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.eventos_acceso
    ADD CONSTRAINT eventos_acceso_vehiculo_id_fkey FOREIGN KEY (vehiculo_id) REFERENCES public.vehiculos(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: pagos pagos_cobro_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pagos
    ADD CONSTRAINT pagos_cobro_id_fkey FOREIGN KEY (cobro_id) REFERENCES public.cobros(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: pagos pagos_registrado_por_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pagos
    ADD CONSTRAINT pagos_registrado_por_id_fkey FOREIGN KEY (registrado_por_id) REFERENCES public.usuarios(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: permanencias permanencias_espacio_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permanencias
    ADD CONSTRAINT permanencias_espacio_id_fkey FOREIGN KEY (espacio_id) REFERENCES public.espacios(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: permanencias permanencias_evento_ingreso_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permanencias
    ADD CONSTRAINT permanencias_evento_ingreso_id_fkey FOREIGN KEY (evento_ingreso_id) REFERENCES public.eventos_acceso(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: permanencias permanencias_evento_salida_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permanencias
    ADD CONSTRAINT permanencias_evento_salida_id_fkey FOREIGN KEY (evento_salida_id) REFERENCES public.eventos_acceso(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: permanencias permanencias_vehiculo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permanencias
    ADD CONSTRAINT permanencias_vehiculo_id_fkey FOREIGN KEY (vehiculo_id) REFERENCES public.vehiculos(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: tarifas tarifas_sede_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tarifas
    ADD CONSTRAINT tarifas_sede_id_fkey FOREIGN KEY (sede_id) REFERENCES public.sedes(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- PostgreSQL database dump complete
--

\unrestrict my0TmtXXgYAgdh2BvURPKH4cidnBXHmk5UXAYJrSPN5kFgAiwIVLxr0GWfw4Snq



-- Historial de migraciones de Prisma: así el backend no intenta volver a crear las tablas al arrancar.
DROP TABLE IF EXISTS public._prisma_migrations;
CREATE TABLE public._prisma_migrations (
    id character varying(36) PRIMARY KEY,
    checksum character varying(64) NOT NULL,
    finished_at timestamp with time zone,
    migration_name character varying(255) NOT NULL,
    logs text,
    rolled_back_at timestamp with time zone,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    applied_steps_count integer DEFAULT 0 NOT NULL
);
INSERT INTO public._prisma_migrations (id, checksum, finished_at, migration_name, started_at, applied_steps_count) VALUES ('e4e6ce7d-7281-58e5-9970-ea946593313f', '04e754c10fcac148f4bfeff93e07233c4bb899e3c85f4d3e12778e255ececd58', now(), '20261118003901_init', now(), 1);
INSERT INTO public._prisma_migrations (id, checksum, finished_at, migration_name, started_at, applied_steps_count) VALUES ('72a649a2-335e-50d5-8a39-af9f359eea0a', '23ddd45142dcdf42d597ea6ecc6744836a7c95a89ba0820400519865d303f509', now(), '20261121020832_agregar_origen_a_detecciones', now(), 1);
