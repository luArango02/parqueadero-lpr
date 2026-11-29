import { ServiceUnavailableException } from '@nestjs/common';

import { ConfigService } from '@nestjs/config';

import type { PasarelaPagoPort } from '../../application/pagos/pasarela-pago.port';

import { WompiAdapter } from './wompi.adapter';

import { WompiMockAdapter } from './wompi-mock.adapter';

export function crearPasarelaPago(
  config: ConfigService,
  wompi: WompiAdapter,
  simulador: WompiMockAdapter,
): PasarelaPagoPort {
  const modo = config.get<string>('WOMPI_MODE', 'SANDBOX');

  switch (modo) {
    case 'SANDBOX':
      return wompi;

    case 'MOCK':
      return simulador;

    default:
      throw new ServiceUnavailableException(
        'El modo de la pasarela de pagos no es válido',
      );
  }
}
