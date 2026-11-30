import type { ResultadoSalida } from '../services/api'

const CLAVE = 'parqueadero-pago-salida'

export interface ContextoPagoSalida {
  transaccionId: string
  cobroId: string
  salida: ResultadoSalida
}

export function guardarContextoPagoSalida(
  contexto: ContextoPagoSalida,
): void {
  sessionStorage.setItem(CLAVE, JSON.stringify(contexto))
}

export function recuperarContextoPagoSalida(): ContextoPagoSalida | null {
  try {
    const contenido = sessionStorage.getItem(CLAVE)

    if (!contenido) return null

    const contexto = JSON.parse(contenido) as ContextoPagoSalida

    if (
      !contexto.transaccionId ||
      !contexto.cobroId ||
      !contexto.salida?.placa ||
      contexto.salida.autorizado ||
      !Array.isArray(contexto.salida.cobrosPendientes) ||
      !contexto.salida.cobrosPendientes.some(
        (cobro) => cobro.id === contexto.cobroId,
      )
    ) {
      eliminarContextoPagoSalida()
      return null
    }

    return contexto
  } catch {
    eliminarContextoPagoSalida()
    return null
  }
}

export function eliminarContextoPagoSalida(): void {
  sessionStorage.removeItem(CLAVE)
}