# PLAN TRIỂN KHAI: SJ ASSIGNMENT 2026

## 📋 Tổng Quan
Xây dựng RESTful API backend với **NestJS + TypeScript + TypeORM + PostgreSQL** cho:
1. **Location Management** - CRUD cây phân cấp vị trí tòa nhà (Building → Floor → Room)
2. **Booking Management** - Đặt phòng với validation (Department, Capacity, Open Time)

---

## 🏗 Kiến Trúc Hệ Thống

### Công Nghệ
| Thành phần | Công nghệ |
|---|---|
| Runtime | NodeJS 20+ |
| Framework | NestJS 11 |
| Ngôn ngữ | TypeScript 5.x |
| ORM | TypeORM 0.3.x |
| Database | PostgreSQL 16 |
| Validation | class-validator + class-transformer |
| API Doc | Swagger (Optional) |

### Cấu Trúc Project
```
sys-des/
├── src/
│   ├── modules/
│   │   ├── location/
│   │   │   ├── dto/
│   │   │   │   ├── create-location.dto.ts
│   │   │   │   ├── update-location.dto.ts
│   │   │   │   └── location-response.dto.ts
│   │   │   ├── entities/
│   │   │   │   └── location.entity.ts
│   │   │   ├── location.controller.ts
│   │   │   ├── location.service.ts
│   │   │   └── location.module.ts
│   │   └── booking/
│   │       ├── dto/
│   │       │   ├── create-booking.dto.ts
│   │       │   ├── update-booking.dto.ts
│   │       │   └── booking-response.dto.ts
│   │       ├── entities/
│   │       │   └── booking.entity.ts
│   │       ├── interfaces/
│   │       │   └── open-time.interface.ts    # Interface cho parsed openTime
│   │       ├── booking.controller.ts
│   │       ├── booking.service.ts
│   │       ├── booking.module.ts
│   │       └── booking.validator.ts           # 3 rules validation
│   ├── common/
│   │   ├── filters/
│   │   │   └── http-exception.filter.ts
│   │   ├── interceptors/
│   │   │   ├── logging.interceptor.ts
│   │   │   └── transform.interceptor.ts       # Chuẩn hóa response format
│   │   └── pipes/
│   │       └── validation.pipe.ts
│   ├── config/
│   │   └── database.config.ts
│   ├── app.module.ts
│   └── main.ts
├── docs/
│   ├── system-design.md
│   └── database-design.md
├── test/ (E2E tests)
├── seed.ts (data seeding)
├── .env
├── package.json
├── tsconfig.json
└── nest-cli.json
```

---

## 🗄 Thiết Kế Database

### Entity Diagram

```
Location (tree - materialized-path)
┌──────────────────────────────┐
│ id (UUID, PK)                │
│ building (varchar, nullable) │ ← Tên tòa nhà (vd: "A", "B")
│ name (varchar)               │ ← Tên location (vd: "Meeting Room 1")
│ locationNumber (varchar)     │ ← Mã location UNIQUE (vd: "A-01-01")
│   → tự động sinh từ parent
│   → format: {parentNumber}-{nextSeq}
│   → vd: parent "A-01" → "A-01-01", "A-01-02"...
│       root "A" → "A-01", "A-02"...
│ department (varchar, null)   │ ← Phòng ban phụ trách (vd: "EFM", "FSS")
│ capacity (int, null)         │ ← Sức chứa (vd: 10, 50)
│ openTime (varchar, null)     │ ← Giờ mở cửa raw string:
│   "Mon to Fri (9AM to 6PM)" │
│   "Always open"              │
│   "Mon to Sun (9AM to 6PM)" │
│   "Mon to Sat (9AM to 6PM)" │
│ mpath (text)                 │ ← Materialized path do TypeORM tự quản lý
│ parentId (UUID, FK, null)    │ ← Self-referencing → Location.id
│ createdAt (timestamptz)      │
│ updatedAt (timestamptz)      │
│ deletedAt (timestamptz)      │ ← Soft delete
└─────────────┬────────────────┘
              │ 1:N
              │
┌─────────────┴────────────────┐
│ Booking (bảng đặt phòng)     │
├──────────────────────────────┤
│ id (UUID, PK)                │
│ locationId (UUID, FK)        │ ← NOT NULL, References Location.id
│ bookerName (varchar)         │ ← Tên người đặt
│ department (varchar)         │ ← Phòng ban người đặt (dùng để check rule 1)
│ attendees (int)              │ ← Số người tham dự
│ startTime (timestamptz)      │ ← Thời gian bắt đầu
│ endTime (timestamptz)        │ ← Thời gian kết thúc (phải > startTime)
│ status (enum)                │ ← 'confirmed' | 'cancelled'
│   → Mặc định 'confirmed'     │
│   → Khi cancel → set 'cancelled' (giữ lại lịch sử)
│ createdAt (timestamptz)      │
│ updatedAt (timestamptz)      │
│ deletedAt (timestamptz)      │ ← Soft delete (chỉ cancel mới xóa mềm)
├──────────────────────────────┤
│ INDEX (locationId, status)   │
│ INDEX (startTime, endTime)   │ ← Index cho overlapping check
│ UNIQUE? Không unique         │
│ → Overlap check bằng logic   │
│   service, ko dùng constraint│
└──────────────────────────────┘
```

