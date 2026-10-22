# Cardora — Phase 1 Database Foundation
## Master Context & Decision Record — Final Consolidation

**Purpose:** Durable context/reference for Cardora Phase 1. This records the architecture, decisions, constraints, relationships, lifecycle rules, security principles, and deferred items agreed during the Phase 1 database-foundation discussion.

**Status:** Architecture consolidated. Mongoose implementation must not begin until this architecture receives final explicit approval.

---

# 1. Project Context

Cardora is a production-level student data management/card-generation system for the user's father's business.

Schools use Cardora to manage student information. Each school has its own login/dashboard. The business controls the production workflow and final card generation/printing.

```text
                         CARDORA
                            |
                         BUSINESS
                            |
          +-----------------+-----------------+
          |                 |                 |
       School A          School B          School C
          |                 |                 |
       Users             Users             Users
       Students          Students          Students
       Sessions          Sessions          Sessions
       Config            Config            Config
```

The system is intentionally designed around the actual business requirement and avoids speculative SaaS/product infrastructure.

---

# 2. Development Principles

- Correctness > security > maintainability > simplicity > speed.
- Build the simplest architecture that solves the actual business requirement.
- No silently invented requirements or architecture.
- Latest explicit user decision takes precedence over older assumptions.
- No speculative billing, subscriptions, microservices, event buses, queues, extra databases, or other infrastructure.
- No direct frontend-to-MongoDB access.
- Backend authorization is the security boundary.
- Secrets remain in environment variables.
- File uploads are security-sensitive.
- Avoid duplicate data and unnecessary fields.
- Avoid hard deletion where the business requires retained history.
- New dependencies, external services, libraries, SDKs, databases, or infrastructure require explicit approval.
- Active configurations should not be modified destructively when historical integrity matters.
- No implementation should begin before the architecture is approved.

---

# 3. Phase 1 Scope

1. P1.1 Business → School hierarchy
2. P1.2 Users & Roles
3. P1.3 Student Data Model
4. P1.4 Custom Fields
5. P1.5 Card Requirements / Configuration
6. P1.6 Card Templates
7. P1.7 Assets / Photos / File References
8. P1.8 Relationships, Lifecycle, Validation & Indexing

All eight sections are architecturally resolved.

---

# 4. Overall Data Architecture

```text
Business
   |
   +-- Schools
   |     |
   |     +-- Users
   |     +-- Students
   |     |     |
   |     |     +-- Current Photo Reference
   |     |     |
   |     |     +-- StudentAcademicRecords
   |     |              |
   |     |              +-- AcademicSession
   |     |
   |     +-- Academic Sessions
   |     +-- Custom Field Definitions
   |     +-- Card Requirements
   |     +-- Card Templates
   |
   +-- Business Admin
```

Fundamental ownership boundary:

```text
Business → School → School-owned data
```

---

# 5. P1.1 — Business → School Hierarchy

## Business

Business is the ownership/management boundary for schools. A Business can manage multiple Schools.

```text
Business
├── School A
├── School B
└── School C
```

## School

Each School belongs to exactly one Business.

```text
School.businessId → Business._id
```

### Locked

- One Business can have many Schools.
- One School belongs to exactly one Business.
- `School.businessId` is a direct MongoDB ObjectId reference.
- Names are not used as relationship identifiers.
- Business is intentionally lean.
- No billing/subscription model is part of Phase 1.
- No speculative SaaS architecture is introduced.

---

# 6. P1.2 — Users & Roles

Exactly three application roles:

1. Business Admin
2. School Admin
3. School Staff

```text
Business
├── Business Admin
├── School A
│   ├── School Admin
│   └── School Staff
├── School B
│   ├── School Admin
│   └── School Staff
└── ...
```

## Business Admin

Can:

- Create/manage schools.
- Create the initial School Admin.
- Enable/disable schools.
- Manage School Admin accounts.
- Access multiple schools when necessary.
- Perform emergency/production student corrections across schools.
- Correct student photos.
- Control card requirements/configuration.
- Manage card templates.
- Generate final cards.
- Access/download generated cards for printing.
- Manage business-level settings.
- Manage custom fields for any school.
- Manage users across the business.
- Reactivate appropriate Schools, Users, and Students.

Business Admin is the business-level exception and is not restricted to one `schoolId`.

## School Admin

Belongs to exactly one School:

```text
User.schoolId → School._id
```

Can:

