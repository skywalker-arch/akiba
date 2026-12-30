import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsNumber, IsPositive, Max } from 'class-validator';

/** Largest amount that fits the DECIMAL(18,2) money columns with JS number safety. */
export const MAX_MONEY_AMOUNT = 999_999_999_999;

/**
 * Validates a positive monetary amount with at most 2 decimal places.
 * Rejects NaN/Infinity and values that would overflow the DB column or
 * silently lose precision when rounded to cents.
 */
export function MoneyAmount() {
  return applyDecorators(
    Type(() => Number),
    IsNumber(
      { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
      { message: 'Amount must be a number with at most 2 decimal places' },
    ),
    IsPositive({ message: 'Amount must be greater than zero' }),
    Max(MAX_MONEY_AMOUNT, { message: 'Amount is too large' }),
  );
}
