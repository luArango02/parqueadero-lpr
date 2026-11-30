import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, Matches } from 'class-validator';
import type { MedioPagoDigital } from '../../../application/pagos/confirmacion-pago.repository';
import type { ResultadoSimulado } from '../../../application/pagos/confirmar-pago-mock.use-case';

export class ConfirmarPagoMockDto {
  @ApiProperty({
    description: 'Firma HMAC del checkout simulado',
    minLength: 64,
    maxLength: 64,
  })
  @IsString()
  @Matches(/^[a-fA-F0-9]{64}$/)
  firma!: string;

  @ApiProperty({
    enum: ['TARJETA', 'PSE', 'NEQUI'],
  })
  @IsIn(['TARJETA', 'PSE', 'NEQUI'])
  medio!: MedioPagoDigital;

  @ApiProperty({
    enum: ['APROBADA', 'RECHAZADA', 'ANULADA', 'PENDIENTE', 'ERROR'],
  })
  @IsIn(['APROBADA', 'RECHAZADA', 'ANULADA', 'PENDIENTE', 'ERROR'])
  estado!: ResultadoSimulado;
}
