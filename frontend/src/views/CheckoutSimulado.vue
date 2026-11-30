<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { intentoMockVencido } from '../carril/expiracionPago'
import { useRoute, useRouter } from 'vue-router'
import { recuperarContextoPagoSalida } from '../carril/contextoPagoSalida'
import {
  consultarPagoDigital,
  confirmarPagoMock,
  type PagoDigitalConsultado,
  type MedioConfirmacionMock,
  type EstadoConfirmacionMock,
} from '../services/api'

const route = useRoute()
const router = useRouter()

async function regresarSiFinalizado(): Promise<void> {
  const actual = transaccion.value
  const contexto = recuperarContextoPagoSalida()

  if (
    !actual ||
    !contexto ||
    actual.id !== contexto.transaccionId ||
    actual.cobroId !== contexto.cobroId
  ) {
    return
  }

  const aprobado =
    actual.estado === 'APROBADA' &&
    actual.estadoCobro === 'PAGADO'

  const finalizadoSinAprobacion = [
    'RECHAZADA',
    'ANULADA',
    'ERROR',
    'EXPIRADA',
  ].includes(actual.estado)

  if (aprobado || finalizadoSinAprobacion || intentoMockVencido(actual)) {
    await router.replace('/carril/salida')
  }
}

const transaccion = ref<PagoDigitalConsultado | null>(null)
const cargando = ref(false)
const procesando = ref(false)
const error = ref('')
const mensaje = ref('')
const medio = ref<MedioConfirmacionMock>('TARJETA')
const firma = ref('')
const vencida = ref(false)

const medios: { valor: MedioConfirmacionMock; nombre: string }[] = [
  { valor: 'TARJETA', nombre: 'Tarjeta debito o credito' },
  { valor: 'PSE', nombre: 'PSE - Transferencia bancaria' },
  { valor: 'NEQUI', nombre: 'Nequi' },
]

const resultados: {
  valor: EstadoConfirmacionMock
  nombre: string
}[] = [
  { valor: 'APROBADA', nombre: 'Simular pago aprobado' },
  { valor: 'RECHAZADA', nombre: 'Simular rechazo' },
  { valor: 'ANULADA', nombre: 'Anular pago' },
  { valor: 'ERROR', nombre: 'Simular error' },
]

const moneda = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 2,
})

const total = computed(() =>
  moneda.format(Number(transaccion.value?.valorEnCentavos ?? 0) / 100),
)

const finalizada = computed(() => {
  const estado = transaccion.value?.estado

  return (
    vencida.value || (estado !== undefined &&
    !['INICIADA', 'PENDIENTE'].includes(estado))
  )
})

const puedeConfirmar = computed(
  () =>
    transaccion.value !== null &&
    transaccion.value.modo === 'MOCK' &&
    transaccion.value.estadoCobro === 'PENDIENTE' &&
    !finalizada.value &&
    !cargando.value &&
    !procesando.value &&
    /^[a-fA-F0-9]{64}$/.test(firma.value),
)

function mensajeError(e: unknown): string {
  return e instanceof Error
    ? e.message
    : 'No fue posible completar la operacion.'
}

async function consultar(): Promise<void> {
  if (cargando.value) return

  cargando.value = true
  error.value = ''
  transaccion.value = null
  firma.value = ''
  vencida.value = false

  try {
    const id = route.query.transaccionId
    const firmaCheckout = route.query.firma

    if (typeof id !== 'string' || !id) {
      throw new Error('No se encontro el identificador de la transaccion.')
    }

    if (
      typeof firmaCheckout !== 'string' ||
      !/^[a-fA-F0-9]{64}$/.test(firmaCheckout)
    ) {
      throw new Error('La firma del checkout no es valida.')
    }

    const datos = await consultarPagoDigital(id)

    if (datos.modo !== 'MOCK') {
      throw new Error('La transaccion no pertenece al entorno simulado.')
    }

    if (
      datos.referencia !== route.query.referencia ||
      datos.valorEnCentavos !== route.query.valorEnCentavos ||
      datos.moneda !== route.query.moneda ||
      datos.expiraEn !== route.query.expiraEn ||
      route.query.modo !== 'MOCK'
    ) {
      throw new Error('Los datos del checkout no coinciden con la transaccion.')
    }

    firma.value = firmaCheckout
    transaccion.value = datos
    vencida.value = intentoMockVencido(datos)
    if (vencida.value) {
      error.value = 'El intento ha vencido. Regresa al carril para iniciar otro pago.'
    }

    if (
      datos.medio === 'TARJETA' ||
      datos.medio === 'PSE' ||
      datos.medio === 'NEQUI'
    ) {
      medio.value = datos.medio
    }
  } catch (e: unknown) {
    error.value = mensajeError(e)
  } finally {
    cargando.value = false
  }
}

