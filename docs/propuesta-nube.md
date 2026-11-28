# Propuesta de arquitectura en la nube y estimación de costos

Precios consultados el 28 de noviembre de 2026 en las páginas oficiales de [Render](https://render.com/pricing) y [Neon](https://neon.com/docs/introduction/plans), en dólares, sin impuestos. Antes de presentar, confirmen las cifras con la calculadora de cada proveedor y adjunten la captura.

## 1. Qué cambia del MVP a producción

| Aspecto | MVP (lo que entregamos) | Producción propuesta |
|---|---|---|
| Ejecución | Docker Compose en un computador | Backend en Render (contenedor Docker), frontend como sitio estático en Render |
| Base de datos | PostgreSQL 16 en un contenedor | PostgreSQL administrado en Neon, con copias automáticas y cifrado en reposo |
| Lectura de placas | Simulador (`SimuladorLectorPlacas`) | Cámara LPR real detrás del mismo puerto `LectorPlacas`: solo cambia el adaptador |
| Pagos | Efectivo registrado por el operador | Efectivo + pasarela (Wompi) por el mismo puerto de pagos |
| Tiempo real | Un solo proceso con Socket.IO | Con 2 o más instancias, adaptador Redis para Socket.IO y sesiones fijas |
| Secretos | Archivo `.env` local | Variables de entorno del proveedor; nunca en Git |
| Calidad | Pruebas locales + CI en GitHub Actions | El mismo CI como requisito para desplegar desde `main` |
| Monitoreo | Logs de Docker y `/health` | Logs de Render, health check sobre `/health` y alertas por correo |

## 2. Diagrama del entorno productivo (lo dibuja el equipo)

El enunciado exige que el diagrama sea hecho por el equipo. Debe mostrar:

1. **Usuarios:** operador (celular o tablet en la caseta) y administrador (computador), por HTTPS.
2. **Cámaras LPR** de entrada y salida en cada sede, enviando lecturas al backend por HTTPS.
3. **Render:** sitio estático (frontend Vue) y servicio web (backend NestJS + Socket.IO), con certificado TLS automático.
4. **Neon:** PostgreSQL con conexión TLS (`sslmode=require`), copias automáticas y una rama de pruebas.
5. **GitHub:** repositorio + GitHub Actions; el despliegue automático sale solo desde `main` cuando el CI está en verde.
6. **Opcional a 5 sedes:** 2 instancias del backend detrás del balanceador de Render y un Redis (Render Key Value) para Socket.IO.
7. **Pasarela de pagos** (Wompi) como servicio externo, con webhook hacia el backend.

## 3. Costo mensual estimado

Supuestos: el parqueadero opera 24 horas, así que la base de datos casi nunca se suspende; cada sede genera pocos datos (menos de 2 GB al año).

### 1 sede

| Componente | Plan | Costo/mes |
|---|---|---|
| Workspace de Render | Hobby | $0 |
| Backend (servicio web) | 0.5 CPU / 512 MB | $7 |
| Frontend (sitio estático) | Incluido en el workspace | $0 |
| Base de datos Neon | Launch: 0,25 CU × 730 h = 182,5 CU-h × $0,106 | $19,35 |
| Almacenamiento Neon | 2 GB × $0,35 | $0,70 |
| **Total aproximado** | | **≈ $27** |

### 5 sedes

| Componente | Plan | Costo/mes |
|---|---|---|
| Workspace de Render | Pro (equipo ilimitado, más ancho de banda) | $25 |
| Backend | 2 instancias de 1 CPU / 2 GB × $25 (alta disponibilidad) | $50 |
| Frontend (sitio estático) | Incluido | $0 |
| Base de datos Neon | Launch: 0,5 CU × 730 h = 365 CU-h × $0,106 | $38,69 |
| Almacenamiento Neon | 10 GB × $0,35 | $3,50 |
| **Total aproximado** | | **≈ $117** |

No incluidos: dominio propio, comisiones de la pasarela de pagos, ancho de banda por encima de lo incluido (Hobby 5 GB y Pro 25 GB al mes; luego $0,15/GB) y el Redis para Socket.IO con varias instancias. Esos se suman con la calculadora del proveedor.

**Las capas gratuitas no garantizan costo cero.** El plan gratuito de Render suspende el servicio tras 15 minutos sin tráfico, lo que no sirve para un parqueadero que abre la barrera en tiempo real. El gratuito de Neon tiene un límite de horas de cómputo por mes. El MVP puede mostrarse en capas gratuitas, pero la operación real necesita los planes de pago de la tabla.

## 4. Seguridad y cumplimiento (Ley 1581 de 2012)

La placa asociada a fechas, horas y sedes permite seguir los movimientos de una persona, así que el sistema trata **datos personales** y le aplica el régimen de habeas data (Ley 1581 de 2012 y su reglamentación en el Decreto 1074 de 2015).

| Medida | Cómo se cumple |
|---|---|
| Aviso de privacidad y política de tratamiento | Aviso visible en la entrada del parqueadero y política publicada: qué se recoge (placa, horas, pagos), para qué y por cuánto tiempo |
| Finalidad y minimización | Solo se guardan la placa, el tipo de vehículo, los eventos y los pagos; no se guardan nombres ni documentos del conductor |
| Acceso restringido | Roles OPERADOR y ADMINISTRADOR con JWT; las rutas de configuración responden 403 al operador |
| Trazabilidad | Tabla `auditoria`: quién cambió tarifas, cupos, usuarios y lecturas manuales |
| Cifrado | TLS en todo el tráfico (Render y Neon); contraseñas con bcrypt; cifrado en reposo del proveedor de base de datos |
| Secretos | `JWT_SECRET` y `DATABASE_URL` como variables de entorno del proveedor; nunca en el repositorio |
| Conservación | Definir un plazo de retención (por ejemplo, 12 meses) y borrar o anonimizar los eventos más antiguos |
| Registro Nacional de Bases de Datos | Inscribir la base ante la Superintendencia de Industria y Comercio si la empresa operadora está obligada |
| Transferencia internacional | Render y Neon guardan datos fuera de Colombia: debe quedar en la política de tratamiento y evaluarse según el artículo 26 de la ley |

## 5. Pasos para pasar a producción

1. Crear el proyecto en Neon (plan Launch, región más cercana) y copiar la cadena de conexión con `sslmode=require`.
2. Aplicar las migraciones contra Neon: `npx prisma migrate deploy` con `DATABASE_URL` apuntando a Neon, y el seed solo con los datos base de la sede.
3. Crear en Render el servicio web desde el `Dockerfile` del backend, con `DATABASE_URL`, `JWT_SECRET` (nuevo y largo), `JWT_EXPIRES_IN` y `TZ_SEDE`, y el health check en `/health`.
4. Crear en Render el sitio estático del frontend (`npm run build`, carpeta `dist`) con la URL pública del backend.
5. Restringir CORS del backend al dominio del frontend.
6. Activar el despliegue automático solo desde `main` y exigir el CI en verde en los pull requests.
7. Probar en la nube los escenarios de la demo (pruebas smoke) y dejar documentado cómo volver a la versión anterior desde el panel de Render.

## Fuentes

- [Render — Pricing](https://render.com/pricing)
- [Render — Compute plans](https://render.com/docs/compute-plans)
- [Neon — Plans](https://neon.com/docs/introduction/plans)
- [Ley 1581 de 2012 — Función Pública](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981)
- [Decreto 886 de 2014 (Registro Nacional de Bases de Datos)](https://www.cancilleria.gov.co/normograma/compilacion/docs/decreto_0886_2014.htm)
