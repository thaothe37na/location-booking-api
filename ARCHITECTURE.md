# Architecture Overview

## System Context

Hệ thống quản lý đặt phòng nội bộ với cây phân cấp vị trí (Location) linh hoạt — từ building → floor → room. Mỗi phòng có thể có department chủ quản, sức chứa, và giờ mở cửa riêng. Booking được kiểm tra tự động bởi business rules engine trước khi tạo/cập nhật.

## Module Architecture

```
┌──────────────────────────────────────────────┐
│                  AppModule                     │
│  ┌──────────────┐  ┌───────────────────────┐  │
│  │ ConfigModule  │  │  TypeOrmModuleAsync   │  │
│  │ (global, env) │  │  (PostgreSQL + ORM)   │  │
│  └──────────────┘  └───────────────────────┘  │
├──────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────┐ │
│  │           LocationModule                 │ │
│  │  ┌──────────┐  ┌───────────────────┐     │ │
│  │  │Controller│→│    Service         │     │ │
│  │  └──────────┘  └───────┬───────────┘     │ │
│  │                        │ TreeRepository   │ │
│  │                  ┌─────┴─────┐           │ │
│  │                  │  Location  │           │ │
│  │                  │  (Entity)  │           │ │
│  │                  └───────────┘           │ │
│  └──────────────────────────────────────────┘ │
│  ┌──────────────────────────────────────────┐ │
│  │           BookingModule                  │ │
│  │  ┌──────────┐  ┌───────────────────┐     │ │
│  │  │Controller│→│    Service         │     │ │
│  │  └──────────┘  └───────┬───────────┘     │ │
│  │                        │                  │ │
│  │                  ┌─────┴──────┐          │ │
│  │                  │  Booking   │          │ │
│  │                  │  Validator │          │ │
│  │                  └──┬─────────┘          │ │
│  │                     │ calls               │ │
│  │                  ┌──┴─────────┐          │ │
│  │                  │  Location   │          │ │
│  │                  │  (read-only)│          │ │
│  │                  └────────────┘          │ │
│  └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘
```

### Global Layer (applied to all routes)

| Layer               | File                                    | Purpose                                      |
| ------------------- | --------------------------------------- | -------------------------------------------- |
| ValidationPipe      | `main.ts`                               | Whitelist DTO, forbid unknown fields, transform |
| HttpExceptionFilter | `common/filters/`                       | Format error response JSON                   |
| LoggingInterceptor  | `common/interceptors/`                  | Log request/response + duration              |
| TransformInterceptor| `common/interceptors/`                  | Wrap response in `{ status, message, data }` |

## Entity Model

### Location (self-referencing tree)

```
Location
├── id: UUID (PK)
├── name: string
├── locationNumber: string (unique, auto-generated)
├── building: string (inherited from parent)
├── department: string | null
├── capacity: int | null
├── openTime: string | null     ← e.g. "Mon to Fri (9AM to 6PM)"
├── parent: Location | null     ← self-reference (adjacency list)
├── children: Location[]
└── deletedAt: Date | null      ← soft delete
```

**Location Number Generation:**

| Scenario             | Pattern       | Example              |
| -------------------- | ------------- | -------------------- |
| Root                 | `{B}-{NN}`    | `A-01`, `B-05`      |
| Sequential child     | `{parent}-{NN}` | `A-01-01`, `A-01-02` |
| Named child          | `{parent}-{Name}` | `A-01-Corridor`     |
| Deep child           | `{parent}-{NN}` | `A-01-01-M1`        |

### Booking

```
Booking
├── id: UUID (PK)
├── locationId: UUID (FK → Location)
├── bookerName: string
├── department: string
├── attendees: int
├── startTime: timestamp with time zone
├── endTime: timestamp with time zone
├── status: 'confirmed' | 'cancelled'
├── location: Location (relation)
└── deletedAt: Date | null    ← soft delete
```

### Entity Relationship

```
Location (1) ──── (N) Booking
  ↑ parent (self-ref, nullable)
  ↓ children (self-ref, inverse)
```

- Một Location có thể có nhiều Booking
- Location tự tham chiếu để tạo cây phân cấp (adjacency list)
- Booking không hỗ trợ đặt nhiều location cùng lúc (mỗi booking = 1 location)

## Validation Pipeline

Khi tạo/cập nhật booking:

```
Request → ValidationPipe (DTO) → BookingService → BookingValidator
                                                      │
                          ┌───────────────────────────┼───────────────────────────┐
                          ▼                           ▼                           ▼
                  1. Location tồn tại?       2. Department match?         3. Capacity OK?
                          │                           │                           │
                          └───────────────────────────┼───────────────────────────┘
                                                      ▼
                                          4. Open time valid? ──→ 5. No overlap?
                                                      │
                                                      ▼
                                              OK → return Location
                                              Error → throw (400/404/409)
```

### Validation Rules Detail

1. **Location check** — `LocationRepository.findOne(id)` → `NotFoundException` nếu null
2. **Department check** — Nếu location có department, phải khớp với `booking.department` → `BadRequestException`
3. **Capacity check** — Nếu location có capacity, `attendees <= capacity` → `BadRequestException`
4. **Open time check** — Parse chuỗi openTime thành `{startDay, endDay, startHour, endHour}`, kiểm tra:
   - Ngày trong tuần phải nằm trong khoảng Mon–Fri (hoặc Mon–Sat, Mon–Sun)
   - Giờ đặt phải nằm trong khoảng open–close
   - `"Always open"` bỏ qua toàn bộ
5. **Overlap check** — Query booking cùng location, cùng ngày, khoảng thời gian giao nhau:
   ```sql
   WHERE location_id = :locId
     AND start_time < :endTime
     AND end_time > :startTime
     AND (booking.id != :excludeId)  -- khi update
   ```

## Soft Delete Strategy

Cả Location và Booking đều dùng `@DeleteDateColumn` (TypeORM soft delete).

| Entity   | DELETE behavior                            |
| -------- | ------------------------------------------ |
| Location | `remove()`: nếu có children → `ConflictException` (trừ `force=true`). Nếu `force=true`, xoá tất cả descendants |
| Booking  | `cancel()`: set status='cancelled' + softDelete. GET không trả về cancelled |

## API Response Format

**Success:**
```json
{
  "status": 200,
  "message": "Success",
  "data": { ... }
}
```

**Error:**
```json
{
  "status": 400,
  "message": "Validation failed",
  "error": "Exceeds capacity. Maximum capacity: 10"
}
```

## Run Scripts

| Script           | Mô tả                                     |
| ---------------- | ----------------------------------------- |
| `npm run build`  | Compile TypeScript → `dist/`              |
| `npm run start:dev` | Dev server với watch mode             |
| `npm run start:prod` | Production (`node dist/main.js`)     |
| `npm test`       | Unit tests (Jest)                         |
| `npm run test:cov` | Unit tests + coverage report          |
| `npm run seed`   | Seed dữ liệu mẫu (locations + bookings)   |
| `npm run lint`   | ESLint                                    |
| `npm run format` | Prettier                                  |
