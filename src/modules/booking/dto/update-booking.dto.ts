import {
  IsOptional,
  IsInt,
  IsPositive,
  Max,
  IsDateString,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateBookingDto {
  @ApiPropertyOptional({ example: 8, description: 'Số người tham dự (cập nhật)' })
  @IsOptional()
  @IsInt()
  @IsPositive()
  @Max(99999)
  attendees?: number;

  @ApiPropertyOptional({ example: '2026-07-02T14:00:00+07:00', description: 'Thời gian bắt đầu mới' })
  @IsOptional()
  @IsDateString()
  startTime?: string;

  @ApiPropertyOptional({ example: '2026-07-02T15:00:00+07:00', description: 'Thời gian kết thúc mới' })
  @IsOptional()
  @IsDateString()
  endTime?: string;
}
