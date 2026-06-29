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
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiCreatedResponse, ApiOkResponse, ApiQuery, ApiParam, getSchemaPath } from '@nestjs/swagger';
import { plainToInstance } from 'class-transformer';
import { BookingService } from './booking.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';
import { BookingResponseDto } from './dto/booking-response.dto';

@ApiTags('Bookings')
@Controller('bookings')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Tạo booking mới (có validation: department, capacity, time, overlap)' })
  @ApiCreatedResponse({ type: BookingResponseDto })
  async create(
    @Body() createBookingDto: CreateBookingDto,
  ): Promise<BookingResponseDto> {
    const booking = await this.bookingService.create(createBookingDto);
    return plainToInstance(BookingResponseDto, booking);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách bookings (có filter + phân trang)' })
  @ApiOkResponse({
    description: 'Danh sách bookings phân trang',
    schema: {
      type: 'object',
      properties: {
        items: { type: 'array', items: { $ref: getSchemaPath(BookingResponseDto) } },
        total: { type: 'number' },
        page: { type: 'number' },
        limit: { type: 'number' },
      },
    },
  })
  @ApiQuery({ name: 'locationId', required: false, description: 'Lọc theo phòng' })
  @ApiQuery({ name: 'status', required: false, description: 'Lọc theo trạng thái' })
  @ApiQuery({ name: 'dateFrom', required: false, description: 'Từ ngày (ISO 8601)' })
  @ApiQuery({ name: 'dateTo', required: false, description: 'Đến ngày (ISO 8601)' })
  @ApiQuery({ name: 'page', required: false, example: 1, type: Number })
  @ApiQuery({ name: 'limit', required: false, example: 10, type: Number })
  async findAll(
    @Query('locationId') locationId?: string,
    @Query('status') status?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit?: number,
  ): Promise<{
    items: BookingResponseDto[];
    total: number;
    page: number;
    limit: number;
  }> {
    const safeLimit = Math.min(Math.max(1, limit ?? 10), 100);
    const safePage = Math.max(1, page ?? 1);
    const [bookings, total] = await this.bookingService.findAll({
      locationId,
      status,
      dateFrom,
      dateTo,
      page: safePage,
      limit: safeLimit,
    });

    return {
      items: plainToInstance(BookingResponseDto, bookings),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết 1 booking' })
  @ApiOkResponse({ type: BookingResponseDto })
  @ApiParam({ name: 'id', description: 'UUID của booking' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BookingResponseDto> {
    const booking = await this.bookingService.findOne(id);
    return plainToInstance(BookingResponseDto, booking);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật booking (attendees, startTime, endTime)' })
  @ApiOkResponse({ type: BookingResponseDto })
  @ApiParam({ name: 'id', description: 'UUID của booking' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateBookingDto: UpdateBookingDto,
  ): Promise<BookingResponseDto> {
    const booking = await this.bookingService.update(id, updateBookingDto);
    return plainToInstance(BookingResponseDto, booking);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Huỷ booking (set status = cancelled)' })
  @ApiOkResponse({ type: BookingResponseDto })
  @ApiParam({ name: 'id', description: 'UUID của booking' })
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BookingResponseDto> {
    const booking = await this.bookingService.cancel(id);
    return plainToInstance(BookingResponseDto, booking);
  }
}
