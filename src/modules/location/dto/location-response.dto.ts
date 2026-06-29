import { Exclude, Expose, Type } from 'class-transformer';

@Exclude()
export class LocationResponseDto {
  @Expose()
  id: string;

  @Expose()
  building: string;

  @Expose()
  name: string;

  @Expose()
  locationNumber: string;

  @Expose()
  department: string;

  @Expose()
  capacity: number;

  @Expose()
  openTime: string;

  @Expose()
  @Type(() => LocationResponseDto)
  children: LocationResponseDto[];

  @Expose()
  createdAt: Date;

  @Expose()
  updatedAt: Date;
}
