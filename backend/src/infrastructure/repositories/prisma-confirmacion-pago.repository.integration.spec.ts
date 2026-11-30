import { BadRequestException } from '@nestjs/common';
import { PrismaConfirmacionPagoRepository } from './prisma-confirmacion-pago.repository';
import type { SolicitudConfirmacionPago } from '../../application/pagos/confirmacion-pago.repository';

import { ConflictException, NotFoundException } from '@nestjs/common';

import { PrismaClient } from '@prisma/client';
import type { ModoPago } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { PrismaService } from '../database/prisma.service';

import { PrismaTransaccionPagoRepository } from './prisma-transaccion-pago.repository';

import { PrismaPagoRepository } from './prisma-pago.repository';

describe('Pagos digitales (integracion PostgreSQL - PARQ-52)', () => {
  let prisma: PrismaClient;

  let repositorioDigital: PrismaTransaccionPagoRepository;
  let repositorioEfectivo: PrismaPagoRepository;

  let repositorioConfirmacion: PrismaConfirmacionPagoRepository;
  let baseVerificada = false;

  const prefijo = `PARQ52-${randomUUID()}`;

  const usuarioId = randomUUID();
  const sedeId = randomUUID();
  const tarifaId = randomUUID();

  const vehiculoIds: string[] = [];
  const cobroIds: string[] = [];

  const nuevaReferencia = () => `${prefijo}-${randomUUID()}`;

  function verificarBaseDePruebas(): string {
    const url = process.env.DATABASE_URL;

    if (!url) {
      throw new Error('DATABASE_URL no esta configurada.');
    }

    const destino = new URL(url);

    if (
      destino.protocol !== 'postgresql:' ||
      !['localhost', '127.0.0.1'].includes(destino.hostname) ||
      destino.port !== '5434' ||
      destino.pathname !== '/parqueadero_lpr_test'
    ) {
      throw new Error(
        'Prueba bloqueada: solo se permite la base local de pagos en el puerto 5434.',
      );
    }

    return url;
  }

  async function crearCobro(
    estado: 'PENDIENTE' | 'ANULADO' | 'VENCIDO' = 'PENDIENTE',
    valor = '10000.00',
  ) {
    const vehiculoId = randomUUID();

    const placa =
      'T' + randomUUID().replace(/-/g, '').slice(0, 5).toUpperCase();

    await prisma.vehiculo.create({
      data: {
        id: vehiculoId,
        placa,
        tipo: 'CARRO',
      },
    });

    vehiculoIds.push(vehiculoId);

    const cobro = await prisma.cobro.create({
      data: {
        sedeId,
        vehiculoId,
        placa,
        diaOperativo: new Date('2026-11-29T00:00:00.000Z'),
        franja: 'DIURNA',
        tarifaId,
        valor,
        estado,
      },
    });

    cobroIds.push(cobro.id);

    return cobro;
  }

  function solicitudDigital(cobroId: string, modo: ModoPago = 'SANDBOX') {
    return {
      cobroId,
      iniciadoPorId: usuarioId,
      referencia: nuevaReferencia(),
      expiraEn: new Date(Date.now() + 15 * 60 * 1000),
      modo,
    };
  }

  function solicitudEfectivo(cobroId: string) {
    return {
      cobroId,
      referencia: nuevaReferencia(),
      registradoPorId: usuarioId,
    };
  }

  async function verificarCobroPendiente(cobroId: string) {
    const cobro = await prisma.cobro.findUniqueOrThrow({
      where: { id: cobroId },
    });

    expect(cobro.estado).toBe('PENDIENTE');

    expect(
      await prisma.pago.count({
        where: { cobroId },
      }),
    ).toBe(0);
  }

  beforeAll(async () => {
    const url = verificarBaseDePruebas();

    prisma = new PrismaClient({
      datasourceUrl: url,
    });

    await prisma.$connect();

    const resultado = await prisma.$queryRaw<
      { nombre: string }[]
    >`SELECT current_database() AS nombre`;

    if (resultado[0]?.nombre !== 'parqueadero_lpr_test') {
      throw new Error('La base conectada no es la base de pruebas.');
    }

    baseVerificada = true;
    repositorioConfirmacion = new PrismaConfirmacionPagoRepository(
      prisma as PrismaService,
    );

    repositorioDigital = new PrismaTransaccionPagoRepository(
      prisma as PrismaService,
    );

    repositorioEfectivo = new PrismaPagoRepository(prisma as PrismaService);

    await prisma.usuario.create({
      data: {
        id: usuarioId,
        nombre: 'Operador pruebas PARQ-52',
        email: `${randomUUID()}@parq52.test`,
        passwordHash: 'solo-pruebas',
        rol: 'OPERADOR',
      },
    });

    await prisma.sede.create({
      data: {
        id: sedeId,
        nombre: `Sede ${prefijo}`,
      },
    });

    await prisma.tarifa.create({
      data: {
        id: tarifaId,
        sedeId,
        tipoVehiculo: 'CARRO',
        franja: 'DIURNA',
        valor: '10000.00',
        version: 1,
        vigenteDesde: new Date('2026-01-01T00:00:00.000Z'),
      },
    });
  });

  afterAll(async () => {
    if (!prisma) {
      return;
    }

    try {
      if (!baseVerificada) {
        return;
      }

      await prisma.auditoria.deleteMany({
        where: { usuarioId },
      });

      await prisma.transaccionPago.deleteMany({
        where: {
          cobroId: { in: cobroIds },
        },
      });

      await prisma.pago.deleteMany({
        where: {
          cobroId: { in: cobroIds },
        },
      });

      await prisma.cobro.deleteMany({
        where: {
          id: { in: cobroIds },
        },
      });

      await prisma.tarifa.deleteMany({
        where: { id: tarifaId },
      });

      await prisma.vehiculo.deleteMany({
        where: {
          id: { in: vehiculoIds },
        },
      });

      await prisma.sede.deleteMany({
        where: { id: sedeId },
      });

      await prisma.usuario.deleteMany({
        where: { id: usuarioId },
      });
    } finally {
      await prisma.$disconnect();
    }
  });

  async function prepararConfirmacion() {
    const cobro = await crearCobro();

    const iniciada = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id, 'MOCK'),
    );

    const solicitud: SolicitudConfirmacionPago = {
      referencia: iniciada.referencia,
      transaccionExternaId: `MOCK-${randomUUID()}`,
      modo: 'MOCK',
      estado: 'APROBADA',
      medio: 'TARJETA',
      valorEnCentavos: iniciada.valorEnCentavos,
      moneda: 'COP',
      procesadoPorId: usuarioId,
    };

    return { cobro, iniciada, solicitud };
  }

  async function verificarSinConfirmacion(
    cobroId: string,
    transaccionId: string,
  ) {
    await verificarCobroPendiente(cobroId);

    const persistida = await prisma.transaccionPago.findUniqueOrThrow({
      where: { id: transaccionId },
    });

    expect(persistida.estado).toBe('INICIADA');
    expect(persistida.cobroActivoId).toBe(cobroId);
    expect(persistida.finalizadoEn).toBeNull();
    expect(persistida.transaccionExternaId).toBeNull();

    expect(
      await prisma.auditoria.count({
        where: {
          entidad: 'TransaccionPago',
          entidadId: transaccionId,
        },
      }),
    ).toBe(0);
  }

  it.each(['TARJETA', 'PSE', 'NEQUI'] as const)(
    'CP: confirma correctamente un pago con %s',
    async (medio) => {
      const { cobro, iniciada, solicitud } = await prepararConfirmacion();

      const resultado = await repositorioConfirmacion.confirmar({
        ...solicitud,
        medio,
      });

      const actualizado = await prisma.cobro.findUniqueOrThrow({
        where: { id: cobro.id },
      });

      const pago = await prisma.pago.findUniqueOrThrow({
        where: { cobroId: cobro.id },
      });

      const transaccion = await prisma.transaccionPago.findUniqueOrThrow({
        where: { id: iniciada.id },
      });

      expect(resultado.duplicado).toBe(false);
      expect(resultado.pagoId).toBe(pago.id);
      expect(resultado.estadoCobro).toBe('PAGADO');
      expect(actualizado.estado).toBe('PAGADO');
      expect(pago.medio).toBe(medio);
      expect(pago.valor.toFixed(2)).toBe('10000.00');
      expect(pago.referencia).toBe(iniciada.referencia);
      expect(pago.registradoPorId).toBe(usuarioId);
      expect(transaccion.estado).toBe('APROBADA');
      expect(transaccion.cobroActivoId).toBeNull();
      expect(transaccion.finalizadoEn).not.toBeNull();
      expect(transaccion.transaccionExternaId).toBe(
        solicitud.transaccionExternaId,
      );
    },
  );

  it.each(['RECHAZADA', 'ANULADA', 'ERROR'] as const)(
    'CP: finaliza una transaccion %s sin generar pago',
    async (estado) => {
      const { cobro, iniciada, solicitud } = await prepararConfirmacion();

      const resultado = await repositorioConfirmacion.confirmar({
        ...solicitud,
        estado,
      });

      expect(resultado.estado).toBe(estado);
      expect(resultado.pagoId).toBeNull();

      await verificarCobroPendiente(cobro.id);

      const persistida = await prisma.transaccionPago.findUniqueOrThrow({
        where: { id: iniciada.id },
      });

      expect(persistida.estado).toBe(estado);
      expect(persistida.cobroActivoId).toBeNull();
      expect(persistida.finalizadoEn).not.toBeNull();
    },
  );

  it('CP: conserva el intento activo mientras esta pendiente', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    const resultado = await repositorioConfirmacion.confirmar({
      ...solicitud,
      estado: 'PENDIENTE',
    });

    expect(resultado.pagoId).toBeNull();

    await verificarCobroPendiente(cobro.id);

    const persistida = await prisma.transaccionPago.findUniqueOrThrow({
      where: { id: iniciada.id },
    });

    expect(persistida.estado).toBe('PENDIENTE');
    expect(persistida.cobroActivoId).toBe(cobro.id);
    expect(persistida.finalizadoEn).toBeNull();
  });

  it('CP: permite pasar de pendiente a aprobada', async () => {
    const { cobro, solicitud } = await prepararConfirmacion();

    await repositorioConfirmacion.confirmar({
      ...solicitud,
      estado: 'PENDIENTE',
    });

    const resultado = await repositorioConfirmacion.confirmar(solicitud);

    expect(resultado.estadoCobro).toBe('PAGADO');

    expect(await prisma.pago.count({ where: { cobroId: cobro.id } })).toBe(1);
  });

  it('CP: conserva la idempotencia de la aprobacion', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    const primero = await repositorioConfirmacion.confirmar(solicitud);

    const segundo = await repositorioConfirmacion.confirmar(solicitud);

    expect(primero.duplicado).toBe(false);
    expect(segundo.duplicado).toBe(true);
    expect(segundo.pagoId).toBe(primero.pagoId);

    expect(await prisma.pago.count({ where: { cobroId: cobro.id } })).toBe(1);

    expect(
      await prisma.auditoria.count({
        where: {
          entidad: 'TransaccionPago',
          entidadId: iniciada.id,
          accion: 'CONFIRMAR_PAGO_DIGITAL',
        },
      }),
    ).toBe(1);
  });

  it('CP: rechaza un importe diferente', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    await expect(
      repositorioConfirmacion.confirmar({
        ...solicitud,
        valorEnCentavos: solicitud.valorEnCentavos + 100n,
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    await verificarSinConfirmacion(cobro.id, iniciada.id);
  });

  it('CP: rechaza una referencia inexistente', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    await expect(
      repositorioConfirmacion.confirmar({
        ...solicitud,
        referencia: randomUUID(),
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await verificarSinConfirmacion(cobro.id, iniciada.id);
  });

  it('CP: rechaza un evento de otro modo de pago', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    await expect(
      repositorioConfirmacion.confirmar({
        ...solicitud,
        modo: 'SANDBOX',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    await verificarSinConfirmacion(cobro.id, iniciada.id);
  });

  it('CP: impide reutilizar un identificador externo', async () => {
    const primero = await prepararConfirmacion();
    const segundo = await prepararConfirmacion();

    await repositorioConfirmacion.confirmar(primero.solicitud);

    await expect(
      repositorioConfirmacion.confirmar({
        ...segundo.solicitud,
        transaccionExternaId: primero.solicitud.transaccionExternaId,
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    await verificarSinConfirmacion(segundo.cobro.id, segundo.iniciada.id);
  });

  it('CP: impide modificar una aprobacion definitiva', async () => {
    const { cobro, solicitud } = await prepararConfirmacion();

    await repositorioConfirmacion.confirmar(solicitud);

    await expect(
      repositorioConfirmacion.confirmar({
        ...solicitud,
        estado: 'RECHAZADA',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(await prisma.pago.count({ where: { cobroId: cobro.id } })).toBe(1);
  });

  it('CP: dos aprobaciones simultaneas generan un solo pago', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    const resultados = await Promise.all([
      repositorioConfirmacion.confirmar(solicitud),
      repositorioConfirmacion.confirmar(solicitud),
    ]);

    expect(resultados[0].pagoId).toBe(resultados[1].pagoId);

    expect(resultados.filter((resultado) => !resultado.duplicado)).toHaveLength(
      1,
    );

    expect(await prisma.pago.count({ where: { cobroId: cobro.id } })).toBe(1);

    expect(
      await prisma.auditoria.count({
        where: {
          entidad: 'TransaccionPago',
          entidadId: iniciada.id,
          accion: 'CONFIRMAR_PAGO_DIGITAL',
        },
      }),
    ).toBe(1);
  });

  it('CP: efectivo y confirmacion digital no duplican el pago', async () => {
    const { cobro, solicitud } = await prepararConfirmacion();

    const resultados = await Promise.allSettled([
      repositorioConfirmacion.confirmar(solicitud),
      repositorioEfectivo.registrarEfectivo(solicitudEfectivo(cobro.id)),
    ]);

    expect(resultados[0].status).toBe('fulfilled');
    expect(resultados[1].status).toBe('rejected');

    expect(await prisma.pago.count({ where: { cobroId: cobro.id } })).toBe(1);

    const pago = await prisma.pago.findUniqueOrThrow({
      where: { cobroId: cobro.id },
    });

    expect(pago.medio).toBe('TARJETA');
  });

  it('CP: revierte toda la operacion si falla la relacion del usuario', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    await expect(
      repositorioConfirmacion.confirmar({
        ...solicitud,
        procesadoPorId: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'P2003' });

    await verificarSinConfirmacion(cobro.id, iniciada.id);
  });

  it('CP: rechaza aprobar una transaccion MOCK expirada', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    await prisma.transaccionPago.update({
      where: { id: iniciada.id },
      data: {
        expiraEn: new Date(Date.now() - 60000),
      },
    });

    await expect(
      repositorioConfirmacion.confirmar(solicitud),
    ).rejects.toBeInstanceOf(ConflictException);

    await verificarSinConfirmacion(cobro.id, iniciada.id);
  });

  it('CP: procesa la expiracion de un intento con medio seleccionado', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    await repositorioConfirmacion.confirmar({
      ...solicitud,
      estado: 'PENDIENTE',
    });

    await prisma.transaccionPago.update({
      where: { id: iniciada.id },
      data: {
        expiraEn: new Date(Date.now() - 60000),
      },
    });

    const resultado = await repositorioConfirmacion.confirmar({
      ...solicitud,
      estado: 'EXPIRADA',
    });

    expect(resultado.estado).toBe('EXPIRADA');
    expect(resultado.pagoId).toBeNull();

    await verificarCobroPendiente(cobro.id);

    const persistida = await prisma.transaccionPago.findUniqueOrThrow({
      where: { id: iniciada.id },
    });

    expect(persistida.cobroActivoId).toBeNull();
    expect(persistida.finalizadoEn).not.toBeNull();
  });

  it('CP: permite un nuevo intento despues de un rechazo', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    await repositorioConfirmacion.confirmar({
      ...solicitud,
      estado: 'RECHAZADA',
    });

    const nuevo = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id, 'MOCK'),
    );

    expect(nuevo.id).not.toBe(iniciada.id);
    expect(nuevo.estado).toBe('INICIADA');

    await verificarCobroPendiente(cobro.id);
  });

  it('CP: permite efectivo despues de un rechazo digital', async () => {
    const { cobro, solicitud } = await prepararConfirmacion();

    await repositorioConfirmacion.confirmar({
      ...solicitud,
      estado: 'RECHAZADA',
    });

    const pago = await repositorioEfectivo.registrarEfectivo(
      solicitudEfectivo(cobro.id),
    );

    expect(pago.estadoCobro).toBe('PAGADO');
    expect(pago.medio).toBe('EFECTIVO');

    expect(await prisma.pago.count({ where: { cobroId: cobro.id } })).toBe(1);
  });

  it('CP: conserva la auditoria completa de la confirmacion', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    const resultado = await repositorioConfirmacion.confirmar(solicitud);

    const auditorias = await prisma.auditoria.findMany({
      where: {
        entidad: 'TransaccionPago',
        entidadId: iniciada.id,
        accion: 'CONFIRMAR_PAGO_DIGITAL',
      },
    });

    expect(auditorias).toHaveLength(1);
    expect(auditorias[0].usuarioId).toBe(usuarioId);

    expect(auditorias[0].datosAnteriores).toMatchObject({
      estado: 'INICIADA',
      estadoCobro: 'PENDIENTE',
    });

    expect(auditorias[0].datosNuevos).toMatchObject({
      cobroId: cobro.id,
      pagoId: resultado.pagoId,
      estado: 'APROBADA',
      estadoCobro: 'PAGADO',
      modo: 'MOCK',
      medio: 'TARJETA',
      valorEnCentavos: '1000000',
      moneda: 'COP',
      referencia: solicitud.referencia,
      transaccionExternaId: solicitud.transaccionExternaId,
    });
  });

  async function vencerIntento(transaccionId: string) {
    await prisma.transaccionPago.update({
      where: { id: transaccionId },
      data: {
        expiraEn: new Date(Date.now() - 60000),
      },
    });
  }

  it('EXP-01: recupera un checkout abandonado sin medio de pago', async () => {
    const { cobro, iniciada } = await prepararConfirmacion();

    await vencerIntento(iniciada.id);

    const nuevo = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id, 'MOCK'),
    );

    const anterior = await prisma.transaccionPago.findUniqueOrThrow({
      where: { id: iniciada.id },
    });

    expect(nuevo.id).not.toBe(iniciada.id);
    expect(nuevo.estado).toBe('INICIADA');
    expect(anterior.estado).toBe('EXPIRADA');
    expect(anterior.medio).toBeNull();
    expect(anterior.transaccionExternaId).toBeNull();
    expect(anterior.cobroActivoId).toBeNull();
    expect(anterior.finalizadoEn).not.toBeNull();

    await verificarCobroPendiente(cobro.id);

    expect(
      await prisma.auditoria.count({
        where: {
          entidadId: iniciada.id,
          accion: 'EXPIRAR_TRANSACCION_DIGITAL',
        },
      }),
    ).toBe(1);
  });

  it('EXP-02: permite efectivo despues de vencer un checkout MOCK', async () => {
    const { cobro, iniciada } = await prepararConfirmacion();

    await vencerIntento(iniciada.id);

    const pago = await repositorioEfectivo.registrarEfectivo(
      solicitudEfectivo(cobro.id),
    );

    expect(pago.estadoCobro).toBe('PAGADO');
    expect(pago.medio).toBe('EFECTIVO');

    const anterior = await prisma.transaccionPago.findUniqueOrThrow({
      where: { id: iniciada.id },
    });

    expect(anterior.estado).toBe('EXPIRADA');
    expect(anterior.cobroActivoId).toBeNull();

    expect(
      await prisma.pago.count({
        where: { cobroId: cobro.id },
      }),
    ).toBe(1);
  });

  it('EXP-03: conserva bloqueado un intento SANDBOX vencido', async () => {
    const cobro = await crearCobro();

    const iniciada = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id, 'SANDBOX'),
    );

    await vencerIntento(iniciada.id);

    await expect(
      repositorioDigital.iniciar(solicitudDigital(cobro.id, 'SANDBOX')),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      repositorioEfectivo.registrarEfectivo(solicitudEfectivo(cobro.id)),
    ).rejects.toBeInstanceOf(ConflictException);

    await verificarSinConfirmacion(cobro.id, iniciada.id);
  });

  it('EXP-04: recuperaciones simultaneas conservan un intento activo', async () => {
    const { cobro, iniciada } = await prepararConfirmacion();

    await vencerIntento(iniciada.id);

    const resultados = await Promise.all([
      repositorioDigital.iniciar(solicitudDigital(cobro.id, 'MOCK')),
      repositorioDigital.iniciar(solicitudDigital(cobro.id, 'MOCK')),
    ]);

    expect(resultados[0].id).toBe(resultados[1].id);
    expect(resultados[0].id).not.toBe(iniciada.id);

    expect(
      await prisma.transaccionPago.count({
        where: { cobroActivoId: cobro.id },
      }),
    ).toBe(1);

    expect(
      await prisma.auditoria.count({
        where: {
          entidadId: iniciada.id,
          accion: 'EXPIRAR_TRANSACCION_DIGITAL',
        },
      }),
    ).toBe(1);

    await verificarCobroPendiente(cobro.id);
  });

  it('EXP-05: rechaza una aprobacion tardia del intento recuperado', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    await vencerIntento(iniciada.id);

    const nuevo = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id, 'MOCK'),
    );

    await expect(
      repositorioConfirmacion.confirmar(solicitud),
    ).rejects.toBeInstanceOf(ConflictException);

    const persistida = await prisma.transaccionPago.findUniqueOrThrow({
      where: { id: nuevo.id },
    });

    expect(persistida.estado).toBe('INICIADA');
    expect(persistida.cobroActivoId).toBe(cobro.id);

    await verificarCobroPendiente(cobro.id);
  });

  it('EXP-06: conserva el medio y el identificador al expirar', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    await repositorioConfirmacion.confirmar({
      ...solicitud,
      estado: 'PENDIENTE',
    });

    await vencerIntento(iniciada.id);

    await repositorioDigital.iniciar(solicitudDigital(cobro.id, 'MOCK'));

    const anterior = await prisma.transaccionPago.findUniqueOrThrow({
      where: { id: iniciada.id },
    });

    expect(anterior.estado).toBe('EXPIRADA');
    expect(anterior.medio).toBe('TARJETA');
    expect(anterior.transaccionExternaId).toBe(solicitud.transaccionExternaId);
    expect(anterior.cobroActivoId).toBeNull();

    await verificarCobroPendiente(cobro.id);
  });

  it('EXP-07: rechaza una moneda diferente a COP', async () => {
    const { cobro, iniciada, solicitud } = await prepararConfirmacion();

    await expect(
      repositorioConfirmacion.confirmar({
        ...solicitud,
        moneda: 'USD',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await verificarSinConfirmacion(cobro.id, iniciada.id);
  });

  it('EXP-08: revierte la expiracion si falla la auditoria', async () => {
    const { cobro, iniciada } = await prepararConfirmacion();

    await vencerIntento(iniciada.id);

    await expect(
      repositorioDigital.iniciar({
        ...solicitudDigital(cobro.id, 'MOCK'),
        iniciadoPorId: randomUUID(),
      }),
    ).rejects.toMatchObject({
      code: 'P2003',
    });

    await verificarSinConfirmacion(cobro.id, iniciada.id);

    expect(
      await prisma.transaccionPago.count({
        where: { cobroId: cobro.id },
      }),
    ).toBe(1);
  });
});
