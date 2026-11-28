import {
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { Injectable } from '@nestjs/common';
import { CatalogClient } from '../../modules/catalog-client/catalog-client';

@ValidatorConstraint({ name: 'HeroExists', async: true })
@Injectable()
export class HeroExistsRule implements ValidatorConstraintInterface {
  constructor(private readonly catalog: CatalogClient) {}

  async validate(value: number) {
    const hero = await this.catalog.publishedHero(value);
    return hero !== null;
  }

  defaultMessage(args: ValidationArguments) {
    return `Hero doesn't exist ${args.value}`;
  }
}
