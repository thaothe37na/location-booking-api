import {
  IsString,
  IsOptional,
  IsUUID,
  IsPositive,
  MaxLength,
  IsInt,
} from 'class-validator';

export class CreateLocationDto {
  @IsString()
  @MaxLength(255)
  name: string;

  @IsOptional()
  @IsString()
  building?: string;

  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  capacity?: number;

  @IsOptional()
  @IsString()
  openTime?: string;
}
