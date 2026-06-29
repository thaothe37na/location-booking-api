# SJ Assignment 2026 — Location & Booking Management API

RESTful API quản lý cây phân cấp vị trí (Location) và đặt phòng (Booking) với các business rules: kiểm tra department, sức chứa, giờ mở cửa, và phát hiện trùng lịch.

## Tech Stack

| Layer     | Technology                               |
| --------- | ---------------------------------------- |
| Runtime   | Node.js 22 + TypeScript                  |
| Framework | NestJS 11                                |
| ORM       | TypeORM 0.3 + PostgreSQL                 |
| Validation| class-validator + class-transformer      |
| API Docs  | Swagger / OpenAPI (via @nestjs/swagger)  |
| Testing   | Jest + ts-jest                           |

## Project Structure

```
src/
├── main.ts                          # Entry point, swagger setup, global pipes
├── app.module.ts                    # Root module
├── seed.ts                          # Database seeder
├── config/
│   └── database.config.ts           # TypeORM config (reads env vars)
├── common/
│   ├── filters/
│   │   └── http-exception.filter.ts
│   └── interceptors/
│       ├── logging.interceptor.ts
│       └── transform.interceptor.ts
└── modules/
    ├── location/
    │   ├── location.module.ts
    │   ├── location.controller.ts
    │   ├── location.service.ts
    │   ├── location.service.spec.ts
    │   ├── entities/
    │   │   └── location.entity.ts
    │   └── dto/
    │       ├── create-location.dto.ts
    │       └── update-location.dto.ts
    └── booking/
        ├── booking.module.ts
        ├── booking.controller.ts
        ├── booking.service.ts
        ├── booking.service.spec.ts
        ├── booking-validator.ts
        ├── booking-validator.spec.ts
        ├── entities/
        │   └── booking.entity.ts
        └── dto/
            ├── create-booking.dto.ts
            └── update-booking.dto.ts
```

## Quick Start (Docker)

**Yêu cầu:** Docker & Docker Compose.

```bash
# 1. Clone & cd
cd sys-des

# 2. Start PostgreSQL + App
docker compose up -d

# 3. Seed dữ liệu mẫu
docker compose exec app npm run seed

# 4. Mở browser
open http://localhost:3000/api/docs
```

App chạy ở `http://localhost:3000`, Swagger docs ở `http://localhost:3000/api/docs`.

## Manual Setup (không Docker)

**Yêu cầu:** Node.js 22, PostgreSQL 17, npm.

```bash
# 1. Install dependencies
npm install

# 2. Tạo database
createdb sys_des

# 3. Copy env (tuỳ chọn, mặc định đã đúng cho local)
cp .env.example .env

# 4. Chạy dev server (auto-restart khi có thay đổi)
npm run start:dev

# 5. Seed dữ liệu mẫu (terminal khác)
npm run seed
```

## Environment Variables

| Variable      | Mặc định    | Mô tả                   |
| ------------- | ----------- | ----------------------- |
| `DB_HOST`     | `localhost` | PostgreSQL host         |
| `DB_PORT`     | `5432`      | PostgreSQL port         |
| `DB_USERNAME` | `postgres`  | DB user                 |
| `DB_PASSWORD` | `postgres`  | DB password             |
| `DB_DATABASE` | `sys_des`   | DB name                 |
| `APP_PORT`    | `3000`      | API server port         |

## API Endpoints

### Locations

| Method   | Path                             | Mô tả                                    |
| -------- | -------------------------------- | ---------------------------------------- |
| `POST`   | `/api/locations`                 | Tạo location (root hoặc child)            |
| `GET`    | `/api/locations?type=tree`       | Lấy cây phân cấp đầy đủ (mặc định)        |
| `GET`    | `/api/locations?type=flat`       | Lấy danh sách phẳng (kèm parent/child)    |
| `GET`    | `/api/locations/:id`             | Chi tiết location                         |
| `PATCH`  | `/api/locations/:id`             | Cập nhật location                         |
| `DELETE` | `/api/locations/:id`             | Xoá (soft-delete), mặc định `force=false` |
| `DELETE` | `/api/locations/:id?force=true`  | Xoá cả children nếu có                    |

### Bookings

| Method   | Path                          | Mô tả                                    |
| -------- | ----------------------------- | ---------------------------------------- |
| `POST`   | `/api/bookings`               | Tạo booking (kèm validation tự động)      |
| `GET`    | `/api/bookings`               | Danh sách booking (phân trang, filter)    |
| `GET`    | `/api/bookings/:id`           | Chi tiết booking                          |
| `PATCH`  | `/api/bookings/:id`           | Cập nhật booking (re-validate)            |
| `DELETE` | `/api/bookings/:id`           | Cancel booking (status → cancelled, remains visible) |

**Query params cho `GET /api/bookings`:**

| Param        | Type   | Mô tả                                  |
| ------------ | ------ | --------------------------------------- |
| `page`       | int    | Số trang (mặc định 1)                   |
| `limit`      | int    | Số item mỗi trang (mặc định 10)         |
| `locationId` | string | Lọc theo location                       |
| `status`     | string | Lọc theo status (`confirmed`, `cancelled`) |
| `dateFrom`   | string | Từ ngày (ISO, ví dụ `2026-07-06`)       |
| `dateTo`     | string | Đến ngày (ISO, ví dụ `2026-07-07`)      |

## Business Rules (Validation)

Khi tạo hoặc cập nhật booking, hệ thống tự động kiểm tra:

1. **Location tồn tại** — `404` nếu không tìm thấy
2. **Department match** — `400` nếu location có department nhưng không khớp
3. **Sức chứa** — `400` nếu số người vượt quá capacity
4. **Giờ mở cửa** — `400` nếu đặt ngoài giờ (bao gồm cả ngày trong tuần)
   - Format: `"Mon to Fri (9AM to 6PM)"`, `"Mon to Sun (9AM to 6PM)"`
   - Đặc biệt: `"Always open"` bỏ qua kiểm tra giờ
5. **Trùng lịch** — `409` nếu có booking khác overlap cùng location, cùng khoảng thời gian

## Tests

```bash
# Chạy tất cả unit tests
npm test

# Watch mode
npm run test:watch

# Coverage
npm run test:cov
```

## Seed Data

Chạy `npm run seed` để tạo dữ liệu mẫu:

- **Locations:** 2 buildings (A, B), 15+ locations ở 3 cấp (Lobby, Corridor, Meeting Rooms, Utility, Sanitary, Pantry, Genset Room...)
- **Bookings:** 3 bookings mẫu vào thứ Hai và thứ Ba tuần sau, ở các phòng khác nhau (EFM, FSS, ASS)
