# System Design - Location & Booking Management API

## Project Overview

A RESTful API built with NestJS 11 that manages two core domains:

- **Location Management**: A hierarchical tree structure (building -> floors -> rooms) using the Materialized Path pattern. Each location has metadata like capacity, department assignment, and operating hours.
- **Booking Management**: Time-based reservations against locations with three validation rules and automatic overlap detection.

The API serves as a backend for organizing physical spaces and their usage within an organization.

---

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Runtime | Node.js (via NestJS 11) |
| Language | TypeScript 5.7 |
| Framework | NestJS 11 |
| ORM | TypeORM 0.3.20 |
| Database | PostgreSQL 16 |
| Validation | class-validator + class-transformer |
| Config | @nestjs/config |

---

## Architecture Diagram

```
+---------------------------------------------------------------------+
|                         CLIENT (HTTP)                                |
+---------------------------------------------------------------------+
                               |
                               v
+---------------------------------------------------------------------+
|                     GLOBAL MIDDLEWARE PIPELINE                       |
|                                                                      |
|  +-------------------+  +------------------+  +------------------+  |
|  | ValidationPipe    |  | LoggingInterceptor|  | TransformIntercept|  |
|  | (whitelist,       |  | (request/response |  | (wraps data in   |  |
|  |  forbidNonWhite,  |  |  logging with     |  |  {success, data, |  |
|  |  transform)       |  |  duration)        |  |  timestamp})     |  |
|  +-------------------+  +------------------+  +------------------+  |
|                                                                      |
|  +--------------------------------------------------------------+   |
|  |                HttpExceptionFilter (global)                   |   |
|  |  Catches all exceptions, returns uniform JSON error format   |   |
|  +--------------------------------------------------------------+   |
+---------------------------------------------------------------------+
                               |
                               v
+---------------------------------------------------------------------+
|                        CONTROLLER LAYER                              |
|                                                                      |
|  +----------------------------------+  +-------------------------+  |
|  |     LocationController           |  |    BookingController    |  |
|  |  @Controller('locations')        |  |  @Controller('bookings')|  |
|  |  - CRUD endpoints                |  |  - CRUD endpoints       |  |
|  |  - Query params: type, force     |  |  - Query params:        |  |
|  |                                  |  |    locationId, status,  |  |
|  |                                  |  |    dateFrom, dateTo,    |  |
|  |                                  |  |    page, limit          |  |
|  +----------------------------------+  +-------------------------+  |
+---------------------------------------------------------------------+
                               |
                               v
+---------------------------------------------------------------------+
|                         SERVICE LAYER                                |
|                                                                      |
|  +----------------------------------+  +-------------------------+  |
|  |     LocationService              |  |    BookingService        |  |
|  |  - create/update/remove          |  |  - create (validates    |  |
|  |  - generateLocationNumber        |  |    then saves)          |  |
|  |  - findAll (tree or flat)        |  |  - findAll (filtered,   |  |
|  |  - soft-delete with children     |  |    paginated)           |  |
|  |    and booking checks            |  |  - update (merge +      |  |
|  |                                  |  |    re-validate)         |  |
|  |                                  |  |  - cancel (status +     |  |
|  |                                  |  |    soft-delete)         |  |
|  +----------------------------------+  +-------------------------+  |
+---------------------------------------------------------------------+
                               |
                               v
+---------------------------------------------------------------------+
|                       VALIDATION LAYER                               |
|                                                                      |
|  +----------------------------------------------------------------+  |
|  |                    BookingValidator                             |  |
|  |                                                                 |  |
|  |  1. validateDepartment()  - department assignment check         |  |
|  |  2. validateCapacity()    - attendee count vs location capacity |  |
|  |  3. validateTimeRange()   - open hours compliance               |  |
|  |  4. checkOverlap()       - time overlap detection               |  |
|  +----------------------------------------------------------------+  |
+---------------------------------------------------------------------+
                               |
                               v
+---------------------------------------------------------------------+
|                       REPOSITORY LAYER                               |
|                                                                      |
|  +----------------------------------+  +-------------------------+  |
|  |  TypeORM Repository<Location>    |  | TypeORM Repository       |  |
|  |  + TreeRepository (mpath)        |  |   <Booking>             |  |
|  +----------------------------------+  +-------------------------+  |
+---------------------------------------------------------------------+
                               |
                               v
+---------------------------------------------------------------------+
|                          DATABASE                                    |
|                    PostgreSQL 16                                      |
|              Tables: locations, bookings                              |
+---------------------------------------------------------------------+
```

---

## Module Structure

### LocationModule

