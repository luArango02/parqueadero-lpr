import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import { FirmaCheckoutMockService } from './firma-checkout-mock.service';

describe('FirmaCheckoutMockService', () => {
  const secreto = 'secreto-exclusivo-de-pruebas';

  const datos = {
    referencia: 'PARQ-PRUEBA-001',
    valorEnCentavos: 800000n,
    moneda: 'COP',
    expiraEn: new Date('2030-01-01T12:00:00.000Z'),
  };

  function crearServicio(
    cambios: Record<string, string> = {},
  ): FirmaCheckoutMockService {
    const config = new ConfigService({
      NODE_ENV: 'test',
      WOMPI_ENABLED: 'true',
      WOMPI_MODE: 'MOCK',
      WOMPI_MOCK_SECRET: secreto,
      ...cambios,
    });

    return new FirmaCheckoutMockService(config);
  }

  function firmaOriginal(): string {
    return createHmac('sha256', secreto)
      .update(
        JSON.stringify([
          datos.referencia,
          datos.valorEnCentavos.toString(),
          datos.moneda,
          datos.expiraEn.toISOString(),
        ]),
      )
      .digest('hex');
  }

  it('SEG-01: genera una firma compatible con el checkout', () => {
    expect(crearServicio().generarFirma(datos)).toBe(firmaOriginal());
  });

  it('SEG-02: acepta una firma correcta', () => {
    expect(() =>
      crearServicio().verificarFirma(datos, firmaOriginal()),
    ).not.toThrow();
  });

  it('SEG-03: rechaza una firma diferente', () => {
    expect(() => crearServicio().verificarFirma(datos, '0'.repeat(64))).toThrow(
      UnauthorizedException,
    );
  });

  it.each(['', 'abc', 'z'.repeat(64), 'a'.repeat(65)])(
    'SEG-04: rechaza firmas con formato incorrecto: %s',
    (firma) => {
      expect(() => crearServicio().verificarFirma(datos, firma)).toThrow(
        UnauthorizedException,
      );
    },
  );

  it('SEG-05: detecta cambios en el importe', () => {
    expect(() =>
      crearServicio().verificarFirma(
        { ...datos, valorEnCentavos: 100n },
        firmaOriginal(),
      ),
    ).toThrow(UnauthorizedException);
  });

  it('SEG-06: detecta cambios en la moneda', () => {
    expect(() =>
      crearServicio().verificarFirma(
        { ...datos, moneda: 'USD' },
        firmaOriginal(),
      ),
    ).toThrow(UnauthorizedException);
  });

  it('SEG-07: detecta cambios en la referencia', () => {
    expect(() =>
      crearServicio().verificarFirma(
        { ...datos, referencia: 'OTRA-REFERENCIA' },
        firmaOriginal(),
      ),
    ).toThrow(UnauthorizedException);
  });

  it('SEG-08: detecta cambios en la expiracion', () => {
    expect(() =>
      crearServicio().verificarFirma(
        {
          ...datos,
          expiraEn: new Date('2031-01-01T12:00:00.000Z'),
        },
        firmaOriginal(),
      ),
    ).toThrow(UnauthorizedException);
  });

  it('SEG-09: bloquea la simulacion en produccion', () => {
    expect(() =>
      crearServicio({
        NODE_ENV: 'production',
      }).generarFirma(datos),
    ).toThrow(ForbiddenException);
  });

  it('SEG-10: bloquea la simulacion deshabilitada', () => {
    expect(() =>
      crearServicio({
        WOMPI_ENABLED: 'false',
      }).generarFirma(datos),
    ).toThrow(ServiceUnavailableException);
  });

  it('SEG-11: bloquea el modo SANDBOX', () => {
    expect(() =>
      crearServicio({
        WOMPI_MODE: 'SANDBOX',
      }).generarFirma(datos),
    ).toThrow(ServiceUnavailableException);
  });

  it('SEG-12: rechaza un secreto vacio', () => {
    expect(() =>
      crearServicio({
        WOMPI_MOCK_SECRET: '',
      }).generarFirma(datos),
    ).toThrow(ServiceUnavailableException);
  });

  it('SEG-13: rechaza firmas generadas con otro secreto', () => {
    expect(() =>
      crearServicio({
        WOMPI_MOCK_SECRET: 'otro-secreto',
      }).verificarFirma(datos, firmaOriginal()),
    ).toThrow(UnauthorizedException);
  });
});
