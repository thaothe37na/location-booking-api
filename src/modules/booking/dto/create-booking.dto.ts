import {
  IsString,
  IsUUID,
  IsNotEmpty,
  IsInt,
  IsPositive,
  Max,
  MaxLength,
  Matches,
} from 'class-validator';

export class CreateBookingDto {
  @IsUUID()
  @IsNotEmpty()
  locationId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  bookerName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  department: string;

  @IsInt()
  @IsPositive()
  @Max(99999)
  attendees: number;

  @IsString()
  @IsNotEmpty()
  @Matches(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/,
    { message: 'startTime must be a valid ISO 8601 date string' },
  )
  startTime: string;

  @IsString()
  @IsNotEmpty()
  @Matches(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/,
    { message: 'endTime must be a valid ISO 8601 date string' },
  )
  endTime: string;
}