### Lựa Chọn Tree Pattern: **Materialized Path**
- TypeORM hỗ trợ sẵn `@Tree("materialized-path")` + `TreeRepository`
- `mpath` column tự động duy trì đường dẫn (vd: `A.A-01.A-01-01`)
- `findTrees()` trả về cây hoàn chỉnh
- `findDescendants()` / `findAncestors()` lấy subtree dễ dàng
- Phù hợp với dữ liệu hierarchical không quá sâu (Building → Floor → Room)

---

## 🔄 Flow Hoạt Động Chi Tiết

### 2.1 Luồng User - Location Management (Quản trị viên)

```
Quản trị viên
    │
    ├── POST /api/locations
    │   body: { name, building, parentId, department?, capacity?, openTime? }
    │   │
    │   ▼
    │   Service:
    │   1. Validate parentId tồn tại (nếu có)
    │   2. Tự động sinh locationNumber:
    │      ┌─────────────────────────────────────────────────────┐
    │      │  TH không có parent (root = Building):               │
    │      │    → Tìm max sequence trong building này             │
    │      │    → locationNumber = "{building}-{seq:02d}"         │
    │      │    → vd: Building A → A-01, A-02...                  │
    │      │                                                      │
    │      │  TH có parent:                                       │
    │      │    → Tìm max sequence trong siblings                 │
    │      │    → locationNumber = "{parentNumber}-{seq:02d}"     │
    │      │    → vd: parent A-01 → A-01-01, A-01-02...           │
    │      │                                                      │
    │      │  TH là "named" (Corridor, Lobby, Pantry...):         │
    │      │    → Phân biệt: nếu name match pattern:               │
    │      │      /^(Corridor|Lobby|Pantry|Utility|Sanitary|       │
    │      │        Toilet|Genset|Meeting)$/i → dùng named        │
    │      │    → locationNumber = "{parentNumber}-{Name}"        │
    │      │    → vd: parent A-01 → A-01-Corridor, A-01-Lobby     │
    │      └─────────────────────────────────────────────────────┘
    │   3. Create + return 201
    │
    ├── GET /api/locations?type=tree|flat
    │   → tree (default): locationRepo.findTrees() → nested JSON
    │   → flat: array phẳng LocationResponse[] (ko children),
    │     mỗi item có thêm parentId để client tự build tree
    │   → Response: tree JSON (parent → children → ...)
    │
    ├── GET /api/locations/:id
    │   → Service: findOne + children
    │
    ├── PATCH /api/locations/:id
    │   body: { name?, capacity?, department?, openTime? }
    │   → Service: update + return updated
    │   → Ko cho đổi parent (ko move)
    │   → Ko cho đổi building (fixed)
    │   → Ko cho đổi locationNumber (auto)
    │
    └── DELETE /api/locations/:id
        → Service: soft-delete (deletedAt)
        → Không delete được nếu có children → 409 Conflict
        → Nếu muốn xóa subtree → force delete with children
```

### 2.2 Luồng User - Booking Management (Nhân viên)

