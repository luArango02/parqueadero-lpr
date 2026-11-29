import {
  Injectable,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';

import type {
  CheckoutGenerado,
  PasarelaPagoPort,
  SolicitudCheckout,
} from '../../application/pagos/pasarela-pago.port';

@Injectable()
export class WompiMockAdapter implements PasarelaPagoPort {
  readonly modo = 'MOCK' as const;
  constructor(private readonly config: ConfigService) {}

  verificarDisponibilidad(): void {
    this.obtenerConfiguracion();
  }

  generarCheckout(solicitud: SolicitudCheckout): CheckoutGenerado {
    const configuracion = this.obtenerConfiguracion();

    this.validarSolicitud(solicitud);

    const valorEnCentavos = solicitud.valorEnCentavos.toString();

    const expiraEn = solicitud.expiraEn.toISOString();

    const contenido = JSON.stringify([
      solicitud.referencia,
      valorEnCentavos,
      solicitud.moneda,
      expiraEn,
    ]);

    const firma = createHmac('sha256', configuracion.secreto)
      .update(contenido)
      .digest('hex');

    const url = new URL(configuracion.urlCheckout);

    url.searchParams.set('referencia', solicitud.referencia);

    url.searchParams.set('valorEnCentavos', valorEnCentavos);

    url.searchParams.set('moneda', solicitud.moneda);

    url.searchParams.set('expiraEn', expiraEn);

    url.searchParams.set('firma', firma);

    url.searchParams.set('modo', 'MOCK');

    return {
      proveedor: 'WOMPI',
      modo: this.modo,
      referencia: solicitud.referencia,
      urlCheckout: url.toString(),
      valorEnCentavos,
      moneda: solicitud.moneda,
      expiraEn,
    };
  }

  private obtenerConfiguracion() {
    const habilitado = this.config.get<string>('WOMPI_ENABLED') === 'true';

    const modo = this.config.get<string>('WOMPI_MODE');

    if (!habilitado || modo !== 'MOCK') {
      throw new ServiceUnavailableException(
        'El simulador de pagos no está habilitado',
      );
    }

    if (this.config.get<string>('NODE_ENV') === 'production') {
      throw new ServiceUnavailableException(
        'El simulador no está permitido en producción',
      );
    }

    const secreto = this.config.get<string>('WOMPI_MOCK_SECRET', '').trim();

    const urlCheckout = this.config
      .get<string>('WOMPI_MOCK_CHECKOUT_URL', '')
      .trim();

    if (!secreto || !urlCheckout) {
      throw new ServiceUnavailableException(
        'La configuración del simulador no es válida',
      );
    }

    let url: URL;

    try {
      url = new URL(urlCheckout);
    } catch {
      throw new ServiceUnavailableException(
        'La URL del simulador no es válida',
      );
    }

    if (
      url.protocol !== 'http:' ||
      !['localhost', '127.0.0.1'].includes(url.hostname) ||
      url.pathname !== '/checkout-simulado' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new ServiceUnavailableException(
        'El checkout simulado debe utilizar una URL local válida',
      );
    }

    return {
      secreto,
      urlCheckout: url.toString(),
    };
  }

  private validarSolicitud(solicitud: SolicitudCheckout): void {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(solicitud.referencia)) {
      throw new BadRequestException('La referencia del pago no es válida');
    }

    if (
      solicitud.valorEnCentavos <= 0n ||
      solicitud.valorEnCentavos > BigInt(Number.MAX_SAFE_INTEGER)
    ) {
      throw new BadRequestException('El valor del pago no es válido');
    }

    if (solicitud.moneda !== 'COP') {
      throw new BadRequestException('La moneda del pago no es válida');
    }

    if (
      !Number.isFinite(solicitud.expiraEn.getTime()) ||
      solicitud.expiraEn.getTime() <= Date.now()
    ) {
      throw new BadRequestException('La fecha de expiración no es válida');
    }
  }
}
