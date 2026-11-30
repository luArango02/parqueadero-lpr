import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';

import type {
  ConfirmacionPagoRepository,
  SolicitudConfirmacionPago,
  ResultadoConfirmacionPago,
} from '../../application/pagos/confirmacion-pago.repository';

import {
  esEstadoFinal,
  permiteTransicion,
  registraPago,
} from '../../application/pagos/confirmacion-pago.rules';

import { PrismaService } from '../database/prisma.service';

@Injectable()
export class PrismaConfirmacionPagoRepository implements ConfirmacionPagoRepository {
  constructor(private readonly prisma: PrismaService) {}

  async confirmar(
    solicitud: SolicitudConfirmacionPago,
  ): Promise<ResultadoConfirmacionPago> {
    this.validarSolicitud(solicitud);

    for (let intento = 0; intento < 3; intento++) {
      try {
        return await this.confirmarEnTransaccion(solicitud);
      } catch (error: unknown) {
        if (
          this.esErrorPrisma(error, 'P2034') ||
          this.esErrorPrisma(error, 'P2002')
        ) {
          if (intento < 2) {
            continue;
          }

          throw new ConflictException(
            'No fue posible confirmar el pago por concurrencia.',
          );
        }

        throw error;
      }
    }

    throw new ConflictException('No fue posible confirmar el pago.');
  }

  private validarSolicitud(solicitud: SolicitudConfirmacionPago): void {
    if (
      !solicitud.referencia.trim() ||
      !solicitud.transaccionExternaId.trim()
    ) {
      throw new BadRequestException(
        'La referencia y el identificador externo son obligatorios.',
      );
    }

    if (solicitud.valorEnCentavos <= 0n || solicitud.moneda !== 'COP') {
      throw new BadRequestException(
        'El importe o la moneda del pago no son validos.',
      );
    }

    if (solicitud.modo === 'MOCK' && !solicitud.procesadoPorId) {
      throw new BadRequestException(
        'La simulacion requiere un operador autenticado.',
      );
    }

    if (
      solicitud.modo === 'SANDBOX' &&
      (solicitud.estado === 'EXPIRADA' || solicitud.estado === 'ERROR')
    ) {
      throw new ConflictException(
        'La transaccion externa requiere conciliacion.',
      );
    }
  }

