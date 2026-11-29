import { ApiProperty } from '@nestjs/swagger';
import { IsNumber } from 'class-validator';

export class ChallengeDto {
  @ApiProperty({ description: 'Owned-hero id of the opponent.' })
  @IsNumber()
  competitor_id: number;
}