- Create/manage students in own school.
- Update student information.
- Update student photos.
- Manage School Staff accounts.
- Create/manage custom fields for own school.
- Correct historical academic records for own school.

Cannot:

- Access another school.
- Generate final cards.
- Download final generated cards.
- Manage templates.
- Manage card requirements/configuration.
- Perform business-level operations.

## School Staff

Belongs to exactly one School.

Can:

- View students.
- Add students.
- Edit/correct student information.
- Upload/update photos.
- Search/filter students.
- Deactivate/mark students inactive.
- Enter/edit custom-field values.

Cannot:

- Permanently delete students.
- Generate cards.
- Download generated cards.
- Manage templates.
- Manage card requirements.
- Manage users/staff.
- Configure the school.
- Perform business-level operations.
- Modify historical academic records.

---

# 7. User Lifecycle

Users are normally deactivated rather than permanently deleted.

```text
Active → Inactive
```

Rules:

- Inactive users cannot log in.
- Historical associations remain.
- Appropriate administrators can reactivate users.
- Business Admin manages users across the business.
- School Admin manages Staff belonging to the own school.
- Staff cannot create/manage users.
- School Admin/Staff `schoolId` is immutable through normal management.
- Manually changing `schoolId` in an API request must never grant access.
- Backend authorization is mandatory.
- Frontend authorization is not the security boundary.

---

# 8. P1.3 — Student Data Model

A Student is a permanent Cardora student entity.

## Student identifiers

Three identifiers are associated with a Student, but they are not interchangeable.

### MongoDB `_id`

Database/document identity; primarily used for database relationships.

### `cardoraStudentId`

Cardora's permanent student identifier.

Rules:

- Generated by Cardora.
- Globally unique.
- Permanent.
- Never changes.
- Never reused.
- Independent of school changes.
- Independent of class, section, roll number, and academic session.
- Never dynamically derived from mutable academic data.

Meaning:

> Who is this student in Cardora?

### `schoolStudentId`

School's own student identifier.

Rules:

- Required.
- Unique within a school.
- Same value may exist in another school.

```text
schoolId + schoolStudentId = UNIQUE
```

Meaning:

> What identifier does this school use for this student?

## Identity diagram

```text
                       STUDENT
                          |
             +------------+------------+
             |            |            |
          MongoDB       Cardora       School
            _id        Student ID    Student ID
             |            |            |
         DB identity   Permanent     School's
                       Cardora ID    identifier
```

---

# 9. Student Minimum Data Requirements

## Required

- `schoolId`
- `cardoraStudentId`
- `schoolStudentId`
- `firstName`
- `dateOfBirth`
- `primaryContactName`
- `primaryContactPhone`
- `address`

## Optional

- `fatherName`
- `motherName`
- `middleName`
- `lastName`
- `guardianName`
- `email`
- `photo`

Important: Student minimum requirements are separate from Card Requirements.

A Student may exist without a photo.

---

# 10. Student Lifecycle

Students are not permanently deleted under normal operations.

```text
Active → Inactive → Archived
```

Students remain retained in Cardora. Normal active lists may hide inactive/archived students. Business Admin can reactivate appropriate students.

---

# 11. Academic Information

The following are session-dependent:

- Class/grade
- Section
- Roll number
- Session-specific status

They are not permanent Student identity properties.

```text
Student: CARD-000001

2025-26 → Class 8 → Section A → Roll 12
2026-27 → Class 9 → Section B → Roll 7
```

The permanent `cardoraStudentId` does not change.

---

# 12. P1.4 — Custom Fields

Custom fields allow school-specific information without changing the core Student schema.

## Ownership

```text
Business Admin → Any school
School Admin   → Own school
School Staff   → Enter/edit values only
```

Rules:

- School-specific.
- Core Student schema is not modified for school-specific requirements.
- Required/optional is configurable.
- Backend enforces requiredness.
- Used definitions are deactivated/archived, not hard-deleted.
- Existing values remain.
- Renaming preserves field identity and values.

Initially supported:

- Text
- Number
- Date
- Dropdown/Select
- Boolean

Photo/File custom-field types are deferred unless a real requirement later justifies them.

---

# 13. P1.5 — Card Requirements / Configuration

Card Requirements determine:

> WHAT data is required/allowed for card production.

They are configuration data, not hard-coded Student fields.

Only Business Admin controls card requirements/configuration.

```text
Business Admin → controls requirements
School Admin   → cannot control production requirements
School Staff   → cannot control production requirements
```

