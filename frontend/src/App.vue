<script setup lang="ts">
import { RouterLink, RouterView, useRouter } from 'vue-router'
import { cerrarSesion, esAdministrador, usuarioActual } from './admin/sesion'
import IndicadorConexion from './components/IndicadorConexion.vue'

const router = useRouter()

function salir() {
  cerrarSesion()
  router.push('/carril/entrada')
}
</script>

<template>
  <header>
    <RouterLink to="/" class="marca">Parqueadero LPR</RouterLink>
    <nav>
      <RouterLink to="/carril/entrada">Entrada</RouterLink>
      <RouterLink to="/carril/salida">Salida</RouterLink>
      <RouterLink to="/mapa">Mapa</RouterLink>
      <RouterLink to="/panel">Panel</RouterLink>
      <!-- El operador no ve Admin: no tiene permiso y el enlace solo lo confundiría. -->
      <RouterLink v-if="esAdministrador" to="/admin">Administración</RouterLink>
    </nav>
    <div class="sesion">
      <IndicadorConexion />
      <template v-if="usuarioActual">
        <span class="usuario">
          {{ usuarioActual.nombre }}
          <small>{{ usuarioActual.rol === 'ADMINISTRADOR' ? 'Administrador' : 'Operador' }}</small>
        </span>
        <button class="salir" @click="salir">Salir</button>
      </template>
      <RouterLink v-else to="/login" class="entrar">Iniciar sesión</RouterLink>
    </div>
  </header>
  <main>
    <RouterView />
  </main>
</template>

<style scoped>
header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 24px;
  padding: 10px 24px;
  background: #1f2933;
  color: #fff;
}
.marca {
  color: #fff;
  font-weight: 700;
  font-size: 18px;
  text-decoration: none;
}
nav {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  flex: 1;
}
nav a {
  color: #cfd8dc;
  text-decoration: none;
  padding: 8px 12px;
  border-radius: 8px;
}
nav a:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
}
nav a.router-link-active {
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
  font-weight: 600;
}
.sesion {
  display: flex;
  align-items: center;
  gap: 14px;
}
.usuario {
  display: flex;
  flex-direction: column;
  font-size: 14px;
  line-height: 1.2;
}
.usuario small {
  color: #b0bec5;
}
.salir {
  padding: 6px 12px;
  font-size: 14px;
  background: transparent;
  color: #fff;
  border-color: #52606d;
}
.salir:hover {
  background: rgba(255, 255, 255, 0.1) !important;
}
.entrar {
  color: #fff;
  font-size: 14px;
}
main {
  max-width: 1100px;
  margin: 0 auto;
  padding: 20px 16px 40px;
}
@media (max-width: 700px) {
  header {
    padding: 10px 12px;
  }
  nav {
    order: 3;
    flex-basis: 100%;
  }
}
</style>
