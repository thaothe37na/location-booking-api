# Database Design - Location & Booking Management API

## Entity Relationship Diagram

```
+-------------------------+          +---------------------------+
|       locations         |          |         bookings          |
+-------------------------+          +---------------------------+
| id (PK, UUID)           |<---------| locationId (FK)           |
| building                |    1:N   | id (PK, UUID)             |
| name                    |          | bookerName                |
| locationNumber (UQ)     |          | department                |
| department              |          | attendees (int)           |
| capacity (int)          |          | startTime (timestamptz)   |
| openTime                |          | endTime (timestamptz)     |
| mpath                   |          | status                    |
| parentId (FK, self)     |          | createdAt                 |
| createdAt               |          | updatedAt                 |
| updatedAt               |          | deletedAt                 |
| deletedAt               |          +---------------------------+
+-------------------------+
        |
        | (self-referencing tree, materialized path)
        v
+-------------------------+
|      children (1:N)      |
+-------------------------+
```

---

## Location Entity

The `locations` table stores a hierarchical tree of physical spaces. Each row is a node in the tree, linked to its parent via a self-referencing foreign key.

### Table: `locations`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK, default `gen_random_uuid()` | Primary identifier |
| `building` | VARCHAR(255) | NULLABLE | Building name. Root nodes set this; children inherit from parent at creation. |
| `name` | VARCHAR(255) | NOT NULL | Location name (e.g., "Room A", "Corridor", "3F") |
| `locationNumber` | VARCHAR(255) | NOT NULL, UNIQUE | Auto-generated unique code (e.g., "Building-A-01", "Building-A-01-Lobby") |
| `department` | VARCHAR(255) | NULLABLE | Assigned department. Only that department can book this location. |
| `capacity` | INTEGER | NULLABLE | Maximum number of people the space can hold |
| `openTime` | VARCHAR(255) | NULLABLE | Operating hours string (e.g., "Mon to Fri (9AM to 6PM)", "Always Open") |
| `mpath` | VARCHAR(255) | NULLABLE | Materialized path string. TypeORM auto-manages this for tree operations. |
| `parentId` | UUID | FK -> locations.id, NULLABLE | Parent node ID. NULL means this is a root-level building. |
| `createdAt` | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | Row creation timestamp |
| `updatedAt` | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | Last update timestamp |
| `deletedAt` | TIMESTAMPTZ | NULLABLE | Soft delete timestamp. NULL means the record is active. |

### Tree Pattern: Materialized Path

The entity uses TypeORM's `@Tree('materialized-path')` decorator. Under the hood, TypeORM adds and maintains the `mpath` column, which stores a dot-separated path of IDs representing the full ancestor chain.

Example: A room with ID `"abc-..."` whose parent is node `"def-..."` (whose parent is root `"ghi-..."`) has `mpath = "ghi-....def-....abc-..."`.

The `parentId` column serves as the direct parent foreign key. TypeORM's `TreeRepository` provides methods that query the `mpath` column for efficient subtree operations without recursive SQL:

- `findTrees()` - returns the full tree as nested objects
- `findDescendants(location)` - returns all descendants of a node
- `findAncestors(location)` - returns all ancestors of a node

### Location Number Generation

The `locationNumber` is generated automatically at creation time in the service layer:

| Node Type | Pattern | Example |
|-----------|---------|---------|
| Root (building) | `{building}-{NN}` (NN auto-increments per building) | `Building-A-01` |
| Named child | `{parentNumber}-{name}` for names matching `(Corridor\|Lobby\|Pantry\|Utility\|Sanitary\|Toilet\|Genset\|Meeting)` (case insensitive) | `Building-A-01-Lobby` |
| Unnamed child | `{parentNumber}-{NN}` (NN is 1-based sibling count) | `Building-A-01-03` |

---

## Booking Entity

The `bookings` table stores time-based reservations. Each booking belongs to exactly one location.

### Table: `bookings`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK, default `gen_random_uuid()` | Primary identifier |
| `locationId` | UUID | FK -> locations.id, NOT NULL, INDEXED | The location being booked |
| `bookerName` | VARCHAR(255) | NOT NULL | Name of the person making the booking |
| `department` | VARCHAR(50) | NOT NULL | Department of the booker (used for department matching validation) |
| `attendees` | INTEGER | NOT NULL | Number of attendees (validated against location capacity) |
| `startTime` | TIMESTAMPTZ | NOT NULL | Booking start time (ISO 8601) |
| `endTime` | TIMESTAMPTZ | NOT NULL | Booking end time (ISO 8601) |
| `status` | VARCHAR(20) | NOT NULL, DEFAULT 'confirmed' | Booking status: `confirmed` or `cancelled` |
| `createdAt` | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | Row creation timestamp |
| `updatedAt` | TIMESTAMPTZ | NOT NULL, DEFAULT NOW() | Last update timestamp |
| `deletedAt` | TIMESTAMPTZ | NULLABLE | Soft delete timestamp. NULL means active. |

### Indexes

| Index Name | Columns | Purpose |
|------------|---------|---------|
| `IDX_bookings_location_status` | `locationId`, `status` | Speeds up overlap detection queries that check for confirmed bookings at a specific location |
| `IDX_bookings_locationId` | `locationId` | Speeds up queries filtering bookings by location (standalone FK access) |
| `IDX_bookings_time_range` | `startTime`, `endTime` | (Optional, via query patterns) Speeds up date-range filtered queries |

