import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { BookingService } from './booking.service';
import { BookingValidator } from './booking.validator';
import { Booking } from './entities/booking.entity';
import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';

describe('BookingService', () => {
  let service: BookingService;
  let mockManager: Record<string, jest.Mock>;
  let mockFindOne: jest.Mock;
  let mockSaveRepo: jest.Mock;
  let mockGetManyAndCount: jest.Mock;
  let mockValidate: jest.Mock;
  let mockTransaction: jest.Mock;

  const sampleLocation = {
    id: 'loc-1',
    name: 'Meeting Room 1',
    locationNumber: 'A-01-01',
    building: 'A',
    department: 'EFM',
    capacity: 10,
    openTime: 'Mon to Fri (9AM to 6PM)',
    children: [],
    parent: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };

  const sampleBooking: Partial<Booking> = {
    id: 'book-1',
    locationId: 'loc-1',
    bookerName: 'Test User',
    department: 'EFM',
    attendees: 5,
    startTime: new Date('2026-07-06T10:00:00+07:00'),
    endTime: new Date('2026-07-06T12:00:00+07:00'),
    status: 'confirmed',
    location: sampleLocation as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null as any,
  };

  function createMockQb() {
    mockGetManyAndCount = jest.fn().mockResolvedValue([[sampleBooking], 1]);
    return {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: mockGetManyAndCount,
    };
  }

  beforeEach(async () => {
    mockFindOne = jest.fn();
    mockValidate = jest.fn();
    mockManager = {
      create: jest.fn(),
      save: jest.fn(),
      findOne: jest.fn(),
    };

    mockSaveRepo = jest.fn();
    mockTransaction = jest.fn().mockImplementation(async (cb: Function) => cb(mockManager));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingService,
        {
          provide: getRepositoryToken(Booking),
          useValue: {
            findOne: mockFindOne,
            save: mockSaveRepo,
            createQueryBuilder: jest.fn().mockReturnValue(createMockQb()),
          },
        },
        {
          provide: BookingValidator,
          useValue: { validate: mockValidate },
        },
        {
          provide: DataSource,
          useValue: { transaction: mockTransaction },
        },
      ],
    }).compile();

    service = module.get<BookingService>(BookingService);
  });

  describe('create', () => {
    const dto: CreateBookingDto = {
      locationId: 'loc-1',
      bookerName: 'Test User',
      department: 'EFM',
      attendees: 5,
      startTime: '2026-07-06T10:00:00+07:00',
      endTime: '2026-07-06T12:00:00+07:00',
    };

    it('should create a booking successfully', async () => {
      mockManager.create.mockReturnValue(sampleBooking);
      mockManager.save.mockResolvedValue(sampleBooking);
      mockManager.findOne.mockResolvedValue(sampleBooking);
      mockValidate.mockResolvedValue(sampleLocation);

      const result = await service.create(dto);
      expect(result).toEqual(sampleBooking);
      expect(mockValidate).toHaveBeenCalledWith(dto, undefined, mockManager);
      expect(mockManager.create).toHaveBeenCalled();
      expect(mockManager.save).toHaveBeenCalled();
    });

    it('should propagate validation errors', async () => {
      mockValidate.mockRejectedValue(new NotFoundException('Location not found'));

      await expect(service.create(dto)).rejects.toThrow(NotFoundException);
      expect(mockManager.create).not.toHaveBeenCalled();
      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('should throw if booking not found after creation', async () => {
      mockManager.create.mockReturnValue(sampleBooking);
      mockManager.save.mockResolvedValue(sampleBooking);
      mockManager.findOne.mockResolvedValue(null);
      mockValidate.mockResolvedValue(sampleLocation);

      await expect(service.create(dto)).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('should return paginated bookings', async () => {
      const [bookings, total] = await service.findAll({ page: 1, limit: 10 });
      expect(bookings).toHaveLength(1);
      expect(total).toBe(1);
    });

    it('should default page to 1 and limit to 10', async () => {
      await service.findAll({});
      expect(mockGetManyAndCount).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should return a booking by ID', async () => {
      mockFindOne.mockResolvedValue(sampleBooking);

      const result = await service.findOne('book-1');
      expect(result).toEqual(sampleBooking);
    });

    it('should throw NotFoundException when booking not found', async () => {
      mockFindOne.mockResolvedValue(null);

      await expect(service.findOne('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    const updateDto: UpdateBookingDto = {
      attendees: 8,
      startTime: '2026-07-06T14:00:00+07:00',
      endTime: '2026-07-06T15:00:00+07:00',
    };

    it('should update a booking successfully', async () => {
      mockManager.findOne
        .mockResolvedValueOnce(sampleBooking)
        .mockResolvedValueOnce({
          ...sampleBooking,
          attendees: 8,
          startTime: new Date('2026-07-06T14:00:00+07:00'),
          endTime: new Date('2026-07-06T15:00:00+07:00'),
        });
      mockManager.save.mockResolvedValue({
        ...sampleBooking,
        attendees: 8,
        startTime: new Date('2026-07-06T14:00:00+07:00'),
        endTime: new Date('2026-07-06T15:00:00+07:00'),
      });
      mockValidate.mockResolvedValue(sampleLocation);

      const result = await service.update('book-1', updateDto);
      expect(result.attendees).toBe(8);
      expect(mockValidate).toHaveBeenCalled();
    });

    it('should propagate validation errors', async () => {
      mockManager.findOne.mockResolvedValue(sampleBooking);
      mockValidate.mockRejectedValue(new NotFoundException('Location not found'));

      await expect(service.update('book-1', updateDto)).rejects.toThrow(NotFoundException);
    });
  });

  describe('cancel', () => {
    it('should cancel a booking (status only, no soft delete)', async () => {
      const updatedBooking = { ...sampleBooking, status: 'cancelled' } as Booking;
      mockManager.findOne.mockResolvedValue(sampleBooking);
      mockManager.save.mockResolvedValue(updatedBooking);

      const result = await service.cancel('book-1');
      expect(result.status).toBe('cancelled');
      expect(mockManager.save).toHaveBeenCalled();
    });

    it('should be idempotent if already cancelled', async () => {
      const cancelledBooking = { ...sampleBooking, status: 'cancelled' } as Booking;
      mockManager.findOne.mockResolvedValue(cancelledBooking);

      const result = await service.cancel('book-1');
      expect(result.status).toBe('cancelled');
      expect(mockManager.save).not.toHaveBeenCalled();
    });

    it('should throw if booking not found', async () => {
      mockManager.findOne.mockResolvedValue(null);

      await expect(service.cancel('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });
});