```
Nhân viên
    │
    ├── POST /api/bookings
    │   body: {
    │     locationId: "uuid",
    │     bookerName: "Nguyen Van A",
    │     department: "EFM",
    │     attendees: 5,
    │     startTime: "2026-07-01T10:00:00Z",
    │     endTime: "2026-07-01T11:00:00Z"
    │   }
    │   │
    │   ▼
    │   Validator chạy 3 rules SEQUENTIAL (dừng ngay khi fail):
    │
    │   RULE 1: Department Matching
    │   ├── Lấy location từ DB
    │   ├── Nếu location.department === null → BỎ QUA (ai cũng đặt được)
    │   ├── Nếu booking.department !== location.department
    │   │   → throw 400: "{location.name} thuộc {location.department},
    │   │     bạn thuộc {booking.department}. Không được phép đặt."
    │   └── OK → qua Rule 2
    │
    │   RULE 2: Capacity Check
    │   ├── Nếu location.capacity === null → BỎ QUA
    │   ├── Nếu booking.attendees > location.capacity
    │   │   → throw 400: "{location.name} chỉ chứa tối đa
    │   │     {location.capacity} người, yêu cầu {booking.attendees}."
    │   └── OK → qua Rule 3
    │
    │   RULE 3: Time Validation
    │   ├── Nếu location.openTime === null hoặc "Always open" → BỎ QUA
    │   ├── Parse openTime string:
    │   │   ┌─────────────────────────────────────────────────────┐
    │   │   │  Regex /^([A-Z][a-z]{2}) to ([A-Z][a-z]{2}) \((.*)\)$/│
    │   │   │  Input: "Mon to Fri (9AM to 6PM)"                    │
    │   │   │  Output: { startDay: 1, endDay: 5,                   │
    │   │   │            startTime: "9AM", endTime: "6PM" }        │
    │   │   │                                                      │
    │   │   │  Map day: Mon=1, Tue=2, Wed=3, Thu=4, Fri=5,        │
    │   │   │           Sat=6, Sun=7                               │
    │   │   │                                                      │
    │   │   │  ⚠️ QUAN TRỌNG: JavaScript Date.getDay() trả về     │
    │   │   │    Sun=0, Mon=1,...Sat=6                             │
    │   │   │    → Convert: dayOfWeek = getDay() === 0 ? 7 :      │
    │   │   │      getDay() để Sun=7 khớp với parser               │
    │   │   │                                                      │
    │   │   │  Parse time: "9AM" → 9, "6PM" → 18                  │
    │   │   |  "7:30PM" → 19.5                                     │
    │   │   └─────────────────────────────────────────────────────┘
    │   ├── Check dayOfWeek nằm trong [startDay, endDay]           │
    │   ├── Check booking.startTime.getHours() >= startHour
    │   ├── Check booking.endTime.getHours() <= endHour
    │   │   (hoặc endTime trong cùng ngày)
    │   ├── Fail → throw 400: "Phòng chỉ mở cửa {openTime}.
    │   │     Booking của bạn nằm ngoài khung giờ cho phép."
    │   └── OK → qua kiểm tra overlap
    │
    │   ┌───────────────────────────────────────────────────────────┐
    │   │  ⚡ KIỂM TRA OVERLAP (trùng lịch)                        │
    │   │                                                          │
    │   │  SELECT * FROM booking                                   │
    │   │  WHERE locationId = :locationId                          │
    │   │    AND status = 'confirmed'                              │
    │   │    AND startTime < :endTime                              │
    │   │    AND endTime > :startTime                              │
    │   │    AND deletedAt IS NULL                                 │
    │   │    -- Khi gọi từ PATCH (update): thêm dòng sau           │
    │   │    -- AND id != :currentBookingId                        │
    │   │    -- Khi gọi từ POST (create): KHÔNG thêm               │
    │   │                                                          │
    │   │  → Nếu có kết quả → throw 409: "Phòng đã được đặt        │
    │   │    trước đó từ {existing.startTime} đến {existing.endTime}"│
    │   │  → Ko có → cho phép tạo                                  │
    │   └───────────────────────────────────────────────────────────┘
    │
    │   ✅ ALL PASS → 201 Created + booking data
    │
    ├── GET /api/bookings
    │   query: ?locationId=&status=&date=&page=&limit=
    │   → Service: query + paginate
    │
    ├── GET /api/bookings/:id
    │   → Service: findOne + location detail
    │
    ├── PATCH /api/bookings/:id
    │   body: { attendees?, startTime?, endTime? }
    │   → Chạy lại validator (re-validate all rules)
    │   → Không cho đổi location (cancel rồi tạo mới)
    │   → Không cho đổi department (cancel rồi tạo mới)
    │
    └── DELETE /api/bookings/:id
        → Soft-delete (set status='cancelled' + deletedAt)
        → Giữ lại lịch sử booking
```

