import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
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
    private readonly dataSource: DataSource,
  ) {}

  async create(createBookingDto: CreateBookingDto): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      // Validate inside transaction to prevent TOCTOU race condition
      await this.bookingValidator.validate(createBookingDto, undefined, manager);

      const booking = manager.create(Booking, {
        ...createBookingDto,
        startTime: new Date(createBookingDto.startTime),
        endTime: new Date(createBookingDto.endTime),
      });

      const saved = await manager.save(Booking, booking);
      const created = await manager.findOne(Booking, {
        where: { id: saved.id },
        relations: ['location'],
      });
      if (!created) {
        throw new NotFoundException('Booking not found after creation');
      }
      return created;
    });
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
    return this.dataSource.transaction(async (manager) => {
      const existing = await manager.findOne(Booking, {
        where: { id },
        relations: ['location'],
      });
      if (!existing) {
        throw new NotFoundException(`Booking with ID ${id} not found`);
      }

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

      await this.bookingValidator.validate(mergedDto, id, manager);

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

      const saved = await manager.save(Booking, existing);
      const updated = await manager.findOne(Booking, {
        where: { id: saved.id },
        relations: ['location'],
      });
      if (!updated) {
        throw new NotFoundException('Booking not found after update');
      }
      return updated;
    });
  }

  async cancel(id: string): Promise<Booking> {
    return this.dataSource.transaction(async (manager) => {
      const booking = await manager.findOne(Booking, {
        where: { id },
        relations: ['location'],
      });
      if (!booking) {
        throw new NotFoundException(`Booking with ID ${id} not found`);
      }
      if (booking.status === 'cancelled') {
        return booking; // idempotent
      }

      booking.status = 'cancelled';
      const saved = await manager.save(Booking, booking);
      // Note: no softDelete — cancelled bookings remain visible for audit

      return saved;
    });
  }
}
