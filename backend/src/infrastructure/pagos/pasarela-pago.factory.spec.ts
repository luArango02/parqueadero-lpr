import { ServiceUnavailableException } from '@nestjs/common';

import { ConfigService } from '@nestjs/config';

import { crearPasarelaPago } from './pasarela-pago.factory';

import { WompiAdapter } from './wompi.adapter';

import { WompiMockAdapter } from './wompi-mock.adapter';

describe('crearPasarelaPago', () => {
  const wompi = {
    verificarDisponibilidad: jest.fn(),
    generarCheckout: jest.fn(),
  } as unknown as WompiAdapter;

  const simulador = {
    verificarDisponibilidad: jest.fn(),
    generarCheckout: jest.fn(),
  } as unknown as WompiMockAdapter;

  function configuracion(modo?: string) {
    return {
      get: jest.fn((_nombre: string, defecto: string) => modo ?? defecto),
    } as unknown as ConfigService;
  }

  it('selecciona el adaptador real en SANDBOX', () => {
    expect(crearPasarelaPago(configuracion('SANDBOX'), wompi, simulador)).toBe(
      wompi,
    );
  });

  it('selecciona el simulador en MOCK', () => {
    expect(crearPasarelaPago(configuracion('MOCK'), wompi, simulador)).toBe(
      simulador,
    );
  });

  it('utiliza SANDBOX por defecto', () => {
    expect(crearPasarelaPago(configuracion(), wompi, simulador)).toBe(wompi);
  });

  it('rechaza modos desconocidos', () => {
    expect(() =>
      crearPasarelaPago(configuracion('INVALIDO'), wompi, simulador),
    ).toThrow(ServiceUnavailableException);
  });
});
