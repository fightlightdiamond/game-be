import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNumber, Min } from 'class-validator';

const GEM_TYPES = ['HP', 'ATK', 'DEF', 'CRIT_RATE', 'CRIT_DMG', 'SPD'] as const;

type GemType = typeof GEM_TYPES[number];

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
