<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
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
} from '../services/api'
import { CARRIL_SIN_LECTURAS, aplicarBarrera, type EstadoCarril } from '../tiempoReal/barrera'
import { useTiempoReal } from '../tiempoReal/useTiempoReal'

const route = useRoute()
const enviando = ref(false)
const error = ref('')
const resultado = ref<ResultadoSalida | null>(null)
const lecturas = ref(0)
const barrera = ref<EstadoCarril>(CARRIL_SIN_LECTURAS)
const detalleBarrera = computed(() =>
  barrera.value.placa ? `${barrera.value.placa} · ${barrera.value.motivo}` : '',
)

const { alEvento } = useTiempoReal()
alEvento('barrera:actualizada', (evento) => {
  barrera.value = aplicarBarrera(barrera.value, evento, 'SALIDA')
})

function mostrar(respuesta: ResultadoSalida) {
  resultado.value = respuesta
  lecturas.value += 1
  barrera.value = {
    estado: respuesta.barrera,
    placa: respuesta.placa,
    motivo: respuesta.motivo,
    ocurridoEn: new Date().toISOString(),
  }
}

async function enviar(peticion: () => Promise<ResultadoSalida>, mensajeError: string) {
  enviando.value = true
  error.value = ''
  try {
    mostrar(await peticion())
  } catch (e) {
    error.value = e instanceof Error ? e.message : mensajeError
  } finally {
    enviando.value = false
  }
}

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
          <button v-if="usuarioActual" class="boton-ok" :disabled="enviando" @click="pagarYSalir">
            Recibir pago en efectivo y abrir barrera
          </button>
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
          :enviando="enviando"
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
