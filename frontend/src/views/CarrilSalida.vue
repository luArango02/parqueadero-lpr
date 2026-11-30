<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { intentoMockVencido } from '../carril/expiracionPago'
import { useRoute, useRouter } from 'vue-router'
import { usuarioActual } from '../admin/sesion'
import CorreccionManual from '../components/CorreccionManual.vue'
import FormularioLectura from '../components/FormularioLectura.vue'
import IndicadorBarrera from '../components/IndicadorBarrera.vue'
import ResumenCupos from '../components/ResumenCupos.vue'
import { referenciaPagoEfectivo, requiereValidacionManual, totalPendiente } from '../carril/lectura'
import {
  registrarPagoEfectivo,
  registrarSalida,
  registrarSalidaManual,
  type ResultadoSalida,
  iniciarPagoDigital,
} from '../services/api'
import { useCarril } from '../carril/useCarril'
import {
  guardarContextoPagoSalida,
  recuperarContextoPagoSalida,
  eliminarContextoPagoSalida,
} from '../carril/contextoPagoSalida'
import {
  consultarPagoDigital,
  type PagoDigitalConsultado,
} from '../services/api'

const route = useRoute()
const router = useRouter()
const iniciandoDigital = ref(false)
const errorDigital = ref('')
const recuperandoPago = ref(false)
const pagoRecuperado = ref<PagoDigitalConsultado | null>(null)
const contextoRecuperado = ref(false)

const formatoMoneda = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 2,
})
const { enviando, resultado, error, lecturas, barrera, detalleBarrera, enviar } =
  useCarril<ResultadoSalida>('SALIDA')

function limpiarContexto() {
  eliminarContextoPagoSalida()
  pagoRecuperado.value = null
  contextoRecuperado.value = false
  errorDigital.value = ''
}

function registrar(placa: string, confianza: number) {
  if (recuperandoPago.value || iniciandoDigital.value || enviando.value) return

  limpiarContexto()

  return enviar(() => registrarSalida(placa, confianza), 'No se pudo registrar la salida')
}

async function recuperarPago() {
  const contexto = recuperarContextoPagoSalida()

  if (!contexto || !usuarioActual.value) return

  recuperandoPago.value = true
  errorDigital.value = ''

  try {
    const pago = await consultarPagoDigital(contexto.transaccionId)

    if (
      pago.id !== contexto.transaccionId ||
      pago.cobroId !== contexto.cobroId ||
      pago.modo !== 'MOCK'
    ) {
      throw new Error('El pago no coincide con el contexto del vehiculo.')
    }

    pagoRecuperado.value = pago

    const aprobado =
      pago.estado === 'APROBADA' &&
      pago.estadoCobro === 'PAGADO'

    resultado.value = {
      ...contexto.salida,
      autorizado: false,
      barrera: 'CERRADA',
      motivo: aprobado
        ? 'Pago confirmado. Pendiente de autorizar salida.'
        : pago.estado === 'RECHAZADA'
          ? 'Pago rechazado. Seleccione otro medio de pago.'
          : pago.estado === 'ANULADA'
            ? 'Pago anulado. Puede iniciar un nuevo intento.'
            : pago.estado === 'ERROR'
              ? 'Error en el pago. Intente nuevamente.'
              : intentoMockVencido(pago)
                ? 'El intento de pago ha vencido.'
                : 'El vehículo tiene un pago sin confirmar.',
      cobrosPendientes: contexto.salida.cobrosPendientes.filter(
        (cobro) => !aprobado || cobro.id !== pago.cobroId,
      ),
    }

    barrera.value = {
      estado: 'CERRADA',
      placa: contexto.salida.placa,
      motivo: resultado.value.motivo,
      ocurridoEn: new Date().toISOString(),
    }

    contextoRecuperado.value = true
  } catch (e) {
    errorDigital.value =
      e instanceof Error ? e.message : 'No se pudo recuperar el pago.'
  } finally {
    recuperandoPago.value = false
  }
}

