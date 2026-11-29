import { ApiProperty } from '@nestjs/swagger';
import { IsNumber } from 'class-validator';

export class PlaceStakeDto {
  @ApiProperty()
  @IsNumber()
  match_id: number;

  @ApiProperty({ description: 'Catalog hero id of the fighter.' })
  @IsNumber()
  hero_id: number;

  @ApiProperty({ description: 'Integer amount.' })
  @IsNumber()
  amount: number;
}
