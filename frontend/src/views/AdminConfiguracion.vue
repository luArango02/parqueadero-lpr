<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import type { Cupo } from '../panel/ocupacion'
import type { Espacio } from '../mapa/espacios'
import { resumenAjuste } from '../admin/cupos'
import { agruparPorTipo, validarTarifas, type ErroresTarifa, type ParTarifas } from '../admin/tarifas'
import {
  ajustarCupo,
  cambiarEstadoEspacio,
  crearVersionTarifas,
  obtenerCupos,
  obtenerEspacios,
  obtenerSedeActual,
  obtenerTarifasVigentes,
} from '../services/api'

type Pestana = 'cupos' | 'tarifas'
const pestana = ref<Pestana>('cupos')

const sedeId = ref('')
const cargando = ref(true)
const errorGeneral = ref('')

const ETIQUETA = { CARRO: 'Carros', MOTO: 'Motos' } as const

// ---- Cupos y espacios ----
const cupos = ref<Cupo[]>([])
const espacios = ref<Espacio[]>([])
const nuevoTotal = reactive<Record<string, number>>({})
const avisoCupos = ref('')
const errorCupos = ref('')
const guardando = ref(false)

async function cargarEspacios() {
  ;[cupos.value, espacios.value] = await Promise.all([obtenerCupos(), obtenerEspacios()])
  for (const cupo of cupos.value) nuevoTotal[cupo.tipo] = cupo.disponibles + cupo.ocupados
}

async function guardarCupo(cupo: Cupo) {
  avisoCupos.value = ''
  errorCupos.value = ''
  guardando.value = true
  try {
    const resultado = await ajustarCupo(cupo.tipo, nuevoTotal[cupo.tipo])
    avisoCupos.value = `${ETIQUETA[cupo.tipo]}: ${resumenAjuste(resultado)}`
    await cargarEspacios()
  } catch (e) {
    errorCupos.value = e instanceof Error ? e.message : 'No se pudo cambiar el cupo'
  } finally {
    guardando.value = false
  }
}

async function alternarServicio(espacio: Espacio) {
  avisoCupos.value = ''
  errorCupos.value = ''
  const estado = espacio.estado === 'FUERA_DE_SERVICIO' ? 'DISPONIBLE' : 'FUERA_DE_SERVICIO'
  try {
    await cambiarEstadoEspacio(espacio.id, estado)
    await cargarEspacios()
  } catch (e) {
    errorCupos.value = e instanceof Error ? e.message : 'No se pudo cambiar el espacio'
  }
}

const espaciosPorTipo = computed(() => {
  const ordenados = [...espacios.value].sort((a, b) => a.codigo.localeCompare(b.codigo))
  return (['CARRO', 'MOTO'] as const).map((tipo) => ({
    tipo,
    espacios: ordenados.filter((e) => e.tipoCompatible === tipo),
  }))
})

const CLASE = { DISPONIBLE: 'libre', OCUPADO: 'ocupado', FUERA_DE_SERVICIO: 'fuera' } as const

// ---- Tarifas ----
const tarifas = ref<ParTarifas[]>([])
const errores = reactive<Record<string, ErroresTarifa>>({})
const avisoTarifas = ref('')

async function cargarTarifas() {
  tarifas.value = agruparPorTipo(await obtenerTarifasVigentes(sedeId.value))
}

async function guardarTarifa(par: ParTarifas) {
  avisoTarifas.value = ''
  errores[par.tipoVehiculo] = validarTarifas(par)
  if (Object.keys(errores[par.tipoVehiculo]).length) return

  try {
    await crearVersionTarifas({
      sedeId: sedeId.value,
      tipoVehiculo: par.tipoVehiculo,
      valorDiurno: par.diurna,
      valorNocturno: par.nocturna,
    })
    await cargarTarifas()
    avisoTarifas.value = `Tarifas de ${ETIQUETA[par.tipoVehiculo].toLowerCase()} guardadas. Aplican solo a los cobros nuevos.`
  } catch (e) {
    // El backend también valida; su mensaje se muestra junto al campo de la nocturna.
    errores[par.tipoVehiculo] = { nocturna: e instanceof Error ? e.message : 'No se pudo guardar' }
  }
}

onMounted(async () => {
  try {
    sedeId.value = (await obtenerSedeActual()).id
    await Promise.all([cargarTarifas(), cargarEspacios()])
  } catch (e) {
    errorGeneral.value = e instanceof Error ? e.message : 'No se pudo cargar la configuración'
  } finally {
    cargando.value = false
  }
})
</script>