async function autorizarSalidaRecuperada() {
  const actual = resultado.value

  if (!actual || enviando.value || recuperandoPago.value) return

  await enviar(
    () => registrarSalidaManual(actual.placa),
    'No se pudo autorizar la salida',
  )

  if (resultado.value?.autorizado) {
    eliminarContextoPagoSalida()
    contextoRecuperado.value = false
  }
}

onMounted(recuperarPago)

function confirmarManual(placa: string) {
  return enviar(() => registrarSalidaManual(placa), 'No se pudo registrar la salida')
}

// El operador recibe el efectivo, se paga cada cobro pendiente y se vuelve a pedir la salida.
async function pagarYSalir() {
  const actual = resultado.value
  if (!actual || actual.autorizado || !actual.cobrosPendientes.length || enviando.value || iniciandoDigital.value || recuperandoPago.value) return
  await enviar(async () => {
    for (const cobro of actual.cobrosPendientes) {
      await registrarPagoEfectivo(cobro.id, referenciaPagoEfectivo(cobro.id))
    }
    return registrarSalida(actual.placa, 1)
  }, 'No se pudo registrar el pago')
  if (resultado.value?.autorizado) limpiarContexto()
}

async function pagarDigital(cobroId: string) {
  if (iniciandoDigital.value || enviando.value) {
    return
  }

  iniciandoDigital.value = true
  errorDigital.value = ''

  try {
    const actual = resultado.value

    if (!actual || !actual.cobrosPendientes.some((cobro) => cobro.id === cobroId)) {
      throw new Error('El cobro no pertenece al vehiculo seleccionado.')
    }

    const pago = await iniciarPagoDigital(cobroId)

    const url = new URL(pago.urlCheckout)

    if (pago.modo === 'MOCK') {
      if (
        url.protocol !== 'http:' ||
        !['localhost', '127.0.0.1'].includes(
          url.hostname,
        ) ||
        url.pathname !== '/checkout-simulado' ||
        url.username ||
        url.password
      ) {
        throw new Error(
          'La URL del simulador no es válida',
        )
      }

      guardarContextoPagoSalida({
        transaccionId: pago.transaccionId,
        cobroId,
        salida: actual,
      })

      await router.push(
        `${url.pathname}${url.search}`,
      )

      return
    }

    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'checkout.wompi.co' ||
      url.port ||
      url.pathname !== '/p/' ||
      url.username ||
      url.password
    ) {
      throw new Error(
        'La URL de Wompi no es válida',
      )
    }

    window.location.assign(url.toString())
  } catch (e) {
    errorDigital.value =
      e instanceof Error
        ? e.message
        : 'No se pudo iniciar el pago digital'
  } finally {
    iniciandoDigital.value = false
  }
}

function tiempoDentro(minutos: number | null): string {
  if (minutos === null) return '—'
  return `${Math.floor(minutos / 60)} h ${minutos % 60} min`
}
</script>

