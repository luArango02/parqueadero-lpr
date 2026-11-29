import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';

import { PrismaService } from '../database/prisma.service';

import { PrismaTransaccionPagoRepository } from './prisma-transaccion-pago.repository';

import type { SolicitudInicioTransaccion } from '../../application/pagos/transaccion-pago.repository';

describe('PrismaTransaccionPagoRepository', () => {
  let repositorio: PrismaTransaccionPagoRepository;

  let solicitud: SolicitudInicioTransaccion;

  const tx = {
    cobro: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    transaccionPago: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    pago: {
      create: jest.fn(),
    },
  };

  const ejecutarTransaccion = jest.fn();

  beforeEach(() => {
    jest.resetAllMocks();

    solicitud = {
      cobroId: 'cobro-1',
      iniciadoPorId: 'usuario-1',
      referencia: 'PARQ-PRUEBA-001',
      expiraEn: new Date(Date.now() + 15 * 60 * 1000),
      modo: 'SANDBOX',
    };

    tx.cobro.findUnique.mockResolvedValue({
      id: solicitud.cobroId,
      estado: 'PENDIENTE',
      valor: new Prisma.Decimal('8000.00'),
      pago: null,
    });

    tx.transaccionPago.findUnique.mockResolvedValue(null);

    tx.transaccionPago.create.mockImplementation(
      ({ data }: { data: Prisma.TransaccionPagoUncheckedCreateInput }) =>
        Promise.resolve({
          id: 'transaccion-1',
          ...data,
        }),
    );

    ejecutarTransaccion.mockImplementation(
      async (operacion: (cliente: typeof tx) => Promise<unknown>) =>
        operacion(tx),
    );

    const prismaFalso = {
      $transaction: ejecutarTransaccion,
    } as unknown as PrismaService;

    repositorio = new PrismaTransaccionPagoRepository(prismaFalso);
  });

  function intentoActivo(cambios: Record<string, unknown> = {}) {
    return {
      id: 'transaccion-existente',
      cobroId: solicitud.cobroId,
      referencia: 'PARQ-EXISTENTE',
      estado: 'INICIADA',
      valorEnCentavos: 800000n,
      moneda: 'COP',
      modo: solicitud.modo,
      expiraEn: solicitud.expiraEn,
      transaccionExternaId: null,
      ...cambios,
    };
  }

  it('crea un intento digital para un cobro pendiente', async () => {
    const resultado = await repositorio.iniciar(solicitud);

    expect(resultado).toMatchObject({
      id: 'transaccion-1',
      cobroId: solicitud.cobroId,
      referencia: solicitud.referencia,
      estado: 'INICIADA',
      valorEnCentavos: 800000n,
      moneda: 'COP',
      modo: 'SANDBOX',
    });

    expect(tx.transaccionPago.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        cobroActivoId: solicitud.cobroId,
        proveedor: 'WOMPI',
        iniciadoPorId: solicitud.iniciadoPorId,
        modo: 'SANDBOX',
      }) as unknown,
    });
  });

  it('no marca el cobro como pagado al iniciar el checkout', async () => {
    await repositorio.iniciar(solicitud);

    expect(tx.cobro.updateMany).not.toHaveBeenCalled();

    expect(tx.pago.create).not.toHaveBeenCalled();
  });

  it('rechaza un cobro inexistente', async () => {
    tx.cobro.findUnique.mockResolvedValue(null);

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      NotFoundException,
    );

    expect(tx.transaccionPago.create).not.toHaveBeenCalled();
  });

  it.each(['PAGADO', 'ANULADO', 'VENCIDO'])(
    'rechaza cobros en estado %s',
    async (estado) => {
      tx.cobro.findUnique.mockResolvedValue({
        id: solicitud.cobroId,
        estado,
        valor: new Prisma.Decimal('8000.00'),
        pago: null,
      });

      await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
        ConflictException,
      );

      expect(tx.transaccionPago.create).not.toHaveBeenCalled();
    },
  );

  it('rechaza un cobro que ya tiene un pago registrado', async () => {
    tx.cobro.findUnique.mockResolvedValue({
      id: solicitud.cobroId,
      estado: 'PENDIENTE',
      valor: new Prisma.Decimal('8000.00'),
      pago: {
        id: 'pago-existente',
      },
    });

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      ConflictException,
    );
  });

  it.each(['0', '-1000', '8000.001'])(
    'rechaza un valor monetario inválido: %s',
    async (valor) => {
      tx.cobro.findUnique.mockResolvedValue({
        id: solicitud.cobroId,
        estado: 'PENDIENTE',
        valor: new Prisma.Decimal(valor),
        pago: null,
      });

      await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
        BadRequestException,
      );

      expect(tx.transaccionPago.create).not.toHaveBeenCalled();
    },
  );

  it('convierte valores decimales a centavos exactamente', async () => {
    tx.cobro.findUnique.mockResolvedValue({
      id: solicitud.cobroId,
      estado: 'PENDIENTE',
      valor: new Prisma.Decimal('8000.25'),
      pago: null,
    });

    const resultado = await repositorio.iniciar(solicitud);

    expect(resultado.valorEnCentavos).toBe(800025n);
  });

  it('reutiliza un intento iniciado y vigente', async () => {
    tx.transaccionPago.findUnique.mockResolvedValue(intentoActivo());

    const resultado = await repositorio.iniciar(solicitud);

    expect(resultado.id).toBe('transaccion-existente');

    expect(resultado.referencia).toBe('PARQ-EXISTENTE');

    expect(tx.transaccionPago.create).not.toHaveBeenCalled();
  });

  it('bloquea intentos expirados sin conciliación', async () => {
    tx.transaccionPago.findUnique.mockResolvedValue(
      intentoActivo({
        expiraEn: new Date(Date.now() - 1000),
      }),
    );

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      ConflictException,
    );

    expect(tx.transaccionPago.create).not.toHaveBeenCalled();
  });

  it('bloquea intentos pendientes de confirmación', async () => {
    tx.transaccionPago.findUnique.mockResolvedValue(
      intentoActivo({
        estado: 'PENDIENTE',
      }),
    );

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      ConflictException,
    );
  });

  it('bloquea intentos con identificador externo registrado', async () => {
    tx.transaccionPago.findUnique.mockResolvedValue(
      intentoActivo({
        transaccionExternaId: 'wompi-123',
      }),
    );

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      ConflictException,
    );
  });

  it('rechaza intentos cuyo valor no coincide con el cobro', async () => {
    tx.transaccionPago.findUnique.mockResolvedValue(
      intentoActivo({
        valorEnCentavos: 500000n,
      }),
    );

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      ConflictException,
    );
  });

  it('rechaza intentos cuya moneda no es COP', async () => {
    tx.transaccionPago.findUnique.mockResolvedValue(
      intentoActivo({
        moneda: 'USD',
      }),
    );

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      ConflictException,
    );
  });

  it('rechaza una fecha de expiración pasada', async () => {
    solicitud.expiraEn = new Date(Date.now() - 1000);

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rechaza una fecha de expiración inválida', async () => {
    solicitud.expiraEn = new Date('invalida');

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('utiliza aislamiento Serializable', async () => {
    await repositorio.iniciar(solicitud);

    expect(ejecutarTransaccion).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  });

  it.each(['P2034', 'P2002'])(
    'reintenta ante un conflicto %s',
    async (codigo) => {
      const error = new Prisma.PrismaClientKnownRequestError(
        'Conflicto simulado',
        {
          code: codigo,
          clientVersion: '6.19.3',
        },
      );

      ejecutarTransaccion.mockRejectedValueOnce(error);

      const resultado = await repositorio.iniciar(solicitud);

      expect(resultado.estado).toBe('INICIADA');

      expect(ejecutarTransaccion).toHaveBeenCalledTimes(2);
    },
  );

  it('responde con conflicto después de tres errores P2034', async () => {
    ejecutarTransaccion.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Conflicto simulado', {
        code: 'P2034',
        clientVersion: '6.19.3',
      }),
    );

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      ConflictException,
    );

    expect(ejecutarTransaccion).toHaveBeenCalledTimes(3);
  });

  it('propaga errores no relacionados con concurrencia', async () => {
    ejecutarTransaccion.mockRejectedValue(
      new Error('Base de datos no disponible'),
    );

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      'Base de datos no disponible',
    );

    expect(ejecutarTransaccion).toHaveBeenCalledTimes(1);
  });
  it('persiste correctamente una transacción MOCK', async () => {
    solicitud.modo = 'MOCK';

    const resultado = await repositorio.iniciar(solicitud);

    expect(resultado.modo).toBe('MOCK');

    expect(tx.transaccionPago.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        modo: 'MOCK',
      }) as unknown,
    });
  });

  it('reutiliza un intento MOCK cuando el modo coincide', async () => {
    solicitud.modo = 'MOCK';

    tx.transaccionPago.findUnique.mockResolvedValue(
      intentoActivo({
        modo: 'MOCK',
      }),
    );

    const resultado = await repositorio.iniciar(solicitud);

    expect(resultado.id).toBe('transaccion-existente');

    expect(resultado.modo).toBe('MOCK');

    expect(tx.transaccionPago.create).not.toHaveBeenCalled();
  });

  it('impide reutilizar un intento MOCK en modo SANDBOX', async () => {
    solicitud.modo = 'SANDBOX';

    tx.transaccionPago.findUnique.mockResolvedValue(
      intentoActivo({
        modo: 'MOCK',
      }),
    );

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      'Existe un intento activo en un modo de pago diferente',
    );

    expect(tx.transaccionPago.create).not.toHaveBeenCalled();
  });

  it('impide reutilizar un intento SANDBOX en modo MOCK', async () => {
    solicitud.modo = 'MOCK';

    tx.transaccionPago.findUnique.mockResolvedValue(
      intentoActivo({
        modo: 'SANDBOX',
      }),
    );

    await expect(repositorio.iniciar(solicitud)).rejects.toThrow(
      'Existe un intento activo en un modo de pago diferente',
    );

    expect(tx.transaccionPago.create).not.toHaveBeenCalled();
  });
});