async function confirmar(estado: EstadoConfirmacionMock): Promise<void> {
  const actual = transaccion.value

  if (!actual || cargando.value || procesando.value) return

  if (intentoMockVencido(actual)) {
    vencida.value = true
    error.value =
      'El intento ha vencido. Regresa al carril para iniciar otro pago.'
    await regresarSiFinalizado()
    return
  }

  if (!puedeConfirmar.value) return

  procesando.value = true
  error.value = ''
  mensaje.value = ''

  try {
    const respuesta = await confirmarPagoMock(actual.id, {
      firma: firma.value,
      medio: medio.value,
      estado,
    })

    if (respuesta.estado === 'APROBADA') {
      mensaje.value = 'Pago aprobado correctamente.'
    } else if (respuesta.estado === 'PENDIENTE') {
      mensaje.value = 'La confirmacion del pago sigue pendiente.'
    } else {
      mensaje.value =
        'El intento ha finalizado sin aprobar el cobro.'
    }

    await consultar()
    await regresarSiFinalizado()
  } catch (e: unknown) {
    error.value = mensajeError(e)
  } finally {
    procesando.value = false
  }
}

onMounted(async () => {
  await consultar()
  await regresarSiFinalizado()
})
</script>

<template>
  <main class="checkout">
    <section class="tarjeta">
      <header>
        <h1>Pasarela de pagos</h1>
        <p>Parqueadero LPR</p>
        <span class="etiqueta">AMBIENTE DE PRUEBAS</span>
      </header>

      <p class="aviso">
        Este checkout simula pagos digitales.
        No solicita datos bancarios ni realiza cargos reales.
      </p>

      <p v-if="cargando" role="status">
        Consultando transaccion...
      </p>

      <p v-if="error" class="error" role="alert">
        {{ error }}
      </p>

      <p
        v-if="mensaje"
        class="mensaje"
        :class="{
          'mensaje-ok':
            transaccion?.estado === 'APROBADA' &&
            transaccion?.estadoCobro === 'PAGADO',
          'mensaje-aviso':
            transaccion?.estado !== 'APROBADA' ||
            transaccion?.estadoCobro !== 'PAGADO',
        }"
        role="status"
      >
        {{ mensaje }}
      </p>

      <template v-if="transaccion">
        <div class="importe">
          <span>Total a pagar</span>
          <strong>{{ total }}</strong>
        </div>

        <dl>
          <dt>Referencia</dt>
          <dd>{{ transaccion.referencia }}</dd>

          <dt>Proveedor</dt>
          <dd>{{ transaccion.proveedor }} - Simulado</dd>

          <dt>Estado del pago</dt>
          <dd>{{ transaccion.estado }}</dd>

          <dt>Estado del cobro</dt>
          <dd>{{ transaccion.estadoCobro }}</dd>

          <dt>Expiracion</dt>
          <dd>
            {{ new Date(transaccion.expiraEn).toLocaleString('es-CO') }}
          </dd>
        </dl>

        <section
          v-if="!finalizada && transaccion.estadoCobro === 'PENDIENTE'"
          class="confirmacion"
        >
          <h2>Selecciona el medio de pago</h2>

          <fieldset
            :disabled="procesando || cargando || transaccion.estado === 'PENDIENTE'"
          >
            <legend>Medios disponibles</legend>

            <label
              v-for="opcion in medios"
              :key="opcion.valor"
              class="medio"
              :class="{ seleccionado: medio === opcion.valor }"
            >
              <input
                v-model="medio"
                type="radio"
                name="medio"
                :value="opcion.valor"
              />
              {{ opcion.nombre }}
            </label>
          </fieldset>

          <h2>Resultado de la simulacion</h2>

          <div class="acciones">
            <button
              v-for="opcion in resultados"
              :key="opcion.valor"
              type="button"
              :class="{ primario: opcion.valor === 'APROBADA' }"
              :disabled="!puedeConfirmar"
              @click="confirmar(opcion.valor)"
            >
              {{ procesando ? 'Procesando...' : opcion.nombre }}
            </button>
          </div>
        </section>

        <section
          v-else-if="transaccion.estado === 'APROBADA'"
          class="resultado aprobado"
        >
          <h2>Pago aprobado</h2>
          <p>
            El cobro ha sido pagado. Regresa al carril de salida
            para solicitar la salida del vehiculo.
          </p>
        </section>

        <section v-else class="resultado no-aprobado">
          <h2>Intento finalizado</h2>
          <p>
            Estado: {{ transaccion.estado }}.
            Si el cobro sigue pendiente, puedes iniciar otro pago
            desde el carril de salida.
          </p>
        </section>
      </template>

      <button
        v-if="!finalizada"
        class="actualizar"
        type="button"
        :disabled="cargando || procesando"
        @click="async () => { await consultar(); await regresarSiFinalizado() }"
      >
        Actualizar estado
      </button>

      <RouterLink
        v-if="!procesando"
        class="volver"
        to="/carril/salida"
      >
        Volver al carril de salida
      </RouterLink>
    </section>
  </main>
