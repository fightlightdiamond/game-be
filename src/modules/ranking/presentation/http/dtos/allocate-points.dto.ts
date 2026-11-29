import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, Min } from 'class-validator';

export class AllocatePointsDto {
  @ApiProperty({ minimum: 0 })
  @IsNumber()
  @Min(0)
  atk_point: number;

  @ApiProperty({ minimum: 0 })
  @IsNumber()
  @Min(0)
  def_point: number;

  @ApiProperty({ minimum: 0 })
  @IsNumber()
  @Min(0)
  hp_point: number;

  @ApiProperty({ minimum: 0 })
  @IsNumber()
  @Min(0)
  spd_point: number;

  @ApiProperty({ minimum: 0 })
  @IsNumber()
  @Min(0)
  crit_rate_point: number;
}
