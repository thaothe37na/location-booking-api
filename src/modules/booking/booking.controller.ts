import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { BookingService } from './booking.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';
import { BookingResponseDto } from './dto/booking-response.dto';

@Controller('bookings')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() createBookingDto: CreateBookingDto,
  ): Promise<BookingResponseDto> {
    const booking = await this.bookingService.create(createBookingDto);
    return plainToInstance(BookingResponseDto, booking);
  }

  @Get()
  async findAll(
    @Query('locationId') locationId?: string,
    @Query('status') status?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ): Promise<{
    items: BookingResponseDto[];
    total: number;
    page: number;
    limit: number;
  }> {
    const [bookings, total] = await this.bookingService.findAll({
      locationId,
      status,
      dateFrom,
      dateTo,
      page: page ?? 1,
      limit: limit ?? 10,
    });

    return {
      items: plainToInstance(BookingResponseDto, bookings),
      total,
      page: page ?? 1,
      limit: limit ?? 10,
    };
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BookingResponseDto> {
    const booking = await this.bookingService.findOne(id);
    return plainToInstance(BookingResponseDto, booking);
  }

  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateBookingDto: UpdateBookingDto,
  ): Promise<BookingResponseDto> {
    const booking = await this.bookingService.update(id, updateBookingDto);
    return plainToInstance(BookingResponseDto, booking);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BookingResponseDto> {
    const booking = await this.bookingService.cancel(id);
    return plainToInstance(BookingResponseDto, booking);
  }
}
