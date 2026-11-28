<script setup lang="ts">
import { computed, ref } from 'vue'
import CorreccionManual from '../components/CorreccionManual.vue'
import FormularioLectura from '../components/FormularioLectura.vue'
import IndicadorBarrera from '../components/IndicadorBarrera.vue'
import ResumenCupos from '../components/ResumenCupos.vue'
import { pideTipoVehiculo, requiereValidacionManual } from '../carril/lectura'
import { registrarIngreso, registrarIngresoManual, type ResultadoIngreso } from '../services/api'
import { CARRIL_SIN_LECTURAS, aplicarBarrera, type EstadoCarril } from '../tiempoReal/barrera'
import { useTiempoReal } from '../tiempoReal/useTiempoReal'

const enviando = ref(false)
const error = ref('')
const resultado = ref<ResultadoIngreso | null>(null)
// Cambia con cada lectura para que el recuadro de corrección se reinicie.
const lecturas = ref(0)
const barrera = ref<EstadoCarril>(CARRIL_SIN_LECTURAS)
const detalleBarrera = computed(() =>
  barrera.value.placa ? `${barrera.value.placa} · ${barrera.value.motivo}` : '',
)

const { alEvento } = useTiempoReal()
alEvento('barrera:actualizada', (evento) => {
  barrera.value = aplicarBarrera(barrera.value, evento, 'ENTRADA')
})

function mostrar(respuesta: ResultadoIngreso) {
  resultado.value = respuesta
  lecturas.value += 1
  barrera.value = {
    estado: respuesta.barrera,
    placa: respuesta.placa,
    motivo: respuesta.motivo,
    ocurridoEn: new Date().toISOString(),
  }
}

async function enviar(peticion: () => Promise<ResultadoIngreso>) {
  enviando.value = true
  error.value = ''
  try {
    mostrar(await peticion())
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'No se pudo registrar el ingreso'
  } finally {
    enviando.value = false
  }
}

function registrar(placa: string, confianza: number) {
  return enviar(() => registrarIngreso(placa, confianza))
}

function confirmarManual(placa: string, tipo?: 'CARRO' | 'MOTO') {
  return enviar(() => registrarIngresoManual(placa, tipo))
}

const textoCobro = computed(() => {
  const cobro = resultado.value?.cobro
  if (!cobro) return 'Sin cobro'
  const estado = cobro.estado === 'PAGADO' ? 'pagado' : 'pendiente, se paga al salir'
  return `$${cobro.valor.toLocaleString('es-CO')} (${cobro.franja.toLowerCase()}, ${estado})`
})
</script>

<template>
  <h1>Carril de entrada</h1>

  <div class="carril">
    <section class="tarjeta">
      <h2>Lectura de la cámara</h2>
      <FormularioLectura texto-boton="Registrar ingreso" :enviando="enviando" @leer="registrar" />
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
          <dt>Tipo</dt>
          <dd>{{ resultado.tipoVehiculo === 'MOTO' ? 'Moto' : resultado.tipoVehiculo === 'CARRO' ? 'Carro' : '—' }}</dd>
          <template v-if="resultado.autorizado">
            <dt>Estacionar en</dt>
            <dd class="espacio">{{ resultado.espacio }}</dd>
            <dt>Cobro</dt>
            <dd>{{ resultado.reingreso ? 'Pase vigente, sin cobro nuevo' : textoCobro }}</dd>
          </template>
        </dl>
        <CorreccionManual
          v-if="requiereValidacionManual(resultado.motivo)"
          :key="lecturas"
          :placa="resultado.placa"
          :pedir-tipo="pideTipoVehiculo(resultado.motivo)"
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
.espacio {
  font-size: 22px;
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
