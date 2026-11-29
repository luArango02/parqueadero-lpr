import { NotFoundException } from '@nestjs/common';

import { ConsultarPagoDigitalUseCase } from './consultar-pago-digital.use-case';

import type {
  TransaccionPagoConsultada,
  TransaccionPagoRepository,
} from './transaccion-pago.repository';

describe('ConsultarPagoDigitalUseCase', () => {
  let casoDeUso: ConsultarPagoDigitalUseCase;

  const repositorio = {
    iniciar: jest.fn(),
    consultarPorId: jest.fn<
      ReturnType<TransaccionPagoRepository['consultarPorId']>,
      Parameters<TransaccionPagoRepository['consultarPorId']>
    >(),
  };

  const transaccion: TransaccionPagoConsultada = {
    id: 'transaccion-1',
    cobroId: 'cobro-1',
    proveedor: 'WOMPI',
    modo: 'SANDBOX',
    referencia: 'PARQ-PRUEBA-001',
    transaccionExternaId: null,
    estado: 'INICIADA',
    medio: null,
    valorEnCentavos: 800000n,
    moneda: 'COP',
    creadoEn: new Date('2026-11-29T18:30:00.000Z'),
    actualizadoEn: new Date('2026-11-29T18:30:00.000Z'),
    expiraEn: new Date('2026-11-29T18:45:00.000Z'),
    finalizadoEn: null,
    estadoCobro: 'PENDIENTE',
  };

  beforeEach(() => {
    jest.resetAllMocks();

    repositorio.consultarPorId.mockResolvedValue(transaccion);

    casoDeUso = new ConsultarPagoDigitalUseCase(repositorio);
  });

  it('consulta la transacción solicitada', async () => {
    const resultado = await casoDeUso.ejecutar(transaccion.id);

    expect(resultado.id).toBe(transaccion.id);

    expect(repositorio.consultarPorId).toHaveBeenCalledWith(transaccion.id);
  });

  it('responde 404 si la transacción no existe', async () => {
    repositorio.consultarPorId.mockResolvedValue(null);

    await expect(casoDeUso.ejecutar('inexistente')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('convierte el valor en centavos a texto', async () => {
    const resultado = await casoDeUso.ejecutar(transaccion.id);

    expect(resultado.valorEnCentavos).toBe('800000');
  });

  it('convierte las fechas a ISO 8601', async () => {
    const resultado = await casoDeUso.ejecutar(transaccion.id);

    expect(resultado.creadoEn).toBe('2026-11-29T18:30:00.000Z');

    expect(resultado.actualizadoEn).toBe('2026-11-29T18:30:00.000Z');

    expect(resultado.expiraEn).toBe('2026-11-29T18:45:00.000Z');
  });

  it('conserva los valores nulos', async () => {
    const resultado = await casoDeUso.ejecutar(transaccion.id);

    expect(resultado.finalizadoEn).toBeNull();

    expect(resultado.medio).toBeNull();

    expect(resultado.transaccionExternaId).toBeNull();
  });

  it('permite serializar la respuesta a JSON', async () => {
    const resultado = await casoDeUso.ejecutar(transaccion.id);

    expect(() => JSON.stringify(resultado)).not.toThrow();
  });

  it('devuelve el estado persistido de un pago aprobado', async () => {
    repositorio.consultarPorId.mockResolvedValue({
      ...transaccion,
      estado: 'APROBADA',
      estadoCobro: 'PAGADO',
      medio: 'TARJETA',
      transaccionExternaId: 'wompi-123',
      finalizadoEn: new Date('2026-11-29T18:35:00.000Z'),
    });

    const resultado = await casoDeUso.ejecutar(transaccion.id);

    expect(resultado.estado).toBe('APROBADA');

    expect(resultado.estadoCobro).toBe('PAGADO');

    expect(resultado.finalizadoEn).toBe('2026-11-29T18:35:00.000Z');
  });

  it('no inicia nuevos pagos durante la consulta', async () => {
    await casoDeUso.ejecutar(transaccion.id);

    expect(repositorio.iniciar).not.toHaveBeenCalled();
  });

  it('propaga errores de persistencia', async () => {
    repositorio.consultarPorId.mockRejectedValue(
      new Error('Base de datos no disponible'),
    );

    await expect(casoDeUso.ejecutar(transaccion.id)).rejects.toThrow(
      'Base de datos no disponible',
    );
  });
  it.each(['SANDBOX', 'MOCK'] as const)(
    'conserva el modo %s de la transacción consultada',
    async (modo) => {
      repositorio.consultarPorId.mockResolvedValue({
        ...transaccion,
        modo,
      });

      const resultado = await casoDeUso.ejecutar(transaccion.id);

      expect(resultado.modo).toBe(modo);
    },
  );
});
