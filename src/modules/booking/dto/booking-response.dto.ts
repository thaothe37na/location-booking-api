import { Exclude, Expose, Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

@Exclude()
export class BookingResponseDto {
  @ApiProperty({ example: 'uuid' })
  @Expose()
  id: string;

  @ApiProperty({ example: 'uuid-of-location' })
  @Expose()
  locationId: string;

  @ApiProperty({ example: 'Nguyen Van A' })
  @Expose()
  bookerName: string;

  @ApiProperty({ example: 'EFM' })
  @Expose()
  department: string;

  @ApiProperty({ example: 5 })
  @Expose()
  attendees: number;

  @ApiProperty()
  @Expose()
  startTime: Date;

  @ApiProperty()
  @Expose()
  endTime: Date;

  @ApiProperty({ example: 'confirmed' })
  @Expose()
  status: string;

  @ApiProperty()
  @Expose()
  createdAt: Date;

  @ApiProperty()
  @Expose()
  updatedAt: Date;

  @ApiProperty({ example: 'Meeting Room 1', description: 'Tên phòng (từ relation)' })
  @Expose()
  @Transform(({ obj }) => obj.location?.name)
  locationName: string;
}
