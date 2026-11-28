<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import { usuarioActual } from '../admin/sesion'

const props = defineProps<{ placa: string; pedirTipo: boolean; enviando: boolean }>()
const emit = defineEmits<{ confirmar: [placa: string, tipo?: 'CARRO' | 'MOTO'] }>()

const route = useRoute()
const placa = ref(props.placa)
const tipo = ref<'CARRO' | 'MOTO'>('CARRO')

function confirmar() {
  if (!placa.value.trim()) return
  emit('confirmar', placa.value.trim().toUpperCase(), props.pedirTipo ? tipo.value : undefined)
}
</script>

<template>
  <div class="correccion">
    <strong>La cámara no está segura de la placa</strong>
    <p class="ayuda">Mire el vehículo, corrija la placa si hace falta y confírmela.</p>
    <p v-if="!usuarioActual">
      Para confirmar,
      <RouterLink :to="{ path: '/login', query: { volver: route.fullPath } }">
        inicie sesión como operador</RouterLink
      >.
    </p>
    <form v-else @submit.prevent="confirmar">
      <label class="campo">
        Placa correcta
        <input v-model="placa" maxlength="8" class="placa" />
      </label>
      <label v-if="pedirTipo" class="campo">
        Tipo de vehículo
        <select v-model="tipo">
          <option value="CARRO">Carro</option>
          <option value="MOTO">Moto</option>
        </select>
      </label>
      <button type="submit" class="boton-primario" :disabled="enviando">Confirmar placa</button>
    </form>
  </div>
</template>

<style scoped>
.correccion {
  border: 1px solid #e0c35c;
  background: var(--aviso-fondo);
  color: #4d3d00;
  border-radius: var(--radio);
  padding: 14px 16px;
  margin-top: 16px;
}
form {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-end;
  margin-top: 10px;
}
.placa {
  text-transform: uppercase;
  font-weight: 700;
  letter-spacing: 0.08em;
  width: 140px;
}
</style>
