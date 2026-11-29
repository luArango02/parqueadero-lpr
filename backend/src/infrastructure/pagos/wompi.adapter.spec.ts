import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';

import { WompiConfig } from './wompi.config';
import { WompiAdapter } from './wompi.adapter';

describe('WompiAdapter', () => {
  let adapter: WompiAdapter;
  let variables: Record<string, string>;

  const crearSolicitud = () => ({
    referencia: 'PARQ-PRUEBA-001',
    valorEnCentavos: 800000n,
    moneda: 'COP' as const,
    expiraEn: new Date(Date.now() + 15 * 60 * 1000),
  });

  beforeEach(() => {
    variables = {
      WOMPI_ENABLED: 'true',
      WOMPI_BASE_URL: 'https://sandbox.wompi.co/v1',
      WOMPI_PUBLIC_KEY: 'pub_test_prueba',
      WOMPI_INTEGRITY_SECRET: 'test_integrity_prueba',
    };

    const configService = {
      get: jest.fn(
        (clave: string, defecto?: string) => variables[clave] ?? defecto,
      ),
    } as unknown as ConfigService;

    adapter = new WompiAdapter(new WompiConfig(configService));
  });

  it('debe generar un checkout válido', () => {
    const solicitud = crearSolicitud();
    const resultado = adapter.generarCheckout(solicitud);
    const url = new URL(resultado.urlCheckout);

    expect(resultado.proveedor).toBe('WOMPI');

    expect(adapter.modo).toBe('SANDBOX');
    expect(resultado.modo).toBe('SANDBOX');

    expect(url.origin).toBe('https://checkout.wompi.co');

    expect(url.pathname).toBe('/p/');

    expect(url.searchParams.get('public-key')).toBe('pub_test_prueba');

    expect(url.searchParams.get('currency')).toBe('COP');

    expect(url.searchParams.get('amount-in-cents')).toBe('800000');

    expect(url.searchParams.get('reference')).toBe(solicitud.referencia);
  });

  it('debe generar correctamente la firma SHA-256', () => {
    const solicitud = crearSolicitud();

    const resultado = adapter.generarCheckout(solicitud);

    const firmaEsperada = createHash('sha256')
      .update(
        `PARQ-PRUEBA-001800000COP${solicitud.expiraEn.toISOString()}test_integrity_prueba`,
        'utf8',
      )
      .digest('hex');

    const url = new URL(resultado.urlCheckout);

    expect(url.searchParams.get('signature:integrity')).toBe(firmaEsperada);
  });

  it('debe incluir la fecha de expiración', () => {
    const solicitud = crearSolicitud();
    const resultado = adapter.generarCheckout(solicitud);
    const url = new URL(resultado.urlCheckout);

    expect(url.searchParams.get('expiration-time')).toBe(
      solicitud.expiraEn.toISOString(),
    );
  });

  it('no debe exponer el secreto de integridad', () => {
    const resultado = adapter.generarCheckout(crearSolicitud());

    expect(JSON.stringify(resultado)).not.toContain('test_integrity_prueba');
  });

  it('debe permitir serializar la respuesta a JSON', () => {
    const resultado = adapter.generarCheckout(crearSolicitud());

    expect(() => JSON.stringify(resultado)).not.toThrow();

    expect(resultado.valorEnCentavos).toBe('800000');
  });

  it('debe rechazar pagos de valor cero', () => {
    expect(() =>
      adapter.generarCheckout({
        ...crearSolicitud(),
        valorEnCentavos: 0n,
      }),
    ).toThrow(BadRequestException);
  });

  it('debe rechazar valores negativos', () => {
    expect(() =>
      adapter.generarCheckout({
        ...crearSolicitud(),
        valorEnCentavos: -100n,
      }),
    ).toThrow(BadRequestException);
  });

  it('debe rechazar valores superiores al límite seguro', () => {
    expect(() =>
      adapter.generarCheckout({
        ...crearSolicitud(),
        valorEnCentavos: BigInt(Number.MAX_SAFE_INTEGER) + 1n,
      }),
    ).toThrow(BadRequestException);
  });

  it('debe rechazar referencias inválidas', () => {
    expect(() =>
      adapter.generarCheckout({
        ...crearSolicitud(),
        referencia: 'referencia inválida!',
      }),
    ).toThrow(BadRequestException);
  });

  it('debe rechazar fechas expiradas', () => {
    expect(() =>
      adapter.generarCheckout({
        ...crearSolicitud(),
        expiraEn: new Date(Date.now() - 1000),
      }),
    ).toThrow(BadRequestException);
  });

  it('debe rechazar fechas inválidas', () => {
    expect(() =>
      adapter.generarCheckout({
        ...crearSolicitud(),
        expiraEn: new Date('fecha-invalida'),
      }),
    ).toThrow(BadRequestException);
  });

  it('debe rechazar monedas diferentes a COP', () => {
    expect(() =>
      adapter.generarCheckout({
        ...crearSolicitud(),
        moneda: 'USD' as 'COP',
      }),
    ).toThrow(BadRequestException);
  });

  it('debe rechazar solicitudes si Wompi está deshabilitado', () => {
    variables.WOMPI_ENABLED = 'false';

    expect(() => adapter.generarCheckout(crearSolicitud())).toThrow(
      ServiceUnavailableException,
    );
  });

  it('debe rechazar llaves públicas de producción', () => {
    variables.WOMPI_PUBLIC_KEY = 'pub_prod_prueba';

    expect(() => adapter.generarCheckout(crearSolicitud())).toThrow(
      ServiceUnavailableException,
    );
  });

  it('debe rechazar una URL de producción', () => {
    variables.WOMPI_BASE_URL = 'https://production.wompi.co/v1';

    expect(() => adapter.generarCheckout(crearSolicitud())).toThrow(
      ServiceUnavailableException,
    );
  });

  it('debe rechazar secretos de integridad vacíos', () => {
    variables.WOMPI_INTEGRITY_SECRET = '';

    expect(() => adapter.generarCheckout(crearSolicitud())).toThrow(
      ServiceUnavailableException,
    );
  });

  it('debe rechazar secretos de integridad de producción', () => {
    variables.WOMPI_INTEGRITY_SECRET = 'prod_integrity_prueba';

    expect(() => adapter.generarCheckout(crearSolicitud())).toThrow(
      ServiceUnavailableException,
    );
  });

  it('debe verificar la disponibilidad de la pasarela', () => {
    expect(() => adapter.verificarDisponibilidad()).not.toThrow();
  });
});
