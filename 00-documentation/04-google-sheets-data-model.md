# 04 — Google Sheets Data Model (Canonical Schema)

## 1. Document Control

- **Product:** Personal Dashboard (Student Management Dashboard)
- **Document ID:** 04
- **Status:** Authoritative Datastore Specification
- **Version:** 5.0.0 (Strict Four-Table Canonical Architecture)
- **Last Verified Date:** 2026-11-17
- **Canonical Spreadsheet:** `Private Class Dashboard` (`1cVQknq_Ix-T6igp7c-DwwuYHvgn60fVGbwTGZfGSii8`)
- **Spreadsheet Owner:** `ashreya0502@gmail.com`

---

## 2. Canonical Data Architecture Principles

1. **Strictly Four Tables Only:**
   The entire application datastore consists of **exactly four physical Google Sheets tables**: `Students`, `Packages`, `Payments`, and `ClassSessions`. `MeetingLinks` and `StudentNotes` are permanently removed.
2. **Schema Restrictions (Non-Negotiable):**
   Documentation and code must never invent, reference, or create any of the following as active Google Sheets tables:
   - `MeetingLinks` (Permanently removed; replaced by `Students.primary_meeting_link`)
   - `StudentNotes` (Permanently removed; replaced by `ClassSessions.session_notes`)
   - `ClassSchedules` (Archived as `_Archived_ClassSchedules`)
   - `PackageHistory`
   - `StudentPayments`
   - `Attendance`
   - `SessionLogs`
   - `Educators` / `Teachers` / `Users`
   - `FeeObligations` (Permanently retired)
   - `Enrollments` (Permanently retired)
   - `AppConfig`, `ImportBatches`, `ImportRowResults` (Permanently retired)
3. **No `package_id` Column:**
   `Packages` has no `package_id` column. Packages link directly to `Students.student_id`.
4. **No `session_id` or Stored End-Time in `ClassSessions`:**
   `ClassSessions` has no `session_id` column and no stored end-time column. Individual sessions are identified by composite key `student_id__schedule_date__schedule_time` (or 1-based row index). Session end time is dynamically calculated using `schedule_time + Packages.class_duration`.
5. **No Payment Status Column in `Payments`:**
   `Payments` has exactly 6 columns. There is no `status` or `payment_status` column. Voiding physically removes the row and stores a durable tombstone in `ScriptProperties`.
6. **Direct Relational Links:**
   All tables link directly to `Students` via `student_id`.

---

## 3. Authoritative Google Sheets Tables & Column Specifications

### 3.1 Table 1: `Students` (Exactly 10 columns)

| # | Column Name | Type | Required | Description |
|---:|---|---|---|---|
| 1 | `student_id` | String ID | Yes | Unique, permanent student identifier (`STU_001` format). Primary key. |
| 2 | `student_name` | Text | Yes | Student's full display name. |
| 3 | `parent_name` | Text | Yes | Primary parent or guardian contact name. |
| 4 | `parent_phone` | Text | Yes | Primary phone number (WhatsApp/call). Prepend with `'` if starting with `+`. |
| 5 | `parent_email` | Text | No | Parent email address for communication. Independent of `student_email`. |
| 6 | `student_phone` | Text | No | Direct student phone number (optional). |
| 7 | `student_email` | Text | No | Direct student email for calendar invites (optional). |
| 8 | `subject` | Text | No | Enrolled subject or subjects (e.g. `Physics`, `AP Calculus BC`). |
| 9 | `status` | Enum | Yes | Student status: `ACTIVE`, `INACTIVE`, or `ARCHIVED`. Default `ACTIVE`. |
| 10 | `primary_meeting_link` | Text/URL | No | Single primary virtual meeting room URL (Google Meet, Zoom, etc.). |

**Canonical Column Order:**
`student_id, student_name, parent_name, parent_phone, parent_email, student_phone, student_email, subject, status, primary_meeting_link`

---

### 3.2 Table 2: `Packages` (Exactly 12 columns)

