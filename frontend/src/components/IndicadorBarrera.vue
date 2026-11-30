<script setup lang="ts">
defineProps<{
  estado: 'ABIERTA' | 'CERRADA' | null
  /** Última lectura del carril (placa y motivo), si la hay. */
  detalle?: string
}>()
</script>

<template>
  <div class="estado" :class="estado?.toLowerCase()" data-testid="barrera">
    <span class="titulo">
      {{ estado ? `Barrera ${estado.toLowerCase()}` : 'Esperando vehículo' }}
    </span>
    <small v-if="detalle" class="detalle">{{ detalle }}</small>
  </div>
</template>

<style scoped>
.estado {
  padding: 24px 16px;
  border: 2px solid var(--borde);
  border-radius: var(--radio);
  text-align: center;
  background: var(--superficie);
  color: var(--texto-suave);
}
.titulo {
  display: block;
  font-size: 26px;
  font-weight: 700;
}
.detalle {
  display: block;
  margin-top: 6px;
  font-size: 15px;
}
.abierta {
  background: var(--ok-fondo);
  border-color: var(--ok);
  color: #0f5223;
}
.cerrada {
  background: var(--peligro-fondo);
  border-color: var(--peligro);
  color: #8e1b1b;
}
</style>
