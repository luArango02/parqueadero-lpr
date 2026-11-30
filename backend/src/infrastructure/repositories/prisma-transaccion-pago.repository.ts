import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';

import type {
  SolicitudInicioTransaccion,
  TransaccionIniciada,
  TransaccionPagoConsultada,
  TransaccionPagoRepository,
} from '../../application/pagos/transaccion-pago.repository';

import { PrismaService } from '../database/prisma.service';
import { expirarTransaccionMock } from './expirar-transaccion-mock';

@Injectable()
export class PrismaTransaccionPagoRepository implements TransaccionPagoRepository {
  constructor(private readonly prisma: PrismaService) {}

  async iniciar(
    solicitud: SolicitudInicioTransaccion,
  ): Promise<TransaccionIniciada> {
    for (let intento = 1; intento <= 3; intento++) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            const cobro = await tx.cobro.findUnique({
              where: {
                id: solicitud.cobroId,
              },
              include: {
                pago: true,
              },
            });

            if (!cobro) {
              throw new NotFoundException('El cobro no existe');
            }

            if (cobro.estado !== 'PENDIENTE' || cobro.pago) {
              throw new ConflictException(
                'El cobro no está disponible para pago',
              );
            }

            const centavos = cobro.valor.mul(100);

            if (
              !centavos.isInteger() ||
              centavos.lte(0) ||
              centavos.gt(Number.MAX_SAFE_INTEGER)
            ) {
              throw new BadRequestException('El valor del cobro no es válido');
            }

            const valorEnCentavos = BigInt(centavos.toFixed(0));

            let activa = await tx.transaccionPago.findUnique({
              where: {
                cobroActivoId: cobro.id,
              },
            });

            if (
              activa &&
              (await expirarTransaccionMock(
                tx,
                activa,
                solicitud.iniciadoPorId,
              ))
            ) {
              activa = null;
            }

            if (activa) {
              if (activa.modo !== solicitud.modo) {
                throw new ConflictException(
                  'Existe un intento activo en un modo de pago diferente',
                );
              }
              if (
                activa.estado !== 'INICIADA' ||
                activa.expiraEn.getTime() <= Date.now() ||
                activa.transaccionExternaId !== null
              ) {
                throw new ConflictException(
                  'Existe un intento de pago pendiente de conciliación',
                );
              }

              if (
                activa.valorEnCentavos !== valorEnCentavos ||
                activa.moneda !== 'COP'
              ) {
                throw new ConflictException(
                  'El intento activo no coincide con el cobro',
                );
              }

              return {
                id: activa.id,
                cobroId: activa.cobroId,
                referencia: activa.referencia,
                valorEnCentavos: activa.valorEnCentavos,
                moneda: 'COP',
                modo: activa.modo,
                estado: 'INICIADA',
                expiraEn: activa.expiraEn,
              };
            }

            if (
              !Number.isFinite(solicitud.expiraEn.getTime()) ||
              solicitud.expiraEn.getTime() <= Date.now()
            ) {
              throw new BadRequestException(
                'La fecha de expiración no es válida',
              );
            }

            const creada = await tx.transaccionPago.create({
              data: {
                cobroId: cobro.id,
                proveedor: 'WOMPI',
                modo: solicitud.modo,
                referencia: solicitud.referencia,
                estado: 'INICIADA',
                valorEnCentavos,
                moneda: 'COP',
                iniciadoPorId: solicitud.iniciadoPorId,
                cobroActivoId: cobro.id,
                expiraEn: solicitud.expiraEn,
              },
            });

            return {
              id: creada.id,
              cobroId: creada.cobroId,
              referencia: creada.referencia,
              valorEnCentavos: creada.valorEnCentavos,
              moneda: 'COP',
              modo: creada.modo,
              estado: 'INICIADA',
              expiraEn: creada.expiraEn,
            };
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          },
        );
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2034', 'P2002'].includes(error.code)
        ) {
          if (intento < 3) {
            continue;
          }

          throw new ConflictException(
            'No fue posible iniciar el pago por una operación concurrente',
          );
        }

        throw error;
      }
    }

    throw new ConflictException('No fue posible iniciar el pago digital');
  }
  async consultarPorId(
    transaccionId: string,
  ): Promise<TransaccionPagoConsultada | null> {
    const transaccion = await this.prisma.transaccionPago.findUnique({
      where: {
        id: transaccionId,
      },
      include: {
        cobro: {
          select: {
            estado: true,
          },
        },
      },
    });

    if (!transaccion) {
      return null;
    }

    return {
      id: transaccion.id,
      cobroId: transaccion.cobroId,
      proveedor: transaccion.proveedor,
      modo: transaccion.modo,
      referencia: transaccion.referencia,
      transaccionExternaId: transaccion.transaccionExternaId,
      estado: transaccion.estado,
      medio: transaccion.medio,
      valorEnCentavos: transaccion.valorEnCentavos,
      moneda: transaccion.moneda,
      creadoEn: transaccion.creadoEn,
      actualizadoEn: transaccion.actualizadoEn,
      expiraEn: transaccion.expiraEn,
      finalizadoEn: transaccion.finalizadoEn,
      estadoCobro: transaccion.cobro.estado,
    };
  }
}
