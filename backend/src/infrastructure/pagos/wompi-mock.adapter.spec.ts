import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';

import { WompiMockAdapter } from './wompi-mock.adapter';

describe('WompiMockAdapter', () => {
  let adapter: WompiMockAdapter;

  let variables: Record<string, string>;

  const solicitud = () => ({
    referencia: 'PARQ-MOCK-001',
    valorEnCentavos: 800000n,
    moneda: 'COP' as const,
    expiraEn: new Date(Date.now() + 15 * 60 * 1000),
  });

  beforeEach(() => {
    variables = {
      WOMPI_ENABLED: 'true',
      WOMPI_MODE: 'MOCK',
      WOMPI_MOCK_CHECKOUT_URL: 'http://localhost:5174/checkout-simulado',
      WOMPI_MOCK_SECRET: 'secreto-unitario',
      NODE_ENV: 'test',
    };

    const config = {
      get: jest.fn(
        (nombre: string, defecto?: string) => variables[nombre] ?? defecto,
      ),
    } as unknown as ConfigService;

    adapter = new WompiMockAdapter(config);
  });

  it('MOCK-01: verifica disponibilidad', () => {
    expect(() => adapter.verificarDisponibilidad()).not.toThrow();
  });

  it('MOCK-02: genera checkout local', () => {
    const resultado = adapter.generarCheckout(solicitud());

    const url = new URL(resultado.urlCheckout);

    expect(url.origin).toBe('http://localhost:5174');

    expect(url.pathname).toBe('/checkout-simulado');

    expect(url.searchParams.get('modo')).toBe('MOCK');

    expect(resultado.proveedor).toBe('WOMPI');
    expect(adapter.modo).toBe('MOCK');
    expect(resultado.modo).toBe('MOCK');
  });

  it('MOCK-03: conserva los datos del pago', () => {
    const datos = solicitud();

    const resultado = adapter.generarCheckout(datos);

    const url = new URL(resultado.urlCheckout);

    expect(url.searchParams.get('referencia')).toBe(datos.referencia);

    expect(url.searchParams.get('valorEnCentavos')).toBe('800000');

    expect(url.searchParams.get('moneda')).toBe('COP');

    expect(url.searchParams.get('expiraEn')).toBe(datos.expiraEn.toISOString());
  });

  it('MOCK-04: genera la firma HMAC correcta', () => {
    const datos = solicitud();

    const resultado = adapter.generarCheckout(datos);

    const contenido = JSON.stringify([
      datos.referencia,
      '800000',
      'COP',
      datos.expiraEn.toISOString(),
    ]);

    const esperada = createHmac('sha256', 'secreto-unitario')
      .update(contenido)
      .digest('hex');

    const url = new URL(resultado.urlCheckout);

    expect(url.searchParams.get('firma')).toBe(esperada);
  });

  it('MOCK-05: no expone el secreto', () => {
    const resultado = adapter.generarCheckout(solicitud());

    expect(JSON.stringify(resultado)).not.toContain('secreto-unitario');
  });

  it('MOCK-06: permite serialización JSON', () => {
    const resultado = adapter.generarCheckout(solicitud());

    expect(() => JSON.stringify(resultado)).not.toThrow();
  });

  it('MOCK-07: rechaza pasarela deshabilitada', () => {
    variables.WOMPI_ENABLED = 'false';

    expect(() => adapter.generarCheckout(solicitud())).toThrow(
      ServiceUnavailableException,
    );
  });

  it('MOCK-08: rechaza modo diferente de MOCK', () => {
    variables.WOMPI_MODE = 'SANDBOX';

    expect(() => adapter.verificarDisponibilidad()).toThrow(
      ServiceUnavailableException,
    );
  });

  it('MOCK-09: rechaza ejecución en producción', () => {
    variables.NODE_ENV = 'production';

    expect(() => adapter.verificarDisponibilidad()).toThrow(
      ServiceUnavailableException,
    );
  });

  it('MOCK-10: rechaza secreto vacío', () => {
    variables.WOMPI_MOCK_SECRET = '';

    expect(() => adapter.verificarDisponibilidad()).toThrow(
      ServiceUnavailableException,
    );
  });

  it.each([
    'url-invalida',
    'https://checkout.wompi.co/p/',
    'http://localhost:5174/otra-ruta',
    'http://localhost:5174/checkout-simulado?x=1',
  ])('MOCK-11: rechaza URL inválida: %s', (url) => {
    variables.WOMPI_MOCK_CHECKOUT_URL = url;

    expect(() => adapter.verificarDisponibilidad()).toThrow(
      ServiceUnavailableException,
    );
  });

  it.each([0n, -100n, BigInt(Number.MAX_SAFE_INTEGER) + 1n])(
    'MOCK-12: rechaza importe inválido: %s',
    (valorEnCentavos) => {
      expect(() =>
        adapter.generarCheckout({
          ...solicitud(),
          valorEnCentavos,
        }),
      ).toThrow(BadRequestException);
    },
  );

  it('MOCK-13: rechaza referencia inválida', () => {
    expect(() =>
      adapter.generarCheckout({
        ...solicitud(),
        referencia: 'referencia inválida!',
      }),
    ).toThrow(BadRequestException);
  });

  it('MOCK-14: rechaza checkout expirado', () => {
    expect(() =>
      adapter.generarCheckout({
        ...solicitud(),
        expiraEn: new Date(Date.now() - 1000),
      }),
    ).toThrow(BadRequestException);
  });

  it('MOCK-15: rechaza fecha inválida', () => {
    expect(() =>
      adapter.generarCheckout({
        ...solicitud(),
        expiraEn: new Date('invalida'),
      }),
    ).toThrow(BadRequestException);
  });

  it('MOCK-16: rechaza moneda diferente de COP', () => {
    expect(() =>
      adapter.generarCheckout({
        ...solicitud(),
        moneda: 'USD' as 'COP',
      }),
    ).toThrow(BadRequestException);
  });
});
