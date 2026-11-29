<script setup lang="ts">
import { ref } from 'vue'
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

const route = useRoute()
const router = useRouter()
const iniciandoDigital = ref(false)
const errorDigital = ref('')
const { enviando, resultado, error, lecturas, barrera, detalleBarrera, enviar } =
  useCarril<ResultadoSalida>('SALIDA')

function registrar(placa: string, confianza: number) {
  return enviar(() => registrarSalida(placa, confianza), 'No se pudo registrar la salida')
}

function confirmarManual(placa: string) {
  return enviar(() => registrarSalidaManual(placa), 'No se pudo registrar la salida')
}

// El operador recibe el efectivo, se paga cada cobro pendiente y se vuelve a pedir la salida.
function pagarYSalir() {
  const actual = resultado.value
  if (!actual) return
  return enviar(async () => {
    for (const cobro of actual.cobrosPendientes) {
      await registrarPagoEfectivo(cobro.id, referenciaPagoEfectivo(cobro.id))
    }
    return registrarSalida(actual.placa, 1)
  }, 'No se pudo registrar el pago')
}

async function pagarDigital(cobroId: string) {
  if (iniciandoDigital.value || enviando.value) {
    return
  }

  iniciandoDigital.value = true
  errorDigital.value = ''

  try {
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
      <FormularioLectura texto-boton="Registrar salida" :enviando="enviando" @leer="registrar" />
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