<template>
  <h1>Carril de salida</h1>

  <div class="carril">
    <section class="tarjeta">
      <h2>Lectura de la cámara</h2>
      <FormularioLectura
        v-if="!contextoRecuperado"
        texto-boton="Registrar salida"
        :enviando="enviando || recuperandoPago || iniciandoDigital"
        @leer="registrar"
      />

      <div v-else class="vehiculo-recuperado">
        <p>Vehiculo seleccionado</p>
        <strong class="placa">{{ resultado?.placa }}</strong>

        <button
          class="boton-primario"
          :disabled="enviando || iniciandoDigital || recuperandoPago"
          @click="limpiarContexto(); resultado = null"
        >
          Seleccionar otro vehiculo
        </button>
      </div>

      <p v-if="recuperandoPago" role="status">
        Verificando el estado del pago...
      </p>

      <template v-if="errorDigital && !resultado">
        <p class="error">{{ errorDigital }}</p>
        <button class="boton-primario" @click="recuperarPago">
          Recuperar pago
        </button>
      </template>
      <p v-if="error" class="error">{{ error }}</p>
      <h2 class="separado">Cupos disponibles</h2>
      <ResumenCupos />
    </section>

    <section>
      <IndicadorBarrera :estado="barrera.estado" :detalle="detalleBarrera" />

      <div v-if="resultado" class="tarjeta resultado">
        <dl>
          <dt>Placa</dt>
          <dd class="placa">{{ resultado.placa }}</dd>
          <template v-if="resultado.autorizado">
            <dt>Espacio liberado</dt>
            <dd>{{ resultado.espacioLiberado }}</dd>
            <dt>Tiempo adentro</dt>
            <dd>{{ tiempoDentro(resultado.minutosDentro) }}</dd>
          </template>
        </dl>

        <section
          v-if="pagoRecuperado"
          class="resumen-pago"
          :class="{
            confirmado:
              pagoRecuperado.estado === 'APROBADA' &&
              pagoRecuperado.estadoCobro === 'PAGADO',
            fallido:
              pagoRecuperado.estado === 'RECHAZADA' ||
              pagoRecuperado.estado === 'ERROR',
            advertencia:
              pagoRecuperado.estado === 'ANULADA' ||
              intentoMockVencido(pagoRecuperado),
          }"
        >
          <h3>
            {{
              pagoRecuperado.estado === 'APROBADA' &&
              pagoRecuperado.estadoCobro === 'PAGADO'
                ? 'Pago confirmado'
                : pagoRecuperado.estado === 'RECHAZADA'
                  ? 'Pago rechazado'
                  : pagoRecuperado.estado === 'ANULADA'
                    ? 'Pago anulado'
                    : pagoRecuperado.estado === 'ERROR'
                      ? 'Error en el pago'
                      : intentoMockVencido(pagoRecuperado)
                        ? 'Intento vencido'
                        : 'Estado del pago digital'
            }}
          </h3>

          <dl>
            <dt>Medio de pago</dt>
            <dd>{{ pagoRecuperado.medio ?? 'Sin seleccionar' }}</dd>

            <dt>Importe</dt>
            <dd>
              {{ formatoMoneda.format(Number(pagoRecuperado.valorEnCentavos) / 100) }}
            </dd>

            <dt>Estado del pago</dt>
            <dd>{{ pagoRecuperado.estado }}</dd>
            <template v-if="intentoMockVencido(pagoRecuperado)">
              <dt>Vigencia del intento</dt>
              <dd>VENCIDA</dd>
            </template>

            <dt>Estado del cobro</dt>
            <dd>{{ pagoRecuperado.estadoCobro }}</dd>

            <dt>Referencia</dt>
            <dd class="referencia">{{ pagoRecuperado.referencia }}</dd>
          </dl>

          <p v-if="intentoMockVencido(pagoRecuperado)">
            El intento ha vencido. Puede iniciar otro pago digital o realizar el pago en efectivo.
          </p>
          <p v-else-if="pagoRecuperado.estado === 'PENDIENTE'">
            El pago todavia no ha sido confirmado.
          </p>

          <button
            v-if="
              contextoRecuperado &&
              !resultado.autorizado &&
              !intentoMockVencido(pagoRecuperado) &&
              (
                pagoRecuperado.estado === 'INICIADA' ||
                pagoRecuperado.estado === 'PENDIENTE'
              )
            "
            class="boton-primario"
            :disabled="recuperandoPago || enviando || iniciandoDigital"
            @click="recuperarPago"
          >
            Actualizar estado del pago
          </button>
        </section>

        <div
          v-if="
            contextoRecuperado &&
            pagoRecuperado?.estado === 'APROBADA' &&
            pagoRecuperado.estadoCobro === 'PAGADO' &&
            !resultado.autorizado &&
            !resultado.cobrosPendientes.length
          "
          class="pago"
        >
          <p class="ayuda">
            Pago confirmado. El sistema verificara nuevamente todas las
            obligaciones del vehiculo antes de autorizar su salida.
          </p>

          <button
            class="boton-ok"
            :disabled="enviando || recuperandoPago || iniciandoDigital"
            @click="autorizarSalidaRecuperada"
          >
            Autorizar salida del vehiculo
          </button>
        </div>

        <div v-if="resultado.cobrosPendientes.length" class="pago">
          <p class="total">
            Debe pagar
            <strong>${{ totalPendiente(resultado.cobrosPendientes).toLocaleString('es-CO') }}</strong>
          </p>
          <p class="ayuda">
            <span v-for="cobro in resultado.cobrosPendientes" :key="cobro.id" class="cobro">
              {{ cobro.diaOperativo }} · {{ cobro.franja.toLowerCase() }} · ${{
                cobro.valor.toLocaleString('es-CO')
              }}
            </span>
          </p>
          <template v-if="usuarioActual">
            <button
              class="boton-ok"
              :disabled="enviando || iniciandoDigital"
              @click="pagarYSalir"
            >
              Recibir pago en efectivo y abrir barrera
            </button>

            <button
              v-for="cobro in resultado.cobrosPendientes"
              :key="`digital-${cobro.id}`"
              class="boton-primario"
              :disabled="enviando || iniciandoDigital"
              @click="pagarDigital(cobro.id)"
            >
              {{
                iniciandoDigital
                  ? 'Iniciando pago...'
                  : `Pago digital — $${cobro.valor.toLocaleString('es-CO')}`
              }}
            </button>

            <p v-if="errorDigital" class="error">
              {{ errorDigital }}
            </p>
          </template>
          <p v-else>
            Para recibir el pago,
            <RouterLink :to="{ path: '/login', query: { volver: route.fullPath } }">
              inicie sesión como operador</RouterLink
            >.
          </p>
        </div>

        <CorreccionManual
          v-if="requiereValidacionManual(resultado.motivo)"
          :key="lecturas"
          :placa="resultado.placa"
          :pedir-tipo="false"
          :enviando="enviando || iniciandoDigital"
          @confirmar="confirmarManual"
        />
      </div>
      <p v-else class="ayuda vacio">Registre una placa para ver aquí el resultado.</p>
    </section>
  </div>
