import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Location } from '../location/entities/location.entity';
import { Booking } from './entities/booking.entity';
import { CreateBookingDto } from './dto/create-booking.dto';
import { OpenTimeRules } from './interfaces/open-time.interface';

@Injectable()
export class BookingValidator {
  constructor(
    @InjectRepository(Location)
    private readonly locationRepo: Repository<Location>,
  ) {}

  async validate(
    dto: CreateBookingDto,
    excludeBookingId?: string,
    entityManager?: EntityManager,
  ): Promise<Location> {
    const repo = entityManager
      ? entityManager.getRepository(Location)
      : this.locationRepo;
    const findOptions: any = { where: { id: dto.locationId } };
    if (entityManager) {
      findOptions.lock = { mode: 'pessimistic_write' };
    }
    const location = await repo.findOne(findOptions);
    if (!location) throw new NotFoundException('Location not found');

    // Rule 1: Department Matching
    this.validateDepartment(location, dto.department);

    // Rule 2: Capacity Check
    this.validateCapacity(location, dto.attendees);

    // Rule 3: Time Validation
    if (location.openTime && location.openTime.toLowerCase() !== 'always open') {
      this.validateTimeRange(dto.startTime, dto.endTime, location.openTime);
    }

    // Overlap Check (use transactional manager if provided)
    await this.checkOverlap(dto, excludeBookingId, entityManager);

    return location;
  }

  private validateDepartment(
    location: Location,
    department: string,
  ): void {
    if (location.department && department !== location.department) {
      throw new BadRequestException(
        `Department mismatch: "${location.name}" thuộc ${location.department}, bạn là ${department}`,
      );
    }
  }

  private validateCapacity(location: Location, attendees: number): void {
    if (location.capacity && attendees > location.capacity) {
      throw new BadRequestException(
        `Exceeds capacity: "${location.name}" chỉ chứa tối đa ${location.capacity} người`,
      );
    }
  }

  /** Parse "Mon to Fri (9AM to 6PM)" → OpenTimeRules */
  private parseOpenTime(openTime: string): OpenTimeRules {
    const regex =
      /^([A-Z][a-z]{2}) to ([A-Z][a-z]{2}) \(([0-9:APM\s]+) to ([0-9:APM\s]+)\)$/;
    const match = openTime.match(regex);
    if (!match)
      throw new BadRequestException(`Invalid openTime format: ${openTime}`);

    const dayMap: Record<string, number> = {
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
      Sun: 7,
    };
    const startDay = dayMap[match[1]];
    const endDay = dayMap[match[2]];
    const startHour = this.parseTimeToHour(match[3]);
    const endHour = this.parseTimeToHour(match[4]);

    if (!startDay || !endDay)
      throw new BadRequestException(`Invalid day in openTime: ${openTime}`);

    return { startDay, endDay, startHour, endHour };
  }

  /** Parse "9AM" → 9, "6PM" → 18, "7:30PM" → 19.5 */
  private parseTimeToHour(timeStr: string): number {
    const regex = /^(\d+)(?::(\d+))?\s*(AM|PM)$/i;
    const match = timeStr.trim().match(regex);
    if (!match)
      throw new BadRequestException(`Invalid time format: ${timeStr}`);

    let hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2] || '0', 10);
    const period = match[3].toUpperCase();

    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;

    return hours + minutes / 60;
  }

  /** Check booking time against openTime rules */
  private validateTimeRange(
    startTimeStr: string,
    endTimeStr: string,
    openTime: string,
  ): void {
    const rules = this.parseOpenTime(openTime);
    const startDate = new Date(startTimeStr);
    const endDate = new Date(endTimeStr);

    // Convert JS getDay() (0=Sun) to our mapping (7=Sun)
    const startDayOfWeek = startDate.getDay() === 0 ? 7 : startDate.getDay();
    const endDayOfWeek = endDate.getDay() === 0 ? 7 : endDate.getDay();

    // Check days
    if (
      startDayOfWeek < rules.startDay ||
      startDayOfWeek > rules.endDay
    ) {
      throw new BadRequestException(
        `Outside open hours: Phòng chỉ mở ${openTime}`,
      );
    }

    // Check end day also within range
    if (
      endDayOfWeek < rules.startDay ||
      endDayOfWeek > rules.endDay
    ) {
      throw new BadRequestException(
        `Outside open hours: Phòng chỉ mở ${openTime}`,
      );
    }

    // Check hours
    const startHour =
      startDate.getHours() + startDate.getMinutes() / 60;
    const endHour =
      endDate.getHours() + endDate.getMinutes() / 60;

    if (startHour < rules.startHour || endHour > rules.endHour) {
      throw new BadRequestException(
        `Outside open hours: Phòng chỉ mở ${openTime}`,
      );
    }
  }

  /** Check overlapping bookings */
  private async checkOverlap(
    dto: CreateBookingDto,
    excludeBookingId?: string,
    entityManager?: EntityManager,
  ): Promise<void> {
    const manager = entityManager ?? this.locationRepo.manager;
    const queryBuilder = manager
      .getRepository(Booking)
      .createQueryBuilder('booking')
      .where('booking.locationId = :locationId', {
        locationId: dto.locationId,
      })
      .andWhere('booking.status = :status', { status: 'confirmed' })
      .andWhere('booking.deletedAt IS NULL')
      .andWhere('booking.startTime < :endTime', { endTime: dto.endTime })
      .andWhere('booking.endTime > :startTime', { startTime: dto.startTime });

    if (excludeBookingId) {
      queryBuilder.andWhere('booking.id != :excludeId', {
        excludeId: excludeBookingId,
      });
    }

    const existing = await queryBuilder.getOne();
    if (existing) {
      throw new ConflictException(
        `Phòng đã được đặt từ ${existing.startTime.toISOString()} đến ${existing.endTime.toISOString()}`,
      );
    }
  }
}
