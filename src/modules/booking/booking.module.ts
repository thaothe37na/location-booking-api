import { Module } from '@nestjs/common';
import { TypeOrmModule, getRepositoryToken } from '@nestjs/typeorm';
import { Repository, In, IsNull } from 'typeorm';
import { Booking } from './entities/booking.entity';
import { Location } from '../location/entities/location.entity';
import { LOCATION_BOOKING_CHECK } from '../location/location.service';
import { BookingService } from './booking.service';
import { BookingValidator } from './booking.validator';
import { BookingController } from './booking.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Booking, Location])],
  controllers: [BookingController],
  providers: [
    BookingService,
    BookingValidator,
    {
      provide: LOCATION_BOOKING_CHECK,
      useFactory: (bookingRepo: Repository<Booking>) => ({
        async hasConfirmedBookings(
          locationId: string,
          descendantIds: string[],
        ): Promise<boolean> {
          const allIds = [locationId, ...descendantIds];
          if (allIds.length === 0) return false;
          const count = await bookingRepo.count({
            where: {
              locationId: In(allIds),
              status: 'confirmed',
              deletedAt: IsNull(),
            },
          });
          return count > 0;
        },
      }),
      inject: [getRepositoryToken(Booking)],
    },
  ],
  exports: [BookingService, LOCATION_BOOKING_CHECK],
})
export class BookingModule {}
