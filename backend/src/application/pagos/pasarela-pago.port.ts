export const PASARELA_PAGO = Symbol('PASARELA_PAGO');

export type ModoPago = 'SANDBOX' | 'MOCK';

export interface SolicitudCheckout {
  referencia: string;
  valorEnCentavos: bigint;
  moneda: 'COP';
  expiraEn: Date;
}

export interface CheckoutGenerado {
  proveedor: 'WOMPI';
  modo: ModoPago;
  referencia: string;
  urlCheckout: string;
  valorEnCentavos: string;
  moneda: 'COP';
  expiraEn: string;
}

export interface PasarelaPagoPort {
  readonly modo: ModoPago;

  verificarDisponibilidad(): void;

  generarCheckout(solicitud: SolicitudCheckout): CheckoutGenerado;
}
