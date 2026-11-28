# Principios SOLID y patrones de diseño en el código

Este documento ubica en el código real cada principio y cada patrón, para la revisión del docente y la sustentación. Las rutas son relativas a `backend/src` salvo que digan `frontend/`.

## Arquitectura en una frase

Monolito modular en NestJS con arquitectura hexagonal: el **dominio** tiene las reglas puras, la **aplicación** los casos de uso, la **infraestructura** los adaptadores (Prisma, Socket.IO, bcrypt, JWT, simulador LPR) y la **presentación** los controladores HTTP. Los casos de uso dependen de **puertos** (interfaces), nunca de Prisma ni de Socket.IO.

## SOLID

| Principio | Dónde se ve | Por qué cumple |
|---|---|---|
| **S** — Responsabilidad única | `application/accesos/registrar-ingreso.use-case.ts` decide; `infrastructure/repositories/prisma-ingreso.repositorio.ts` guarda; `presentation/http/controllers/accesos.controller.ts` solo traduce HTTP | Cada clase tiene una sola razón para cambiar: si cambia la regla, la base o el contrato HTTP, se toca un solo archivo |
| **O** — Abierto/cerrado | `domain/cobros/estrategias/` (`cobro-carro.strategy.ts`, `cobro-moto.strategy.ts`) | Un tipo de vehículo nuevo se agrega con otra estrategia, sin modificar el servicio de cobros |
| **L** — Sustitución de Liskov | `application/accesos/ingreso.repositorio.ts`: lo implementan `PrismaIngresoRepositorio` y el repositorio en memoria de `registrar-ingreso.use-case.spec.ts` | El caso de uso funciona igual con cualquiera de las dos implementaciones; por eso las pruebas no necesitan base de datos |
| **I** — Segregación de interfaces | Puertos pequeños y separados: `Reloj` (`domain/tiempo/reloj.ts`), `Cifrador`, `EmisorToken` (`application/auth/`), `NotificadorAccesos` (`application/accesos/notificador-accesos.ts`) | Cada caso de uso pide solo lo que usa; el login no conoce la base de datos de espacios |
| **D** — Inversión de dependencias | `accesos.module.ts`, `usuarios.module.ts`: `{ provide: INGRESO_REPOSITORIO, useClass: PrismaIngresoRepositorio }`, `{ provide: RELOJ, useClass: RelojSistema }` | Los casos de uso dependen de abstracciones (símbolos y puertos); el módulo decide la implementación concreta |

## Patrones de diseño

| Patrón | Dónde | Para qué |
|---|---|---|
| **Strategy** | `domain/cobros/cobro-strategy.interface.ts` + `domain/cobros/estrategias/` + `application/cobros/calcular-cobro.service.ts` | Calcular el cobro según el tipo de vehículo sin cadenas de `if` |
| **Adapter** | `application/detecciones/lector-placas.ts` → `infrastructure/lectores/simulador-lector-placas.ts`; `application/accesos/notificador-accesos.ts` → `infrastructure/tiempo-real/socket-io-notificador-accesos.ts`; `application/auth/cifrador.ts` → `infrastructure/seguridad/bcrypt-cifrador.ts` | Cambiar el simulador por un OCR real, Socket.IO por otro canal o bcrypt por otro algoritmo es cambiar un adaptador |
| **Repository** | Todos los `infrastructure/repositories/prisma-*.repositorio.ts`, cada uno detrás de un puerto en `application/` | Aislar las consultas a PostgreSQL de las reglas |
| **Decorator** | `presentation/http/auth/autenticado.decorator.ts` (`@Autenticado('ADMINISTRADOR')`) y `presentation/http/auditoria/auditar.decorator.ts` (`@Auditar(...)`) | Agregar seguridad y auditoría a un endpoint sin tocar su lógica |
| **Observer** | `infrastructure/tiempo-real/eventos.gateway.ts` (emite) y `frontend/src/tiempoReal/useTiempoReal.ts` (las pantallas se suscriben con `alEvento`) | El mapa, el panel y los carriles reaccionan a los cambios sin consultar a cada rato |
| **Dependency Injection** | Contenedor de NestJS en todos los módulos; reloj inyectado (`RELOJ`) | Probar reglas de horario con un reloj fijo, sin esperar horas reales |

## Refactorizaciones registradas en commits

| Refactorización | Qué se mejoró | Tarea |
|---|---|---|
| Consultas de sede y carril en `infrastructure/repositories/consultas-comunes.ts` | Se dejó de repetir la búsqueda de sede y carril en los repositorios de ingreso y salida (DRY) | PARQ-29 |
| DTO `LecturaPlacaDto` compartido por ingreso y salida | Un solo contrato y una sola validación para los dos carriles | PARQ-29 |
| Componente `FormularioLectura.vue` compartido | Entrada y salida usan el mismo formulario | PARQ-29 |
| Composable `frontend/src/carril/useCarril.ts` | Entrada y salida repetían el manejo del estado, la barrera en vivo y los errores; ahora lo comparten | PARQ-42 |
| Lint del repositorio en cero errores | Formato uniforme (Prettier) y corrección de métodos sin enlazar en las pruebas de pagos | PARQ-61 / PARQ-42 |
| Reglas del formulario fuera de Vue (`frontend/src/admin/tarifas.ts`, `frontend/src/carril/lectura.ts`) | Las reglas se prueban solas con Vitest, sin montar componentes | PARQ-39 / PARQ-33 |
