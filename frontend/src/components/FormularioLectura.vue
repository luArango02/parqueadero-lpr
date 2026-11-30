<script setup lang="ts">
import { ref } from 'vue'

// Simula lo que enviaría la cámara del carril: la placa leída y qué tan segura está de la lectura.
defineProps<{ textoBoton: string; enviando: boolean }>()
const emit = defineEmits<{ leer: [placa: string, confianza: number] }>()

const placa = ref('')
const confianza = ref(95)

function enviar() {
  if (!placa.value.trim()) return
  emit('leer', placa.value.trim().toUpperCase(), confianza.value / 100)
  placa.value = ''
}
</script>

<template>
  <form @submit.prevent="enviar">
    <label class="campo">
      Placa
      <input
        v-model="placa"
        class="placa"
        placeholder="ABC123"
        maxlength="8"
        autocomplete="off"
        autofocus
      />
    </label>
    <label class="campo">
      Confianza de la cámara: {{ confianza }} %
      <input v-model.number="confianza" type="range" min="0" max="100" step="5" />
      <span class="ayuda">Con menos de 80 % el sistema pide confirmar la placa a mano.</span>
    </label>
    <button type="submit" class="boton-primario" :disabled="enviando">{{ textoBoton }}</button>
  </form>
</template>

<style scoped>
form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.placa {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  text-align: center;
}
input[type='range'] {
  padding: 0;
  border: none;
  accent-color: var(--primario);
}
</style>
