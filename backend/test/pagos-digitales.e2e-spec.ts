import {
  BadRequestException,
  ConflictException,
  INestApplication,
  NotFoundException,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';

import { Test, TestingModule } from '@nestjs/testing';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';

import request from 'supertest';
import type { Server } from 'node:http';

import { PagosDigitalesController } from '../src/presentation/http/controllers/pagos-digitales.controller';

import { AutenticacionGuard } from '../src/presentation/http/auth/autenticacion.guard';

import { IniciarPagoDigitalUseCase } from '../src/application/pagos/iniciar-pago-digital.use-case';

import { ConsultarPagoDigitalUseCase } from '../src/application/pagos/consultar-pago-digital.use-case';

describe('PagosDigitalesController (E2E - ACT-021)', () => {
  let app: INestApplication;
  let jwt: JwtService;

  const iniciarPago = jest.fn();
  const consultarPago = jest.fn();

  const cobroId = '550e8400-e29b-41d4-a716-446655440000';
  const usuarioId = '550e8400-e29b-41d4-a716-446655440001';
  const transaccionId = '550e8400-e29b-41d4-a716-446655440002';

  const rutaInicio = '/api/pagos/digital/iniciar';

  const rutaConsulta = `/api/pagos/digital/${transaccionId}`;

  const solicitud = {
    cobroId,
  };

  const respuestaInicio = {
    transaccionId,
    cobroId,
    proveedor: 'WOMPI',
    modo: 'SANDBOX',
    referencia: 'PARQ-PRUEBA-001',
    estado: 'INICIADA',
    valorEnCentavos: '800000',
    moneda: 'COP',
    urlCheckout: 'https://checkout.wompi.co/p/?reference=PARQ-PRUEBA-001',
    expiraEn: '2026-11-29T19:15:00.000Z',
  };

  const respuestaConsulta = {
    id: transaccionId,
    cobroId,
    proveedor: 'WOMPI',
    modo: 'SANDBOX',
    referencia: 'PARQ-PRUEBA-001',
    transaccionExternaId: null,
    estado: 'INICIADA',
    estadoCobro: 'PENDIENTE',
    medio: null,
    valorEnCentavos: '800000',
    moneda: 'COP',
    creadoEn: '2026-11-29T19:00:00.000Z',
    actualizadoEn: '2026-11-29T19:00:00.000Z',
    expiraEn: '2026-11-29T19:15:00.000Z',
    finalizadoEn: null,
  };

  beforeAll(async () => {
    const modulo: TestingModule = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: 'clave-exclusiva-para-pruebas-e2e',
        }),
      ],

      controllers: [PagosDigitalesController],

      providers: [
        Reflector,
        AutenticacionGuard,

        {
          provide: IniciarPagoDigitalUseCase,
          useValue: {
            ejecutar: iniciarPago,
          },
        },

        {
          provide: ConsultarPagoDigitalUseCase,
          useValue: {
            ejecutar: consultarPago,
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
  });

  beforeEach(() => {
    iniciarPago.mockReset();
    consultarPago.mockReset();

    iniciarPago.mockResolvedValue(respuestaInicio);
    consultarPago.mockResolvedValue(respuestaConsulta);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  function generarToken(rol: string): string {
    return jwt.sign({
      sub: usuarioId,
      email: 'operador@pruebas.test',
      rol,
    });
  }

  function autorizacion(rol = 'OPERADOR'): string {
    return `Bearer ${generarToken(rol)}`;
  }

  describe('POST /api/pagos/digital/iniciar', () => {
    it('rechaza solicitudes sin token con 401', async () => {
      await request(app.getHttpServer() as Server)
        .post(rutaInicio)
        .send(solicitud)
        .expect(401);

      expect(iniciarPago).not.toHaveBeenCalled();
    });

    it('rechaza tokens invalidos con 401', async () => {
      await request(app.getHttpServer() as Server)
        .post(rutaInicio)
        .set('Authorization', 'Bearer token-invalido')
        .send(solicitud)
        .expect(401);

      expect(iniciarPago).not.toHaveBeenCalled();
    });

    it.each(['ADMINISTRADOR', 'OPERADOR'])(
      'permite iniciar pagos al rol %s',
      async (rol) => {
        const respuesta = await request(app.getHttpServer() as Server)
          .post(rutaInicio)
          .set('Authorization', autorizacion(rol))
          .send(solicitud)
          .expect(200);

        expect(respuesta.body).toEqual(respuestaInicio);
        expect(respuesta.body).toMatchObject({ modo: 'SANDBOX' });

        expect(iniciarPago).toHaveBeenCalledWith({
          cobroId,
          iniciadoPorId: usuarioId,
        });
      },
    );

    it('rechaza roles no autorizados con 403', async () => {
      await request(app.getHttpServer() as Server)
        .post(rutaInicio)
        .set('Authorization', autorizacion('ROL_NO_AUTORIZADO'))
        .send(solicitud)
        .expect(403);

      expect(iniciarPago).not.toHaveBeenCalled();
    });

    it('rechaza un cobroId invalido con 400', async () => {
      await request(app.getHttpServer() as Server)
        .post(rutaInicio)
        .set('Authorization', autorizacion())
        .send({
          cobroId: 'identificador-invalido',
        })
        .expect(400);

      expect(iniciarPago).not.toHaveBeenCalled();
    });

    it('rechaza una solicitud sin cobroId', async () => {
      await request(app.getHttpServer() as Server)
        .post(rutaInicio)
        .set('Authorization', autorizacion())
        .send({})
        .expect(400);

      expect(iniciarPago).not.toHaveBeenCalled();
    });

    it('ignora importes y referencias enviados por el cliente', async () => {
      await request(app.getHttpServer() as Server)
        .post(rutaInicio)
        .set('Authorization', autorizacion())
        .send({
          cobroId,
          valorEnCentavos: '1',
          moneda: 'USD',
          referencia: 'REFERENCIA-MANIPULADA',
          estado: 'APROBADA',
          iniciadoPorId: 'usuario-manipulado',
        })
        .expect(200);

      expect(iniciarPago).toHaveBeenCalledWith({
        cobroId,
        iniciadoPorId: usuarioId,
      });
    });

    it('devuelve 404 cuando el cobro no existe', async () => {
      iniciarPago.mockRejectedValueOnce(
        new NotFoundException('El cobro no existe'),
      );

      await request(app.getHttpServer() as Server)
        .post(rutaInicio)
        .set('Authorization', autorizacion())
        .send(solicitud)
        .expect(404);
    });

    it('devuelve 409 cuando el cobro ya fue pagado', async () => {
      iniciarPago.mockRejectedValueOnce(
        new ConflictException('El cobro ya fue pagado'),
      );

      await request(app.getHttpServer() as Server)
        .post(rutaInicio)
        .set('Authorization', autorizacion())
        .send(solicitud)
        .expect(409);
    });

    it('devuelve 409 si existe un intento por conciliar', async () => {
      iniciarPago.mockRejectedValueOnce(
        new ConflictException(
          'Existe una transaccion pendiente de conciliacion',
        ),
      );

      await request(app.getHttpServer() as Server)
        .post(rutaInicio)
        .set('Authorization', autorizacion())
        .send(solicitud)
        .expect(409);
    });

    it('devuelve 503 cuando Wompi esta deshabilitado', async () => {
      iniciarPago.mockRejectedValueOnce(
        new ServiceUnavailableException(
          'La pasarela de pagos no esta habilitada',
        ),
      );

      await request(app.getHttpServer() as Server)
        .post(rutaInicio)
        .set('Authorization', autorizacion())
        .send(solicitud)
        .expect(503);
    });

    it('devuelve 400 cuando el importe del cobro es invalido', async () => {
      iniciarPago.mockRejectedValueOnce(
        new BadRequestException('El valor del cobro no es valido'),
      );

      await request(app.getHttpServer() as Server)
        .post(rutaInicio)
        .set('Authorization', autorizacion())
        .send(solicitud)
        .expect(400);
    });

    it('inicia el checkout sin presentar el pago como aprobado', async () => {
      const respuesta = await request(app.getHttpServer() as Server)
        .post(rutaInicio)
        .set('Authorization', autorizacion())
        .send(solicitud)
        .expect(200);

      expect(respuesta.body).toMatchObject({ estado: 'INICIADA' });

      expect(respuesta.body).not.toMatchObject({ estado: 'APROBADA' });

      expect(respuesta.body).toMatchObject({ valorEnCentavos: '800000' });

      expect(respuesta.body).toMatchObject({
        urlCheckout: expect.stringMatching(
          /^https:\/\/checkout\.wompi\.co\/p\//,
        ) as unknown,
      });

      expect(consultarPago).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/pagos/digital/:transaccionId', () => {
    it('rechaza consultas sin token con 401', async () => {
      await request(app.getHttpServer() as Server)
        .get(rutaConsulta)
        .expect(401);

      expect(consultarPago).not.toHaveBeenCalled();
    });

    it('rechaza tokens invalidos con 401', async () => {
      await request(app.getHttpServer() as Server)
        .get(rutaConsulta)
        .set('Authorization', 'Bearer token-invalido')
        .expect(401);

      expect(consultarPago).not.toHaveBeenCalled();
    });

    it.each(['ADMINISTRADOR', 'OPERADOR'])(
      'permite consultar pagos al rol %s',
      async (rol) => {
        const respuesta = await request(app.getHttpServer() as Server)
          .get(rutaConsulta)
          .set('Authorization', autorizacion(rol))
          .expect(200);

        expect(respuesta.body).toEqual(respuestaConsulta);
        expect(respuesta.body).toMatchObject({ modo: 'SANDBOX' });

        expect(consultarPago).toHaveBeenCalledWith(transaccionId);
      },
    );

    it('rechaza roles no autorizados con 403', async () => {
      await request(app.getHttpServer() as Server)
        .get(rutaConsulta)
        .set('Authorization', autorizacion('ROL_NO_AUTORIZADO'))
        .expect(403);

      expect(consultarPago).not.toHaveBeenCalled();
    });

    it('rechaza un identificador invalido con 400', async () => {
      await request(app.getHttpServer() as Server)
        .get('/api/pagos/digital/no-es-un-uuid')
        .set('Authorization', autorizacion())
        .expect(400);

      expect(consultarPago).not.toHaveBeenCalled();
    });

    it('devuelve 404 si la transaccion no existe', async () => {
      consultarPago.mockRejectedValueOnce(
        new NotFoundException('La transaccion no existe'),
      );

      await request(app.getHttpServer() as Server)
        .get(rutaConsulta)
        .set('Authorization', autorizacion())
        .expect(404);
    });

    it.each([
      'INICIADA',
      'PENDIENTE',
      'RECHAZADA',
      'ANULADA',
      'ERROR',
      'EXPIRADA',
    ])(
      'devuelve el estado %s sin presentar el cobro como pagado',
      async (estado) => {
        consultarPago.mockResolvedValueOnce({
          ...respuestaConsulta,
          estado,
          estadoCobro: 'PENDIENTE',
        });

        const respuesta = await request(app.getHttpServer() as Server)
          .get(rutaConsulta)
          .set('Authorization', autorizacion())
          .expect(200);

        expect(respuesta.body).toMatchObject({ estado: estado });

        expect(respuesta.body).toMatchObject({ estadoCobro: 'PENDIENTE' });
      },
    );

    it('devuelve una transaccion aprobada y su cobro pagado', async () => {
      consultarPago.mockResolvedValueOnce({
        ...respuestaConsulta,
        estado: 'APROBADA',
        estadoCobro: 'PAGADO',
        medio: 'TARJETA',
        transaccionExternaId: 'wompi-prueba-001',
        finalizadoEn: '2026-11-29T19:05:00.000Z',
      });

      const respuesta = await request(app.getHttpServer() as Server)
        .get(rutaConsulta)
        .set('Authorization', autorizacion())
        .expect(200);

      expect(respuesta.body).toMatchObject({ estado: 'APROBADA' });

      expect(respuesta.body).toMatchObject({ estadoCobro: 'PAGADO' });

      expect(respuesta.body).toMatchObject({ medio: 'TARJETA' });
    });

    it('permite consultar sin iniciar nuevos pagos', async () => {
      await request(app.getHttpServer() as Server)
        .get(rutaConsulta)
        .set('Authorization', autorizacion())
        .expect(200);

      expect(consultarPago).toHaveBeenCalledTimes(1);

      expect(iniciarPago).not.toHaveBeenCalled();
    });
  });
});
