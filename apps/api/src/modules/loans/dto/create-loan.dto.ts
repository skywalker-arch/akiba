import { Type } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { MoneyAmount } from '../../../common/decorators/money-amount.decorator';

export class CreateLoanDto {
  @MoneyAmount()
  principalAmount!: number;

  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: 'Interest rate must have at most 2 decimal places' },
  )
  @IsPositive()
  @Max(100, { message: 'Interest rate cannot exceed 100%' })
  interestRate!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(360)
  termMonths!: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  purpose?: string;
}
