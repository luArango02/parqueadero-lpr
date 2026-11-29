import { Module } from '@nestjs/common';

import { RegistrarPagoEfectivoUseCase } from './application/pagos/registrar-pago-efectivo.use-case';
import { IniciarPagoDigitalUseCase } from './application/pagos/iniciar-pago-digital.use-case';

import { PAGO_REPOSITORY } from './application/pagos/pago.repository';
import { PASARELA_PAGO } from './application/pagos/pasarela-pago.port';
import { TRANSACCION_PAGO_REPOSITORY } from './application/pagos/transaccion-pago.repository';

import { PrismaPagoRepository } from './infrastructure/repositories/prisma-pago.repository';
import { PrismaTransaccionPagoRepository } from './infrastructure/repositories/prisma-transaccion-pago.repository';

import { WompiConfig } from './infrastructure/pagos/wompi.config';
import { WompiAdapter } from './infrastructure/pagos/wompi.adapter';

import { PagosController } from './presentation/http/controllers/pagos.controller';
import { PagosDigitalesController } from './presentation/http/controllers/pagos-digitales.controller';

import { ConsultarPagoDigitalUseCase } from './application/pagos/consultar-pago-digital.use-case';

import { ConfigService } from '@nestjs/config';

import { WompiMockAdapter } from './infrastructure/pagos/wompi-mock.adapter';

import { crearPasarelaPago } from './infrastructure/pagos/pasarela-pago.factory';

@Module({
  controllers: [PagosController, PagosDigitalesController],

  providers: [
    RegistrarPagoEfectivoUseCase,
    IniciarPagoDigitalUseCase,
    ConsultarPagoDigitalUseCase,
    WompiAdapter,
    WompiMockAdapter,

    WompiConfig,

    {
      provide: PAGO_REPOSITORY,
      useClass: PrismaPagoRepository,
    },

    {
      provide: TRANSACCION_PAGO_REPOSITORY,
      useClass: PrismaTransaccionPagoRepository,
    },

    {
      provide: PASARELA_PAGO,
      useFactory: crearPasarelaPago,
      inject: [ConfigService, WompiAdapter, WompiMockAdapter],
    },
  ],
})
export class PagosModule {}
