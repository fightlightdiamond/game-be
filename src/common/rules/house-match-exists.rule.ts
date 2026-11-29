import {
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { Injectable } from '@nestjs/common';

import { HouseBettingClient } from '../../modules/house-betting-client/house-betting-client';

@ValidatorConstraint({ name: 'HouseMatchExists', async: true })
@Injectable()
export class HouseMatchExistsRule implements ValidatorConstraintInterface {
  constructor(private readonly houseBetting: HouseBettingClient) {}

  async validate(value: number) {
    return this.houseBetting.exists(value);
  }

  defaultMessage(args: ValidationArguments) {
    return `Match doesn't exist ${args.value}`;
  }
}
