import {
  ConflictException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import request from 'supertest';
import type { Server } from 'node:http';

import { ConfirmacionPagosMockController } from '../src/presentation/http/controllers/confirmacion-pagos-mock.controller';
import { AutenticacionGuard } from '../src/presentation/http/auth/autenticacion.guard';
import { ConfirmarPagoMockUseCase } from '../src/application/pagos/confirmar-pago-mock.use-case';
import {
  TRANSACCION_PAGO_REPOSITORY,
  type TransaccionPagoRepository,
} from '../src/application/pagos/transaccion-pago.repository';
import {
  CONFIRMACION_PAGO_REPOSITORY,
  type ConfirmacionPagoRepository,
  type ResultadoConfirmacionPago,
} from '../src/application/pagos/confirmacion-pago.repository';
import { FIRMA_CHECKOUT_MOCK } from '../src/application/pagos/firma-checkout-mock.port';
import { FirmaCheckoutMockService } from '../src/infrastructure/pagos/firma-checkout-mock.service';

describe('Confirmacion de pagos MOCK (E2E - PARQ-52)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let firmas: FirmaCheckoutMockService;

  const usuarioId = '550e8400-e29b-41d4-a716-446655440001';
  const transaccionId = '550e8400-e29b-41d4-a716-446655440002';
  const cobroId = '550e8400-e29b-41d4-a716-446655440003';
  const pagoId = '550e8400-e29b-41d4-a716-446655440004';

  const ruta = `/api/pagos/digital/${transaccionId}/confirmar-mock`;

  const configuracion: Record<string, string> = {};

  const transaccion: NonNullable<
    Awaited<ReturnType<TransaccionPagoRepository['consultarPorId']>>
  > = {
    id: transaccionId,
    cobroId,
    proveedor: 'WOMPI',
    modo: 'MOCK',
    referencia: 'PARQ-E2E-052',
    transaccionExternaId: null,
    estado: 'INICIADA',
    medio: null,
    valorEnCentavos: 800000n,
    moneda: 'COP',
    creadoEn: new Date('2030-01-01T12:00:00Z'),
    actualizadoEn: new Date('2030-01-01T12:00:00Z'),
    expiraEn: new Date('2030-01-01T12:15:00Z'),
    finalizadoEn: null,
    estadoCobro: 'PENDIENTE',
  };

  const resultado: ResultadoConfirmacionPago = {
    transaccionId,
    cobroId,
    pagoId,
    referencia: transaccion.referencia,
    modo: 'MOCK',
    estado: 'APROBADA',
    estadoCobro: 'PAGADO',
    medio: 'TARJETA',
    duplicado: false,
  };

  const consultarPorId = jest.fn<
    ReturnType<TransaccionPagoRepository['consultarPorId']>,
    Parameters<TransaccionPagoRepository['consultarPorId']>
  >();

  const confirmar = jest.fn<
    ReturnType<ConfirmacionPagoRepository['confirmar']>,
    Parameters<ConfirmacionPagoRepository['confirmar']>
  >();

  let solicitud: {
    firma: string;
    medio: string;
    estado: string;
  };

  beforeAll(async () => {
    const modulo: TestingModule = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: 'clave-exclusiva-e2e-parq-52',
        }),
      ],
      controllers: [ConfirmacionPagosMockController],
      providers: [
        Reflector,
        AutenticacionGuard,
        ConfirmarPagoMockUseCase,
        FirmaCheckoutMockService,
        {
          provide: ConfigService,
          useValue: {
            get: (clave: string, defecto?: unknown): unknown =>
              configuracion[clave] ?? defecto,
          },
        },
        {
          provide: FIRMA_CHECKOUT_MOCK,
          useExisting: FirmaCheckoutMockService,
        },
        {
          provide: TRANSACCION_PAGO_REPOSITORY,
          useValue: {
            consultarPorId,
            iniciar: jest.fn(),
          },
        },
        {
          provide: CONFIRMACION_PAGO_REPOSITORY,
          useValue: {
            confirmar,
          },
        },
      ],
    }).compile();

    app = modulo.createNestApplication();
    app.setGlobalPrefix('api');

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );

    await app.init();

    jwt = modulo.get(JwtService);
    firmas = modulo.get(FirmaCheckoutMockService);
  });

  beforeEach(() => {
    jest.resetAllMocks();

    Object.assign(configuracion, {
      NODE_ENV: 'test',
      WOMPI_ENABLED: 'true',
      WOMPI_MODE: 'MOCK',
      WOMPI_MOCK_SECRET: 'secreto-exclusivo-pruebas-parq-52',
    });

    consultarPorId.mockResolvedValue(transaccion);
    confirmar.mockResolvedValue(resultado);

    solicitud = {
      firma: firmas.generarFirma({
        referencia: transaccion.referencia,
        valorEnCentavos: transaccion.valorEnCentavos,
        moneda: transaccion.moneda,
        expiraEn: transaccion.expiraEn,
      }),
      medio: 'TARJETA',
      estado: 'APROBADA',
    };
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  function autorizacion(rol = 'OPERADOR'): string {
    return `Bearer ${jwt.sign({
      sub: usuarioId,
      email: 'operador@pruebas.test',
      rol,
    })}`;
  }

  function enviar(cuerpo: object = solicitud) {
    return request(app.getHttpServer() as Server)
      .post(ruta)
      .set('Authorization', autorizacion())
      .send(cuerpo);
  }

  it('E2E-01: rechaza solicitudes sin token', async () => {
    await request(app.getHttpServer() as Server)
      .post(ruta)
      .send(solicitud)
      .expect(401);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-02: rechaza tokens invalidos', async () => {
    await request(app.getHttpServer() as Server)
      .post(ruta)
      .set('Authorization', 'Bearer token-invalido')
      .send(solicitud)
      .expect(401);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-03: rechaza roles no autorizados', async () => {
    await request(app.getHttpServer() as Server)
      .post(ruta)
      .set('Authorization', autorizacion('ROL_NO_AUTORIZADO'))
      .send(solicitud)
      .expect(403);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it.each(['ADMINISTRADOR', 'OPERADOR'])(
    'E2E-04: permite confirmar al rol %s',
    async (rol) => {
      const respuesta = await request(app.getHttpServer() as Server)
        .post(ruta)
        .set('Authorization', autorizacion(rol))
        .send(solicitud)
        .expect(200);

      expect(respuesta.body).toEqual(resultado);

      expect(confirmar).toHaveBeenCalledWith({
        referencia: transaccion.referencia,
        transaccionExternaId: `MOCK-${transaccionId}`,
        modo: 'MOCK',
        estado: 'APROBADA',
        medio: 'TARJETA',
        valorEnCentavos: 800000n,
        moneda: 'COP',
        procesadoPorId: usuarioId,
      });
    },
  );

  it('E2E-05: rechaza un UUID invalido', async () => {
    await request(app.getHttpServer() as Server)
      .post('/api/pagos/digital/uuid-invalido/confirmar-mock')
      .set('Authorization', autorizacion())
      .send(solicitud)
      .expect(400);

    expect(consultarPorId).not.toHaveBeenCalled();
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-06: rechaza una firma ausente', async () => {
    await enviar({
      medio: 'TARJETA',
      estado: 'APROBADA',
    }).expect(400);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-07: rechaza una firma con formato invalido', async () => {
    await enviar({
      ...solicitud,
      firma: 'firma-invalida',
    }).expect(400);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-08: rechaza una firma criptografica manipulada', async () => {
    const firmaManipulada =
      (solicitud.firma[0] === 'a' ? 'b' : 'a') + solicitud.firma.slice(1);

    await enviar({
      ...solicitud,
      firma: firmaManipulada,
    }).expect(401);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-09: rechaza un medio no digital', async () => {
    await enviar({
      ...solicitud,
      medio: 'EFECTIVO',
    }).expect(400);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-10: rechaza un estado invalido', async () => {
    await enviar({
      ...solicitud,
      estado: 'PAGADO',
    }).expect(400);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-11: rechaza una transaccion inexistente', async () => {
    consultarPorId.mockResolvedValueOnce(null);

    await enviar().expect(404);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-12: rechaza una transaccion SANDBOX', async () => {
    consultarPorId.mockResolvedValueOnce({
      ...transaccion,
      modo: 'SANDBOX',
    });

    await enviar().expect(409);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-13: bloquea la simulacion deshabilitada', async () => {
    configuracion.WOMPI_ENABLED = 'false';

    await enviar().expect(503);

    expect(consultarPorId).not.toHaveBeenCalled();
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-14: bloquea la simulacion en produccion', async () => {
    configuracion.NODE_ENV = 'production';

    await enviar().expect(403);

    expect(consultarPorId).not.toHaveBeenCalled();
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-15: bloquea la confirmacion en modo SANDBOX', async () => {
    configuracion.WOMPI_MODE = 'SANDBOX';

    await enviar().expect(503);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-16: bloquea la operacion sin secreto configurado', async () => {
    configuracion.WOMPI_MOCK_SECRET = '';

    await enviar().expect(503);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it.each(['TARJETA', 'PSE', 'NEQUI'] as const)(
    'E2E-17: confirma un pago mediante %s',
    async (medio) => {
      confirmar.mockResolvedValueOnce({
        ...resultado,
        medio,
      });

      const respuesta = await enviar({
        ...solicitud,
        medio,
      }).expect(200);

      expect(respuesta.body).toMatchObject({
        medio,
        estado: 'APROBADA',
        estadoCobro: 'PAGADO',
      });

      expect(confirmar.mock.calls[0][0].medio).toBe(medio);
    },
  );

  it.each(['RECHAZADA', 'ANULADA', 'PENDIENTE', 'ERROR'] as const)(
    'E2E-18: procesa el estado %s sin aprobar el cobro',
    async (estado) => {
      confirmar.mockResolvedValueOnce({
        ...resultado,
        estado,
        estadoCobro: 'PENDIENTE',
        pagoId: null,
      });

      const respuesta = await enviar({
        ...solicitud,
        estado,
      }).expect(200);

      expect(respuesta.body).toMatchObject({
        estado,
        estadoCobro: 'PENDIENTE',
        pagoId: null,
      });

      expect(confirmar.mock.calls[0][0].estado).toBe(estado);
    },
  );

  it('E2E-19: conserva el indicador de confirmacion duplicada', async () => {
    confirmar.mockResolvedValueOnce({
      ...resultado,
      duplicado: true,
    });

    const respuesta = await enviar().expect(200);

    expect(respuesta.body).toMatchObject({
      pagoId,
      duplicado: true,
    });
  });

  it('E2E-20: devuelve conflicto ante una aprobacion vencida', async () => {
    confirmar.mockRejectedValueOnce(
      new ConflictException('La transaccion ha expirado'),
    );

    await enviar().expect(409);
  });

  it('E2E-21: ignora datos financieros y usuario manipulados', async () => {
    await enviar({
      ...solicitud,
      referencia: 'REFERENCIA-MANIPULADA',
      valorEnCentavos: '1',
      moneda: 'USD',
      procesadoPorId: 'usuario-manipulado',
      modo: 'SANDBOX',
    }).expect(200);

    expect(confirmar).toHaveBeenCalledWith({
      referencia: transaccion.referencia,
      transaccionExternaId: `MOCK-${transaccionId}`,
      modo: 'MOCK',
      estado: 'APROBADA',
      medio: 'TARJETA',
      valorEnCentavos: 800000n,
      moneda: 'COP',
      procesadoPorId: usuarioId,
    });
  });

  it('E2E-22: rechaza una firma asociada a otro importe', async () => {
    consultarPorId.mockResolvedValueOnce({
      ...transaccion,
      valorEnCentavos: 100n,
    });

    await enviar().expect(401);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-23: rechaza una firma asociada a otra referencia', async () => {
    consultarPorId.mockResolvedValueOnce({
      ...transaccion,
      referencia: 'OTRA-REFERENCIA',
    });

    await enviar().expect(401);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-24: rechaza una firma asociada a otra moneda', async () => {
    consultarPorId.mockResolvedValueOnce({
      ...transaccion,
      moneda: 'USD',
    });

    await enviar().expect(401);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('E2E-25: rechaza una firma asociada a otra expiracion', async () => {
    consultarPorId.mockResolvedValueOnce({
      ...transaccion,
      expiraEn: new Date('2030-01-01T13:00:00Z'),
    });

    await enviar().expect(401);

    expect(confirmar).not.toHaveBeenCalled();
  });
});
