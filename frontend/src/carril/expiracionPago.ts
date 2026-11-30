import type { PagoDigitalConsultado } from '../services/api'

export function intentoMockVencido(pago: PagoDigitalConsultado | null, ahora = Date.now()): boolean {
  if (!pago || pago.modo !== 'MOCK') return false
  if (pago.estado === 'EXPIRADA') return true
  if (!['INICIADA', 'PENDIENTE'].includes(pago.estado)) return false
  const expiracion = Date.parse(pago.expiraEn)
  return Number.isFinite(expiracion) && expiracion <= ahora
}