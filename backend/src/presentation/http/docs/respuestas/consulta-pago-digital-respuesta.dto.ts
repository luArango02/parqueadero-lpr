import { ApiProperty } from '@nestjs/swagger';

export class ConsultaPagoDigitalRespuestaDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  cobroId!: string;

  @ApiProperty({ enum: ['WOMPI'] })
  proveedor!: 'WOMPI';

  @ApiProperty({
    enum: ['SANDBOX', 'MOCK'],
  })
  modo!: 'SANDBOX' | 'MOCK';

  @ApiProperty({
    example: 'PARQ-REFERENCIA-UNICA',
  })
  referencia!: string;

  @ApiProperty({
    type: String,
    nullable: true,
  })
  transaccionExternaId!: string | null;

  @ApiProperty({
    enum: [
      'INICIADA',
      'PENDIENTE',
      'APROBADA',
      'RECHAZADA',
      'ANULADA',
      'ERROR',
      'EXPIRADA',
    ],
  })
  estado!: string;

  @ApiProperty({
    enum: ['EFECTIVO', 'TARJETA', 'PSE', 'NEQUI'],
    nullable: true,
  })
  medio!: string | null;

  @ApiProperty({
    example: '800000',
  })
  valorEnCentavos!: string;

  @ApiProperty({
    example: 'COP',
  })
  moneda!: string;

  @ApiProperty({ format: 'date-time' })
  creadoEn!: string;

  @ApiProperty({ format: 'date-time' })
  actualizadoEn!: string;

  @ApiProperty({ format: 'date-time' })
  expiraEn!: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
  })
  finalizadoEn!: string | null;

  @ApiProperty({
    enum: ['PENDIENTE', 'PAGADO', 'ANULADO', 'VENCIDO'],
  })
  estadoCobro!: string;
}