Handles CRUD operations on a hierarchical location tree. Every location is a node in the tree. Root nodes are buildings. Child nodes represent floors, wings, or rooms under their parent.

**Tree Strategy**: Materialized Path (`@Tree('materialized-path')`). Each node stores its full ancestor path as a string column (`mpath`), managed automatically by TypeORM.

### BookingModule

Handles time-based reservations against locations. Each booking references one location and carries a status (`confirmed` or `cancelled`). Deletion uses soft-delete after setting status to cancelled.

**Three validation rules** run sequentially before every create and update:

1. **Department Matching**: If the location has a department assigned, the booking's department must match it.
2. **Capacity Check**: The number of attendees must not exceed the location's capacity.
3. **Time Validation**: If the location has `openTime` rules (e.g., "Mon to Fri (9AM to 6PM)"), the booking must fall within those hours.

After all three rules pass, an **overlap check** runs to ensure no confirmed booking exists for the same location with overlapping time ranges.

### CommonModule

Three cross-cutting concerns applied globally:

- **HttpExceptionFilter** (`@Catch()`): Catches all exceptions, both `HttpException` and unhandled errors. Returns a uniform JSON shape: `{ success, statusCode, message, error, timestamp, path }`.
- **LoggingInterceptor**: Logs incoming requests (`--> METHOD /url [body]`) and outgoing responses (`<-- METHOD /url status (duration)`). Logs body only for POST/PUT/PATCH.
- **TransformInterceptor**: Wraps successful responses in `{ success: true, data, timestamp }`. Skips wrapping for already-sent responses and streamable objects.

---

## API Endpoints

### Location Endpoints

| Method | Path | Description | Query Params |
|--------|------|-------------|-------------|
| `POST` | `/api/locations` | Create a new location | - |
| `GET` | `/api/locations` | List all locations | `type`: `tree` (default) or `flat` |
| `GET` | `/api/locations/:id` | Get a single location with children and parent | - |
| `PATCH` | `/api/locations/:id` | Update location metadata | - |
| `DELETE` | `/api/locations/:id` | Soft-delete a location | `force`: `true` to delete with children |

### Booking Endpoints

| Method | Path | Description | Query Params |
|--------|------|-------------|-------------|
| `POST` | `/api/bookings` | Create a new booking (validates then saves) | - |
| `GET` | `/api/bookings` | List bookings with filters | `locationId`, `status`, `dateFrom`, `dateTo`, `page`, `limit` |
| `GET` | `/api/bookings/:id` | Get a single booking | - |
| `PATCH` | `/api/bookings/:id` | Update booking (re-validates) | - |
| `DELETE` | `/api/bookings/:id` | Cancel booking (status -> cancelled, then soft-delete) | - |

---

## Flow Diagrams

### Booking Creation Flow

```
+--------+     +-----------+     +------------+     +----------+     +--------+
| Client |     | Controller|     |   Service  |     |Validator |     |   DB   |
+--------+     +-----------+     +------------+     +----------+     +--------+
    |               |                  |                 |               |
    | POST /bookings|                 |                 |               |
    |-------------->|                  |                 |               |
    |               | CreateBookingDto|                 |               |
    |               |---------------->|                 |               |
    |               |                  | dto            |               |
    |               |                  |--------------->|               |
    |               |                  |                 |               |
    |               |                  |  +--------------------------+  |
    |               |                  |  | 1. validateDepartment()  |  |
    |               |                  |  | 2. validateCapacity()    |  |
    |               |                  |  | 3. validateTimeRange()   |  |
    |               |                  |  +--------------------------+  |
    |               |                  |                 |               |
    |               |                  |  (all passed)    |               |
    |               |                  |<---------------|               |
    |               |                  |                 |               |
    |               |                  | +---------------------------+  |
    |               |                  | | 4. checkOverlap()          | |
    |               |                  | | SELECT ... WHERE          | |
    |               |                  | |   locationId = :id        | |
    |               |                  | |   AND status = 'confirmed'| |
    |               |                  | |   AND startTime < :end    | |
    |               |                  | |   AND endTime > :start    | |
    |               |                  | +---------------------------+  |
    |               |                  |                 |               |
    |               |                  |  (no overlap)    |               |
    |               |                  |<---------------|               |
    |               |                  |                 |               |
    |               |                  |  INSERT booking |               |
    |               |                  |-------------------------------->|
    |               |                  |                 |               |
    |               |  BookingResponse |                 |               |
    |               |<----------------|                 |               |
    |  201 Created  |                 |                 |               |
    |<--------------|                 |                 |               |
```

### Location CRUD Flow

