import { Exclude, Expose, Transform } from 'class-transformer';

@Exclude()
export class BookingResponseDto {
  @Expose()
  id: string;

  @Expose()
  locationId: string;

  @Expose()
  bookerName: string;

  @Expose()
  department: string;

  @Expose()
  attendees: number;

  @Expose()
  startTime: Date;

  @Expose()
  endTime: Date;

  @Expose()
  status: string;

  @Expose()
  createdAt: Date;

  @Expose()
  updatedAt: Date;

  @Expose()
  @Transform(({ obj }) => obj.location?.name)
  locationName: string;
}
