import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from './entities/booking.entity';
import { Location } from '../location/entities/location.entity';
import { BookingService } from './booking.service';
import { BookingValidator } from './booking.validator';
import { BookingController } from './booking.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Booking, Location])],
  controllers: [BookingController],
  providers: [BookingService, BookingValidator],
  exports: [BookingService],
})
export class BookingModule {}