</template>

<style scoped>
.checkout {
  max-width: 580px;
  margin: 32px auto;
  padding: 16px;
}

.tarjeta {
  padding: 24px;
  border: 1px solid #94a3b8;
  border-radius: 16px;
}

header {
  text-align: center;
}

h1 {
  margin: 0 0 8px;
  font-size: 1.6rem;
}

h2 {
  font-size: 1.1rem;
  margin: 24px 0 12px;
}

.etiqueta {
  display: inline-block;
  background: #fef3c7;
  color: #92400e;
  border-radius: 6px;
  padding: 6px 12px;
  font-size: 0.8rem;
  font-weight: 700;
}

.aviso {
  padding: 12px;
  border: 1px solid #d97706;
  border-radius: 8px;
  font-size: 0.9rem;
}

.importe {
  display: flex;
  flex-direction: column;
  text-align: center;
  gap: 8px;
  padding: 24px 0;
}

.importe strong {
  font-size: 2rem;
}

dl {
  display: grid;
  grid-template-columns: 1fr 1.5fr;
  gap: 12px;
  font-size: 0.9rem;
}

dt {
  font-weight: 600;
}

dd {
  margin: 0;
  overflow-wrap: anywhere;
}

fieldset {
  border: 0;
  padding: 0;
  margin: 0;
}

legend {
  margin-bottom: 10px;
  font-size: 0.85rem;
}

.medio {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  margin-bottom: 8px;
  border: 1px solid #94a3b8;
  border-radius: 8px;
  cursor: pointer;
}

.seleccionado {
  border: 2px solid #2563eb;
  padding: 13px;
}

.acciones {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

button {
  padding: 12px;
  border: 1px solid #94a3b8;
  border-radius: 8px;
  cursor: pointer;
  font: inherit;
}

button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.primario {
  grid-column: 1 / -1;
  background: #15803d;
  border-color: #15803d;
  color: white;
  font-weight: 600;
}

.resultado,
.error,
.mensaje {
  border-radius: 8px;
  padding: 12px;
  margin-top: 16px;
}

.aprobado,
.mensaje-ok {
  background: #dcfce7;
  color: #166534;
}

.mensaje-aviso {
  background: #fef3c7;
  color: #92400e;
}

.no-aprobado {
  background: #fef3c7;
  color: #92400e;
}

.error {
  background: #fee2e2;
  color: #991b1b;
}

.actualizar {
  width: 100%;
  margin-top: 20px;
}

.volver {
  display: block;
  margin-top: 16px;
  text-align: center;
}

@media (max-width: 420px) {
  .acciones,
  dl {
    grid-template-columns: 1fr;
  }
}
</style>
