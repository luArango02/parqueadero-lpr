import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CONFIRMACION_PAGO_REPOSITORY,
  type ConfirmacionPagoRepository,
  type MedioPagoDigital,
  type ResultadoConfirmacionPago,
} from './confirmacion-pago.repository';
import {
  TRANSACCION_PAGO_REPOSITORY,
  type TransaccionPagoRepository,
} from './transaccion-pago.repository';
import {
  FIRMA_CHECKOUT_MOCK,
  type FirmaCheckoutMockPort,
} from './firma-checkout-mock.port';

export type ResultadoSimulado =
  'APROBADA' | 'RECHAZADA' | 'ANULADA' | 'PENDIENTE' | 'ERROR';

export interface SolicitudConfirmacionMock {
  transaccionId: string;
  firma: string;
  medio: MedioPagoDigital;
  estado: ResultadoSimulado;
  procesadoPorId: string;
}

@Injectable()
export class ConfirmarPagoMockUseCase {
  constructor(
    @Inject(TRANSACCION_PAGO_REPOSITORY)
    private readonly transacciones: TransaccionPagoRepository,

    @Inject(CONFIRMACION_PAGO_REPOSITORY)
    private readonly confirmaciones: ConfirmacionPagoRepository,

    @Inject(FIRMA_CHECKOUT_MOCK)
    private readonly firmas: FirmaCheckoutMockPort,
  ) {}

  async ejecutar(
    solicitud: SolicitudConfirmacionMock,
  ): Promise<ResultadoConfirmacionPago> {
    this.firmas.verificarDisponibilidad();

    if (
      !['TARJETA', 'PSE', 'NEQUI'].includes(solicitud.medio) ||
      !['APROBADA', 'RECHAZADA', 'ANULADA', 'PENDIENTE', 'ERROR'].includes(
        solicitud.estado,
      ) ||
      !solicitud.procesadoPorId
    ) {
      throw new BadRequestException(
        'La solicitud de confirmacion no es valida.',
      );
    }

    const transaccion = await this.transacciones.consultarPorId(
      solicitud.transaccionId,
    );

    if (!transaccion) {
      throw new NotFoundException('La transaccion de pago no existe.');
    }

    if (transaccion.modo !== 'MOCK') {
      throw new ConflictException(
        'No se puede simular una transaccion SANDBOX.',
      );
    }

    this.firmas.verificarFirma(
      {
        referencia: transaccion.referencia,
        valorEnCentavos: transaccion.valorEnCentavos,
        moneda: transaccion.moneda,
        expiraEn: transaccion.expiraEn,
      },
      solicitud.firma,
    );

    return this.confirmaciones.confirmar({
      referencia: transaccion.referencia,
      transaccionExternaId: `MOCK-${transaccion.id}`,
      modo: 'MOCK',
      estado: solicitud.estado,
      medio: solicitud.medio,
      valorEnCentavos: transaccion.valorEnCentavos,
      moneda: transaccion.moneda,
      procesadoPorId: solicitud.procesadoPorId,
    });
  }
}