| # | Column Name | Type | Required | Description |
|---:|---|---|---|---|
| 1 | `student_id` | String ID | Yes | Foreign key to `Students.student_id`. Primary retrieval key. |
| 2 | `student_name` | Text | Yes | Student name snapshot for spreadsheet readability. |
| 3 | `plan_type` | Enum/Text | Yes | Plan type: `PACKAGE`, `MONTHLY`, `YEARLY`, `PER_CLASS`. |
| 4 | `currency` | Text | Yes | Agreed currency code (e.g. `INR`, `USD`, `GBP`, `EUR`). Default `INR`. |
| 5 | `package_price` | Numeric | Yes | Total agreed price for package or periodic billing amount. |
| 6 | `per_class` | Numeric | No | Effective rate per individual class session. |
| 7 | `classes_purchased` | Integer | Yes | Total sessions purchased for this package row (positive integer). |
| 8 | `start_date` | Date/Text | Yes | Package commencement date (`YYYY-MM-DD` / `dd/mm/yyyy`). |
| 9 | `end_date` | Date/Text | No | Projected or agreed validity end date (`YYYY-MM-DD` / `dd/mm/yyyy`). |
| 10 | `next_due_date` | Date/Text | No | Next billing or renewal due date (derived by N-4 rule). |
| 11 | `class_duration` | Integer | Yes | Duration of each class session in minutes (default `60`). |
| 12 | `class_schedule` | Text | No | Human-readable recurring schedule (e.g. `Mon - 6:00 PM, Wed - 6:00 PM`). |

**Canonical Column Order:**
`student_id, student_name, plan_type, currency, package_price, per_class, classes_purchased, start_date, end_date, next_due_date, class_duration, class_schedule`

*Important Implementation Notes:*
- There is **no `package_id` column** in the sheet.
- On renewal, the historical package row is preserved intact; a new row is appended with the new package purchase details.
- `class_schedule` is the authoritative storage for recurring weekly schedule patterns. All writes are protected by shared ScriptLock.

---

### 3.3 Table 3: `Payments` (Exactly 6 columns)

| # | Column Name | Type | Required | Description |
|---:|---|---|---|---|
| 1 | `student_id` | String ID | Yes | Foreign key to `Students.student_id`. |
| 2 | `student_name` | Text | Yes | Student name snapshot. |
| 3 | `payment_date` | Date/Text | Yes | Date payment was received (`YYYY-MM-DD` / `dd/mm/yyyy`). |
| 4 | `amount` | Numeric | Yes | Amount received in original payment currency. Greater than zero. |
| 5 | `currency` | Text | Yes | Original payment currency (e.g. `INR`, `USD`, `GBP`). |
| 6 | `in_inr` | Numeric | No | Manually entered INR-equivalent amount. Never overwritten by automated rates. |

**Canonical Column Order:**
`student_id, student_name, payment_date, amount, currency, in_inr`

*Important Implementation Notes:*
- Original payment currency is strictly preserved in `currency`.
- INR conversion is never done via third-party rate lookups. If `currency === 'INR'`, `in_inr` equals `amount`. If foreign currency, `in_inr` is populated from the manually supplied value. If no manual `in_inr` exists, it contributes 0 to INR financial aggregations.
- Voiding physically deletes the matching row and records a durable tombstone in `ScriptProperties`.

---

### 3.4 Table 4: `ClassSessions` (Exactly 9 columns)

| # | Column Name | Type | Required | Description |
|---:|---|---|---|---|
| 1 | `student_id` | String ID | Yes | Foreign key to `Students.student_id`. |
| 2 | `student_name` | Text | Yes | Student name snapshot. |
| 3 | `schedule_date` | Date/Text | Yes | Scheduled class date (`YYYY-MM-DD` / `dd/mm/yyyy`). |
| 4 | `schedule_time` | Text | Yes | Scheduled start time in `Asia/Kolkata` (24-hour `HH:mm`, e.g. `18:00`). |
| 5 | `attendance_status` | Enum | Yes | `NOT_MARKED`, `PRESENT`, `ATTENDED`, `ABSENT`, `CANCELLED`, `CANCELLED_LATE`. |
| 6 | `session_status` | Enum | Yes | `SCHEDULED`, `COMPLETED`, `CANCELLED`. |
| 7 | `deduct_class` | Boolean | Yes | `TRUE` if class consumes package balance; `FALSE` otherwise. |
| 8 | `cancellation_reason` | Text | No | Reason for cancellation supplied by administrator. |
| 9 | `session_notes` | Text | No | Lesson coverage, stories/topics taught, concepts discussed, remarks. |

**Canonical Column Order:**
`student_id, student_name, schedule_date, schedule_time, attendance_status, session_status, deduct_class, cancellation_reason, session_notes`

