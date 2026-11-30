import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import { TRANSACCION_PAGO_REPOSITORY } from './transaccion-pago.repository';

import type {
  TransaccionPagoRepository,
  TransaccionPagoConsultada,
} from './transaccion-pago.repository';

export type PagoDigitalConsultado = Omit<
  TransaccionPagoConsultada,
  'valorEnCentavos' | 'creadoEn' | 'actualizadoEn' | 'expiraEn' | 'finalizadoEn'
> & {
  valorEnCentavos: string;
  creadoEn: string;
  actualizadoEn: string;
  expiraEn: string;
  finalizadoEn: string | null;
};

@Injectable()
export class ConsultarPagoDigitalUseCase {
  constructor(
    @Inject(TRANSACCION_PAGO_REPOSITORY)
    private readonly repositorio: TransaccionPagoRepository,
  ) {}

  async ejecutar(transaccionId: string): Promise<PagoDigitalConsultado> {
    const transaccion = await this.repositorio.consultarPorId(transaccionId);

    if (!transaccion) {
      throw new NotFoundException('La transacción de pago no existe');
    }

    return {
      ...transaccion,

      valorEnCentavos: transaccion.valorEnCentavos.toString(),

      creadoEn: transaccion.creadoEn.toISOString(),

      actualizadoEn: transaccion.actualizadoEn.toISOString(),

      expiraEn: transaccion.expiraEn.toISOString(),

      finalizadoEn: transaccion.finalizadoEn?.toISOString() ?? null,
    };
  }
}
