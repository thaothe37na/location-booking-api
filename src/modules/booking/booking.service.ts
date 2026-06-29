import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Booking } from './entities/booking.entity';
import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';
import { BookingValidator } from './booking.validator';

@Injectable()
export class BookingService {
  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    private readonly bookingValidator: BookingValidator,
  ) {}

  async create(createBookingDto: CreateBookingDto): Promise<Booking> {
    await this.bookingValidator.validate(createBookingDto);

    const booking = this.bookingRepo.create({
      ...createBookingDto,
      startTime: new Date(createBookingDto.startTime),
      endTime: new Date(createBookingDto.endTime),
    });

    const saved = await this.bookingRepo.save(booking);
    const created = await this.bookingRepo.findOne({
      where: { id: saved.id },
      relations: ['location'],
    });
    if (!created) {
      throw new NotFoundException('Booking not found after creation');
    }
    return created;
  }

  async findAll(query: {
    locationId?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    limit?: number;
  }): Promise<[Booking[], number]> {
    const {
      locationId,
      status,
      dateFrom,
      dateTo,
      page = 1,
      limit = 10,
    } = query;

    const queryBuilder = this.bookingRepo
      .createQueryBuilder('booking')
      .leftJoinAndSelect('booking.location', 'location')
      .where('booking.deletedAt IS NULL');

    if (locationId) {
      queryBuilder.andWhere('booking.locationId = :locationId', {
        locationId,
      });
    }

    if (status) {
      queryBuilder.andWhere('booking.status = :status', { status });
    }

    if (dateFrom) {
      queryBuilder.andWhere('booking.startTime >= :dateFrom', {
        dateFrom: new Date(dateFrom),
      });
    }

    if (dateTo) {
      queryBuilder.andWhere('booking.endTime <= :dateTo', {
        dateTo: new Date(dateTo),
      });
    }

    queryBuilder
      .orderBy('booking.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    return queryBuilder.getManyAndCount();
  }

  async findOne(id: string): Promise<Booking> {
    const booking = await this.bookingRepo.findOne({
      where: { id },
      relations: ['location'],
    });

    if (!booking) {
      throw new NotFoundException(`Booking with ID ${id} not found`);
    }

    return booking;
  }

  async update(
    id: string,
    updateBookingDto: UpdateBookingDto,
  ): Promise<Booking> {
    const existing = await this.findOne(id);

    // Merge existing data with updates for re-validation
    const mergedDto: CreateBookingDto = {
      locationId: existing.locationId,
      department: existing.department,
      bookerName: existing.bookerName,
      attendees: updateBookingDto.attendees ?? existing.attendees,
      startTime:
        updateBookingDto.startTime ?? existing.startTime.toISOString(),
      endTime: updateBookingDto.endTime ?? existing.endTime.toISOString(),
    };

    await this.bookingValidator.validate(mergedDto, id);

    // Apply updates
    if (updateBookingDto.attendees !== undefined) {
      existing.attendees = updateBookingDto.attendees;
    }
    if (updateBookingDto.startTime !== undefined) {
      existing.startTime = new Date(updateBookingDto.startTime);
    }
    if (updateBookingDto.endTime !== undefined) {
      existing.endTime = new Date(updateBookingDto.endTime);
    }

    const saved = await this.bookingRepo.save(existing);
    const updated = await this.bookingRepo.findOne({
      where: { id: saved.id },
      relations: ['location'],
    });
    if (!updated) {
      throw new NotFoundException('Booking not found after update');
    }
    return updated;
  }

  async cancel(id: string): Promise<Booking> {
    const booking = await this.findOne(id);

    booking.status = 'cancelled';
    const saved = await this.bookingRepo.save(booking);
    await this.bookingRepo.softDelete(id);

    return saved;
  }
}