*Important Implementation Notes:*
- There is **no session ID column** and **no stored end-time column** in Google Sheets.
- **Session Identity:** Sessions are identified by composite key `student_id__schedule_date__schedule_time` (e.g. `STU_001__2026-01-19__18:00`) or by 1-based `_rowIndex`.
- **Derived End Time:** End time is computed as `schedule_time + class_duration` (using `Packages.class_duration` for that student, defaulting to 60 minutes).
- **Consumed Balance Derivation:** The application counts sessions for that student where `deduct_class === true`. Aggregate student available balance is:
  $$\text{Balance} = \sum_{p \in \text{Packages}} p.\text{classes\_purchased} - \sum_{s \in \text{ClassSessions}, s.\text{deduct\_class} = \text{true}} 1$$
- **Session Notes vs Cancellation Reason:** `session_notes` stores coverage and remarks independently from `cancellation_reason`.

---

## 4. Header Normalization & Sheet Access Mechanics

1. **Header Row Location:** Header names are on Row 1. Data begins strictly on Row 2.
2. **Case-Sensitive Dynamic Resolution:** `HeaderMapper.gs` maps column names to 0-based row indexes dynamically by exact trimmed string matching. Code never relies on hardcoded column letters.
3. **Date Normalization:**
   - On read, `HeaderMapper.gs` normalizes date strings formatted as `dd/mm/yyyy` (or Google Sheets Date objects) into ISO `yyyy-mm-dd`.
   - On write, `DateFormatService.gs` applies standard `dd/MM/yyyy` spreadsheet number formatting.
   - For `ClassSessions`, column 3 (`schedule_date`) and column 4 (`schedule_time`) use plain text format `@` to avoid timezone offset shifts during Google Sheets date parsing.

---

## 5. Non-Canonical Read-Only Tabs (External Calendar Integration)

The following two tabs are **non-canonical and read-only** with respect to all core business tables (`Students`, `Packages`, `Payments`, `ClassSessions`). They are **not** registered in `SHEET_SCHEMAS` or `getCanonicalSheetNames()` in `sheets/SheetRegistry.gs`, so `SpreadsheetBootstrap` and `SchemaValidator` ignore them. They are created lazily by `externalCalendar/ExternalCalendarRepository.gs` when first accessed.

### 5.1 `ExternalCalendars` (non-canonical, read-only source config)

| # | Column Name | Type | Description |
|---:|---|---|---|
| 1 | `calendar_id` | String ID | Generated once with `extcal_` prefix. |
| 2 | `name` | Text | Display name of the linked calendar. |
| 3 | `colour_key` | Enum | One of `purple`, `deep_teal`, `brown`, `charcoal` (legacy keys, including `magenta`, fall back to `purple` on read without rewriting stored rows). |
| 4 | `feed_url` | Secret URL | Private `.ics` URL (server-side only; never returned by any API op or logged). |
| 5 | `enabled` | Boolean | Whether events from this calendar are included in views. |
| 6 | `created_at` | ISO String | Creation timestamp. |
| 7 | `last_synced_at` | ISO String | Last successful sync timestamp (15-minute cache TTL). |
| 8 | `last_sync_status` | Text | `OK` or `FAILED`. |
| 9 | `last_sync_error` | Text | Short host-only error reason on failure (never contains the URL or token). |
| 10 | `event_count` | Integer | Event count from the last successful sync. |

### 5.2 `ExternalCalendarEvents` (non-canonical, read-only cache)

| # | Column Name | Type | Description |
|---:|---|---|---|
| 1 | `calendar_id` | String ID | Foreign key to `ExternalCalendars.calendar_id`. |
| 2 | `uid` | Text | Event `UID` from the `.ics` feed. |
| 3 | `summary` | Text | Student name kept verbatim from `SUMMARY`. |
| 4 | `description` | Text | Stored as-is from `DESCRIPTION`. |
| 5 | `start_utc` | ISO String | Event start in UTC. |
| 6 | `end_utc` | ISO String | Event end in UTC. |
| 7 | `all_day` | Integer | `1` for `VALUE=DATE` all-day events, `0` otherwise. |
| 8 | `date_key` | Text (`@`) | Date in `Asia/Kolkata` (`yyyy-MM-dd`). |
| 9 | `start_time` | Text (`@`) | Start time in `Asia/Kolkata` (`HH:mm`), empty for all-day. |
| 10 | `end_time` | Text (`@`) | End time in `Asia/Kolkata` (`HH:mm`), empty for all-day. |
| 11 | `duration_minutes` | Integer | Duration in minutes (`DTEND`, `DURATION`, or 30-minute default). |
| 12 | `synced_at` | ISO String | Sync timestamp for this cached row. |
