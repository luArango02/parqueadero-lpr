import {
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';

import type {
  DatosFirmaCheckoutMock,
  FirmaCheckoutMockPort,
} from '../../application/pagos/firma-checkout-mock.port';

@Injectable()
export class FirmaCheckoutMockService implements FirmaCheckoutMockPort {
  constructor(private readonly config: ConfigService) {}

  verificarDisponibilidad(): void {
    if (this.config.get<string>('NODE_ENV') === 'production') {
      throw new ForbiddenException(
        'Los pagos simulados no estan permitidos en produccion.',
      );
    }

    if (
      String(this.config.get('WOMPI_ENABLED', false)) !== 'true' ||
      this.config.get<string>('WOMPI_MODE') !== 'MOCK'
    ) {
      throw new ServiceUnavailableException(
        'La confirmacion simulada no esta habilitada.',
      );
    }

    this.obtenerSecreto();
  }

  private obtenerSecreto(): string {
    const secreto = this.config.get<string>('WOMPI_MOCK_SECRET', '').trim();

    if (!secreto) {
      throw new ServiceUnavailableException(
        'No se ha configurado el secreto de pagos simulados.',
      );
    }

    return secreto;
  }

  generarFirma(datos: DatosFirmaCheckoutMock): string {
    this.verificarDisponibilidad();

    const mensaje = JSON.stringify([
      datos.referencia,
      datos.valorEnCentavos.toString(),
      datos.moneda,
      datos.expiraEn.toISOString(),
    ]);

    return createHmac('sha256', this.obtenerSecreto())
      .update(mensaje)
      .digest('hex');
  }

  verificarFirma(datos: DatosFirmaCheckoutMock, firma: string): void {
    const esperada = this.generarFirma(datos);

    if (typeof firma !== 'string' || !/^[a-fA-F0-9]{64}$/.test(firma)) {
      throw new UnauthorizedException('La firma del checkout no es valida.');
    }

    const recibida = Buffer.from(firma, 'hex');
    const calculada = Buffer.from(esperada, 'hex');

    if (!timingSafeEqual(recibida, calculada)) {
      throw new UnauthorizedException('La firma del checkout no es valida.');
    }
  }
}
