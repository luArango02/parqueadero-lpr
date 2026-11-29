<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import {
  consultarPagoDigital,
  type PagoDigitalConsultado,
} from '../services/api'

const route = useRoute()

const transaccion = ref<PagoDigitalConsultado | null>(null)
const cargando = ref(false)
const error = ref('')

const moneda = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
})

async function consultar() {
  cargando.value = true
  error.value = ''
  transaccion.value = null

  try {
    const id = route.query.transaccionId

    if (typeof id !== 'string' || !id) {
      throw new Error('Identificador de transacción inválido')
    }

    const datos = await consultarPagoDigital(id)

    if (datos.modo !== 'MOCK') {
      throw new Error(
        'La transacción no pertenece al simulador',
      )
    }

    if (
      datos.referencia !== route.query.referencia ||
      datos.valorEnCentavos !== route.query.valorEnCentavos ||
      datos.moneda !== route.query.moneda ||
      datos.expiraEn !== route.query.expiraEn
    ) {
      throw new Error(
        'Los datos del checkout no coinciden con la transacción',
      )
    }

    transaccion.value = datos
  } catch (e) {
    error.value =
      e instanceof Error
        ? e.message
        : 'No se pudo consultar la transacción'
  } finally {
    cargando.value = false
  }
}

onMounted(consultar)
</script>

<template>
  <div class="checkout">
    <section class="tarjeta">
      <div class="encabezado">
        <span class="etiqueta">AMBIENTE DE PRUEBAS</span>
        <h1>Checkout simulado</h1>
        <p class="ayuda">Parqueadero LPR</p>
      </div>

      <p class="aviso">
        Esta es una simulación local de pagos.
        No se realizan transacciones con dinero real.
      </p>

      <p v-if="cargando">Consultando transacción...</p>

      <p v-if="error" class="error">
        {{ error }}
      </p>

      <template v-if="transaccion">
        <div class="importe">
          <span>Total del pago</span>

          <strong>
            {{
              moneda.format(
                Number(transaccion.valorEnCentavos) / 100
              )
            }}
          </strong>
        </div>

        <dl>
          <dt>Referencia</dt>
          <dd>{{ transaccion.referencia }}</dd>

          <dt>Proveedor</dt>
          <dd>WOMPI — Simulado</dd>

          <dt>Estado</dt>
          <dd>{{ transaccion.estado }}</dd>

          <dt>Estado del cobro</dt>
          <dd>{{ transaccion.estadoCobro }}</dd>

          <dt>Expiración</dt>
          <dd>
            {{
              new Date(
                transaccion.expiraEn
              ).toLocaleString('es-CO')
            }}
          </dd>
        </dl>

        <h2>Confirmación del pago</h2>

        <p class="ayuda">
          La transacción ha sido consultada.
          La confirmación del resultado será habilitada
          mediante el procesamiento de eventos del backend.
        </p>

        <button
          class="boton-primario"
          :disabled="cargando"
          @click="consultar"
        >
          Actualizar estado
        </button>
      </template>

      <RouterLink
        class="volver"
        to="/carril/salida"
      >
        Volver al carril de salida
      </RouterLink>
    </section>
  </div>
</template>

<style scoped>
.checkout {
  max-width: 540px;
  margin: 24px auto;
}

.encabezado {
  text-align: center;
}

.etiqueta {
  display: inline-block;
  padding: 6px 12px;
  border-radius: 6px;
  background: var(--aviso-fondo);
  color: var(--aviso);
  font-size: 12px;
  font-weight: 700;
}

.aviso {
  padding: 12px;
  background: var(--aviso-fondo);
  border-radius: 8px;
  font-size: 14px;
}

.importe {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 20px;
  margin: 16px 0;
  background: var(--fondo);
  border-radius: 8px;
}

.importe strong {
  font-size: 32px;
}

dl {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 12px;
  font-size: 14px;
}

dt {
  color: var(--texto-suave);
}

dd {
  margin: 0;
  overflow-wrap: anywhere;
  font-weight: 600;
}

button {
  width: 100%;
  margin-top: 16px;
}

.volver {
  display: block;
  text-align: center;
  margin-top: 20px;
}
</style>