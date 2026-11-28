import { computed, ref } from 'vue'
import { CARRIL_SIN_LECTURAS, aplicarBarrera, type EstadoCarril } from '../tiempoReal/barrera'
import { useTiempoReal } from '../tiempoReal/useTiempoReal'

interface DecisionCarril {
  barrera: 'ABIERTA' | 'CERRADA'
  placa: string
  motivo: string
}

/**
 * Estado compartido de los carriles de entrada y salida: la última decisión, el indicador de
 * barrera (que también se actualiza con los eventos en vivo) y el envío de peticiones.
 * Antes cada pantalla repetía esta lógica; ahora solo cambia qué endpoint llama cada una.
 */
export function useCarril<T extends DecisionCarril>(sentido: 'ENTRADA' | 'SALIDA') {
  const enviando = ref(false)
  const error = ref('')
  const resultado = ref<T | null>(null)
  // Cambia con cada lectura para reiniciar componentes que dependen de ella (corrección manual).
  const lecturas = ref(0)
  const barrera = ref<EstadoCarril>(CARRIL_SIN_LECTURAS)
  const detalleBarrera = computed(() =>
    barrera.value.placa ? `${barrera.value.placa} · ${barrera.value.motivo}` : '',
  )

  const { alEvento } = useTiempoReal()
  alEvento('barrera:actualizada', (evento) => {
    barrera.value = aplicarBarrera(barrera.value, evento, sentido)
  })

  async function enviar(peticion: () => Promise<T>, mensajeError: string) {
    enviando.value = true
    error.value = ''
    try {
      const respuesta = await peticion()
      resultado.value = respuesta
      lecturas.value += 1
      barrera.value = {
        estado: respuesta.barrera,
        placa: respuesta.placa,
        motivo: respuesta.motivo,
        ocurridoEn: new Date().toISOString(),
      }
    } catch (e) {
      error.value = e instanceof Error ? e.message : mensajeError
    } finally {
      enviando.value = false
    }
  }

  return { enviando, error, resultado, lecturas, barrera, detalleBarrera, enviar }
}
