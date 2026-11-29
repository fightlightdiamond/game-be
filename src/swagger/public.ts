import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TokenResponse {
  @ApiProperty()
  token: string;
}

export class EmailValue {
  @ApiProperty({ example: 'player@example.com' })
  value: string;
}

export class AddressView {
  @ApiProperty()
  street: string;

  @ApiProperty()
  city: string;

  @ApiProperty()
  country: string;
}

export class AccountView {
  @ApiProperty()
  id: number;

  @ApiProperty({ example: 'user' })
  role: string;

  @ApiProperty()
  confirmedEmail: boolean;

  @ApiProperty({ type: EmailValue })
  email: EmailValue;

  @ApiProperty({ type: AddressView, nullable: true })
  address: AddressView | null;
}

export class PublishedHeroView {
  @ApiProperty()
  id: number;

  @ApiProperty()
  name: string;

  @ApiProperty()
  element: string;

  @ApiProperty()
  position: string;

  @ApiProperty()
  hp: number;

  @ApiProperty()
  atk: number;

  @ApiProperty()
  def: number;

  @ApiProperty()
  spd: number;

  @ApiProperty()
  critRate: number;

  @ApiProperty()
  critDmg: number;

  @ApiProperty()
  dodge: number;

  @ApiProperty()
  effectResistance: number;

  @ApiProperty()
  intrinsicStatus: number;
}

export class FighterCardView {
  @ApiProperty()
  id: number;

  @ApiProperty()
  name: string;

  @ApiProperty()
  element: string;

  @ApiProperty()
  position: string;
}

export class PublicMatchView {
  @ApiProperty({ type: [FighterCardView] })
  fighters: FighterCardView[];

  @ApiProperty({ description: 'House match id.' })
  id: number;

  @ApiProperty({ description: '0 while the match is Open.' })
  loserId: number;

  @ApiProperty()
  openedAt: string;

  @ApiProperty({ enum: ['Open', 'Revealed', 'Settled'] })
  phase: string;

  @ApiProperty({ description: '0 while the match is Open.' })
  turnNumber: number;

  @ApiProperty({
    type: 'array',
    items: { type: 'object' },
    description: 'Empty while the match is Open.',
  })
  turns: object[];

  @ApiProperty({ description: '0 while the match is Open.' })
  winnerId: number;
}

export class StakeView {
  @ApiProperty({ example: 0 })
  id: number;

  @ApiProperty()
  accountId: number;

  @ApiProperty({ description: 'Integer amount.' })
  amount: number;

  @ApiProperty()
  heroId: number;

  @ApiProperty()
  matchId: number;
}

export class PlacedStakeView extends StakeView {
  @ApiProperty()
  traceId: string;
}

export class CurrentTableView extends PublicMatchView {
  @ApiProperty({
    type: StakeView,
    nullable: true,
    description:
      'Null for an anonymous caller, and when this account has no stake.',
  })
  myStake: StakeView | null;
}

export class StatisticRow {
  @ApiProperty()
  id: number;

  @ApiProperty()
  name: string;

  @ApiProperty({ nullable: true })
  total: number | null;

  @ApiProperty({ nullable: true })
  percent: number | null;

  @ApiPropertyOptional({ description: 'Present when heroId is omitted.' })
  win?: number | null;

  @ApiPropertyOptional({ description: 'Present when heroId is omitted.' })
  lose?: number | null;

  @ApiPropertyOptional({ description: 'Present when heroId is set.' })
  win_num?: number | null;

  @ApiPropertyOptional({ description: 'Present when heroId is set.' })
  lose_num?: number | null;
}

export class OwnedHeroView {
  @ApiProperty()
  id: number;

  @ApiProperty()
  accountId: number;

  @ApiProperty()
  heroId: number;

  @ApiProperty()
  levelValue: number;

  @ApiProperty()
  eloValue: number;

  @ApiProperty()
  atkValue: number;

  @ApiProperty()
  atkPointValue: number;

  @ApiProperty()
  defValue: number;

  @ApiProperty()
  defPointValue: number;

  @ApiProperty()
  hpValue: number;

  @ApiProperty()
  hpPointValue: number;

  @ApiProperty()
  spdValue: number;

  @ApiProperty()
  spdPointValue: number;

  @ApiProperty()
  critRateValue: number;

  @ApiProperty()
  critRatePointValue: number;
}

export class ChallengeParticipant {
  @ApiProperty()
  catalogHeroId: number;

  @ApiProperty()
  ownedHeroId: number;
}

export class ChallengeView {
  @ApiProperty()
  id: number;

  @ApiProperty()
  winner: number;

  @ApiProperty()
  loser: number;

  @ApiProperty({ type: [ChallengeParticipant] })
  participants: ChallengeParticipant[];

  @ApiProperty()
  turnNumber: number;

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  turns: object[];

  @ApiPropertyOptional()
  accountId?: number;
}

export class GemLevelUpView {
  @ApiProperty()
  gained: boolean;
}

export class TraceError {
  @ApiProperty({
    example: 'insufficient',
    enum: ['refused', 'insufficient', 'missing', 'busy', 'shed', 'deadline'],
  })
  error: string;

  @ApiProperty()
  traceId: string;

  @ApiPropertyOptional()
  message?: string;

  @ApiPropertyOptional()
  accountId?: number;

  @ApiPropertyOptional()
  amount?: number;
}

export class SecondHeroError {
  @ApiProperty({ example: 'second-hero' })
  error: string;
}
