import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNumber, Min } from 'class-validator';
import { GEM_TYPES, GemType } from '../../../domain/gem';

export class LevelUpGemDto {
  @ApiProperty({ enum: GEM_TYPES })
  @IsIn(GEM_TYPES)
  type: GemType;

  @ApiProperty({ minimum: 1 })
  @IsNumber()
  @Min(1)
  level: number;

  @ApiProperty({ minimum: 1 })
  @IsNumber()
  @Min(1)
  spent: number;
}
