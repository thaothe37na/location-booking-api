import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DataSource } from 'typeorm';
import { Location } from './modules/location/entities/location.entity';
import { Booking } from './modules/booking/entities/booking.entity';
import { BookingService } from './modules/booking/booking.service';

interface SeedLocation {
  building?: string;
  name: string;
  locationNumber: string;
  department?: string;
  capacity?: number;
  openTime?: string;
}

interface SeedLocationWithParent extends SeedLocation {
  parentNumber: string;
}

async function bootstrap() {
  console.log('🌱 Seeding database...');
  const app = await NestFactory.createApplicationContext(AppModule);
  const dataSource = app.get(DataSource);
  const bookingService = app.get(BookingService);

  const locationRepo = dataSource.getRepository(Location);
  const bookingRepo = dataSource.getRepository(Booking);

  // ---- Clear existing data ----
  // Bookings first (FK constraint: onDelete RESTRICT).
  // Use DELETE FROM instead of .clear() — .clear() uses TRUNCATE which Postgres rejects
  // when a FK references the table, even after emptying the child table.
  console.log('  Clearing existing data...');
  await dataSource.query('DELETE FROM bookings');
  await dataSource.query('DELETE FROM locations');

  const locIds = new Map<string, string>(); // locationNumber → id

  // ---- Level 1: Roots (no parent) ----
  console.log('  Creating locations...');
  const roots: SeedLocation[] = [
    { building: 'A', name: 'Floor 1', locationNumber: 'A-01' },
    { building: 'B', name: 'Floor 5', locationNumber: 'B-05' },
  ];

  for (const r of roots) {
    const entity = locationRepo.create(r);
    const saved = await locationRepo.save(entity);
    locIds.set(saved.locationNumber, saved.id);
  }

  // ---- Level 2: Children of roots ----
  const level2: SeedLocationWithParent[] = [
    // Building A — Floor 1 children
    { parentNumber: 'A-01', name: 'Lobby Level 1', locationNumber: 'A-01-Lobby' },
    { parentNumber: 'A-01', name: 'Corridor Floor 1', locationNumber: 'A-01-Corridor' },
    {
      parentNumber: 'A-01',
      name: 'Meeting Room 1',
      locationNumber: 'A-01-01',
      department: 'EFM',
      capacity: 10,
      openTime: 'Mon to Fri (9AM to 6PM)',
    },
    {
      parentNumber: 'A-01',
      name: 'Meeting Room 2',
      locationNumber: 'A-01-02',
      department: 'FSS',
      capacity: 50,
      openTime: 'Mon to Fri (9AM to 6PM)',
    },
    {
      parentNumber: 'A-01',
      name: 'Meeting Room 2',
      locationNumber: 'A-01-03',
      department: 'AVS',
      capacity: 5,
      openTime: 'Mon to Sat (9AM to 6PM)',
    },
    // Building B — Floor 5 children
    {
      parentNumber: 'B-05',
      name: 'Utility Room',
      locationNumber: 'B-05-11',
      department: 'ASS',
      capacity: 30,
      openTime: 'Always open',
    },
    {
      parentNumber: 'B-05',
      name: 'Sanitary Room',
      locationNumber: 'B-05-12',
      department: 'EFM',
      capacity: 10,
      openTime: 'Mon to Fri (9AM to 6PM)',
    },
    {
      parentNumber: 'B-05',
      name: 'Meeting Toilet',
      locationNumber: 'B-05-13',
      department: 'EFM',
      capacity: 10,
      openTime: 'Mon to Fri (9AM to 6PM)',
    },
    {
      parentNumber: 'B-05',
      name: 'Genset Room',
      locationNumber: 'B-05-14',
      department: 'ASS',
      capacity: 100,
      openTime: 'Mon to Sun (9AM to 6PM)',
    },
    { parentNumber: 'B-05', name: 'Pantry Floor 5', locationNumber: 'B-05-15' },
    { parentNumber: 'B-05', name: 'Corridor Floor 5', locationNumber: 'B-05-Corridor' },
  ];

  for (const l of level2) {
    const entity = locationRepo.create({
      name: l.name,
      locationNumber: l.locationNumber,
      department: l.department,
      capacity: l.capacity,
      openTime: l.openTime,
      parent: { id: locIds.get(l.parentNumber) } as Location,
    });
    const saved = await locationRepo.save(entity);
    locIds.set(saved.locationNumber, saved.id);
  }

  // ---- Level 3: Children of level-2 nodes ----
  const level3: SeedLocationWithParent[] = [
    { parentNumber: 'A-01-Corridor', name: 'Meeting Room 1', locationNumber: 'A-01-01-M1' },
    { parentNumber: 'A-01-01', name: 'Meeting Room 2', locationNumber: 'A-01-01-M2' },
  ];

  for (const l of level3) {
    const entity = locationRepo.create({
      name: l.name,
      locationNumber: l.locationNumber,
      parent: { id: locIds.get(l.parentNumber) } as Location,
    });
    const saved = await locationRepo.save(entity);
    locIds.set(saved.locationNumber, saved.id);
  }

  console.log(`  → ${locIds.size} locations created`);

  // ---- Seed sample bookings ----
  // Compute next Monday and Tuesday for valid booking dates
  const today = new Date();
  // getDay(): 0=Sun, 1=Mon, ..., 6=Sat
  const daysUntilMonday = today.getDay() === 0 ? 1 : 8 - today.getDay();

  const mon = new Date(today);
  mon.setDate(today.getDate() + daysUntilMonday);

  const tue = new Date(mon);
  tue.setDate(mon.getDate() + 1);

  const bookingData: Array<{
    locationNumber: string;
    bookerName: string;
    department: string;
    attendees: number;
    startHour: number;
    endHour: number;
    date: Date;
  }> = [
    // Meeting Room 1 (EFM, cap 10, Mon-Fri 9-6)
    {
      locationNumber: 'A-01-01',
      bookerName: 'Alice Nguyen',
      department: 'EFM',
      attendees: 5,
      startHour: 10,
      endHour: 12,
      date: mon,
    },
    // Meeting Room 2 (FSS, cap 50, Mon-Fri 9-6)
    {
      locationNumber: 'A-01-02',
      bookerName: 'Bob Tran',
      department: 'FSS',
      attendees: 20,
      startHour: 14,
      endHour: 16,
      date: mon,
    },
    // Genset Room (ASS, cap 100, Always open)
    {
      locationNumber: 'B-05-14',
      bookerName: 'Carol Le',
      department: 'ASS',
      attendees: 50,
      startHour: 9,
      endHour: 17,
      date: tue,
    },
  ];

  console.log('  Creating bookings...');
  for (const b of bookingData) {
    const startTime = new Date(b.date);
    startTime.setHours(b.startHour, 0, 0, 0);

    const endTime = new Date(b.date);
    endTime.setHours(b.endHour, 0, 0, 0);

    await bookingService.create({
      locationId: locIds.get(b.locationNumber)!,
      bookerName: b.bookerName,
      department: b.department,
      attendees: b.attendees,
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
    });
  }

  console.log(`  → ${bookingData.length} bookings created`);
  console.log('✅ Seed completed!');

  await app.close();
}

bootstrap().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