Example:

```text
Student:
Photo = optional

School Card Requirement:
Photo = required
```

The student may exist but be incomplete for card production.

---

# 14. Card Requirements vs Card Templates

```text
Card Requirements = WHAT data is needed

Card Template = HOW that data is presented
```

Templates do not duplicate requirement rules.

---

# 15. P1.6 — Card Templates

Templates define visual/layout presentation.

- Business Admin only manages templates.
- Templates are stored per school.
- A school may have multiple stored templates.
- Only one template can be Active for a school at any time.
- Multiple simultaneous active templates by card type/context are not approved.

## Lifecycle

```text
Draft → Active → Archived
```

Rules:

- New template starts as Draft.
- It must be activated before generation.
- Activating a new template automatically deactivates/archives the previous active template.
- Only one active template exists per school.
- Archived templates remain stored.

## Modification

Active templates are not edited in place.

```text
Existing Active Template
          |
          ↓
Create New Template/Version
          |
          ↓
Draft
          |
          ↓
Active
```

Templates store structured visual/layout configuration, support front and back, and define field placement/presentation.

A template can only use fields approved/available under the school's Card Requirements.

No global/business-wide template system is included initially.

---

# 16. P1.7 — Assets / Student Photos

Image binary data is not stored in MongoDB.

```text
File/Object Storage
        ↑
        |
 storage key/reference
        |
        ↓
MongoDB Student
```

MongoDB stores the internal storage reference and minimal metadata.

## Current photo

Each Student has one current active photo reference.

```text
Old Photo
    ↓
New Photo stored
    ↓
Student reference updated
    ↓
Old physical file safely removed/replaced
```

Previous photos are not retained by default.

## Metadata

```text
photo
├── storageKey/reference
├── mimeType
├── size
└── uploadedAt
```

Rules:

- No original filename as persistent storage identifier.
- Unique storage reference per file.
- No uploader ID requirement currently.
- No separate photo-to-student collection initially.
- No public URL as primary reference.
- Photos are private.
- Availability is derived from the reference.
- No redundant `hasPhoto` field.

## Photo security

Backend controls photo operations and must enforce:

- MIME/type validation.
- File-size limits.
- Rejection of non-image files.
- Do not trust filename/frontend MIME claims alone.
- Safe storage references.
- Filename/path safety.
- Path traversal protection.
- Malicious-file protection.
- Storage permission controls.
- Authorized access only.
- Private access.

## Missing photo during production

A required missing photo must not stop the entire batch.

```text
Student A → valid photo → generate
Student B → photo missing → flag/warn
Student C → valid photo → generate
```

For the affected card:

1. Flag the missing requirement.
2. Warn the operator.
3. Ask `Print card anyway?`
4. Allow other valid cards to continue.

Deactivating/archiving a Student does not automatically delete the student's photo.

---

# 17. P1.8 — AcademicSession

`AcademicSession` is a separate entity. Each school has its own sessions.

Conceptual structure:

```text
AcademicSession
├── _id
├── schoolId
├── session
├── status
├── createdAt
└── updatedAt
```

## Session identity

The session is identified within its School by:

```text
schoolId + session
```

This combination is unique.

```text
School A + 2026-27 → valid
School A + 2027-28 → valid
School B + 2026-27 → valid
School A + 2026-27 again → invalid
```

`2026-27` is only an example of a session value; it is not a hidden generated identifier.

## Lifecycle

```text
Active → Archived
```

Only one AcademicSession may be active for a School at a time.

---

# 18. StudentAcademicRecord

Separate entity connecting Student and AcademicSession.

```text
StudentAcademicRecord
├── _id
├── studentId
├── academicSessionId
├── schoolId
├── class/grade
├── section
├── rollNumber
└── status
```

It has its own MongoDB `_id`.

Business uniqueness:

```text
studentId + academicSessionId = UNIQUE
```

Therefore one Student has exactly one academic record per AcademicSession.

## References

```text
studentId → Student._id
academicSessionId → AcademicSession._id
schoolId → School._id
```

Do not duplicate:

```text
cardoraStudentId
schoolStudentId
```

in the academic record.

---

# 19. Academic Record Minimum Requirements

Required:

- `_id`
- `studentId`
- `academicSessionId`
- `schoolId`
- `class/grade`
- `status`

Optional:

- `section`
- `rollNumber`

