import { Inject, Injectable, ConflictException } from '@nestjs/common';

import { randomUUID } from 'node:crypto';

import { PASARELA_PAGO } from './pasarela-pago.port';

import type { CheckoutGenerado, PasarelaPagoPort } from './pasarela-pago.port';

import { TRANSACCION_PAGO_REPOSITORY } from './transaccion-pago.repository';

import type { TransaccionPagoRepository } from './transaccion-pago.repository';

export interface SolicitudPagoDigital {
  cobroId: string;
  iniciadoPorId: string;
}

export interface PagoDigitalIniciado extends CheckoutGenerado {
  transaccionId: string;
  cobroId: string;
  estado: 'INICIADA';
}

@Injectable()
export class IniciarPagoDigitalUseCase {
  private readonly vigenciaMinutos = 15;

  constructor(
    @Inject(TRANSACCION_PAGO_REPOSITORY)
    private readonly repositorio: TransaccionPagoRepository,

    @Inject(PASARELA_PAGO)
    private readonly pasarela: PasarelaPagoPort,
  ) {}

  async ejecutar(
    solicitud: SolicitudPagoDigital,
  ): Promise<PagoDigitalIniciado> {
    this.pasarela.verificarDisponibilidad();

    const referencia = `PARQ-${randomUUID()}`;

    const expiraEn = new Date(Date.now() + this.vigenciaMinutos * 60 * 1000);

    const transaccion = await this.repositorio.iniciar({
      cobroId: solicitud.cobroId,
      iniciadoPorId: solicitud.iniciadoPorId,
      referencia,
      expiraEn,
      modo: this.pasarela.modo,
    });

    if (transaccion.modo !== this.pasarela.modo) {
      throw new ConflictException(
        'El modo de la transacción no coincide con la pasarela',
      );
    }

    const checkout = this.pasarela.generarCheckout({
      referencia: transaccion.referencia,
      valorEnCentavos: transaccion.valorEnCentavos,
      moneda: transaccion.moneda,
      expiraEn: transaccion.expiraEn,
    });

    if (checkout.modo !== transaccion.modo) {
      throw new ConflictException(
        'El modo del checkout no coincide con la transacción',
      );
    }

    const urlCheckout = new URL(checkout.urlCheckout);

    if (transaccion.modo === 'MOCK') {
      urlCheckout.searchParams.set('transaccionId', transaccion.id);
    }

    return {
      ...checkout,
      urlCheckout: urlCheckout.toString(),
      transaccionId: transaccion.id,
      cobroId: transaccion.cobroId,
      estado: transaccion.estado,
    };
  }
}
