import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';

export class AjustarCupoDto {
  @ApiProperty({
    example: 12,
    description: 'Espacios en servicio para ese tipo (disponibles + ocupados)',
  })
  @IsInt()
  @Min(0)
  @Max(99)
  total!: number;
}