</template>

<style scoped>
.vehiculo-recuperado {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.vehiculo-recuperado strong {
  font-size: 28px;
}

.resumen-pago {
  margin-top: 16px;
  padding: 16px;
  border: 1px solid var(--borde);
  border-radius: var(--radio);
  background: var(--superficie);
}

.resumen-pago.confirmado {
  background: var(--ok-fondo);
  border-color: var(--ok);
  color: #0f5223;
}

.resumen-pago.fallido {
  background: #fee2e2;
  border-color: #dc2626;
  color: #991b1b;
}

.resumen-pago.advertencia {
  background: #fef3c7;
  border-color: #d97706;
  color: #92400e;
}

.resumen-pago h3 {
  margin-top: 0;
}

.resumen-pago button {
  width: 100%;
  margin-top: 16px;
}

.referencia {
  overflow-wrap: anywhere;
}
.carril {
  display: grid;
  grid-template-columns: minmax(280px, 380px) 1fr;
  gap: 20px;
  align-items: start;
}
.separado {
  margin-top: 24px;
}
.resultado {
  margin-top: 16px;
}
dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 10px 20px;
  margin: 0;
}
dt {
  color: var(--texto-suave);
}
dd {
  margin: 0;
  font-weight: 600;
}
.placa {
  letter-spacing: 0.08em;
}
.pago {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--borde);
}
.total {
  margin: 0;
  font-size: 18px;
}
.total strong {
  font-size: 26px;
  margin-left: 6px;
}
.cobro {
  display: block;
}
.pago button {
  width: 100%;
  margin-top: 8px;
  padding: 14px;
}
.vacio {
  text-align: center;
  margin-top: 16px;
}
@media (max-width: 760px) {
  .carril {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