---

## 📡 API Design (Full Spec)

### Location Endpoints

| Method | Endpoint | Request | Response | Validation |
|--------|----------|---------|----------|------------|
| `POST` | `/api/locations` | `{ name, building?, parentId?, department?, capacity?, openTime? }` | `201` LocationResponse | name: required, string, max 255. building: string. parentId: valid UUID (nếu có). capacity: positive int. openTime: string enum |
| `GET` | `/api/locations` | `?type=tree\|flat` | `200` LocationResponse[] | type=tree default (có children nested), type=flat (phẳng, ko children) |
| `GET` | `/api/locations/:id` | - | `200` LocationResponse + children | id: valid UUID |
| `PATCH` | `/api/locations/:id` | `{ name?, department?, capacity?, openTime? }` | `200` LocationResponse | Ko update building, parentId, locationNumber |
| `DELETE` | `/api/locations/:id` | `?force=false` | `200 \| 409` | Nếu có children → 409 (trừ force=true) |

### Booking Endpoints

| Method | Endpoint | Request | Response | Validation |
|--------|----------|---------|----------|------------|
| `POST` | `/api/bookings` | `{ locationId, bookerName, department, attendees, startTime, endTime }` | `201` BookingResponse | 3 rules + overlap check + startTime < endTime |
| `GET` | `/api/bookings` | `?locationId&status&dateFrom&dateTo&page=1&limit=20` | `200` PaginatedResponse | status: confirmed\|cancelled. page/limit pagination |
| `GET` | `/api/bookings/:id` | - | `200` BookingResponse | id: UUID |
| `PATCH` | `/api/bookings/:id` | `{ attendees?, startTime?, endTime? }` | `200` BookingResponse | Re-run 3 rules. Ko đổi location/department |
| `DELETE` | `/api/bookings/:id` | - | `200` { status: 'cancelled' } | Soft delete, keep history |

### Error Response Format (CHUẨN HÓA)

**Response shape cho mọi request:**
```json
// Thành công
{
  "success": true,
  "data": { ... },
  "timestamp": "2026-06-29T22:00:00.000Z"
}

// Lỗi
{
  "success": false,
  "statusCode": 400,
  "message": "Department mismatch",
  "error": "Bad Request",
  "details": [
    { "field": "department", "message": "Phòng này thuộc EFM, bạn là FSS" }
  ],
  "timestamp": "2026-06-29T22:00:00.000Z",
  "path": "/api/bookings"
}
```

---

## 📝 Chi Tiết Implementation

### Wave 1: Khởi Tạo Project (1 task)
- `nest new sys-des --package-manager npm`
- Cài đặt dependencies: `@nestjs/typeorm`, `typeorm`, `pg`, `class-validator`, `class-transformer`, `@nestjs/config`
- Cấu hình TypeORM với PostgreSQL (dùng ConfigService + .env)
- Cấu hình Logger (dùng NestJS Logger / ConsoleLogger)
- Thiết lập Exception Filter global (format response chuẩn)
- Thiết lập Validation Pipe global (whitelist: true, forbidNonWhitelisted: true)
- Thiết lập Transform Interceptor (wrap response { success, data, timestamp })
- Cấu hình CORS (cho phép frontend gọi API)

### Wave 2: Location Module (3 tasks song song)
1. **Entity**: `location.entity.ts` với `@Tree("materialized-path")`, self-referencing parent-children, soft delete
2. **DTOs**: 
   - `create-location.dto.ts`: name (required), building, parentId (optional UUID), department, capacity (positive int), openTime
   - `update-location.dto.ts`: Partial of create (ko cho sửa building/parent/locationNumber)
   - `location-response.dto.ts`: Response shape (dùng @Exclude() để ẩn deletedAt etc.)
3. **Service + Controller + Module**:
   - Service: CRUD operations + tree queries (dùng TreeRepository.findTrees())
   - Service: Auto-generate locationNumber logic (đếm siblings → next sequence)
   - Service: Check children exist trước khi delete
   - Controller: REST endpoints
   - Module: Import TypeOrmModule.forFeature([Location])

