import { AccountId } from './account-id';
import { Address } from './address';
import { Role } from './role';
import { Email } from './value-objects/email.vo';

export class Account {
  private readonly email: Email;

  constructor(
    readonly id: AccountId,
    email: string,
    private readonly passwordHash: string,
    readonly role: Role,
    readonly confirmedEmail: boolean,
    readonly address: Address | null,
  ) {
    this.email = new Email(email);
  }

  static register(email: string, passwordHash: string): Account {
    return new Account(0, email, passwordHash, Role.USER, false, null);
  }

  getEmail(): string {
    return this.email.getValue();
  }

  getPasswordHash(): string {
    return this.passwordHash;
  }
}
