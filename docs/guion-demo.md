# Guion de la demo — Parqueadero LPR

Duración: 10 a 12 minutos. Dos ventanas lado a lado: a la izquierda los carriles y la administración; a la derecha el **Mapa** o el **Panel**, para que se vea cómo cambian sin recargar.

## Antes de empezar (15 minutos antes)

1. Abrir Docker Desktop y esperar **Engine running**.
2. En la raíz del proyecto: `git checkout develop`, `git pull` y `docker compose up -d --build`.
3. Base limpia con los datos base: `.\scripts\restaurar.ps1 -Archivo database\parqueadero.sql`.
4. Opcional, para que el mapa no empiece vacío: `node scripts/cargar-datos-demo.mjs` (3 carros y 1 moto adentro, uno ya pagado).
5. En otra terminal: `cd frontend` y `npm run dev`.
6. Comprobar http://localhost:3000/health (`"status":"ok"`) y que la app diga **En vivo**.
7. Iniciar sesión como operador: `operador@parqueadero.local` / `Operador123*`.

## Recorrido

| # | Pantalla | Acción | Resultado esperado | Regla que se muestra |
|---|---|---|---|---|
| 1 | Entrada | Placa `XYZ45A`, confianza 95 % | Barrera abierta, moto, sin cobro, espacio M-xx | RN-01: la moto no paga |
| 2 | Mapa | Mirar | El espacio de la moto aparece ocupado con la placa | Tiempo real (Socket.IO) |
| 3 | Entrada | Placa `DEF456` | Abierta, carro, espacio A-xx, cobro pendiente | Un cobro por día operativo según la franja |
| 4 | Entrada | Placa `DEF456` otra vez | Cerrada: ya figura adentro | Anti-passback, con alerta |
| 5 | Entrada | Placa `GHI789`, confianza 50 % | Cerrada y aparece **Validación manual** | RN-14: bajo 80 % confirma el operador |
| 6 | Entrada | **Confirmar placa** | Abierta; queda como lectura manual en la auditoría | Corrección desde la pantalla |
| 7 | Salida | Placa `DEF456` | Cerrada: **Debe pagar** | No sale con deuda |
| 8 | Salida | **Recibir pago en efectivo y abrir barrera** | Abierta, espacio liberado | Pago idempotente + liberación del espacio |
| 9 | Entrada | Placa `DEF456` | Abierta, **pase vigente**, sin cobro nuevo | RN-03: el pase vale hasta las 06:00 |
| 10 | Salida | Placa `XYZ45A` | Abierta, sin cobro | Salida de moto |
| 11 | Panel | Mirar | Ocupación por tipo y eventos (ingresos, salidas, pagos) | Supervisión |
| 12 | Iniciar sesión como admin | `admin@parqueadero.local` / `Admin123*` | Aparece **Administración** en el menú | Roles: el operador no la ve (403) |
| 13 | Administración → Tarifas | Nocturna del carro igual a la diurna → Guardar | Error junto al campo | RN-02 |
| 14 | Administración → Tarifas | Valores válidos → Guardar | Sube la versión | Cambios solo para cobros nuevos, auditados |
| 15 | Administración → Cupos | Carros de 10 a 12 → Guardar cupo | Se crean A-11 y A-12 y aparecen en el Mapa | Cupos reales por espacio |
| 16 | Administración → Cupos | Bajar a un número menor que los carros adentro | Error: no puede ser menor | Nunca se retira un espacio ocupado |

**Opcional (LLENO):** ingresar carros hasta llenar la zona; el siguiente queda con barrera cerrada y el Panel muestra **LLENO**.

## Evidencia técnica (3 minutos)

- **Swagger:** http://localhost:3000/docs. Los endpoints protegidos muestran candado.
- **Pruebas:** `cd backend`, `npm run test:unit` y `npm run test:e2e`; `cd frontend` y `npm test`.
- **GitHub:** pull requests aprobados por otro integrante, commits con la clave de Jira y el CI en verde.
- **Jira:** tablero, informe de sprint y burndown.

## Si algo falla

| Problema | Solución |
|---|---|
| Error 500 de Docker o "unable to get image" | Abrir Docker Desktop y esperar **Engine running** |
| La app dice **Reconectando...** | El backend no está arriba: `docker compose ps` y `docker compose logs backend --tail 50` |
| Las placas ya están adentro | Restaurar la base: `.\scripts\restaurar.ps1 -Archivo database\parqueadero.sql` |
| Nada funciona a tiempo | Mostrar el flujo en Swagger y las pruebas automatizadas |
