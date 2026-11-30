export interface DatosFirmaCheckoutMock {
  referencia: string;
  valorEnCentavos: bigint;
  moneda: string;
  expiraEn: Date;
}

export interface FirmaCheckoutMockPort {
  verificarDisponibilidad(): void;

  verificarFirma(datos: DatosFirmaCheckoutMock, firma: string): void;
}

export const FIRMA_CHECKOUT_MOCK = Symbol('FIRMA_CHECKOUT_MOCK');
