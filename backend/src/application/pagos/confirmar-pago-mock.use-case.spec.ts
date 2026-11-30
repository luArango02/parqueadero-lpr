import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ConfirmarPagoMockUseCase,
  type SolicitudConfirmacionMock,
} from './confirmar-pago-mock.use-case';
import type {
  ConfirmacionPagoRepository,
  ResultadoConfirmacionPago,
} from './confirmacion-pago.repository';
import type { TransaccionPagoRepository } from './transaccion-pago.repository';
import type { FirmaCheckoutMockPort } from './firma-checkout-mock.port';

describe('ConfirmarPagoMockUseCase', () => {
  const transaccionId = '11111111-1111-4111-8111-111111111111';
  const cobroId = '22222222-2222-4222-8222-222222222222';
  const usuarioId = '33333333-3333-4333-8333-333333333333';

  const solicitud: SolicitudConfirmacionMock = {
    transaccionId,
    firma: 'a'.repeat(64),
    medio: 'TARJETA',
    estado: 'APROBADA',
    procesadoPorId: usuarioId,
  };

  const transaccion: NonNullable<
    Awaited<ReturnType<TransaccionPagoRepository['consultarPorId']>>
  > = {
    id: transaccionId,
    cobroId,
    proveedor: 'WOMPI',
    modo: 'MOCK',
    referencia: 'PARQ-PRUEBA',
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
    pagoId: '44444444-4444-4444-8444-444444444444',
    referencia: transaccion.referencia,
    modo: 'MOCK',
    estado: 'APROBADA',
    estadoCobro: 'PAGADO',
    medio: 'TARJETA',
    duplicado: false,
  };

  const iniciar = jest.fn();
  const consultarPorId = jest.fn<
    ReturnType<TransaccionPagoRepository['consultarPorId']>,
    Parameters<TransaccionPagoRepository['consultarPorId']>
  >();

  const confirmar = jest.fn<
    ReturnType<ConfirmacionPagoRepository['confirmar']>,
    Parameters<ConfirmacionPagoRepository['confirmar']>
  >();

  const verificarDisponibilidad = jest.fn();
  const verificarFirma = jest.fn();

  const transacciones: TransaccionPagoRepository = {
    iniciar,
    consultarPorId,
  };

  const confirmaciones: ConfirmacionPagoRepository = {
    confirmar,
  };

  const firmas: FirmaCheckoutMockPort = {
    verificarDisponibilidad,
    verificarFirma,
  };

  const caso = new ConfirmarPagoMockUseCase(
    transacciones,
    confirmaciones,
    firmas,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    consultarPorId.mockResolvedValue(transaccion);
    confirmar.mockResolvedValue(resultado);
  });

  it('CU-01: confirma un pago correctamente', async () => {
    await expect(caso.ejecutar(solicitud)).resolves.toEqual(resultado);

    expect(consultarPorId).toHaveBeenCalledWith(transaccionId);
    expect(verificarDisponibilidad).toHaveBeenCalledTimes(1);
    expect(confirmar).toHaveBeenCalledTimes(1);
  });

  it('CU-02: verifica la firma con los datos persistidos', async () => {
    await caso.ejecutar(solicitud);

    expect(verificarFirma).toHaveBeenCalledWith(
      {
        referencia: transaccion.referencia,
        valorEnCentavos: 800000n,
        moneda: 'COP',
        expiraEn: transaccion.expiraEn,
      },
      solicitud.firma,
    );
  });

  it('CU-03: utiliza el importe y la moneda persistidos', async () => {
    await caso.ejecutar(solicitud);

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

  it.each(['TARJETA', 'PSE', 'NEQUI'] as const)(
    'CU-04: admite el medio %s',
    async (medio) => {
      await caso.ejecutar({ ...solicitud, medio });

      expect(confirmar.mock.calls[0][0].medio).toBe(medio);
    },
  );

  it.each(['APROBADA', 'RECHAZADA', 'ANULADA', 'PENDIENTE', 'ERROR'] as const)(
    'CU-05: procesa el resultado %s',
    async (estado) => {
      await caso.ejecutar({ ...solicitud, estado });

      expect(confirmar.mock.calls[0][0].estado).toBe(estado);
    },
  );

  it('CU-06: rechaza una transaccion inexistente', async () => {
    consultarPorId.mockResolvedValue(null);

    await expect(caso.ejecutar(solicitud)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('CU-07: rechaza una transaccion SANDBOX', async () => {
    consultarPorId.mockResolvedValue({
      ...transaccion,
      modo: 'SANDBOX',
    });

    await expect(caso.ejecutar(solicitud)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(verificarFirma).not.toHaveBeenCalled();
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('CU-08: rechaza una firma invalida sin persistir', async () => {
    verificarFirma.mockImplementation(() => {
      throw new UnauthorizedException();
    });

    await expect(caso.ejecutar(solicitud)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('CU-09: bloquea la operacion si MOCK no esta disponible', async () => {
    verificarDisponibilidad.mockImplementation(() => {
      throw new ServiceUnavailableException();
    });

    await expect(caso.ejecutar(solicitud)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    expect(consultarPorId).not.toHaveBeenCalled();
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('CU-10: exige un usuario responsable', async () => {
    await expect(
      caso.ejecutar({ ...solicitud, procesadoPorId: '' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(confirmar).not.toHaveBeenCalled();
  });

  it('CU-11: conserva el resultado de una confirmacion duplicada', async () => {
    confirmar.mockResolvedValue({
      ...resultado,
      duplicado: true,
    });

    await expect(caso.ejecutar(solicitud)).resolves.toEqual({
      ...resultado,
      duplicado: true,
    });
  });

  it('CU-12: propaga los conflictos del repositorio', async () => {
    confirmar.mockRejectedValue(new ConflictException());

    await expect(caso.ejecutar(solicitud)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('CU-13: genera el mismo identificador externo en cada intento', async () => {
    await caso.ejecutar(solicitud);
    await caso.ejecutar(solicitud);

    expect(confirmar.mock.calls[0][0].transaccionExternaId).toBe(
      confirmar.mock.calls[1][0].transaccionExternaId,
    );
  });
});
