import type { ModoPago } from './pasarela-pago.port';

export const TRANSACCION_PAGO_REPOSITORY = Symbol(
  'TRANSACCION_PAGO_REPOSITORY',
);

export interface SolicitudInicioTransaccion {
  cobroId: string;
  iniciadoPorId: string;
  referencia: string;
  expiraEn: Date;
  modo: ModoPago;
}

export interface TransaccionIniciada {
  id: string;
  cobroId: string;
  referencia: string;
  valorEnCentavos: bigint;
  moneda: 'COP';
  modo: ModoPago;
  estado: 'INICIADA';
  expiraEn: Date;
}

export type EstadoPagoDigital =
  | 'INICIADA'
  | 'PENDIENTE'
  | 'APROBADA'
  | 'RECHAZADA'
  | 'ANULADA'
  | 'ERROR'
  | 'EXPIRADA';

export type MedioPagoDigital = 'EFECTIVO' | 'TARJETA' | 'PSE' | 'NEQUI';

export interface TransaccionPagoConsultada {
  id: string;
  cobroId: string;
  proveedor: 'WOMPI';
  modo: ModoPago;
  referencia: string;
  transaccionExternaId: string | null;
  estado: EstadoPagoDigital;
  medio: MedioPagoDigital | null;
  valorEnCentavos: bigint;
  moneda: string;
  creadoEn: Date;
  actualizadoEn: Date;
  expiraEn: Date;
  finalizadoEn: Date | null;
  estadoCobro: 'PENDIENTE' | 'PAGADO' | 'ANULADO' | 'VENCIDO';
}

export interface TransaccionPagoRepository {
  iniciar(solicitud: SolicitudInicioTransaccion): Promise<TransaccionIniciada>;

  consultarPorId(
    transaccionId: string,
  ): Promise<TransaccionPagoConsultada | null>;
}
