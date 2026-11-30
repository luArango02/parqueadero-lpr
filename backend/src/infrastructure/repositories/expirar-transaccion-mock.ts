import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

interface TransaccionExpirable {
  id: string;
  cobroId: string;
  cobroActivoId: string | null;
  modo: string;
  estado: string;
  expiraEn: Date;
  medio: string | null;
  transaccionExternaId: string | null;
  referencia: string;
}

export async function expirarTransaccionMock(
  tx: Prisma.TransactionClient,
  transaccion: TransaccionExpirable,
  usuarioId: string | null,
  ahora = new Date(),
): Promise<boolean> {
  if (
    transaccion.modo !== 'MOCK' ||
    !['INICIADA', 'PENDIENTE'].includes(transaccion.estado) ||
    transaccion.cobroActivoId !== transaccion.cobroId ||
    transaccion.expiraEn.getTime() > ahora.getTime()
  ) {
    return false;
  }

  const actualizada = await tx.transaccionPago.updateMany({
    where: {
      id: transaccion.id,
      modo: 'MOCK',
      estado: {
        in: ['INICIADA', 'PENDIENTE'],
      },
      cobroActivoId: transaccion.cobroId,
      expiraEn: {
        lte: ahora,
      },
    },
    data: {
      estado: 'EXPIRADA',
      cobroActivoId: null,
      finalizadoEn: ahora,
    },
  });

  if (actualizada.count !== 1) {
    throw new ConflictException('La transaccion cambio durante la expiracion.');
  }

  await tx.auditoria.create({
    data: {
      usuarioId,
      accion: 'EXPIRAR_TRANSACCION_DIGITAL',
      entidad: 'TransaccionPago',
      entidadId: transaccion.id,
      datosAnteriores: {
        estado: transaccion.estado,
        cobroActivoId: transaccion.cobroActivoId,
      },
      datosNuevos: {
        estado: 'EXPIRADA',
        cobroId: transaccion.cobroId,
        cobroActivoId: null,
        modo: transaccion.modo,
        referencia: transaccion.referencia,
        medio: transaccion.medio,
        transaccionExternaId: transaccion.transaccionExternaId,
        finalizadoEn: ahora.toISOString(),
        motivo: 'VENCIMIENTO_CHECKOUT_MOCK',
      },
    },
  });

  return true;
}
