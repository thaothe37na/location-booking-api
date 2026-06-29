import {
  Injectable,
  NotFoundException,
  ConflictException,
  Optional,
  Inject,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { DataSource, Repository, TreeRepository, IsNull } from 'typeorm';
import { Location } from './entities/location.entity';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';

export const LOCATION_BOOKING_CHECK = Symbol('LOCATION_BOOKING_CHECK');

export interface BookingCheckService {
  hasConfirmedBookings(locationId: string, descendantIds: string[]): Promise<boolean>;
}

const NAMED_PATTERN = /^(Corridor|Lobby|Pantry|Utility|Sanitary|Toilet|Genset|Meeting)$/i;

@Injectable()
export class LocationService {
  private readonly treeRepo: TreeRepository<Location>;

  constructor(
    @InjectRepository(Location)
    private readonly locationRepo: Repository<Location>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @Optional()
    @Inject(LOCATION_BOOKING_CHECK)
    private readonly bookingCheck?: BookingCheckService,
  ) {
    this.treeRepo = dataSource.getTreeRepository(Location);
  }

  async create(dto: CreateLocationDto): Promise<Location> {
    const location = new Location();
    location.name = dto.name;
    location.department = dto.department ?? null;
    location.capacity = dto.capacity ?? null;
    location.openTime = dto.openTime ?? null;

    let parent: Location | null = null;
    if (dto.parentId) {
      parent = await this.locationRepo.findOne({
        where: { id: dto.parentId },
      });
      if (!parent) {
        throw new NotFoundException(
          `Parent location with id ${dto.parentId} not found`,
        );
      }
      location.parent = parent;
      location.building = dto.building ?? parent.building;
    } else {
      location.building = dto.building ?? null;
    }

    location.locationNumber = await this.generateLocationNumber(
      location.name,
      location.building,
      parent,
    );

    return this.locationRepo.save(location);
  }

  async findAll(type: 'tree' | 'flat' = 'tree'): Promise<Location[]> {
    if (type === 'flat') {
      return this.locationRepo.find({
        relations: ['parent', 'children'],
        order: { locationNumber: 'ASC' },
      });
    }

    return this.treeRepo.findTrees();
  }

  async findOne(id: string): Promise<Location> {
    const location = await this.locationRepo.findOne({
      where: { id },
      relations: ['children', 'parent'],
    });
    if (!location) {
      throw new NotFoundException(`Location with id ${id} not found`);
    }
    return location;
  }

  async update(id: string, dto: UpdateLocationDto): Promise<Location> {
    const location = await this.locationRepo.findOne({
      where: { id },
    });
    if (!location) {
      throw new NotFoundException(`Location with id ${id} not found`);
    }

    if (dto.name !== undefined) {
      location.name = dto.name;
    }
    if (dto.department !== undefined) {
      location.department = dto.department;
    }
    if (dto.capacity !== undefined) {
      location.capacity = dto.capacity;
    }
    if (dto.openTime !== undefined) {
      location.openTime = dto.openTime;
    }

    return this.locationRepo.save(location);
  }

  async remove(id: string, force = false): Promise<void> {
    const location = await this.locationRepo.findOne({
      where: { id },
      relations: ['children'],
    });
    if (!location) {
      throw new NotFoundException(`Location with id ${id} not found`);
    }

    const hasChildren = location.children && location.children.length > 0;
    if (hasChildren) {
      if (!force) {
        throw new ConflictException(
          'Location has children. Set force=true to delete anyway.',
        );
      }

      const descendants = await this.treeRepo.findDescendants(location);
      const descendantIds = descendants
        .filter((d) => d.id !== id)
        .map((d) => d.id);

      if (descendantIds.length > 0) {
        // Check bookings for descendants if booking check is configured
        if (this.bookingCheck) {
          const hasBookings = await this.bookingCheck.hasConfirmedBookings(
            id,
            descendantIds,
          );
          if (hasBookings) {
            throw new ConflictException(
              'Location or its descendants have confirmed bookings.',
            );
          }
        }

        await this.dataSource.transaction(async (manager) => {
          const treeRepo = manager.getTreeRepository(Location);
          await treeRepo.softRemove(
            descendantIds.map((did) => ({ ...location, id: did }) as Location),
          );
        });
      }
    } else {
      // No children, but check if location has bookings
      if (this.bookingCheck) {
        const hasBookings = await this.bookingCheck.hasConfirmedBookings(id, []);
        if (hasBookings) {
          throw new ConflictException(
            'Location has confirmed bookings.',
          );
        }
      }
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.softRemove(Location, location);
    });
  }

  private async generateLocationNumber(
    name: string,
    building: string | null,
    parent: Location | null,
  ): Promise<string> {
    if (!parent) {
      // Root level: {building}-{NN}
      const buildingName = building ?? 'Unknown';
      const roots = await this.locationRepo.find({
        where: { building: buildingName, parent: IsNull() },
        order: { locationNumber: 'DESC' },
      });

      const maxSeq = roots.reduce((max, r) => {
        const match = r.locationNumber.match(/-(\d+)$/);
        return match ? Math.max(max, parseInt(match[1], 10)) : max;
      }, 0);

      return `${buildingName}-${String(maxSeq + 1).padStart(2, '0')}`;
    }

    // Child level
    if (NAMED_PATTERN.test(name)) {
      return `${parent.locationNumber}-${name}`;
    }

    const siblingsCount = await this.locationRepo.count({
      where: { parent: { id: parent.id } },
    });

    return `${parent.locationNumber}-${String(siblingsCount + 1).padStart(2, '0')}`;
  }
}