Section is optional because some schools do not use sections. Roll number is optional because it may be assigned later.

---

# 20. Academic Record Status

Approved values:

```text
active
inactive
completed
```

Status is session-specific.

---

# 21. Missing Current Academic Record

A Student can exist without an academic record for the school's active session.

```text
Student exists
      ↓
2026-27 is active
      ↓
No 2026-27 StudentAcademicRecord yet
```

This can happen for new admissions, incomplete data entry, transfers, or pending academic assignment.

The system should still identify such incomplete students when an operation such as card production requires academic data.

---

# 22. Minimum Criteria Separation

The following are intentionally separate:

```text
Student minimum data
        ≠
AcademicRecord minimum data
        ≠
Card production requirements
```

A Student can exist without a current AcademicRecord, while an actual AcademicRecord must satisfy its own minimum validation.

---

# 23. Historical Academic Records

Historical records remain stored after a session is archived.

```text
Student
│
├── 2024-25 → Class 6
├── 2025-26 → Class 7
└── 2026-27 → Class 8
```

Historical academic data is retained.

---

# 24. Changes During an Academic Session

Only one academic record exists for a Student in a given session.

If class, section, or roll changes:

```text
Existing record
      ↓
Update class/section/roll
```

Do not create a second record.

No academic-record versioning/history system is introduced at this stage.

---

# 25. Historical Academic Record Authorization

```text
Business Admin → Any school's historical records
School Admin   → Own school's historical records
School Staff   → No historical record modification
```

This includes legitimate corrections.

---

# 26. Historical Record Creation

If a Student has no record for an archived session, an authorized administrator may create the missing historical record.

```text
Archived Session
      ↓
Missing StudentAcademicRecord
      ↓
Business Admin / relevant School Admin
      ↓
Can create historical record
```

---

# 27. Roll Number Uniqueness

When `rollNumber` is provided, it must be unique within:

```text
schoolId
+
academicSessionId
+
class/grade
+
section
+
rollNumber
```

Example:

```text
School A
2026-27
Class 8
Section A

Roll 1 → Student X
Roll 2 → Student Y
Roll 2 → Student Z  ← invalid
```

The implementation must account for optional `section`, but the business rule is locked.

---

# 28. Relationship Architecture

All important relationships use MongoDB ObjectId references.

```text
School.businessId → Business._id

User.schoolId → School._id

Student.schoolId → School._id

StudentAcademicRecord.schoolId → School._id

StudentAcademicRecord.studentId → Student._id

StudentAcademicRecord.academicSessionId → AcademicSession._id
```

Names are not used as relationship identifiers.

---

# 29. Relationship Integrity & Authorization

Required relationships must be protected by backend/schema/database-level controls where appropriate.

Frontend-only validation is insufficient.

Example:

```text
Client sends:
schoolId = anotherSchool
```

This must never grant access to another school.

Authorization must be evaluated from authenticated identity and server-side relationships, not blindly from client-supplied IDs.

---

# 30. Major Uniqueness Rules

### School student identity

```text
UNIQUE(schoolId, schoolStudentId)
```

### Academic session

```text
UNIQUE(schoolId, session)
```

### Student academic record

```text
UNIQUE(studentId, academicSessionId)
```

### Roll number, when supplied

```text
UNIQUE(
  schoolId,
  academicSessionId,
  class/grade,
  section,
  rollNumber
)
```

### Active Academic Session

Only one active session per School.

### Active Card Template

Only one active Card Template per School.

---

# 31. Lifecycle Summary

```text
STUDENT
Active → Inactive → Archived

USER
Active → Inactive

ACADEMIC SESSION
Active → Archived

STUDENT ACADEMIC RECORD
Active / Inactive / Completed

CARD TEMPLATE
Draft → Active → Archived

CUSTOM FIELD DEFINITION
Active → Deactivated/Archived
```

Lifecycle transitions must not cause accidental destructive deletion of retained operational data.

---

# 32. School Lifecycle

When a School is deactivated:

- School users cannot log in/operate.
- The school's students become inactive.
- Data remains retained.

When reactivated:

- Students are NOT automatically reactivated.
- Appropriate student/user lifecycle decisions remain explicit.
- Business Admin controls appropriate school reactivation.

---

# 33. Data Retention

Retained examples:

- Historical StudentAcademicRecords.
- Archived AcademicSessions.
- Archived CardTemplates.
- Archived/deactivated CustomFieldDefinitions.
- Existing custom-field values.
- Student records.

