import { Exclude, Expose, Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

@Exclude()
export class LocationResponseDto {
  @ApiProperty({ example: 'uuid' })
  @Expose()
  id: string;

  @ApiProperty({ example: 'A', nullable: true })
  @Expose()
  building: string;

  @ApiProperty({ example: 'Meeting Room 1' })
  @Expose()
  name: string;

  @ApiProperty({ example: 'A-01-01' })
  @Expose()
  locationNumber: string;

  @ApiProperty({ example: 'EFM', nullable: true })
  @Expose()
  department: string;

  @ApiProperty({ example: 10, nullable: true })
  @Expose()
  capacity: number;

  @ApiProperty({ example: 'Mon to Fri (9AM to 6PM)', nullable: true })
  @Expose()
  openTime: string;

  @ApiProperty({ type: () => [LocationResponseDto], description: 'Child nodes' })
  @Expose()
  @Type(() => LocationResponseDto)
  children: LocationResponseDto[];

  @ApiProperty({ type: () => LocationResponseDto, nullable: true, description: 'Parent location' })
  @Expose()
  parent?: LocationResponseDto;

  @ApiProperty()
  @Expose()
  createdAt: Date;

  @ApiProperty()
  @Expose()
  updatedAt: Date;
}
