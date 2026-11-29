import { ApiProperty } from '@nestjs/swagger';
import { IsNumber } from 'class-validator';

export class ClaimOwnedHeroDto {
  @ApiProperty({ description: 'Catalog hero id.' })
  @IsNumber()
  heroId: number;
}
