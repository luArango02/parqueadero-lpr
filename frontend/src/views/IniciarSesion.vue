<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { guardarSesion } from '../admin/sesion'
import { iniciarSesion } from '../services/api'

const route = useRoute()
const router = useRouter()

const email = ref('')
const password = ref('')
const enviando = ref(false)
const error = ref('')

async function entrar() {
  enviando.value = true
  error.value = ''
  try {
    const { accessToken, usuario } = await iniciarSesion(email.value, password.value)
    guardarSesion(accessToken, usuario)
    // Sin destino pedido: el administrador va a Administración y el operador a su carril.
    const destino =
      typeof route.query.volver === 'string' &&
      !(route.query.motivo && usuario.rol !== 'ADMINISTRADOR')
        ? route.query.volver
        : usuario.rol === 'ADMINISTRADOR'
          ? '/admin'
          : '/carril/salida'
    await router.push(destino)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'No se pudo iniciar sesión'
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="contenedor">
    <form class="tarjeta" @submit.prevent="entrar">
      <h1>Iniciar sesión</h1>
      <p v-if="route.query.motivo === 'rol'" class="error">
        Esa pantalla es solo para administradores. Inicie sesión con una cuenta de administrador.
      </p>
      <label class="campo">
        Correo
        <input v-model="email" type="email" autocomplete="username" required />
      </label>
      <label class="campo">
        Contraseña
        <input v-model="password" type="password" autocomplete="current-password" required />
      </label>
      <button type="submit" class="boton-primario" :disabled="enviando">Entrar</button>
      <p v-if="error" class="error">{{ error }}</p>
      <p class="ayuda">
        El operador registra pagos y corrige lecturas; el administrador además configura tarifas y
        cupos.
      </p>
    </form>
  </div>
</template>

<style scoped>
.contenedor {
  display: flex;
  justify-content: center;
  padding-top: 24px;
}
form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  max-width: 380px;
}
h1 {
  margin: 0;
}
</style>
