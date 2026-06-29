import {
  IsOptional,
  IsInt,
  IsPositive,
  Max,
  IsString,
  Matches,
} from 'class-validator';

export class UpdateBookingDto {
  @IsOptional()
  @IsInt()
  @IsPositive()
  @Max(99999)
  attendees?: number;

  @IsOptional()
  @IsString()
  @Matches(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/,
    { message: 'startTime must be a valid ISO 8601 date string' },
  )
  startTime?: string;

  @IsOptional()
  @IsString()
  @Matches(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/,
    { message: 'endTime must be a valid ISO 8601 date string' },
  )
  endTime?: string;
}
