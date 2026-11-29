import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface ConfiguracionWompi {
  baseUrl: string;
  publicKey: string;
  integritySecret: string;
}

@Injectable()
export class WompiConfig {
  constructor(private readonly configService: ConfigService) {}

  obtenerConfiguracion(): ConfiguracionWompi {
    const habilitado =
      this.configService.get<string>('WOMPI_ENABLED') === 'true';

    if (!habilitado) {
      throw new ServiceUnavailableException(
        'La pasarela de pagos digitales no está habilitada',
      );
    }

    const baseUrl = this.configService
      .get<string>('WOMPI_BASE_URL', '')
      .trim()
      .replace(/\/+$/, '');

    const publicKey = this.configService
      .get<string>('WOMPI_PUBLIC_KEY', '')
      .trim();

    const integritySecret = this.configService
      .get<string>('WOMPI_INTEGRITY_SECRET', '')
      .trim();

    if (
      baseUrl !== 'https://sandbox.wompi.co/v1' ||
      !publicKey.startsWith('pub_test_') ||
      publicKey.length <= 'pub_test_'.length ||
      !integritySecret.startsWith('test_integrity_') ||
      integritySecret.length <= 'test_integrity_'.length
    ) {
      throw new ServiceUnavailableException(
        'La configuración de Wompi Sandbox no es válida',
      );
    }

    return {
      baseUrl,
      publicKey,
      integritySecret,
    };
  }
}
