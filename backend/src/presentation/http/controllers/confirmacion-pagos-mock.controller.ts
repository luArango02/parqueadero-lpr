import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ConfirmarPagoMockUseCase } from '../../../application/pagos/confirmar-pago-mock.use-case';
import type { SesionUsuario } from '../../../application/auth/emisor-token';
import { Autenticado } from '../auth/autenticado.decorator';
import { UsuarioActual } from '../auth/usuario-actual.decorator';
import { ConfirmarPagoMockDto } from '../dto/confirmar-pago-mock.dto';

@ApiTags('Pagos digitales')
@ApiBearerAuth()
@Controller('pagos/digital')
export class ConfirmacionPagosMockController {
  constructor(private readonly confirmarPago: ConfirmarPagoMockUseCase) {}

  @Post(':transaccionId/confirmar-mock')
  @HttpCode(200)
  @Autenticado('ADMINISTRADOR', 'OPERADOR')
  @ApiOperation({
    summary: 'Simular la confirmacion de un pago digital',
    description: 'Disponible exclusivamente en el entorno MOCK autorizado.',
  })
  @ApiResponse({ status: 200, description: 'Resultado procesado' })
  @ApiResponse({ status: 400, description: 'Solicitud invalida' })
  @ApiResponse({ status: 401, description: 'Autenticacion o firma invalida' })
  @ApiResponse({ status: 403, description: 'Operacion no autorizada' })
  @ApiResponse({ status: 404, description: 'Transaccion inexistente' })
  @ApiResponse({ status: 409, description: 'Conflicto de transaccion' })
  @ApiResponse({ status: 503, description: 'Simulacion no disponible' })
  confirmar(
    @Param('transaccionId', ParseUUIDPipe) transaccionId: string,
    @Body() dto: ConfirmarPagoMockDto,
    @UsuarioActual() sesion: SesionUsuario,
  ) {
    return this.confirmarPago.ejecutar({
      transaccionId,
      firma: dto.firma,
      medio: dto.medio,
      estado: dto.estado,
      procesadoPorId: sesion.sub,
    });
  }
}