```
CREATE:
  Client -> POST /locations { name, building?, parentId?, ... }
    -> Controller receives CreateLocationDto
    -> LocationService.create()
      -> If parentId: find parent, inherit building
      -> generateLocationNumber(name, building, parent)
        -> If root: "{building}-{NN}" (auto-increment)
        -> If child with named pattern: "{parent}-{name}"
        -> If child unnamed: "{parent}-{NN}" (sibling count)
      -> TypeORM save (mpath auto-managed)
    -> Returns created Location

READ (tree):
  Client -> GET /locations?type=tree
    -> LocationService.findAll('tree')
    -> TreeRepository.findTrees()
    -> Returns nested tree structure

READ (flat):
  Client -> GET /locations?type=flat
    -> LocationService.findAll('flat')
    -> Repository.find() with relations, ordered by locationNumber
    -> Returns flat list with parent/children refs

UPDATE:
  Client -> PATCH /locations/:id { name?, department?, ... }
    -> LocationService.update(id, dto)
      -> Find existing, merge changes
      -> Repository.save()
    -> Returns updated Location

DELETE:
  Client -> DELETE /locations/:id?force=false
    -> LocationService.remove(id, force)
      -> If has children and !force: throw ConflictException
      -> If force: find descendants, check bookings via BookingCheckService
        -> If bookings exist: throw ConflictException
        -> Else: softRemove all descendants + node
      -> If no children: check bookings, then softRemove
    -> Returns { message: "Location deleted successfully" }
```

---

## Error Handling

All errors flow through the global `HttpExceptionFilter`. The filter categorizes exceptions into:

| Exception Type | HTTP Status | Behavior |
|---------------|-------------|----------|
| `NotFoundException` | 404 | Entity not found |
| `BadRequestException` | 400 | Validation failure (department mismatch, capacity exceeded, time outside hours) |
| `ConflictException` | 409 | Overlapping booking, location has children (force=false), bookings exist on delete |

**Uniform Error Response Format:**

```json
{
  "success": false,
  "statusCode": 400,
  "message": "Department mismatch: \"Room A\" thuoc IT, ban la HR",
  "error": "Bad Request",
  "timestamp": "2026-01-15T10:30:00.000Z",
  "path": "/api/bookings"
}
```

For unhandled (non-HttpException) errors, the filter logs the full stack trace and returns a 500 response with a generic message.

---

## Logging

The `LoggingInterceptor` logs every request and response:

**Request Log (incoming):**
- `POST/PUT/PATCH`: `--> POST /api/bookings {"locationId":"...","attendees":5}`
- `GET/DELETE`: `--> GET /api/locations?type=tree`

**Response Log (outgoing):**
- Success: `<-- POST /api/bookings 201 (42ms)`
- Error: `<-- POST /api/bookings 400 (15ms)`

---

## Key Design Decisions

### Why Materialized Path for Tree (not Adjacency List or Closure Table)

| Approach | Tradeoff |
|----------|----------|
| Adjacency List | Simple parent FK, but recursive queries needed for deep trees. Poor read performance. |
| Closure Table | Fast reads/writes for any depth, but requires a separate table and complex write maintenance. High storage overhead. |
| **Materialized Path** | Stores the full ancestor path as a string on each row. Good read performance for subtree queries. No extra table needed. TypeORM supports it natively with `@Tree('materialized-path')`. |

The location tree is relatively shallow (building -> floor -> room, typically 2-3 levels). Materialized Path provides a good balance of read performance and implementation simplicity. TypeORM's built-in TreeRepository methods (`findTrees`, `findDescendants`, `findAncestors`) work without additional configuration.

### Why Sequential Validation (not parallel) for Booking Rules

The three booking rules run synchronously in a fixed order because:

1. Each rule depends on data loaded in the same `validate()` method call. Running them sequentially avoids race conditions on the `Location` entity reference.
2. The rules are computationally trivial (O(1) string comparisons and arithmetic). There is no performance benefit to parallel execution.
3. Sequential validation produces deterministic error messages. The first failing rule always returns first, making debugging predictable.
4. The overlap check is a database query that must happen after all business rules pass. Keeping the pipe synchronous avoids complex orchestration.

### Why Soft Delete (data preservation)

Locations and Bookings use TypeORM's `@DeleteDateColumn` for soft deletes:

- **Bookings**: When a booking is cancelled, its status changes to `cancelled` before soft-delete. This preserves the booking record for auditing and historical reporting. All queries filter `WHERE deletedAt IS NULL`.
- **Locations**: Soft delete preserves the tree structure. If a location is accidentally deleted, the record is recoverable. It also prevents orphaned booking references from breaking.

The `BookingCheckService` (injected optionally into `LocationService`) prevents deletion of locations that have active or historical bookings, ensuring referential integrity at the application level.