The composite index on `(locationId, status)` is the most important one. It directly supports the overlap check query:

```sql
SELECT * FROM bookings
WHERE "locationId" = $1
  AND status = 'confirmed'
  AND "deletedAt" IS NULL
  AND "startTime" < $2
  AND "endTime" > $3
```

This query benefits from an index that narrows by location and status first, then scans time ranges.

---

## Relationships

### Location 1:N Booking

- One location can have many bookings (past, present, and future).
- Each booking references exactly one location via `locationId`.
- The foreign key uses `ON DELETE RESTRICT` to prevent deleting a location that has bookings (enforced at the database level).

### Location self-referencing tree

- A location can have many children (nested sub-locations).
- Each location references its parent via `parentId` (nullable for root nodes).
- Cascade deletion is handled at the application layer (soft-delete with booking checks).

---

## SQL DDL

```sql
-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- Table: locations
-- ============================================================
CREATE TABLE "locations" (
    "id"             UUID DEFAULT gen_random_uuid() NOT NULL,
    "building"       VARCHAR(255) NULL,
    "name"           VARCHAR(255) NOT NULL,
    "locationNumber" VARCHAR(255) NOT NULL,
    "department"     VARCHAR(255) NULL,
    "capacity"       INTEGER NULL,
    "openTime"       VARCHAR(255) NULL,
    "mpath"          VARCHAR(255) NULL,
    "parentId"       UUID NULL,
    "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "deletedAt"      TIMESTAMPTZ NULL,

    CONSTRAINT "PK_locations_id" PRIMARY KEY ("id"),
    CONSTRAINT "UQ_locations_locationNumber" UNIQUE ("locationNumber"),
    CONSTRAINT "FK_locations_parent" FOREIGN KEY ("parentId")
        REFERENCES "locations"("id") ON DELETE NO ACTION
);

-- ============================================================
-- Table: bookings
-- ============================================================
CREATE TABLE "bookings" (
    "id"         UUID DEFAULT gen_random_uuid() NOT NULL,
    "locationId" UUID NOT NULL,
    "bookerName" VARCHAR(255) NOT NULL,
    "department" VARCHAR(50) NOT NULL,
    "attendees"  INTEGER NOT NULL,
    "startTime"  TIMESTAMPTZ NOT NULL,
    "endTime"    TIMESTAMPTZ NOT NULL,
    "status"     VARCHAR(20) NOT NULL DEFAULT 'confirmed',
    "createdAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "deletedAt"  TIMESTAMPTZ NULL,

    CONSTRAINT "PK_bookings_id" PRIMARY KEY ("id"),
    CONSTRAINT "FK_bookings_location" FOREIGN KEY ("locationId")
        REFERENCES "locations"("id") ON DELETE RESTRICT
);

-- Indexes for bookings
CREATE INDEX "IDX_bookings_locationId"
    ON "bookings" ("locationId");

CREATE INDEX "IDX_bookings_location_status"
    ON "bookings" ("locationId", "status");
```

---

## Indexes Explained

| Index | Why It Exists |
|-------|---------------|
| `IDX_bookings_locationId` | Every booking query starts by filtering on `locationId` (list by location, overlap check, etc.). A single-column index speeds all these queries. |
| `IDX_bookings_location_status` | The overlap check filters on both `locationId` AND `status = 'confirmed'`. A composite index lets PostgreSQL seek directly to the relevant rows without filtering out cancelled bookings in a separate step. |
| `UQ_locations_locationNumber` | The `locationNumber` is used as a human-readable identifier. The unique constraint ensures no duplicates and supports lookups by location number. |

No additional indexes are needed for `startTime` and `endTime` alone, because the composite index on `(locationId, status)` combined with the time-range WHERE clauses is selective enough for the expected data volume.

---

## Soft Delete Strategy

Both entities use TypeORM's `@DeleteDateColumn()` decorator, which adds a `deletedAt` column of type `TIMESTAMPTZ`.

### Behavior

- **Soft delete**: Calling `softRemove()` or `softDelete()` sets `deletedAt` to the current timestamp instead of removing the row.
- **Automatic filtering**: TypeORM's `FindOptionsWhere` and `find*` methods automatically add `WHERE deletedAt IS NULL` to queries. The service layer uses `createQueryBuilder` with explicit `.where('booking.deletedAt IS NULL')` for paginated queries.
- **Recovery**: Rows can be restored by setting `deletedAt = NULL` if needed.
- **Cancel flow for bookings**: Booking cancellation first sets `status = 'cancelled'`, then calls `softDelete()`. This preserves the booking record for auditing while marking it as inactive.

### Why Soft Delete

1. **Audit trail**: Historical booking records are preserved for reporting and analysis.
2. **Data integrity**: Deleted locations do not orphan booking records. The `ON DELETE RESTRICT` foreign key on `bookings.locationId` prevents hard deletion of locations with bookings anyway, but soft delete provides an additional safety net.
3. **Recoverability**: Accidental deletions can be reversed by a database administrator.
4. **Consistency**: Both entities follow the same pattern, making query behavior predictable.

### Query Impact

All API queries explicitly filter out soft-deleted records:

```sql
WHERE "locations"."deletedAt" IS NULL
WHERE "booking"."deletedAt" IS NULL
```

The soft-delete pattern does not add significant query overhead because the `deletedAt` column is a simple NULL check that indexes naturally support.
