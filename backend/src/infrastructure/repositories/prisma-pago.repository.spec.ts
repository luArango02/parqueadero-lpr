import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaPagoRepository } from './prisma-pago.repository';
import { PrismaService } from '../database/prisma.service';

describe('PrismaPagoRepository - reintentos de concurrencia', () => {
  it('responde 409 después de tres errores P2034', async () => {
    const errorConcurrencia = new Prisma.PrismaClientKnownRequestError(
      'Conflicto de concurrencia simulado',
      {
        code: 'P2034',
        clientVersion: '6.19.3',
      },
    );

    const transaccion = jest.fn().mockRejectedValue(errorConcurrencia);

    const prismaFalso = {
      $transaction: transaccion,
    } as unknown as PrismaService;

    const repositorio = new PrismaPagoRepository(prismaFalso);

    await expect(
      repositorio.registrarEfectivo({
        cobroId: '550e8400-e29b-41d4-a716-446655440000',
        referencia: 'EFECTIVO-REINTENTOS-001',
        registradoPorId: '550e8400-e29b-41d4-a716-446655440001',
      }),
    ).rejects.toThrow(ConflictException);

    expect(transaccion).toHaveBeenCalledTimes(3);
  });

  describe('PrismaPagoRepository - coordinación con pagos digitales', () => {
    const solicitud = {
      cobroId: '550e8400-e29b-41d4-a716-446655440000',
      referencia: 'EFECTIVO-PRUEBA-001',
      registradoPorId: '550e8400-e29b-41d4-a716-446655440001',
    };

    let repositorio: PrismaPagoRepository;

    const pagoExistente = {
      id: 'pago-1',
      cobroId: solicitud.cobroId,
      referencia: solicitud.referencia,
      medio: 'EFECTIVO',
      valor: new Prisma.Decimal('8000.00'),
      pagadoEn: new Date(),
      registradoPorId: solicitud.registradoPorId,
      cobro: {
        estado: 'PAGADO',
      },
    };

    const tx = {
      pago: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      cobro: {
        findUnique: jest.fn(),
        updateMany: jest.fn(),
      },
      transaccionPago: {
        findUnique: jest.fn(),
      },
      auditoria: {
        create: jest.fn(),
      },
    };

    beforeEach(() => {
      jest.resetAllMocks();

      tx.pago.findUnique.mockResolvedValue(null);

      tx.cobro.findUnique.mockResolvedValue({
        id: solicitud.cobroId,
        estado: 'PENDIENTE',
        valor: new Prisma.Decimal('8000.00'),
        pago: null,
      });

      tx.transaccionPago.findUnique.mockResolvedValue(null);

      tx.cobro.updateMany.mockResolvedValue({
        count: 1,
      });

      tx.pago.create.mockResolvedValue(pagoExistente);

      tx.auditoria.create.mockResolvedValue({
        id: 'auditoria-1',
      });

      const prismaFalso = {
        $transaction: jest.fn(
          async (operacion: (cliente: typeof tx) => Promise<unknown>) =>
            operacion(tx),
        ),
      } as unknown as PrismaService;

      repositorio = new PrismaPagoRepository(prismaFalso);
    });

    it('bloquea el efectivo si existe un intento digital activo', async () => {
      tx.transaccionPago.findUnique.mockResolvedValue({
        id: 'transaccion-digital-1',
      });

      await expect(repositorio.registrarEfectivo(solicitud)).rejects.toThrow(
        ConflictException,
      );

      expect(tx.cobro.updateMany).not.toHaveBeenCalled();

      expect(tx.pago.create).not.toHaveBeenCalled();

      expect(tx.auditoria.create).not.toHaveBeenCalled();
    });

    it('consulta el intento activo del cobro correspondiente', async () => {
      await repositorio.registrarEfectivo(solicitud);

      expect(tx.transaccionPago.findUnique).toHaveBeenCalledWith({
        where: {
          cobroActivoId: solicitud.cobroId,
        },
        select: {
          id: true,
        },
      });
    });

    it('permite efectivo cuando no existe un intento digital activo', async () => {
      const resultado = await repositorio.registrarEfectivo(solicitud);

      expect(resultado.estadoCobro).toBe('PAGADO');

      expect(resultado.medio).toBe('EFECTIVO');

      expect(tx.cobro.updateMany).toHaveBeenCalledTimes(1);

      expect(tx.pago.create).toHaveBeenCalledTimes(1);

      expect(tx.auditoria.create).toHaveBeenCalledTimes(1);
    });

    it('conserva la idempotencia del pago en efectivo', async () => {
      tx.pago.findUnique.mockResolvedValue(pagoExistente);

      const resultado = await repositorio.registrarEfectivo(solicitud);

      expect(resultado.id).toBe(pagoExistente.id);

      expect(resultado.estadoCobro).toBe('PAGADO');

      expect(tx.transaccionPago.findUnique).not.toHaveBeenCalled();

      expect(tx.pago.create).not.toHaveBeenCalled();

      expect(tx.auditoria.create).not.toHaveBeenCalled();
    });
  });
});
