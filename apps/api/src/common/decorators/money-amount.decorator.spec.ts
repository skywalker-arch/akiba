import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateLoanDto } from '../../modules/loans/dto/create-loan.dto';
import { CreateContributionDto } from '../../modules/contributions/dto/create-contribution.dto';

async function errorsFor<T extends object>(
  cls: new () => T,
  payload: Record<string, unknown>,
) {
  const instance = plainToInstance(cls, payload);
  const errors = await validate(instance, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.map((error) => error.property);
}

describe('money DTO validation', () => {
  const validContribution = { amount: 1500.5, reference: 'MPESA12345' };

  it('accepts amounts with up to 2 decimal places', async () => {
    expect(await errorsFor(CreateContributionDto, validContribution)).toEqual(
      [],
    );
  });

  it.each([
    ['too many decimals', 10.123],
    ['zero', 0],
    ['negative', -5],
    ['not a number', 'abc'],
    ['overflowing the column', 1e15],
  ])('rejects a contribution amount that is %s', async (_label, amount) => {
    expect(
      await errorsFor(CreateContributionDto, { ...validContribution, amount }),
    ).toContain('amount');
  });

  it('rejects loan interest above 100% or with more than 2 decimals', async () => {
    const base = { principalAmount: 1000, interestRate: 10, termMonths: 6 };

    expect(await errorsFor(CreateLoanDto, base)).toEqual([]);
    expect(
      await errorsFor(CreateLoanDto, { ...base, interestRate: 101 }),
    ).toContain('interestRate');
    expect(
      await errorsFor(CreateLoanDto, { ...base, interestRate: 12.345 }),
    ).toContain('interestRate');
    expect(
      await errorsFor(CreateLoanDto, { ...base, termMonths: 1000 }),
    ).toContain('termMonths');
  });
});
