import { ApiProperty } from '@nestjs/swagger';

export class PagoDigitalRespuestaDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Identificador interno del intento de pago.',
  })
  transaccionId!: string;

  @ApiProperty({
    format: 'uuid',
  })
  cobroId!: string;

  @ApiProperty({
    enum: ['WOMPI'],
  })
  proveedor!: 'WOMPI';

  @ApiProperty({
    enum: ['SANDBOX', 'MOCK'],
    description: 'Modo de funcionamiento de la pasarela.',
  })
  modo!: 'SANDBOX' | 'MOCK';

  @ApiProperty({
    example: 'PARQ-REFERENCIA-UNICA',
  })
  referencia!: string;

  @ApiProperty({
    description: 'URL del checkout externo o del simulador local.',
    example: 'https://checkout.wompi.co/p/',
  })
  urlCheckout!: string;

  @ApiProperty({
    description: 'Valor en centavos representado como texto.',
    example: '800000',
  })
  valorEnCentavos!: string;

  @ApiProperty({
    enum: ['COP'],
  })
  moneda!: 'COP';

  @ApiProperty({
    format: 'date-time',
    example: '2026-11-29T18:30:00.000Z',
  })
  expiraEn!: string;

  @ApiProperty({
    enum: ['INICIADA'],
    description:
      'El intento fue iniciado, pero el pago todavía no está confirmado.',
  })
  estado!: 'INICIADA';
}
