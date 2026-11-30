import type { EstadoConfirmacionPago } from './confirmacion-pago.repository';

export type EstadoTransaccionDigital = 'INICIADA' | EstadoConfirmacionPago;

export function esEstadoFinal(estado: EstadoTransaccionDigital): boolean {
  return estado !== 'INICIADA' && estado !== 'PENDIENTE';
}

export function permiteTransicion(
  actual: EstadoTransaccionDigital,
  siguiente: EstadoConfirmacionPago,
): boolean {
  if (actual === siguiente) {
    return true;
  }

  if (esEstadoFinal(actual)) {
    return false;
  }

  return true;
}

export function registraPago(estado: EstadoConfirmacionPago): boolean {
  return estado === 'APROBADA';
}