### Wave 3: Booking Module (3 tasks song song)
1. **Entity**: `booking.entity.ts` với FK → Location, status enum, soft delete
2. **DTOs**:
   - `create-booking.dto.ts`: locationId, bookerName, department, attendees, startTime, endTime
   - `update-booking.dto.ts`: Partial create (chỉ attendees, startTime, endTime)
   - `booking-response.dto.ts`: Response shape + location name
3. **OpenTime Parser**:
   - Interface: `OpenTimeRules { startDay: number, endDay: number, startHour: number, endHour: number }`
   - Parser: Regex extract + map day names to numbers + convert time string to hours
   - Handle special cases: "Always open", null
4. **Validator**: `booking.validator.ts`
   - Rule 1: Department Matching
   - Rule 2: Capacity Check
   - Rule 3: Time Validation (dùng OpenTime Parser)
   - Overlap Check (query DB)
5. **Service + Controller + Module**:
   - Service: CRUD + gọi validator trước create/update
   - Controller: REST endpoints
   - Module: Import TypeOrmModule.forFeature([Booking])

### Wave 4: Testing & Documentation (2 tasks song song)
1. **Documentation**:
   - `docs/system-design.md`: Kiến trúc hệ thống, flow diagrams, decisions
   - `docs/database-design.md`: ERD, schema, relationships, indexes
2. **Data Seeding**: Script seed dữ liệu mẫu từ file assignment (cây Building A + B)
3. **Manual QA**: Test 6 scenarios với curl

---

## ✅ Scenario Test Contract

### Scenario 1 (Happy Path): Tạo Location + Booking thành công
- **Step 1**: POST /api/locations body { name: "Floor 2", building: "A", parentId: null }
  - **Expect**: 201, locationNumber = "A-02"
- **Step 2**: POST /api/locations body { name: "Meeting Room 1", parentId: "<A-02-id>", department: "EFM", capacity: 10, openTime: "Mon to Fri (9AM to 6PM)" }
  - **Expect**: 201, locationNumber = "A-02-01"
- **Step 3**: POST /api/bookings body { locationId: "<A-02-01-id>", bookerName: "Test", department: "EFM", attendees: 5, startTime: "2026-07-01T10:00:00Z", endTime: "2026-07-01T11:00:00Z" }
  - **Expect**: 201 Created + booking confirmed

### Scenario 2 (Edge): Booking bị reject vì Department mismatch
- **Input**: POST /api/bookings với department "FSS" vào phòng của "EFM"
- **Expect**: 400, message "Department mismatch"

### Scenario 3 (Edge): Booking bị reject vì vượt quá Capacity
- **Input**: POST /api/bookings với attendees = 20 vào phòng capacity = 10
- **Expect**: 400, message "Exceeds capacity"

### Scenario 4 (Edge): Booking bị reject vì ngoài giờ hoạt động
- **Input**: POST /api/bookings với startTime = Thứ 7 vào phòng mở "Mon to Fri"
- **Expect**: 400, message "Outside open hours"

### Scenario 5 (Edge): Booking bị reject vì trùng lịch (overlap)
- **Input**: POST /api/bookings với time trùng với booking đã có
- **Expect**: 409, message "Phòng đã được đặt"

### Scenario 6 (Edge): Xóa Location có children
- **Input**: DELETE /api/locations/{parent_id} (location có con)
- **Expect**: 409 Conflict với message "Cannot delete location with children"

### Scenario 7 (Regression): Location tree vẫn đúng sau CRUD
- **Input**: GET /api/locations sau khi create/update/delete
- **Expect**: Tree structure còn nguyên vẹn, không có node orphan

---

## 📋 Danh Sách Công Việc (Todo)

| # | Task | Wave | Phụ thuộc |
|---|------|------|-----------|
| 1 | Khởi tạo NestJS project + config database + global pipes/filters/interceptors | Wave 1 | - |
| 2.1 | Tạo Location entity (tree materialized-path + soft delete) | Wave 2 | 1 |
| 2.2 | Tạo Location DTOs (create/update/response + class-validator) | Wave 2 | 1 |
| 2.3 | Tạo Location service (CRUD + auto locationNumber + tree queries) + controller + module | Wave 2 | 2.1, 2.2 |
| 3.1 | Tạo Booking entity (FK → Location + status enum + indexes) | Wave 3 | 2.1 |
| 3.2 | Tạo OpenTime Parser + Booking Validator (3 rules + overlap check) | Wave 3 | 2.1 |
| 3.3 | Tạo Booking service (CRUD + validation hooks) + controller + module | Wave 3 | 3.1, 3.2 |
| 4a | Viết system-design.md + database-design.md | Wave 4 | 1, 2, 3 |
| 4b | Tạo seed data script (Building A, B từ assignment) | Wave 4 | 2, 3 |
| 5 | Kiểm thử manual toàn bộ 7 scenarios | Wave 4 | 4b |
| 6 | Push lên GitHub | Wave 4 | 5 |

