import {
  IsString,
  IsOptional,
  IsUUID,
  IsPositive,
  MaxLength,
  IsInt,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateLocationDto {
  @ApiProperty({ example: 'Meeting Room 3', description: 'Tên location' })
  @IsString()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({ example: 'A', description: 'Mã toà nhà (chỉ root mới có)' })
  @IsOptional()
  @IsString()
  building?: string;

  @ApiPropertyOptional({ example: 'uuid-of-parent', description: 'UUID của parent (null = root)' })
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ApiPropertyOptional({ example: 'EFM', description: 'Phòng ban quản lý' })
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ example: 10, description: 'Sức chứa tối đa' })
  @IsOptional()
  @IsInt()
  @IsPositive()
  capacity?: number;

  @ApiPropertyOptional({
    example: 'Mon to Fri (9AM to 6PM)',
    description: 'Khung giờ hoạt động',
  })
  @IsOptional()
  @IsString()
  openTime?: string;
}
