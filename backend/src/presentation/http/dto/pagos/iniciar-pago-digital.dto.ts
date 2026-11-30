import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class IniciarPagoDigitalDto {
  @ApiProperty({
    description: 'Identificador UUID del cobro pendiente que se desea pagar.',
    format: 'uuid',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  cobroId!: string;
}
