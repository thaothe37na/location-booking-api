import {
  IsString,
  IsOptional,
  IsPositive,
  MaxLength,
  IsInt,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateLocationDto {
  @ApiPropertyOptional({ example: 'Meeting Room 3', description: 'Tên location' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ example: 'FSS', description: 'Phòng ban quản lý' })
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ example: 20, description: 'Sức chứa tối đa' })
  @IsOptional()
  @IsInt()
  @IsPositive()
  capacity?: number;

  @ApiPropertyOptional({ example: 'Mon to Sat (9AM to 6PM)', description: 'Khung giờ hoạt động' })
  @IsOptional()
  @IsString()
  openTime?: string;
}
