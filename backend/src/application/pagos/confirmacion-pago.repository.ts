export type MedioPagoDigital = 'TARJETA' | 'PSE' | 'NEQUI';

export type EstadoConfirmacionPago =
  'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'ANULADA' | 'ERROR' | 'EXPIRADA';

export interface SolicitudConfirmacionPago {
  referencia: string;
  transaccionExternaId: string;
  modo: 'MOCK' | 'SANDBOX';
  estado: EstadoConfirmacionPago;
  medio: MedioPagoDigital;
  valorEnCentavos: bigint;
  moneda: string;
  procesadoPorId: string | null;
}

export interface ResultadoConfirmacionPago {
  transaccionId: string;
  cobroId: string;
  pagoId: string | null;
  referencia: string;
  modo: 'MOCK' | 'SANDBOX';
  estado: EstadoConfirmacionPago;
  estadoCobro: 'PENDIENTE' | 'PAGADO' | 'ANULADO' | 'VENCIDO';
  medio: MedioPagoDigital;
  duplicado: boolean;
}

export interface ConfirmacionPagoRepository {
  confirmar(
    solicitud: SolicitudConfirmacionPago,
  ): Promise<ResultadoConfirmacionPago>;
}

export const CONFIRMACION_PAGO_REPOSITORY = Symbol(
  'CONFIRMACION_PAGO_REPOSITORY',
);