Not approved by default:

- Permanent generated-card history.
- AuditLog collection.

---

# 34. Explicitly Not Building

Unless later explicitly required and approved:

- Billing.
- Subscriptions.
- SaaS billing infrastructure.
- Microservices.
- Event buses.
- Queues.
- Extra databases.
- AuditLog collection.
- Permanent generated-card history.
- Global templates.
- Multiple active templates per school.
- Separate photo-to-student collection.
- Image binary storage in MongoDB.
- Redundant photo status fields.
- Academic-record versioning/history.
- Unnecessary identifier systems.
- Photo/File custom-field types without a real requirement.

---

# 35. Final Entity Relationship Diagram

```text
                              BUSINESS
                                  |
                 +----------------+----------------+
                 |                                 |
                 v                                 v
              SCHOOLS                        BUSINESS ADMIN
                 |
       +---------+----------+------------------+
       |         |          |                  |
       v         v          v                  v
     USERS    STUDENTS   ACADEMIC          CONFIGURATION
                          SESSIONS              |
       |         |          |          +--------+--------+
       |         |          |          |                 |
       |         |          |          v                 v
       |         |          |   CUSTOM FIELDS     CARD REQUIREMENTS
       |         |          |
       |         |          |
       |         +----------+
       |                    |
       |                    v
       |          STUDENT ACADEMIC RECORD
       |                    |
       |          +---------+---------+
       |          |                   |
       |          v                   v
       |      STUDENT             ACADEMIC SESSION
       |
       +-- School Admin
       +-- School Staff

                         CARD REQUIREMENTS
                                |
                                v
                         CARD TEMPLATES
                                |
                                v
                         CARD PRODUCTION
                                |
                                v
                          FINAL CARDS
```

---

# 36. Student + Academic Session Diagram

```text
                         STUDENT
                    cardoraStudentId
                           |
             +-------------+-------------+
             |                           |
             v                           v
      Academic Record              Academic Record
        2025-26                      2026-27
             |                           |
       Class 8 / A / 12            Class 9 / B / 7
```

---

# 37. School + Session Diagram

```text
School A
   |
   +-- 2024-25 → Archived
   +-- 2025-26 → Archived
   +-- 2026-27 → Active
```

Constraint:

```text
Only ONE session can be active for School A.
```

---

# 38. Template Lifecycle Diagram

```text
             CREATE
                |
                v
             DRAFT
                |
                v
             ACTIVE
                |
       New template activated
                |
                v
            ARCHIVED
```

Only one template is active per school.

---

# 39. Photo Lifecycle Diagram

```text
             Student
                |
                v
        Current Photo Reference
                |
        New photo uploaded
                |
                v
        New storage object
                |
                v
      Student reference updated
                |
                v
       Old object safely removed
```

Only the current photo is retained by default.

---

# 40. Card Production Logic

```text
Student Data
     |
     v
Custom Fields
     |
     v
Card Requirements
     |
     v
Is required data complete?
     |
     +------ No ------> Flag affected card
     |                       |
     |                       v
     |                 Warn operator
     |                       |
     |                       v
     |              "Print card anyway?"
     |
     +------ Yes -----> Continue
                            |
                            v
                     Active Template
                            |
                            v
                      Generate Card
                            |
                            v
                     Final Card Output
```

A missing photo must not stop the entire batch.

---

# 41. Authorization Model

```text
                         BUSINESS ADMIN
                    /        |                             /         |                             v          v            v
              School A    School B     School C
                |            |            |
          +-----+-----+ +----+----+ +-----+-----+
          |           | |         | |           |
       Admin        Staff Admin Staff Admin    Staff
```

Business Admin has business-wide access as approved.

School Admin has own-school access.

School Staff has own-school operational access with narrower permissions.

Server-side authorization enforces these boundaries.

---

# 42. Core Architectural Separations

These boundaries must be preserved:

```text
Permanent Student identity
        ↓
Student

Session-specific academic placement
        ↓
StudentAcademicRecord

Academic time/session definition
        ↓
AcademicSession

School-specific additional data
        ↓
CustomFieldDefinition + values

Card production requirements
        ↓
CardRequirements

Card visual presentation
        ↓
CardTemplate

Physical image/file storage
        ↓
External File/Object Storage
```

These should not be collapsed into one oversized Student document or generic configuration entity.

---

# 43. Final Relationship Summary

