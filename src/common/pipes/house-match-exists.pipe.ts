import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

import { HouseBettingClient } from '../../modules/house-betting-client/house-betting-client';

@Injectable()
export class HouseMatchExistsPipe implements PipeTransform {
  constructor(private readonly houseBetting: HouseBettingClient) {}

  async transform(value: any) {
    const found = await this.houseBetting.exists(Number(value));
    if (!found) {
      throw new BadRequestException('Match not found');
    }
    return value;
  }
}