  private async confirmarEnTransaccion(
    solicitud: SolicitudConfirmacionPago,
  ): Promise<ResultadoConfirmacionPago> {
    return this.prisma.$transaction(
      async (tx) => {
        const transaccion = await tx.transaccionPago.findUnique({
          where: {
            referencia: solicitud.referencia,
          },
          include: {
            cobro: {
              include: {
                pago: true,
              },
            },
          },
        });

        if (!transaccion) {
          throw new NotFoundException('La transaccion digital no existe.');
        }

        const cobro = transaccion.cobro;

        if (transaccion.modo !== solicitud.modo) {
          throw new ConflictException('El modo de pago no coincide.');
        }

        if (
          transaccion.valorEnCentavos !== solicitud.valorEnCentavos ||
          transaccion.moneda !== solicitud.moneda
        ) {
          throw new ConflictException('El importe o la moneda no coinciden.');
        }

        if (
          transaccion.transaccionExternaId !== null &&
          transaccion.transaccionExternaId !== solicitud.transaccionExternaId
        ) {
          throw new ConflictException('El identificador externo no coincide.');
        }

        if (
          transaccion.medio !== null &&
          transaccion.medio !== solicitud.medio
        ) {
          throw new ConflictException('El medio de pago no coincide.');
        }

        const otraTransaccion = await tx.transaccionPago.findUnique({
          where: {
            transaccionExternaId: solicitud.transaccionExternaId,
          },
          select: {
            id: true,
          },
        });

        if (otraTransaccion && otraTransaccion.id !== transaccion.id) {
          throw new ConflictException(
            'El identificador externo pertenece a otra transaccion.',
          );
        }

        if (!permiteTransicion(transaccion.estado, solicitud.estado)) {
          throw new ConflictException(
            'La transaccion ya tiene un resultado definitivo.',
          );
        }

        if (transaccion.estado === solicitud.estado) {
          if (
            transaccion.transaccionExternaId !==
              solicitud.transaccionExternaId ||
            transaccion.medio !== solicitud.medio
          ) {
            throw new ConflictException(
              'El evento repetido no coincide con el original.',
            );
          }

          if (
            solicitud.estado === 'APROBADA' &&
            (!cobro.pago ||
              cobro.estado !== 'PAGADO' ||
              cobro.pago.referencia !== transaccion.referencia ||
              cobro.pago.medio !== solicitud.medio ||
              !cobro.pago.valor
                .mul(100)
                .equals(solicitud.valorEnCentavos.toString()))
          ) {
            throw new ConflictException(
              'El pago aprobado presenta inconsistencias.',
            );
          }

          return {
            transaccionId: transaccion.id,
            cobroId: cobro.id,
            pagoId:
              solicitud.estado === 'APROBADA' ? (cobro.pago?.id ?? null) : null,
            referencia: transaccion.referencia,
            modo: transaccion.modo,
            estado: solicitud.estado,
            estadoCobro: cobro.estado,
            medio: solicitud.medio,
            duplicado: true,
          };
        }

        if (transaccion.cobroActivoId !== cobro.id) {
          throw new ConflictException(
            'La transaccion no es el intento activo del cobro.',
          );
        }

        const ahora = new Date();

        if (transaccion.modo === 'MOCK') {
          const vencida = transaccion.expiraEn.getTime() <= ahora.getTime();

          if (vencida && solicitud.estado !== 'EXPIRADA') {
            throw new ConflictException('La transaccion ha expirado.');
          }

          if (!vencida && solicitud.estado === 'EXPIRADA') {
            throw new ConflictException(
              'La transaccion todavia no ha expirado.',
            );
          }
        }

        if (cobro.estado !== 'PENDIENTE' || cobro.pago) {
          throw new ConflictException(
            'El cobro no esta disponible para confirmacion.',
          );
        }

        if (
          !cobro.valor.mul(100).equals(solicitud.valorEnCentavos.toString())
        ) {
          throw new ConflictException('El importe no coincide con el cobro.');
        }

        const finalizada = esEstadoFinal(solicitud.estado);

        const actualizada = await tx.transaccionPago.updateMany({
          where: {
            id: transaccion.id,
            estado: transaccion.estado,
            cobroActivoId: cobro.id,
          },
          data: {
            estado: solicitud.estado,
            medio: solicitud.medio,
            transaccionExternaId: solicitud.transaccionExternaId,
            finalizadoEn: finalizada ? ahora : null,
            cobroActivoId: finalizada ? null : cobro.id,
          },
        });

        if (actualizada.count !== 1) {
          throw new ConflictException(
            'La transaccion cambio durante la confirmacion.',
          );
        }

        let pagoId: string | null = null;

        let estadoCobro: ResultadoConfirmacionPago['estadoCobro'] =
          cobro.estado;

        if (registraPago(solicitud.estado)) {
          const cobroActualizado = await tx.cobro.updateMany({
            where: {
              id: cobro.id,
              estado: 'PENDIENTE',
            },
            data: {
              estado: 'PAGADO',
            },
          });

          if (cobroActualizado.count !== 1) {
            throw new ConflictException(
              'El cobro cambio durante la confirmacion.',
            );
          }

          const pago = await tx.pago.create({
            data: {
              cobroId: cobro.id,
              referencia: transaccion.referencia,
              medio: solicitud.medio,
              valor: cobro.valor,
              registradoPorId: solicitud.procesadoPorId,
            },
          });

          pagoId = pago.id;
          estadoCobro = 'PAGADO';
        }

        await tx.auditoria.create({
          data: {
            usuarioId: solicitud.procesadoPorId,
            accion:
              solicitud.estado === 'APROBADA'
                ? 'CONFIRMAR_PAGO_DIGITAL'
                : 'ACTUALIZAR_TRANSACCION_DIGITAL',
            entidad: 'TransaccionPago',
            entidadId: transaccion.id,
            datosAnteriores: {
              estado: transaccion.estado,
              estadoCobro: cobro.estado,
            },
            datosNuevos: {
              cobroId: cobro.id,
              pagoId,
              referencia: transaccion.referencia,
              modo: transaccion.modo,
              estado: solicitud.estado,
              estadoCobro,
              medio: solicitud.medio,
              valorEnCentavos: solicitud.valorEnCentavos.toString(),
              moneda: solicitud.moneda,
              transaccionExternaId: solicitud.transaccionExternaId,
            },
          },
        });

        return {
          transaccionId: transaccion.id,
          cobroId: cobro.id,
          pagoId,
          referencia: transaccion.referencia,
          modo: transaccion.modo,
          estado: solicitud.estado,
          estadoCobro,
          medio: solicitud.medio,
          duplicado: false,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

  private esErrorPrisma(error: unknown, codigo: string): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === codigo
    );
  }
}