| Entity | Main relationship |
|---|---|
| Business | Owns many Schools |
| School | Belongs to one Business |
| User | School Admin/Staff belongs to one School; Business Admin is business-level |
| Student | Belongs to one School |
| AcademicSession | Belongs to one School |
| StudentAcademicRecord | Belongs to one Student + one AcademicSession + one School |
| CustomFieldDefinition | Belongs to one School |
| CardRequirement | Belongs to one School |
| CardTemplate | Belongs to one School |
| Student Photo | Current file reference associated with Student |

---

# 44. Phase 1 Decision Table

| Section | Decision | Status |
|---|---|---|
| Business → School | Business owns multiple Schools | Locked |
| School ownership | School belongs to one Business | Locked |
| User roles | Business Admin / School Admin / School Staff | Locked |
| User lifecycle | Deactivate, don't normally delete | Locked |
| Student identity | Permanent Cardora ID | Locked |
| School student identity | Unique within School | Locked |
| Student academic data | Separate AcademicRecord | Locked |
| Academic Session | Separate entity | Locked |
| Session uniqueness | `schoolId + session` | Locked |
| Active session | One per School | Locked |
| AcademicRecord uniqueness | `studentId + academicSessionId` | Locked |
| AcademicRecord `_id` | Own MongoDB `_id` | Locked |
| Class/section/roll | Session-specific | Locked |
| Section | Optional | Locked |
| Roll | Optional | Locked |
| Historical records | Retained | Locked |
| Historical corrections | Business Admin + School Admin | Locked |
| Custom fields | School-specific | Locked |
| Card requirements | Business Admin controlled | Locked |
| Card templates | Business Admin controlled | Locked |
| Active templates | One per School | Locked |
| Template lifecycle | Draft → Active → Archived | Locked |
| Active template editing | Not edited in place | Locked |
| Student photo | One current reference | Locked |
| Photo binary | External storage | Locked |
| Photo status | Derived, not stored | Locked |
| Missing required photo | Warn + explicit override | Locked |
| Relationship references | MongoDB ObjectIds | Locked |
| Backend authorization | Mandatory | Locked |
| Generated-card history | Not approved by default | Deferred |
| AuditLog | Not approved | Deferred |

---

# 45. Phase Completion Gate

Implementation sequence:

```text
PHASE 1 ARCHITECTURE
        |
        v
FINAL USER APPROVAL
        |
        v
MONGOOSE SCHEMA DESIGN
        |
        v
SCHEMA REVIEW
        |
        v
MONGOOSE IMPLEMENTATION
        |
        v
TEST
        |
        v
SECURITY REVIEW
        |
        v
VERIFY
        |
        v
DOCUMENT CURRENT STATE
        |
        v
USER APPROVAL
```

**No Mongoose models should be created before final architecture approval.**

---

# 46. Future Context Instructions

When this document is supplied as Cardora context in a future conversation:

1. Treat decisions marked **Locked** as authoritative.
2. Do not re-ask already-resolved questions.
3. Do not silently change a locked architecture decision.
4. If a new requirement conflicts with a locked decision, explicitly identify the conflict before changing anything.
5. Ask only questions that materially affect:
   - entity/collection structure,
   - embedding vs referencing,
   - fields,
   - cardinality,
   - requiredness,
   - uniqueness,
   - indexes,
   - lifecycle/data retention,
   - authorization boundaries,
   - production relationships,
   - integrity/security constraints.
6. Do not manufacture generic architecture questions.
7. Before major implementation, inspect the current codebase and existing architecture.
8. Follow the project constitution and phase discipline.
9. After every major task, stop and request user approval.
10. Preserve simplicity and avoid speculative infrastructure.

---

# 47. Current Phase State

```text
P1.1 Business → School                 LOCKED ✓
P1.2 Users & Roles                     LOCKED ✓
P1.3 Student Data Model                LOCKED ✓
P1.4 Custom Fields                     LOCKED ✓
P1.5 Card Requirements                 LOCKED ✓
P1.6 Card Templates                    LOCKED ✓
P1.7 Assets / Photos                   LOCKED ✓
P1.8 Relationships / Lifecycle        LOCKED ✓

              PHASE 1
                 |
                 v
      FINAL ARCHITECTURE REVIEW
                 |
                 v
       MONGOOSE SCHEMA DESIGN
```

**This document is the consolidated Phase 1 source of truth for the decisions made during the architecture discussion.**
