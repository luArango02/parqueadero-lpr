# Propuesta de infraestructura productiva y estimación de costos

Resumen de la propuesta de producción del documento técnico. Parte de la arquitectura de referencia del curso (gateway en cada sede + servicios en la nube) y la ajusta a nuestro stack. Precios consultados el 28 de noviembre de 2026, en dólares, sin impuestos.

## 1. Del MVP a producción

| Componente | MVP | Producción |
| --- | --- | --- |
| Lectura de placas | Simulador (puerto `LectorPlacas`) | Cámara LPR con IR y servicio LPR en el gateway de sede |
| Decisión de barrera | Backend central | Agente de acceso en el gateway con caché local; opera sin internet |
| Backend | Un contenedor con Docker Compose | Web service en Render con varias instancias |
| Base de datos | PostgreSQL en contenedor | Neon con réplica de lectura, copias y restauración puntual |
| Bus de eventos | Llamadas dentro del proceso | RabbitMQ administrado (CloudAMQP) |
| Caché de pases | Consulta a la base | Redis administrado (Upstash) |
| Fotos de placas | No se guardan | Cloudflare R2, borrado a los 30 días |
| Tiempo real | Socket.IO en un proceso | Socket.IO con adaptador Redis |
| Pagos | Efectivo | Efectivo + Wompi con webhook idempotente |
| Observabilidad | Logs de Docker y `/health` | Grafana Cloud: logs, métricas y alertas |

El diagrama del entorno productivo lo dibuja el equipo en draw.io (Figura 8 del documento técnico).

## 2. Escalabilidad

- **Más carriles:** más cámaras en el gateway; si se satura, un segundo gateway.
- **Más sedes (1 a N):** se instala un gateway y se registra la sede desde la administración; la nube no cambia.
- **Picos de tráfico:** el backend no guarda estado en memoria, Render agrega instancias.
- **Reportes:** van a la réplica de lectura y no afectan a los carriles.
- **Histórico:** tablas de eventos particionadas por mes; fotos con borrado automático.

## 3. Costo mensual estimado (USD)

### 1 sede

| Componente | Plan | Cálculo | USD/mes |
| --- | --- | --- | --- |
| Backend | Render 0,5 CPU / 512 MB | fijo | 7,00 |
| Frontend | Render sitio estático | gratis | 0,00 |
| Base de datos | Neon Launch 0,25 CU 24 h | 0,25 × 730 × 0,106 | 19,35 |
| Almacenamiento | Neon | 2 GB × 0,35 | 0,70 |
| Bus de eventos | CloudAMQP Tough Tiger | fijo | 19,00 |
| Caché | Upstash Redis Fixed 250 MB | fijo | 10,00 |
| Fotos | Cloudflare R2 | 9 GB (10 GB gratis) | 0,00 |
| Observabilidad | Grafana Cloud Free | gratis | 0,00 |
| **Total** | | | **≈ 56,05** |

### 5 sedes

| Componente | Plan | Cálculo | USD/mes |
| --- | --- | --- | --- |
| Espacio de trabajo | Render Professional, 1 usuario | fijo | 19,00 |
| Backend | Render 2 × 1 CPU / 2 GB | 2 × 25 | 50,00 |
| Consumidores del bus | Render worker 0,5 CPU | fijo | 7,00 |
| Base de datos | Neon Launch 0,5 CU 24 h | 0,5 × 730 × 0,106 | 38,69 |
| Réplica de lectura | Neon 0,25 CU 24 h | 0,25 × 730 × 0,106 | 19,35 |
| Almacenamiento | Neon | 10 GB × 0,35 | 3,50 |
| Bus de eventos | CloudAMQP Tough Tiger | fijo | 19,00 |
| Caché | Upstash Redis Fixed 250 MB | fijo | 10,00 |
| Fotos | Cloudflare R2 | (45 − 10) GB × 0,015 | 0,53 |
| Observabilidad | Grafana Cloud Pro | base | 19,00 |
| **Total** | | | **≈ 186,07** |

Supuesto para fotos: 3.000 lecturas diarias por sede de 100 KB con 30 días de retención (≈ 9 GB por sede). No incluye hardware del gateway, cámaras y barreras (compra única), dominio, comisiones de la pasarela ni tráfico extra. Las capas gratuitas no sirven para producción: el servicio gratuito de Render se suspende tras 15 minutos sin tráfico.

## 4. Pasos de despliegue

1. **Entornos:** desarrollo (Docker Compose), staging y producción, cada uno con su base en Neon.
2. **Contenedores:** GitHub Actions construye las imágenes, las etiqueta con la versión y las publica en GitHub Container Registry.
3. **Infraestructura como código:** `render.yaml` (Blueprint de Render) y Terraform para Neon y R2.
4. **CI/CD:** lint y pruebas en cada PR; la etiqueta en `main` despliega a staging y luego a producción.
5. **Base de datos:** `prisma migrate deploy` en el pipeline; restauración puntual de Neon probada cada mes.
6. **Secretos:** variables de entorno de Render y secretos de GitHub; token propio por gateway.
7. **Red y seguridad:** TLS, conexión sede–nube por HTTPS con mTLS o VPN WireGuard, CORS y límite de peticiones.
8. **Observabilidad:** logs JSON, métricas y `/health` hacia Grafana Cloud con alertas.
9. **Despliegue sin caída:** despliegue continuo de Render con health check y vuelta a la versión anterior en un clic.
10. **Alta de sede:** crear sede, carriles y espacios, generar el token e instalar el gateway, sin cambiar código.

## 5. Ley 1581 de 2012

La placa asociada a fechas y sedes es dato personal: aviso de privacidad en la entrada, solo los datos necesarios, fotos con retención de 30 días, cifrado en tránsito y en reposo, acceso por roles y auditoría, registro en el RNBD si aplica y transferencia internacional declarada.

## Fuentes

- Render: https://render.com/pricing
- Neon: https://neon.com/docs/introduction/plans
- CloudAMQP: https://www.cloudamqp.com/plans.html
- Upstash: https://upstash.com/pricing/redis
- Cloudflare R2: https://developers.cloudflare.com/r2/pricing/
- Grafana Cloud: https://grafana.com/pricing/
- Ley 1581 de 2012 y Decreto 886 de 2014.
