# ACT-048 — Prueba de regresión final del release v1.0.0

Jira: PARQ-49 (ACT-048) · Sprint 3 · Responsable: Luis Felipe González López

## 1. Objetivo

Comprobar, antes de integrar `release/1.0.0` a `main`, que el MVP completo funciona de punta a punta: pruebas automatizadas del backend y del frontend, y demostración manual de los ocho escenarios mínimos del PDF del proyecto.

## 2. Entorno de ejecución

| Dato | Valor |
|---|---|
| Fecha | 29 de noviembre de 2026 |
| Rama | `release/1.0.0` |
| Commit probado | `bf7ab48` |
| Sistema operativo | Fedora Linux 43 |
| Node.js / npm | v22.23.5 / 12.2.3 |
| Docker | 29.9.3 |
| Base de datos | PostgreSQL 16 en Docker (desarrollo: puerto 5432; pruebas: puerto 5433) |
| Wompi | Desactivado (`WOMPI_ENABLED=false`); no forma parte de los escenarios mínimos |

## 3. Pruebas automatizadas

Las salidas completas están en la carpeta `resultados/`.

| Prueba | Comando | Resultado | Archivo |
|---|---|---|---|
| Lint del backend | `npx eslint "{src,test}/**/*.ts"` | Sin errores | `resultados/01-backend-lint.txt` |
| Compilación del backend | `npm run build` | Correcta | `resultados/02-backend-build.txt` |
| Unitarias del backend | `npm run test:unit` | 47 suites, 537 pruebas aprobadas | `resultados/03-backend-unitarias.txt` |
| E2E del backend | `npm run test:e2e` | 8 suites, 103 pruebas aprobadas | `resultados/04-backend-e2e.txt` |
| Integración del backend (PostgreSQL real) | `npm run test:integracion` | 2 suites, 12 pruebas aprobadas | `resultados/05-backend-integracion.txt` |
| Unitarias del frontend | `npm test` | 9 archivos, 132 pruebas aprobadas | `resultados/06-frontend-pruebas.txt` |
| Compilación del frontend | `npm run build` | Correcta | `resultados/07-frontend-build.txt` |

Total: 66 suites y 784 pruebas automatizadas aprobadas, sin fallos.

Observaciones:

- Los mensajes `ERROR` y `WARN` que aparecen en la salida de las pruebas unitarias (por ejemplo, "Error de prueba" o "sin base de datos") son errores provocados a propósito por las pruebas para verificar que el sistema los maneja. Las suites terminan aprobadas.
- `npm audit` reporta vulnerabilidades en dependencias de terceros. No bloquean el MVP y quedan como mejora para una versión posterior.

## 4. Demostración de los ocho escenarios mínimos

Preparación: base restaurada desde `database/parqueadero.sql` (10 espacios de carro, 5 de moto, tarifas versión 1), backend con Docker Compose y frontend con `npm run dev`. Sesión de operador para los carriles y de administrador para las tarifas. Las capturas están en la carpeta `capturas/`.

| # | Escenario del PDF | Pasos realizados | Resultado esperado | Resultado obtenido | Estado | Capturas |
|---|---|---|---|---|---|---|
| 1 | Una moto entra y sale sin cobro | Entrada: `XYZ45A` (95 %). Salida: `XYZ45A` | Barrera abierta en ambos carriles, sin cobro | Se clasificó como moto, se asignó un espacio de moto y la barrera abrió sin generar cobro. En la salida la barrera abrió sin cobro y el espacio quedó libre. | Aprobado | `01-esc1-moto-entrada.png`, `08-esc1-moto-salida-sin-cobro.png` |
| 2 | Un carro entra en franja diurna y queda con cobro pendiente | Entrada: `DEF456` (95 %) | Barrera abierta, espacio de carro asignado, cobro diurno pendiente | Se clasificó como carro, se asignó un espacio de carro, la barrera abrió y se generó el cobro diurno en estado pendiente. | Aprobado | `02-esc2-carro-cobro-pendiente.png` |
| 3 | El carro intenta salir sin pagar y la barrera no abre | Salida: `DEF456` | Barrera cerrada con el motivo "Debe pagar" y el valor | La barrera permaneció cerrada y la pantalla mostró el motivo "Debe pagar" con el valor pendiente. El espacio siguió ocupado. | Aprobado | `03-esc3-salida-bloqueada-debe-pagar.png` |
| 4 | Se registra el pago; el carro sale y vuelve a entrar sin cobro nuevo | Salida: pago en efectivo. Entrada: `DEF456` | Pago registrado, salida autorizada, reingreso con pase vigente y sin cobro nuevo | El pago en efectivo quedó registrado, la barrera de salida abrió y el espacio se liberó. En el reingreso la barrera abrió con pase vigente y no se generó un cobro nuevo. | Aprobado | `04-esc4-pago-y-salida.png`, `05-esc4-reingreso-pase-vigente.png` |
| 5 | Una lectura con baja confianza pasa a validación manual | Entrada: `GHI789` (50 %), luego "Confirmar placa" | Validación manual; tras confirmar, ingreso marcado como lectura manual | La lectura quedó en validación manual con la barrera cerrada. Al confirmar la placa, la barrera abrió y el ingreso quedó registrado como lectura manual. | Aprobado | `06-esc5-validacion-manual.png`, `07-esc5-lectura-manual-confirmada.png` |
| 6 | Un tipo de vehículo se llena y se muestra LLENO | Entrada de 5 motos (`AAA11A`, `BBB22B`, `CCC33C`, `DDD44D`, `EEE55E`) hasta ocupar M-01 a M-05; luego `FFF66F` | La sexta queda con barrera cerrada y el mensaje LLENO; el panel muestra LLENO en motos | Las cinco motos ocuparon los espacios M-01 a M-05. La sexta quedó con la barrera cerrada y el mensaje LLENO; el panel mostró LLENO solo para motos y los carros siguieron disponibles. | Aprobado | `09-esc6-motos-ocupadas.png`, `10-esc6-lleno-carril.png`, `11-esc6-lleno-panel.png` |
| 7 | El administrador intenta guardar una tarifa nocturna mayor que la diurna | Sesión de administrador → Administración → Tarifas: carro diurna 5000, nocturna 6000 | El sistema rechaza el cambio y muestra el error junto al campo | El sistema mostró el error junto al campo de la tarifa nocturna y no guardó el cambio; la versión de la tarifa no aumentó. | Aprobado | `12-admin-menu.png`, `13-esc7-tarifa-rechazada.png` |
| 8 | Ejecución de la suite de pruebas automatizadas | Sección 3 de este documento | Todas las suites aprobadas | 66 suites y 784 pruebas aprobadas, sin fallos. | Aprobado | Carpeta `resultados/` |

## 5. Resultado

| Total de escenarios | Aprobados | Fallidos |
|---|---|---|
| 8 | 8 | 0 |

Video de respaldo de la demo: https://drive.google.com/file/d/1Cn5Axs0g537eN8FBVX3LOC3UVA4pYcpJ/view?usp=sharing

Conclusión: la versión 1.0.0 cumple los ocho escenarios mínimos del proyecto y aprueba todas las pruebas automatizadas del backend y del frontend. Se aprueba su integración a `main` y la creación del tag `v1.0.0`.