---

## 🚀 Hướng Dẫn Triển Khai

### Bước 1: Khởi tạo
```bash
nest new sys-des --package-manager npm
cd sys-des
npm install @nestjs/typeorm typeorm pg class-validator class-transformer @nestjs/config
```

### Bước 2: Cấu hình Database (`.env`)
```env
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_DATABASE=sys_des
```

### Bước 3: Global Config
- `ValidationPipe` với `whitelist: true, forbidNonWhitelisted: true, transform: true`
- `HttpExceptionFilter` format response error nhất quán
- `LoggingInterceptor` log request/response
- `TransformInterceptor` wrap response `{ success, data, timestamp }`

### Bước 4: Location Entity với Materialized Path
```typescript
import { Entity, Tree, Column, PrimaryGeneratedColumn, TreeChildren, TreeParent, CreateDateColumn, UpdateDateColumn, DeleteDateColumn } from 'typeorm';

@Entity('locations')
@Tree('materialized-path')
export class Location {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  building: string;

  @Column()
  name: string;

  @Column({ unique: true })
  locationNumber: string;

  @Column({ nullable: true })
  department: string;

  @Column({ nullable: true, type: 'int' })
  capacity: number;

  @Column({ nullable: true })
  openTime: string;

  @TreeChildren()
  children: Location[];

  @TreeParent()
  parent: Location;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date;
}
```

### Bước 5: OpenTime Parser + Validator (core business)
```typescript
// interfaces/open-time.interface.ts
export interface OpenTimeRules {
  startDay: number;  // 0=Sun, 1=Mon, ..., 6=Sat
  endDay: number;
  startHour: number; // 0-23
  endHour: number;   // 0-23
}

// booking.validator.ts
// Parse "Mon to Fri (9AM to 6PM)" → { startDay:1, endDay:5, startHour:9, endHour:18 }
// Check department, capacity, time, overlap
```

### Bước 6: Auto-generate Location Number
```typescript
// Logic trong location.service.ts
async generateLocationNumber(parent?: Location): Promise<string> {
  if (!parent) {
    // Root node: {building}-{seq}
    const maxSeq = await this.findMaxSequence(null, building);
    return `${building}-${String(maxSeq + 1).padStart(2, '0')}`;
  }
  // Child node: {parentNumber}-{seq}
  const siblings = await this.countChildren(parent.id);
  return `${parent.locationNumber}-${String(siblings + 1).padStart(2, '0')}`;
}
```

---

## 📁 Output & Evidence

Hoàn thành → t sẽ:
1. Run full manual QA với curl commands (7 scenarios)
2. Capture response cho mỗi scenario
3. LSP diagnostics sạch
4. Push lên GitHub (nếu m yêu cầu)

---

## 🔍 So Sánh: Plan Cũ vs Plan Mới

| Mục | Plan Cũ | Plan Mới |
|-----|---------|----------|
| Flow user interaction | ❌ Không có | ✅ Mô tả từng bước chi tiết |
| Sinh locationNumber | ❌ Ko định nghĩa | ✅ Logic auto-generate đầy đủ |
| Parse openTime | ❝parse string❞ chung chung | ✅ Regex + day mapping + time conversion |
| Error response format | ❌ Ko spec | ✅ JSON shape chuẩn |
| Overlap check | ❌ Ko đề cập | ✅ SQL query + 409 response |
| API full spec | ❌ Mơ hồ | ✅ Request/Response/Validation từng endpoint |
| DTO files | ❌ Ko liệt kê | ✅ File list + class-validator rules |
| Soft delete behavior | ❌ Mơ hồ | ✅ Giữ history, set cancelled |
| Scenario 5 (overlap) | ❌ Ko có | ✅ Thêm scenario mới |
| Pagination | ❌ Ko có | ✅ booking listing có page/limit |
