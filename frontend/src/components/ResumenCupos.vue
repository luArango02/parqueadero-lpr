<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { obtenerCupos } from '../services/api'
import { useTiempoReal } from '../tiempoReal/useTiempoReal'

interface Linea {
  tipo: 'CARRO' | 'MOTO'
  disponibles: number
  total: number
}

const lineas = ref<Linea[]>([])
const ETIQUETA = { CARRO: 'Carros', MOTO: 'Motos' } as const

async function cargar() {
  try {
    // El total que ve el operador son los espacios en servicio: los fuera de servicio no cuentan.
    lineas.value = (await obtenerCupos()).map(({ tipo, disponibles, ocupados }) => ({
      tipo,
      disponibles,
      total: disponibles + ocupados,
    }))
  } catch {
    // Si falla, la pantalla del carril sigue sirviendo; los cupos se reintentan con el próximo evento.
  }
}

const { alEvento, alReconectar } = useTiempoReal()
alEvento('ocupacion:actualizada', (ocupacion) => {
  lineas.value = (['CARRO', 'MOTO'] as const).map((tipo) => ({
    tipo,
    disponibles: ocupacion.porTipo[tipo].disponibles,
    total: ocupacion.porTipo[tipo].disponibles + ocupacion.porTipo[tipo].ocupados,
  }))
})
alReconectar(cargar)
onMounted(cargar)
</script>

<template>
  <div v-if="lineas.length" class="cupos">
    <div v-for="linea in lineas" :key="linea.tipo" class="cupo" :class="{ lleno: linea.disponibles === 0 }">
      <span class="nombre">{{ ETIQUETA[linea.tipo] }}</span>
      <span class="numero">{{ linea.disponibles }}<small> / {{ linea.total }}</small></span>
      <span class="estado">{{ linea.disponibles === 0 ? 'LLENO' : 'libres' }}</span>
    </div>
  </div>
</template>

<style scoped>
.cupos {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.cupo {
  display: flex;
  flex-direction: column;
  padding: 12px 14px;
  border-radius: var(--radio);
  background: var(--ok-fondo);
  color: #0f5223;
}
.cupo.lleno {
  background: var(--peligro-fondo);
  color: #8e1b1b;
}
.nombre {
  font-size: 13px;
  font-weight: 600;
}
.numero {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.1;
}
.numero small {
  font-size: 16px;
  font-weight: 500;
}
.estado {
  font-size: 13px;
}
</style>
