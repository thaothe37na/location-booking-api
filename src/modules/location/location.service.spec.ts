import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, IsNull } from 'typeorm';
import { LocationService } from './location.service';
import { Location } from './entities/location.entity';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';

describe('LocationService', () => {
  let service: LocationService;
  let mockFindOne: jest.Mock;
  let mockFind: jest.Mock;
  let mockSave: jest.Mock;
  let mockSoftRemove: jest.Mock;
  let mockCount: jest.Mock;
  let mockFindTrees: jest.Mock;
  let mockFindDescendants: jest.Mock;

  const sampleRoot: Partial<Location> = {
    id: 'floor-1',
    name: 'Floor 1',
    locationNumber: 'A-01',
    building: 'A',
    department: null as any,
    capacity: null as any,
    openTime: null as any,
    children: [],
    parent: null as any,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null as any,
  };

  const sampleChild: Partial<Location> = {
    id: 'room-1',
    name: 'Meeting Room 1',
    locationNumber: 'A-01-01',
    building: 'A',
    department: 'EFM',
    capacity: 10,
    openTime: 'Mon to Fri (9AM to 6PM)',
    children: [],
    parent: sampleRoot as Location,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null as any,
  };

  beforeEach(async () => {
    mockFindOne = jest.fn();
    mockFind = jest.fn();
    mockSave = jest.fn();
    mockSoftRemove = jest.fn();
    mockCount = jest.fn();
    mockFindTrees = jest.fn();
    mockFindDescendants = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LocationService,
        {
          provide: getRepositoryToken(Location),
          useValue: {
            findOne: mockFindOne,
            find: mockFind,
            save: mockSave,
            softRemove: mockSoftRemove,
            count: mockCount,
          },
        },
        {
          provide: DataSource,
          useValue: {
            getTreeRepository: jest.fn().mockReturnValue({
              findTrees: mockFindTrees,
              findDescendants: mockFindDescendants,
            }),
            transaction: jest.fn().mockImplementation(async (cb: Function) => cb({
              softRemove: mockSoftRemove,
              getTreeRepository: jest.fn().mockReturnValue({
                softRemove: mockSoftRemove,
                findDescendants: mockFindDescendants,
              }),
            })),
          },
        },
      ],
    }).compile();

    service = module.get<LocationService>(LocationService);
  });

  describe('create', () => {
    it('should create a root location with auto-generated number', async () => {
      const dto: CreateLocationDto = { name: 'Floor 2', building: 'A' };

      mockFind.mockResolvedValue([{ locationNumber: 'A-01' } as Location]);
      mockSave.mockResolvedValue({ ...sampleRoot, id: 'new-floor', name: 'Floor 2', locationNumber: 'A-02' });

      const result = await service.create(dto);
      expect(result.locationNumber).toBe('A-02');
      expect(mockFind).toHaveBeenCalledWith({
        where: { building: 'A', parent: IsNull() },
        order: { locationNumber: 'DESC' },
      });
    });

    it('should create a child location with sequential number', async () => {
      const dto: CreateLocationDto = {
        name: 'Meeting Room 3',
        parentId: 'floor-1',
        department: 'EFM',
        capacity: 10,
        openTime: 'Mon to Fri (9AM to 6PM)',
      };

      mockFindOne.mockResolvedValue(sampleRoot);
      mockCount.mockResolvedValue(2);
      mockSave.mockResolvedValue({ ...sampleChild, name: 'Meeting Room 3', locationNumber: 'A-01-03' });

      const result = await service.create(dto);
      expect(result.locationNumber).toBe('A-01-03');
    });

    it('should use named pattern for recognizable room names', async () => {
      const dto: CreateLocationDto = { name: 'Corridor', parentId: 'floor-1' };

      mockFindOne.mockResolvedValue(sampleRoot);
      mockSave.mockResolvedValue({ ...sampleChild, name: 'Corridor', locationNumber: 'A-01-Corridor' });

      const result = await service.create(dto);
      expect(result.locationNumber).toBe('A-01-Corridor');
    });

    it('should inherit building from parent', async () => {
      const dto: CreateLocationDto = { name: 'New Room', parentId: 'floor-1' };

      mockFindOne.mockResolvedValue(sampleRoot);
      mockCount.mockResolvedValue(0);
      mockSave.mockImplementation(async (loc: Location) => loc);

      const result = await service.create(dto);
      expect((result as any).building).toBe('A');
    });

    it('should throw when parent not found', async () => {
      mockFindOne.mockResolvedValue(null);

      await expect(service.create({ name: 'Room', parentId: 'nonexistent' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('should return flat list', async () => {
      mockFind.mockResolvedValue([sampleRoot, sampleChild]);

      const result = await service.findAll('flat');
      expect(result).toHaveLength(2);
      expect(mockFind).toHaveBeenCalledWith({
        relations: ['parent', 'children'],
        order: { locationNumber: 'ASC' },
      });
    });

    it('should return tree by default', async () => {
      mockFindTrees.mockResolvedValue([sampleRoot]);

      const result = await service.findAll('tree');
      expect(result).toHaveLength(1);
      expect(mockFindTrees).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should return a location by ID', async () => {
      mockFindOne.mockResolvedValue(sampleChild);

      const result = await service.findOne('room-1');
      expect(result).toEqual(sampleChild);
      expect(mockFindOne).toHaveBeenCalledWith({
        where: { id: 'room-1' },
        relations: ['children', 'parent'],
      });
    });

    it('should throw NotFoundException', async () => {
      mockFindOne.mockResolvedValue(null);

      await expect(service.findOne('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('should update location fields', async () => {
      mockFindOne.mockResolvedValue(sampleChild);
      mockSave.mockImplementation(async (loc: Location) => loc);

      const dto: UpdateLocationDto = { capacity: 20 };
      const result = await service.update('room-1', dto);
      expect(result.capacity).toBe(20);
    });

    it('should throw when location not found', async () => {
      mockFindOne.mockResolvedValue(null);

      await expect(service.update('nonexistent', {})).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('should soft-remove a leaf location', async () => {
      const leaf = { ...sampleChild, children: [] };
      mockFindOne.mockResolvedValue(leaf);
      mockSoftRemove.mockImplementation(async (loc: Location) => loc);

      await service.remove('room-1');
      expect(mockSoftRemove).toHaveBeenCalled();
    });

    it('should throw ConflictException when location has children', async () => {
      const parent = { ...sampleRoot, children: [sampleChild as Location] };
      mockFindOne.mockResolvedValue(parent);

      await expect(service.remove('floor-1', false)).rejects.toThrow(ConflictException);
    });

    it('should throw when location not found', async () => {
      mockFindOne.mockResolvedValue(null);

      await expect(service.remove('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });
});
