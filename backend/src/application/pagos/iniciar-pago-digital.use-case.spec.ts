import {
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { IniciarPagoDigitalUseCase } from './iniciar-pago-digital.use-case';

import type { CheckoutGenerado, PasarelaPagoPort } from './pasarela-pago.port';

import type {
  TransaccionIniciada,
  TransaccionPagoRepository,
} from './transaccion-pago.repository';

describe('IniciarPagoDigitalUseCase', () => {
  let casoDeUso: IniciarPagoDigitalUseCase;

  const iniciar = jest.fn<
    ReturnType<TransaccionPagoRepository['iniciar']>,
    Parameters<TransaccionPagoRepository['iniciar']>
  >();

  let repositorio: jest.Mocked<TransaccionPagoRepository>;

  const verificarDisponibilidad = jest.fn<
    ReturnType<PasarelaPagoPort['verificarDisponibilidad']>,
    Parameters<PasarelaPagoPort['verificarDisponibilidad']>
  >();

  const generarCheckout = jest.fn<
    ReturnType<PasarelaPagoPort['generarCheckout']>,
    Parameters<PasarelaPagoPort['generarCheckout']>
  >();

  let pasarela: jest.Mocked<PasarelaPagoPort>;

  let transaccion: TransaccionIniciada;

  let checkout: CheckoutGenerado;

  const solicitud = {
    cobroId: 'cobro-1',
    iniciadoPorId: 'usuario-1',
  };

  beforeEach(() => {
    jest.resetAllMocks();
    transaccion = {
      id: 'transaccion-1',
      cobroId: solicitud.cobroId,
      referencia: 'PARQ-PRUEBA-001',
      valorEnCentavos: 800000n,
      moneda: 'COP',
      modo: 'SANDBOX',
      estado: 'INICIADA',
      expiraEn: new Date(Date.now() + 15 * 60 * 1000),
    };

    checkout = {
      proveedor: 'WOMPI',
      modo: 'SANDBOX',
      referencia: transaccion.referencia,
      urlCheckout: 'https://checkout.wompi.co/p/?reference=PARQ-PRUEBA-001',
      valorEnCentavos: '800000',
      moneda: 'COP',
      expiraEn: transaccion.expiraEn.toISOString(),
    };

    repositorio = {
      iniciar: iniciar.mockResolvedValue(transaccion),
      consultarPorId: jest.fn(),
    };

    pasarela = {
      modo: 'SANDBOX',
      verificarDisponibilidad,
      generarCheckout: generarCheckout.mockReturnValue(checkout),
    };

    casoDeUso = new IniciarPagoDigitalUseCase(repositorio, pasarela);
  });

  it('verifica la disponibilidad de la pasarela antes de persistir', async () => {
    await casoDeUso.ejecutar(solicitud);

    expect(verificarDisponibilidad).toHaveBeenCalledTimes(1);

    expect(
      pasarela.verificarDisponibilidad.mock.invocationCallOrder[0],
    ).toBeLessThan(repositorio.iniciar.mock.invocationCallOrder[0]);
  });

  it('no crea transacciones si la pasarela no está disponible', async () => {
    pasarela.verificarDisponibilidad.mockImplementation(() => {
      throw new ServiceUnavailableException('Pasarela no disponible');
    });

    await expect(casoDeUso.ejecutar(solicitud)).rejects.toThrow(
      ServiceUnavailableException,
    );

    expect(iniciar).not.toHaveBeenCalled();

    expect(generarCheckout).not.toHaveBeenCalled();
  });

  it('envía el cobro, usuario y modo al repositorio', async () => {
    await casoDeUso.ejecutar(solicitud);

    expect(iniciar).toHaveBeenCalledWith({
      cobroId: solicitud.cobroId,
      iniciadoPorId: solicitud.iniciadoPorId,
      referencia: expect.stringMatching(/^PARQ-/) as unknown,
      expiraEn: expect.any(Date) as unknown,
      modo: 'SANDBOX',
    });
  });

  it('genera referencias diferentes para nuevas solicitudes', async () => {
    await casoDeUso.ejecutar(solicitud);

    await casoDeUso.ejecutar(solicitud);

    const primera = repositorio.iniciar.mock.calls[0][0].referencia;

    const segunda = repositorio.iniciar.mock.calls[1][0].referencia;

    expect(primera).not.toBe(segunda);
  });

  it('establece una vigencia de quince minutos', async () => {
    const antes = Date.now();

    await casoDeUso.ejecutar(solicitud);

    const despues = Date.now();

    const expiracion = repositorio.iniciar.mock.calls[0][0].expiraEn.getTime();

    expect(expiracion).toBeGreaterThanOrEqual(antes + 15 * 60 * 1000);

    expect(expiracion).toBeLessThanOrEqual(despues + 15 * 60 * 1000);
  });

  it('genera el checkout con los datos persistidos', async () => {
    await casoDeUso.ejecutar(solicitud);

    expect(generarCheckout).toHaveBeenCalledWith({
      referencia: transaccion.referencia,
      valorEnCentavos: transaccion.valorEnCentavos,
      moneda: transaccion.moneda,
      expiraEn: transaccion.expiraEn,
    });
  });

  it('retorna los datos de inicio del pago digital', async () => {
    const resultado = await casoDeUso.ejecutar(solicitud);

    expect(resultado).toEqual({
      ...checkout,
      transaccionId: transaccion.id,
      cobroId: transaccion.cobroId,
      estado: 'INICIADA',
    });
  });

  it('reutiliza la referencia y expiración del intento persistido', async () => {
    const intentoExistente = {
      ...transaccion,
      referencia: 'PARQ-EXISTENTE',
      expiraEn: new Date(Date.now() + 60000),
    };

    repositorio.iniciar.mockResolvedValue(intentoExistente);

    await casoDeUso.ejecutar(solicitud);

    expect(generarCheckout).toHaveBeenCalledWith({
      referencia: intentoExistente.referencia,
      valorEnCentavos: intentoExistente.valorEnCentavos,
      moneda: intentoExistente.moneda,
      expiraEn: intentoExistente.expiraEn,
    });
  });

  it('propaga el error cuando el cobro no existe', async () => {
    repositorio.iniciar.mockRejectedValue(
      new NotFoundException('El cobro no existe'),
    );

    await expect(casoDeUso.ejecutar(solicitud)).rejects.toThrow(
      NotFoundException,
    );

    expect(generarCheckout).not.toHaveBeenCalled();
  });

  it('propaga el conflicto cuando el cobro no admite pagos', async () => {
    repositorio.iniciar.mockRejectedValue(
      new ConflictException('El cobro no está disponible'),
    );

    await expect(casoDeUso.ejecutar(solicitud)).rejects.toThrow(
      ConflictException,
    );

    expect(generarCheckout).not.toHaveBeenCalled();
  });

  it('rechaza una transacción persistida en un modo diferente', async () => {
    repositorio.iniciar.mockResolvedValue({
      ...transaccion,
      modo: 'MOCK',
    });

    await expect(casoDeUso.ejecutar(solicitud)).rejects.toThrow(
      ConflictException,
    );

    expect(generarCheckout).not.toHaveBeenCalled();
  });

  it('rechaza un checkout generado en un modo diferente', async () => {
    pasarela.generarCheckout.mockReturnValue({
      ...checkout,
      modo: 'MOCK',
    });

    await expect(casoDeUso.ejecutar(solicitud)).rejects.toThrow(
      ConflictException,
    );
  });

  it('incluye el identificador interno en el checkout MOCK', async () => {
    pasarela = {
      ...pasarela,
      modo: 'MOCK',
    };

    repositorio.iniciar.mockResolvedValue({
      ...transaccion,
      modo: 'MOCK',
    });

    pasarela.generarCheckout.mockReturnValue({
      ...checkout,
      modo: 'MOCK',
      urlCheckout:
        'http://localhost:5174/checkout-simulado?referencia=PARQ-PRUEBA-001',
    });

    casoDeUso = new IniciarPagoDigitalUseCase(repositorio, pasarela);

    const resultado = await casoDeUso.ejecutar(solicitud);

    const url = new URL(resultado.urlCheckout);

    expect(resultado.modo).toBe('MOCK');

    expect(url.searchParams.get('transaccionId')).toBe(transaccion.id);

    expect(url.searchParams.get('referencia')).toBe(transaccion.referencia);

    expect(iniciar).toHaveBeenCalledWith(
      expect.objectContaining({
        modo: 'MOCK',
      }),
    );
  });

  it('no agrega el identificador interno al checkout SANDBOX', async () => {
    const resultado = await casoDeUso.ejecutar(solicitud);

    const url = new URL(resultado.urlCheckout);

    expect(resultado.modo).toBe('SANDBOX');

    expect(url.searchParams.has('transaccionId')).toBe(false);
  });
});
