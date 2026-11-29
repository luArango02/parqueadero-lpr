import { Prisma } from '@prisma/client';

import { PrismaService } from '../database/prisma.service';

import { PrismaTransaccionPagoRepository } from './prisma-transaccion-pago.repository';

describe('PrismaTransaccionPagoRepository - consulta', () => {
  let repositorio: PrismaTransaccionPagoRepository;

  const prismaMock = {
    transaccionPago: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },

    cobro: {
      update: jest.fn(),
      updateMany: jest.fn(),
    },

    pago: {
      create: jest.fn(),
    },

    $transaction: jest.fn(),
  };

  const transaccion = {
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

    cobro: {
      estado: 'PENDIENTE',
    },
  };

  beforeEach(() => {
    jest.resetAllMocks();

    prismaMock.transaccionPago.findUnique.mockResolvedValue(transaccion);

    repositorio = new PrismaTransaccionPagoRepository(
      prismaMock as unknown as PrismaService,
    );
  });

  it('consulta la transaccion por su identificador', async () => {
    await repositorio.consultarPorId('transaccion-1');

    expect(prismaMock.transaccionPago.findUnique).toHaveBeenCalledWith({
      where: {
        id: 'transaccion-1',
      },
      include: {
        cobro: {
          select: {
            estado: true,
          },
        },
      },
    });
  });

  it('devuelve los datos de la transaccion', async () => {
    const resultado = await repositorio.consultarPorId('transaccion-1');

    expect(resultado).toMatchObject({
      id: 'transaccion-1',
      cobroId: 'cobro-1',
      proveedor: 'WOMPI',
      modo: 'SANDBOX',
      referencia: 'PARQ-PRUEBA-001',
      estado: 'INICIADA',
      moneda: 'COP',
    });
  });

  it('devuelve null cuando la transaccion no existe', async () => {
    prismaMock.transaccionPago.findUnique.mockResolvedValue(null);

    const resultado = await repositorio.consultarPorId('inexistente');

    expect(resultado).toBeNull();
  });

  it('conserva la precision monetaria mediante BigInt', async () => {
    const resultado = await repositorio.consultarPorId('transaccion-1');

    expect(resultado?.valorEnCentavos).toBe(800000n);

    expect(typeof resultado?.valorEnCentavos).toBe('bigint');
  });

  it('devuelve el estado pendiente del cobro asociado', async () => {
    const resultado = await repositorio.consultarPorId('transaccion-1');

    expect(resultado?.estadoCobro).toBe('PENDIENTE');
  });

  it('devuelve una transaccion aprobada con cobro pagado', async () => {
    prismaMock.transaccionPago.findUnique.mockResolvedValue({
      ...transaccion,
      estado: 'APROBADA',
      medio: 'TARJETA',
      transaccionExternaId: 'wompi-123',
      finalizadoEn: new Date('2026-11-29T18:35:00.000Z'),
      cobro: {
        estado: 'PAGADO',
      },
    });

    const resultado = await repositorio.consultarPorId('transaccion-1');

    expect(resultado?.estado).toBe('APROBADA');
    expect(resultado?.estadoCobro).toBe('PAGADO');
    expect(resultado?.medio).toBe('TARJETA');
    expect(resultado?.transaccionExternaId).toBe('wompi-123');
  });

  it.each(['PENDIENTE', 'RECHAZADA', 'ANULADA', 'ERROR', 'EXPIRADA'])(
    'conserva el estado %s sin marcar el cobro como pagado',
    async (estado) => {
      prismaMock.transaccionPago.findUnique.mockResolvedValue({
        ...transaccion,
        estado,
        cobro: {
          estado: 'PENDIENTE',
        },
      });

      const resultado = await repositorio.consultarPorId('transaccion-1');

      expect(resultado?.estado).toBe(estado);
      expect(resultado?.estadoCobro).toBe('PENDIENTE');
    },
  );

  it('conserva los campos opcionales nulos', async () => {
    const resultado = await repositorio.consultarPorId('transaccion-1');

    expect(resultado?.medio).toBeNull();
    expect(resultado?.transaccionExternaId).toBeNull();
    expect(resultado?.finalizadoEn).toBeNull();
  });

  it('conserva las fechas como objetos Date', async () => {
    const resultado = await repositorio.consultarPorId('transaccion-1');

    expect(resultado?.creadoEn).toEqual(transaccion.creadoEn);

    expect(resultado?.actualizadoEn).toEqual(transaccion.actualizadoEn);

    expect(resultado?.expiraEn).toEqual(transaccion.expiraEn);
  });

  it('no modifica transacciones, cobros ni pagos', async () => {
    await repositorio.consultarPorId('transaccion-1');

    expect(prismaMock.transaccionPago.create).not.toHaveBeenCalled();

    expect(prismaMock.transaccionPago.update).not.toHaveBeenCalled();

    expect(prismaMock.transaccionPago.updateMany).not.toHaveBeenCalled();

    expect(prismaMock.cobro.update).not.toHaveBeenCalled();

    expect(prismaMock.cobro.updateMany).not.toHaveBeenCalled();

    expect(prismaMock.pago.create).not.toHaveBeenCalled();

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('propaga los errores de Prisma', async () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      'Error de consulta',
      {
        code: 'P2024',
        clientVersion: '6.19.3',
      },
    );

    prismaMock.transaccionPago.findUnique.mockRejectedValue(error);

    await expect(repositorio.consultarPorId('transaccion-1')).rejects.toBe(
      error,
    );
  });
  it.each(['SANDBOX', 'MOCK'] as const)(
    'devuelve el modo persistido %s',
    async (modo) => {
      prismaMock.transaccionPago.findUnique.mockResolvedValue({
        ...transaccion,
        modo,
      });

      const resultado = await repositorio.consultarPorId('transaccion-1');

      expect(resultado?.modo).toBe(modo);
    },
  );
});
