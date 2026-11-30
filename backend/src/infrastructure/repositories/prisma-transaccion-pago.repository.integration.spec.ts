import { ConflictException, NotFoundException } from '@nestjs/common';

import { PrismaClient } from '@prisma/client';
import type { ModoPago } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { PrismaService } from '../database/prisma.service';

import { PrismaTransaccionPagoRepository } from './prisma-transaccion-pago.repository';

import { PrismaPagoRepository } from './prisma-pago.repository';

describe('Pagos digitales (integracion PostgreSQL - ACT-021)', () => {
  let prisma: PrismaClient;

  let repositorioDigital: PrismaTransaccionPagoRepository;
  let repositorioEfectivo: PrismaPagoRepository;

  let baseVerificada = false;

  const prefijo = `ACT021-${randomUUID()}`;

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

    repositorioDigital = new PrismaTransaccionPagoRepository(
      prisma as PrismaService,
    );

    repositorioEfectivo = new PrismaPagoRepository(prisma as PrismaService);

    await prisma.usuario.create({
      data: {
        id: usuarioId,
        nombre: 'Operador pruebas ACT-021',
        email: `${randomUUID()}@act021.test`,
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

  it('INT-01: persiste un intento digital correctamente', async () => {
    const cobro = await crearCobro();
    const solicitud = solicitudDigital(cobro.id);

    const resultado = await repositorioDigital.iniciar(solicitud);

    const persistida = await prisma.transaccionPago.findUniqueOrThrow({
      where: { id: resultado.id },
    });

    expect(persistida.cobroId).toBe(cobro.id);
    expect(persistida.cobroActivoId).toBe(cobro.id);
    expect(persistida.proveedor).toBe('WOMPI');
    expect(persistida.modo).toBe('SANDBOX');
    expect(resultado.modo).toBe('SANDBOX');
    expect(persistida.estado).toBe('INICIADA');
    expect(persistida.referencia).toBe(solicitud.referencia);
    expect(persistida.iniciadoPorId).toBe(usuarioId);
    expect(persistida.valorEnCentavos).toBe(1000000n);
    expect(persistida.moneda).toBe('COP');
    expect(persistida.expiraEn).toEqual(solicitud.expiraEn);
    expect(persistida.transaccionExternaId).toBeNull();
  });

  it('INT-02: consulta una transaccion persistida', async () => {
    const cobro = await crearCobro();

    const iniciada = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id),
    );

    const consultada = await repositorioDigital.consultarPorId(iniciada.id);

    expect(consultada).toMatchObject({
      id: iniciada.id,
      cobroId: cobro.id,
      referencia: iniciada.referencia,
      proveedor: 'WOMPI',
      modo: 'SANDBOX',
      estado: 'INICIADA',
      estadoCobro: 'PENDIENTE',
      valorEnCentavos: 1000000n,
      moneda: 'COP',
      transaccionExternaId: null,
      medio: null,
      finalizadoEn: null,
    });
  });

  it('INT-03: devuelve null si la transaccion no existe', async () => {
    await expect(
      repositorioDigital.consultarPorId(randomUUID()),
    ).resolves.toBeNull();
  });

  it('INT-04: rechaza un cobro inexistente', async () => {
    await expect(
      repositorioDigital.iniciar(solicitudDigital(randomUUID())),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('INT-05: rechaza un cobro en estado PAGADO', async () => {
    const cobro = await crearCobro();

    await prisma.cobro.update({
      where: { id: cobro.id },
      data: { estado: 'PAGADO' },
    });

    await expect(
      repositorioDigital.iniciar(solicitudDigital(cobro.id)),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(
      await prisma.transaccionPago.count({
        where: { cobroId: cobro.id },
      }),
    ).toBe(0);
  });

  it.each([
    ['INT-06', 'ANULADO'],
    ['INT-07', 'VENCIDO'],
  ] as const)('%s: rechaza un cobro en estado %s', async (_id, estado) => {
    const cobro = await crearCobro(estado);

    await expect(
      repositorioDigital.iniciar(solicitudDigital(cobro.id)),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(
      await prisma.transaccionPago.count({
        where: { cobroId: cobro.id },
      }),
    ).toBe(0);
  });

  it('INT-08: conserva la precision monetaria', async () => {
    const cobro = await crearCobro('PENDIENTE', '12345.67');

    const resultado = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id),
    );

    expect(resultado.valorEnCentavos).toBe(1234567n);

    const persistida = await prisma.transaccionPago.findUniqueOrThrow({
      where: { id: resultado.id },
    });

    expect(persistida.valorEnCentavos).toBe(1234567n);
  });

  it('INT-09: reutiliza un intento digital activo', async () => {
    const cobro = await crearCobro();

    const primero = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id),
    );

    const segundo = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id),
    );

    expect(segundo.id).toBe(primero.id);
    expect(segundo.referencia).toBe(primero.referencia);
    expect(segundo.expiraEn).toEqual(primero.expiraEn);

    expect(
      await prisma.transaccionPago.count({
        where: { cobroId: cobro.id },
      }),
    ).toBe(1);
  });

  it('INT-10: dos inicios simultaneos conservan un solo intento', async () => {
    const cobro = await crearCobro();

    const resultados = await Promise.all([
      repositorioDigital.iniciar(solicitudDigital(cobro.id)),

      repositorioDigital.iniciar(solicitudDigital(cobro.id)),
    ]);

    expect(resultados[0].id).toBe(resultados[1].id);

    expect(resultados[0].referencia).toBe(resultados[1].referencia);

    expect(
      await prisma.transaccionPago.count({
        where: { cobroId: cobro.id },
      }),
    ).toBe(1);

    await verificarCobroPendiente(cobro.id);
  });

  it('INT-11: bloquea efectivo con un intento digital activo', async () => {
    const cobro = await crearCobro();

    await repositorioDigital.iniciar(solicitudDigital(cobro.id));

    await expect(
      repositorioEfectivo.registrarEfectivo(solicitudEfectivo(cobro.id)),
    ).rejects.toBeInstanceOf(ConflictException);

    await verificarCobroPendiente(cobro.id);
  });

  it('INT-12: bloquea digital despues de pagar en efectivo', async () => {
    const cobro = await crearCobro();

    await repositorioEfectivo.registrarEfectivo(solicitudEfectivo(cobro.id));

    await expect(
      repositorioDigital.iniciar(solicitudDigital(cobro.id)),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(
      await prisma.transaccionPago.count({
        where: { cobroId: cobro.id },
      }),
    ).toBe(0);

    expect(
      await prisma.pago.count({
        where: { cobroId: cobro.id },
      }),
    ).toBe(1);
  });

  it('INT-13: efectivo y digital simultaneos son excluyentes', async () => {
    // Repetimos el escenario para comprobar diferentes
    // posibles ordenes de ejecucion de las transacciones.
    for (let intento = 0; intento < 10; intento++) {
      const cobro = await crearCobro();

      const resultados = await Promise.allSettled([
        repositorioEfectivo.registrarEfectivo(solicitudEfectivo(cobro.id)),

        repositorioDigital.iniciar(solicitudDigital(cobro.id)),
      ]);

      const exitosos = resultados.filter(
        (resultado) => resultado.status === 'fulfilled',
      );

      const rechazados = resultados.filter(
        (resultado): resultado is PromiseRejectedResult =>
          resultado.status === 'rejected',
      );

      expect(exitosos).toHaveLength(1);
      expect(rechazados).toHaveLength(1);

      expect(rechazados[0].reason).toBeInstanceOf(ConflictException);

      const pagos = await prisma.pago.count({
        where: { cobroId: cobro.id },
      });

      const activas = await prisma.transaccionPago.count({
        where: { cobroActivoId: cobro.id },
      });

      const actualizado = await prisma.cobro.findUniqueOrThrow({
        where: { id: cobro.id },
      });

      expect(pagos + activas).toBe(1);

      if (resultados[0].status === 'fulfilled') {
        expect(pagos).toBe(1);
        expect(activas).toBe(0);
        expect(actualizado.estado).toBe('PAGADO');
      } else {
        expect(pagos).toBe(0);
        expect(activas).toBe(1);
        expect(actualizado.estado).toBe('PENDIENTE');
      }
    }
  });

  it('INT-14: conserva bloqueado un intento expirado sin conciliar', async () => {
    const cobro = await crearCobro();

    const iniciada = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id),
    );

    await prisma.transaccionPago.update({
      where: { id: iniciada.id },
      data: {
        expiraEn: new Date(Date.now() - 60000),
      },
    });

    await expect(
      repositorioDigital.iniciar(solicitudDigital(cobro.id)),
    ).rejects.toBeInstanceOf(ConflictException);

    await expect(
      repositorioEfectivo.registrarEfectivo(solicitudEfectivo(cobro.id)),
    ).rejects.toBeInstanceOf(ConflictException);

    const persistida = await prisma.transaccionPago.findUniqueOrThrow({
      where: { id: iniciada.id },
    });

    expect(persistida.cobroActivoId).toBe(cobro.id);

    await verificarCobroPendiente(cobro.id);
  });

  it('INT-15: revierte el intento si el usuario no existe', async () => {
    const cobro = await crearCobro();

    await expect(
      repositorioDigital.iniciar({
        ...solicitudDigital(cobro.id),
        iniciadoPorId: randomUUID(),
      }),
    ).rejects.toMatchObject({
      code: 'P2003',
    });

    expect(
      await prisma.transaccionPago.count({
        where: { cobroId: cobro.id },
      }),
    ).toBe(0);

    await verificarCobroPendiente(cobro.id);
  });

  it('INT-16: iniciar un checkout no confirma el pago', async () => {
    const cobro = await crearCobro();

    const iniciada = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id),
    );

    expect(iniciada.estado).toBe('INICIADA');

    await verificarCobroPendiente(cobro.id);

    const consultada = await repositorioDigital.consultarPorId(iniciada.id);

    expect(consultada?.estado).toBe('INICIADA');
    expect(consultada?.estadoCobro).toBe('PENDIENTE');

    expect(
      await prisma.auditoria.count({
        where: {
          usuarioId,
          accion: 'REGISTRAR_PAGO_EFECTIVO',
          datosNuevos: {
            path: ['cobroId'],
            equals: cobro.id,
          },
        },
      }),
    ).toBe(0);
  });
  it('INT-17: persiste y consulta una transaccion MOCK', async () => {
    const cobro = await crearCobro();

    const iniciada = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id, 'MOCK'),
    );

    const persistida = await prisma.transaccionPago.findUniqueOrThrow({
      where: { id: iniciada.id },
    });

    const consultada = await repositorioDigital.consultarPorId(iniciada.id);

    expect(iniciada.modo).toBe('MOCK');
    expect(persistida.modo).toBe('MOCK');
    expect(consultada?.modo).toBe('MOCK');

    expect(persistida.proveedor).toBe('WOMPI');
    expect(persistida.estado).toBe('INICIADA');
    expect(persistida.cobroActivoId).toBe(cobro.id);

    await verificarCobroPendiente(cobro.id);
  });

  it('INT-18: reutiliza un intento MOCK vigente', async () => {
    const cobro = await crearCobro();

    const primero = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id, 'MOCK'),
    );

    const segundo = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id, 'MOCK'),
    );

    expect(segundo.id).toBe(primero.id);
    expect(segundo.referencia).toBe(primero.referencia);
    expect(segundo.expiraEn).toEqual(primero.expiraEn);
    expect(segundo.modo).toBe('MOCK');

    expect(
      await prisma.transaccionPago.count({
        where: { cobroId: cobro.id },
      }),
    ).toBe(1);

    await verificarCobroPendiente(cobro.id);
  });

  it('INT-19: bloquea SANDBOX cuando existe un intento MOCK', async () => {
    const cobro = await crearCobro();

    const iniciada = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id, 'MOCK'),
    );

    await expect(
      repositorioDigital.iniciar(solicitudDigital(cobro.id, 'SANDBOX')),
    ).rejects.toBeInstanceOf(ConflictException);

    const persistidas = await prisma.transaccionPago.findMany({
      where: { cobroId: cobro.id },
    });

    expect(persistidas).toHaveLength(1);
    expect(persistidas[0].id).toBe(iniciada.id);
    expect(persistidas[0].modo).toBe('MOCK');

    await verificarCobroPendiente(cobro.id);
  });

  it('INT-20: bloquea MOCK cuando existe un intento SANDBOX', async () => {
    const cobro = await crearCobro();

    const iniciada = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id, 'SANDBOX'),
    );

    await expect(
      repositorioDigital.iniciar(solicitudDigital(cobro.id, 'MOCK')),
    ).rejects.toBeInstanceOf(ConflictException);

    const persistidas = await prisma.transaccionPago.findMany({
      where: { cobroId: cobro.id },
    });

    expect(persistidas).toHaveLength(1);
    expect(persistidas[0].id).toBe(iniciada.id);
    expect(persistidas[0].modo).toBe('SANDBOX');

    await verificarCobroPendiente(cobro.id);
  });

  it('INT-21: MOCK y SANDBOX simultaneos conservan un solo intento', async () => {
    for (let intento = 0; intento < 10; intento++) {
      const cobro = await crearCobro();

      const resultados = await Promise.allSettled([
        repositorioDigital.iniciar(solicitudDigital(cobro.id, 'MOCK')),
        repositorioDigital.iniciar(solicitudDigital(cobro.id, 'SANDBOX')),
      ]);

      const exitosos = resultados.filter(
        (resultado) => resultado.status === 'fulfilled',
      );

      const rechazados = resultados.filter(
        (resultado): resultado is PromiseRejectedResult =>
          resultado.status === 'rejected',
      );

      expect(exitosos).toHaveLength(1);
      expect(rechazados).toHaveLength(1);

      expect(rechazados[0].reason).toBeInstanceOf(ConflictException);

      const persistidas = await prisma.transaccionPago.findMany({
        where: { cobroId: cobro.id },
      });

      expect(persistidas).toHaveLength(1);
      expect(persistidas[0].cobroActivoId).toBe(cobro.id);

      const modoGanador =
        resultados[0].status === 'fulfilled' ? 'MOCK' : 'SANDBOX';

      expect(persistidas[0].modo).toBe(modoGanador);

      await verificarCobroPendiente(cobro.id);
    }
  });

  it('INT-22: un intento MOCK activo bloquea el pago en efectivo', async () => {
    const cobro = await crearCobro();

    const iniciada = await repositorioDigital.iniciar(
      solicitudDigital(cobro.id, 'MOCK'),
    );

    await expect(
      repositorioEfectivo.registrarEfectivo(solicitudEfectivo(cobro.id)),
    ).rejects.toBeInstanceOf(ConflictException);

    const persistida = await prisma.transaccionPago.findUniqueOrThrow({
      where: { id: iniciada.id },
    });

    expect(persistida.modo).toBe('MOCK');
    expect(persistida.estado).toBe('INICIADA');
    expect(persistida.cobroActivoId).toBe(cobro.id);

    await verificarCobroPendiente(cobro.id);
  });
});