<template>
  <h1>Administración</h1>

  <div class="pestanas" role="tablist">
    <button
      role="tab"
      :class="{ activa: pestana === 'cupos' }"
      :aria-selected="pestana === 'cupos'"
      @click="pestana = 'cupos'"
    >
      Cupos y espacios
    </button>
    <button
      role="tab"
      :class="{ activa: pestana === 'tarifas' }"
      :aria-selected="pestana === 'tarifas'"
      @click="pestana = 'tarifas'"
    >
      Tarifas
    </button>
  </div>

  <p v-if="cargando">Cargando...</p>
  <p v-if="errorGeneral" class="error">{{ errorGeneral }}</p>

  <template v-if="!cargando && !errorGeneral">
    <!-- ---------------- Cupos ---------------- -->
    <template v-if="pestana === 'cupos'">
      <div class="rejilla-cupos">
        <section v-for="cupo in cupos" :key="cupo.tipo" class="tarjeta">
          <h2>{{ ETIQUETA[cupo.tipo] }}</h2>
          <p class="cifras">
            <span><strong>{{ cupo.disponibles }}</strong> libres</span>
            <span><strong>{{ cupo.ocupados }}</strong> ocupados</span>
            <span><strong>{{ cupo.fueraDeServicio }}</strong> fuera de servicio</span>
          </p>
          <form class="cupo" @submit.prevent="guardarCupo(cupo)">
            <label class="campo">
              Cupo (espacios en servicio)
              <span class="contador">
                <button
                  type="button"
                  aria-label="Quitar un cupo"
                  :disabled="nuevoTotal[cupo.tipo] <= cupo.ocupados"
                  @click="nuevoTotal[cupo.tipo]--"
                >
                  −
                </button>
                <input v-model.number="nuevoTotal[cupo.tipo]" type="number" min="0" max="99" />
                <button type="button" aria-label="Agregar un cupo" @click="nuevoTotal[cupo.tipo]++">
                  +
                </button>
              </span>
            </label>
            <button
              type="submit"
              class="boton-primario"
              :disabled="guardando || nuevoTotal[cupo.tipo] === cupo.disponibles + cupo.ocupados"
            >
              Guardar cupo
            </button>
          </form>
          <p class="ayuda">No puede ser menor que los vehículos que están adentro ({{ cupo.ocupados }}).</p>
        </section>
      </div>

      <p v-if="avisoCupos" class="ok mensaje">{{ avisoCupos }}</p>
      <p v-if="errorCupos" class="error mensaje">{{ errorCupos }}</p>

      <section class="tarjeta espacios">
        <h2>Espacios</h2>
        <p class="ayuda">
          Toque un espacio libre para ponerlo fuera de servicio (por ejemplo, por mantenimiento), o uno
          gris para habilitarlo. Los ocupados no se pueden cambiar hasta que el vehículo salga.
        </p>
        <div v-for="grupo in espaciosPorTipo" :key="grupo.tipo" class="grupo">
          <h3>{{ ETIQUETA[grupo.tipo] }}</h3>
          <div class="fichas">
            <button
              v-for="espacio in grupo.espacios"
              :key="espacio.id"
              class="ficha"
              :class="CLASE[espacio.estado]"
              :disabled="espacio.estado === 'OCUPADO'"
              :title="espacio.placa ?? undefined"
              @click="alternarServicio(espacio)"
            >
              {{ espacio.codigo }}
              <small>{{
                espacio.estado === 'OCUPADO'
                  ? espacio.placa
                  : espacio.estado === 'FUERA_DE_SERVICIO'
                    ? 'fuera'
                    : 'libre'
              }}</small>
            </button>
          </div>
        </div>
      </section>
    </template>

    <!-- ---------------- Tarifas ---------------- -->
    <section v-else class="tarjeta">
      <h2>Tarifas vigentes</h2>
      <p class="ayuda">
        Diurna de 06:00 a 17:59 y nocturna de 18:00 a 05:59. La nocturna debe ser menor que la diurna;
        la moto puede quedar en $0. Cada cambio crea una versión nueva y no altera cobros ya generados.
      </p>
      <div class="tarifas">
        <form
          v-for="par in tarifas"
          :key="par.tipoVehiculo"
          class="tarifa"
          @submit.prevent="guardarTarifa(par)"
        >
          <h3>
            {{ ETIQUETA[par.tipoVehiculo] }} <small>versión {{ par.version }}</small>
          </h3>
          <label class="campo">
            Diurna ($)
            <input v-model.number="par.diurna" type="number" min="0" step="100" />
            <span v-if="errores[par.tipoVehiculo]?.diurna" class="error">
              {{ errores[par.tipoVehiculo]?.diurna }}
            </span>
          </label>
          <label class="campo">
            Nocturna ($)
            <input v-model.number="par.nocturna" type="number" min="0" step="100" />
            <span v-if="errores[par.tipoVehiculo]?.nocturna" class="error">
              {{ errores[par.tipoVehiculo]?.nocturna }}
            </span>
          </label>
          <button type="submit" class="boton-primario">Guardar</button>
        </form>
      </div>
      <p v-if="avisoTarifas" class="ok mensaje">{{ avisoTarifas }}</p>
    </section>
  </template>
</template>

<style scoped>
.pestanas {
  display: flex;
  gap: 4px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--borde);
}
.pestanas button {
  border: none;
  border-bottom: 3px solid transparent;
  border-radius: 0;
  background: none;
  padding: 10px 16px;
  color: var(--texto-suave);
  font-weight: 600;
}
.pestanas button.activa {
  color: var(--primario);
  border-bottom-color: var(--primario);
}
.rejilla-cupos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 16px;
}
.cifras {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  color: var(--texto-suave);
}
.cifras strong {
  color: var(--texto);
  font-size: 20px;
}
.cupo {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-end;
}
.contador {
  display: flex;
  gap: 6px;
}
.contador input {
  width: 80px;
  text-align: center;
  font-size: 18px;
  font-weight: 700;
}
.contador button {
  width: 44px;
  font-size: 20px;
  padding: 6px;
}
.mensaje {
  margin: 12px 0;
}
.espacios {
  margin-top: 16px;
}
h3 {
  font-size: 15px;
  margin: 16px 0 8px;
}
h3 small {
  font-weight: normal;
  color: var(--texto-suave);
}
.fichas {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
  gap: 8px;
}
.ficha {
  display: flex;
  flex-direction: column;
  align-items: center;
  border: 2px solid;
  font-weight: 700;
  padding: 8px 4px;
}
.ficha small {
  font-weight: 500;
  font-size: 12px;
}
.ficha:disabled {
  opacity: 1;
}
.tarifas {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 16px;
}
.tarifa {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--borde);
  border-radius: var(--radio);
}
.tarifa h3 {
  margin: 0;
}
</style>
