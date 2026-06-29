import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  DefaultValuePipe,
  ParseBoolPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiCreatedResponse, ApiOkResponse, ApiQuery, ApiParam } from '@nestjs/swagger';
import { plainToInstance } from 'class-transformer';
import { LocationService } from './location.service';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { LocationResponseDto } from './dto/location-response.dto';

@ApiTags('Locations')
@Controller('locations')
export class LocationController {
  constructor(private readonly locationService: LocationService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Tạo location mới (root hoặc child)' })
  @ApiCreatedResponse({ type: LocationResponseDto })
  async create(@Body() dto: CreateLocationDto): Promise<LocationResponseDto> {
    const location = await this.locationService.create(dto);
    return plainToInstance(LocationResponseDto, location);
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách locations (tree hoặc flat)' })
  @ApiOkResponse({ description: 'Array các location nodes' })
  @ApiQuery({ name: 'type', required: false, example: 'tree', enum: ['tree', 'flat'] })
  async findAll(
    @Query('type', new DefaultValuePipe('tree')) type: string,
  ): Promise<LocationResponseDto[]> {
    const validType = type === 'flat' ? 'flat' : 'tree';
    const locations = await this.locationService.findAll(validType);
    return plainToInstance(LocationResponseDto, locations);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Lấy chi tiết 1 location + children' })
  @ApiOkResponse({ type: LocationResponseDto })
  @ApiParam({ name: 'id', description: 'UUID của location' })
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<LocationResponseDto> {
    const location = await this.locationService.findOne(id);
    return plainToInstance(LocationResponseDto, location);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật location (name, department, capacity, openTime)' })
  @ApiOkResponse({ type: LocationResponseDto })
  @ApiParam({ name: 'id', description: 'UUID của location' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLocationDto,
  ): Promise<LocationResponseDto> {
    const location = await this.locationService.update(id, dto);
    return plainToInstance(LocationResponseDto, location);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xoá location (soft delete). Nếu có children, set force=true' })
  @ApiOkResponse({ description: 'Location deleted successfully' })
  @ApiParam({ name: 'id', description: 'UUID của location' })
  @ApiQuery({ name: 'force', required: false, example: false, type: Boolean })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('force', new DefaultValuePipe(false), ParseBoolPipe)
    force: boolean,
  ) {
    await this.locationService.remove(id, force);
    return { message: 'Location deleted successfully' };
  }
}
