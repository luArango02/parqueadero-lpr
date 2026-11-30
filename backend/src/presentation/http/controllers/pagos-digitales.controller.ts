import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';

import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import type { SesionUsuario } from '../../../application/auth/emisor-token';

import { IniciarPagoDigitalUseCase } from '../../../application/pagos/iniciar-pago-digital.use-case';

import { Autenticado } from '../auth/autenticado.decorator';

import { UsuarioActual } from '../auth/usuario-actual.decorator';

import { IniciarPagoDigitalDto } from '../dto/pagos/iniciar-pago-digital.dto';

import { ErrorHttpDto } from '../docs/respuestas/error-http.dto';

import { PagoDigitalRespuestaDto } from '../docs/respuestas/pago-digital-respuesta.dto';

import { ConsultarPagoDigitalUseCase } from '../../../application/pagos/consultar-pago-digital.use-case';

import { ConsultaPagoDigitalRespuestaDto } from '../docs/respuestas/consulta-pago-digital-respuesta.dto';

@ApiTags('Pagos')
@Controller('pagos/digital')
export class PagosDigitalesController {
  constructor(
    private readonly iniciarPagoDigital: IniciarPagoDigitalUseCase,

    private readonly consultarPagoDigital: ConsultarPagoDigitalUseCase,
  ) {}

  @Post('iniciar')
  @HttpCode(HttpStatus.OK)
  @Autenticado('ADMINISTRADOR', 'OPERADOR')
  @ApiOperation({
    summary: 'Iniciar un pago digital con Wompi Sandbox o simulador',
    description:
      'Crea o recupera un intento digital y genera una URL de checkout. No confirma el pago ni modifica el estado del cobro a PAGADO.',
  })
  @ApiOkResponse({
    description: 'Intento digital iniciado correctamente',
    type: PagoDigitalRespuestaDto,
  })
  @ApiBadRequestResponse({
    description: 'Identificador o valor del cobro inválido',
    type: ErrorHttpDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Token inexistente o inválido',
    type: ErrorHttpDto,
  })
  @ApiForbiddenResponse({
    description: 'Usuario sin permisos para iniciar pagos',
    type: ErrorHttpDto,
  })
  @ApiNotFoundResponse({
    description: 'El cobro indicado no existe',
    type: ErrorHttpDto,
  })
  @ApiConflictResponse({
    description: 'Cobro no disponible o intento pendiente de conciliación',
    type: ErrorHttpDto,
  })
  @ApiServiceUnavailableResponse({
    description: 'Pasarela deshabilitada o no disponible',
    type: ErrorHttpDto,
  })
  iniciar(
    @Body() dto: IniciarPagoDigitalDto,
    @UsuarioActual() sesion: SesionUsuario,
  ) {
    return this.iniciarPagoDigital.ejecutar({
      cobroId: dto.cobroId,
      iniciadoPorId: sesion.sub,
    });
  }
  @Get(':transaccionId')
  @Autenticado('ADMINISTRADOR', 'OPERADOR')
  @ApiOperation({
    summary: 'Consultar el estado de un pago digital',
    description:
      'Consulta el estado persistido de una transacción digital y su cobro asociado. No confirma ni modifica el pago.',
  })
  @ApiOkResponse({
    description: 'Transacción encontrada correctamente',
    type: ConsultaPagoDigitalRespuestaDto,
  })
  @ApiBadRequestResponse({
    description: 'Identificador de transacción inválido',
    type: ErrorHttpDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Token inexistente o inválido',
    type: ErrorHttpDto,
  })
  @ApiForbiddenResponse({
    description: 'Usuario sin permisos',
    type: ErrorHttpDto,
  })
  @ApiNotFoundResponse({
    description: 'La transacción no existe',
    type: ErrorHttpDto,
  })
  consultar(
    @Param('transaccionId', ParseUUIDPipe)
    transaccionId: string,
  ) {
    return this.consultarPagoDigital.ejecutar(transaccionId);
  }
}
