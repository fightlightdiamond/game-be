import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { CatalogClient } from '../../modules/catalog-client/catalog-client';

@Injectable()
export class HeroExistsPipe implements PipeTransform {
  constructor(private readonly catalog: CatalogClient) {}

  async transform(value: any) {
    const hero = await this.catalog.publishedHero(Number(value));
    if (!hero) {
      throw new BadRequestException('Hero not found');
    }
    return value;
  }
}
