import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BookingValidator } from './booking.validator';
import { Location } from '../location/entities/location.entity';
import { CreateBookingDto } from './dto/create-booking.dto';

describe('BookingValidator', () => {
  let validator: BookingValidator;
  let mockFindOne: jest.Mock;
  let mockGetOne: jest.Mock;
  let mockAndWhere: jest.Mock;
  let mockWhere: jest.Mock;
  let parseTimeToHour: (t: string) => number;
  let parseOpenTime: (t: string) => any;
  let validateDepartment: (loc: any, dept: string) => void;
  let validateCapacity: (loc: any, cap: number) => void;
  let validateTimeRange: (s: string, e: string, o: string) => void;

  const sampleLocation: Partial<Location> = {
    id: 'loc-1',
    name: 'Meeting Room 1',
    locationNumber: 'A-01-01',
    building: 'A',
    department: 'EFM',
    capacity: 10,
    openTime: 'Mon to Fri (9AM to 6PM)',
    children: [],
    parent: null as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null as any,
  };

  function createMockManager() {
    mockWhere = jest.fn().mockReturnThis();
    mockAndWhere = jest.fn().mockReturnThis();
    mockGetOne = jest.fn();

    return {
      getRepository: jest.fn().mockReturnValue({
        createQueryBuilder: jest.fn().mockReturnValue({
          where: mockWhere,
          andWhere: mockAndWhere,
          getOne: mockGetOne,
        }),
      }),
    };
  }

  beforeEach(async () => {
    mockFindOne = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingValidator,
        {
          provide: getRepositoryToken(Location),
          useValue: { findOne: mockFindOne, manager: createMockManager() },
        },
      ],
    }).compile();

    validator = module.get<BookingValidator>(BookingValidator);

    parseTimeToHour = (validator as any).parseTimeToHour.bind(validator);
    parseOpenTime = (validator as any).parseOpenTime.bind(validator);
    validateDepartment = (validator as any).validateDepartment.bind(validator);
    validateCapacity = (validator as any).validateCapacity.bind(validator);
    validateTimeRange = (validator as any).validateTimeRange.bind(validator);
  });

  describe('parseTimeToHour', () => {

    it('should parse "9AM" to 9', () => {
      expect(parseTimeToHour('9AM')).toBe(9);
    });

    it('should parse "6PM" to 18', () => {
      expect(parseTimeToHour('6PM')).toBe(18);
    });

    it('should parse "12PM" to 12', () => {
      expect(parseTimeToHour('12PM')).toBe(12);
    });

    it('should parse "12AM" to 0', () => {
      expect(parseTimeToHour('12AM')).toBe(0);
    });

    it('should parse "7:30PM" to 19.5', () => {
      expect(parseTimeToHour('7:30PM')).toBe(19.5);
    });

    it('should parse "9:15AM" to 9.25', () => {
      expect(parseTimeToHour('9:15AM')).toBe(9.25);
    });

    it('should throw on invalid format', () => {
      expect(() => parseTimeToHour('invalid')).toThrow(BadRequestException);
    });
  });

  describe('parseOpenTime', () => {

    it('should parse "Mon to Fri (9AM to 6PM)"', () => {
      const rules = parseOpenTime('Mon to Fri (9AM to 6PM)');
      expect(rules).toEqual({ startDay: 1, endDay: 5, startHour: 9, endHour: 18 });
    });

    it('should parse "Mon to Sat (9AM to 6PM)"', () => {
      const rules = parseOpenTime('Mon to Sat (9AM to 6PM)');
      expect(rules).toEqual({ startDay: 1, endDay: 6, startHour: 9, endHour: 18 });
    });

    it('should parse "Mon to Sun (9AM to 6PM)"', () => {
      const rules = parseOpenTime('Mon to Sun (9AM to 6PM)');
      expect(rules).toEqual({ startDay: 1, endDay: 7, startHour: 9, endHour: 18 });
    });

    it('should parse "Mon to Fri (7:30AM to 5:45PM)"', () => {
      const rules = parseOpenTime('Mon to Fri (7:30AM to 5:45PM)');
      expect(rules).toEqual({ startDay: 1, endDay: 5, startHour: 7.5, endHour: 17.75 });
    });

    it('should throw on invalid format', () => {
      expect(() => parseOpenTime('invalid')).toThrow(BadRequestException);
    });

    it('should throw on invalid day abbreviation', () => {
      expect(() => parseOpenTime('Xxx to Fri (9AM to 6PM)')).toThrow(BadRequestException);
    });
  });

  describe('validateDepartment', () => {
    const validate = (...args: any[]) => (validator as any).validateDepartment(...args);

    it('should pass when department matches', () => {
      expect(() => validate(sampleLocation, 'EFM')).not.toThrow();
    });

    it('should pass when location has no department', () => {
      expect(() => validate({ ...sampleLocation, department: null }, 'EFM')).not.toThrow();
    });

    it('should throw when department mismatches', () => {
      expect(() => validate(sampleLocation, 'FSS')).toThrow(BadRequestException);
    });

    it('should throw with Vietnamese message on mismatch', () => {
      try {
        validate(sampleLocation, 'FSS');
        fail('Expected BadRequestException');
      } catch (e: any) {
        expect(e.message).toContain('Department mismatch');
        expect(e.message).toContain('Meeting Room 1');
        expect(e.message).toContain('EFM');
      }
    });
  });

  describe('validateCapacity', () => {
    const validate = (...args: any[]) => (validator as any).validateCapacity(...args);

    it('should pass when attendees <= capacity', () => {
      expect(() => validate(sampleLocation, 5)).not.toThrow();
      expect(() => validate(sampleLocation, 10)).not.toThrow();
    });

    it('should pass when location has no capacity set', () => {
      expect(() => validate({ ...sampleLocation, capacity: null }, 100)).not.toThrow();
    });

    it('should throw when attendees > capacity', () => {
      expect(() => validate(sampleLocation, 11)).toThrow(BadRequestException);
    });

    it('should throw with message containing capacity', () => {
      try {
        validate(sampleLocation, 100);
        fail('Expected BadRequestException');
      } catch (e: any) {
        expect(e.message).toContain('Exceeds capacity');
        expect(e.message).toContain('10');
      }
    });
  });

  describe('validateTimeRange', () => {
    const validate = (...args: any[]) => (validator as any).validateTimeRange(...args);
    const openTime = 'Mon to Fri (9AM to 6PM)';

    it('should pass for valid weekday within hours', () => {
      expect(() =>
        validate('2026-07-06T10:00:00+07:00', '2026-07-06T12:00:00+07:00', openTime),
      ).not.toThrow();
    });

    it('should pass at exactly open time (9AM start)', () => {
      expect(() =>
        validate('2026-07-06T09:00:00+07:00', '2026-07-06T10:00:00+07:00', openTime),
      ).not.toThrow();
    });

    it('should pass at exactly close time (6PM end)', () => {
      expect(() =>
        validate('2026-07-06T15:00:00+07:00', '2026-07-06T18:00:00+07:00', openTime),
      ).not.toThrow();
    });

    it('should throw for Saturday (day out of range)', () => {
      expect(() =>
        validate('2026-07-04T10:00:00+07:00', '2026-07-04T12:00:00+07:00', openTime),
      ).toThrow(BadRequestException);
    });

    it('should throw for Sunday (day out of range)', () => {
      expect(() =>
        validate('2026-07-05T10:00:00+07:00', '2026-07-05T12:00:00+07:00', openTime),
      ).toThrow(BadRequestException);
    });

    it('should throw for too early start (7AM)', () => {
      expect(() =>
        validate('2026-07-06T07:00:00+07:00', '2026-07-06T10:00:00+07:00', openTime),
      ).toThrow(BadRequestException);
    });

    it('should throw for too late end (8PM)', () => {
      expect(() =>
        validate('2026-07-06T15:00:00+07:00', '2026-07-06T20:00:00+07:00', openTime),
      ).toThrow(BadRequestException);
    });

    it('should pass for Sunday with Mon-to-Sun open time', () => {
      expect(() =>
        validate('2026-07-05T10:00:00+07:00', '2026-07-05T12:00:00+07:00', 'Mon to Sun (9AM to 6PM)'),
      ).not.toThrow();
    });

    it('should throw with message containing openTime', () => {
      try {
        validate('2026-07-04T10:00:00+07:00', '2026-07-04T12:00:00+07:00', openTime);
        fail('Expected BadRequestException');
      } catch (e: any) {
        expect(e.message).toContain('Outside open hours');
        expect(e.message).toContain(openTime);
      }
    });
  });

  describe('validate', () => {
    const dto: CreateBookingDto = {
      locationId: 'loc-1',
      bookerName: 'Test',
      department: 'EFM',
      attendees: 5,
      startTime: '2026-07-06T10:00:00+07:00',
      endTime: '2026-07-06T12:00:00+07:00',
    };

    it('should pass when all validations pass and no overlap', async () => {
      mockFindOne.mockResolvedValue(sampleLocation);
      mockGetOne.mockResolvedValue(null);

      const result = await validator.validate(dto);
      expect(result).toEqual(sampleLocation);
    });

    it('should throw NotFoundException when location not found', async () => {
      mockFindOne.mockResolvedValue(null);

      await expect(validator.validate(dto)).rejects.toThrow(NotFoundException);
    });

    it('should throw ConflictException when overlap detected', async () => {
      mockFindOne.mockResolvedValue(sampleLocation);
      mockGetOne.mockResolvedValue({
        id: 'existing-booking',
        startTime: new Date('2026-07-06T03:00:00.000Z'),
        endTime: new Date('2026-07-06T05:00:00.000Z'),
      });

      await expect(validator.validate(dto)).rejects.toThrow(ConflictException);
    });

    it('should skip time validation for "Always open" rooms', async () => {
      const alwaysOpen = { ...sampleLocation, openTime: 'Always open' };
      mockFindOne.mockResolvedValue(alwaysOpen);
      mockGetOne.mockResolvedValue(null);

      const result = await validator.validate(dto);
      expect(result).toEqual(alwaysOpen);
    });

    it('should exclude booking ID from overlap check when provided', async () => {
      mockFindOne.mockResolvedValue(sampleLocation);
      mockGetOne.mockResolvedValue(null);

      await validator.validate(dto, 'booking-to-exclude');
      expect(mockAndWhere).toHaveBeenCalledWith(
        'booking.id != :excludeId',
        { excludeId: 'booking-to-exclude' },
      );
    });
  });
});
