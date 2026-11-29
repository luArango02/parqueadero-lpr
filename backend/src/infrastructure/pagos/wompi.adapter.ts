import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';

import {
  CheckoutGenerado,
  PasarelaPagoPort,
  SolicitudCheckout,
} from '../../application/pagos/pasarela-pago.port';

import { WompiConfig } from './wompi.config';

@Injectable()
export class WompiAdapter implements PasarelaPagoPort {
  readonly modo = 'SANDBOX' as const;
  private readonly checkoutUrl = 'https://checkout.wompi.co/p/';

  constructor(private readonly wompiConfig: WompiConfig) {}

  verificarDisponibilidad(): void {
    this.wompiConfig.obtenerConfiguracion();
  }

  generarCheckout(solicitud: SolicitudCheckout): CheckoutGenerado {
    const configuracion = this.wompiConfig.obtenerConfiguracion();

    this.validarSolicitud(solicitud);

    const expiraEn = solicitud.expiraEn.toISOString();

    const valorEnCentavos = solicitud.valorEnCentavos.toString();

    const cadenaIntegridad =
      solicitud.referencia +
      valorEnCentavos +
      solicitud.moneda +
      expiraEn +
      configuracion.integritySecret;

    const firmaIntegridad = createHash('sha256')
      .update(cadenaIntegridad, 'utf8')
      .digest('hex');

    const url = new URL(this.checkoutUrl);

    url.searchParams.set('public-key', configuracion.publicKey);

    url.searchParams.set('currency', solicitud.moneda);

    url.searchParams.set('amount-in-cents', valorEnCentavos);

    url.searchParams.set('reference', solicitud.referencia);

    url.searchParams.set('signature:integrity', firmaIntegridad);

    url.searchParams.set('expiration-time', expiraEn);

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

  private validarSolicitud(solicitud: SolicitudCheckout): void {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(solicitud.referencia)) {
      throw new BadRequestException('La referencia de pago no es válida');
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
