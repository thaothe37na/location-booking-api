import {
  IsString,
  IsUUID,
  IsNotEmpty,
  IsInt,
  IsPositive,
  Max,
  MaxLength,
  IsDateString,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateBookingDto {
  @ApiProperty({ example: 'uuid-of-location', description: 'UUID của phòng cần đặt' })
  @IsUUID()
  @IsNotEmpty()
  locationId: string;

  @ApiProperty({ example: 'Nguyen Van A', description: 'Tên người đặt' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  bookerName: string;

  @ApiProperty({ example: 'EFM', description: 'Phòng ban của người đặt (phải trùng với phòng)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  department: string;

  @ApiProperty({ example: 5, description: 'Số người tham dự' })
  @IsInt()
  @IsPositive()
  @Max(99999)
  attendees: number;

  @ApiProperty({
    example: '2026-07-02T10:00:00+07:00',
    description: 'Thời gian bắt đầu (ISO 8601)',
  })
  @IsDateString()
  startTime: string;

  @ApiProperty({
    example: '2026-07-02T11:00:00+07:00',
    description: 'Thời gian kết thúc (ISO 8601)',
  })
  @IsDateString()
  endTime: string;
}
