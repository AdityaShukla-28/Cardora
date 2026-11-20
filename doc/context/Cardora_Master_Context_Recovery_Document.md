# CARDORA — MASTER CONTEXT / RECOVERY DOCUMENT
## Canonical Context for Continuing the Cardora Project in a New Chat

> **Purpose of this document:**  
> This is a high-context recovery document for the Cardora project. If the assistant loses conversation context, paste/upload this document at the beginning of a new conversation and instruct it to treat this document as the current project context.
>
> **Important:** Do not compress, simplify, reinterpret, or silently change the decisions in this document. If a conflict exists between this document and a newer explicit user decision, the newer explicit user decision wins.

---

# 1. PROJECT IDENTITY

## Project Name

**Cardora**

## What Cardora Is

Cardora is a production-oriented student data management and student ID/card production system being built for the user's father's card-production business.

The business works with schools. Schools will use Cardora through their own school login/dashboard to manage student information. The business controls the production-side configuration and final card-generation/printing workflow.

The core business chain is:

```text
Business
    ↓
Schools
    ↓
Students
    ↓
Academic Records + School-Specific Custom Data
    ↓
Card Requirements
    ↓
Active Card Template
    ↓
Validation
    ↓
Final Card Generation
    ↓
Printing
```

Cardora is NOT being designed as a generic oversized SaaS platform.

The immediate objective is a reliable, secure, maintainable system for the actual card-production business.

---

# 2. LONG-TERM DIRECTION

Cardora will eventually become a module/component of a larger ERP.

However:

**DO NOT build ERP infrastructure now.**

The current system should have clean boundaries and sensible APIs/data relationships so it can later fit into a larger ERP, but there must be no premature ERP architecture.

Do not introduce:
- microservices
- event buses
- queues
- extra databases
- billing systems
- subscription systems
- unnecessary infrastructure
- generic SaaS abstractions

unless the user explicitly approves them later.

The current priority is Cardora itself.

---

# 3. USER'S DEVELOPMENT STYLE AND EXPECTATIONS

The user is learning while building Cardora.

The user wants:
- practical explanations
- production-minded decisions
- concise but precise communication
- fast progress
- no unnecessary repeated questions
- no overengineering
- clear architecture before implementation
- AI assistance without surrendering architectural control

The user specifically wants to save time.

Therefore:

### Do NOT:
- ask the same question in multiple forms
- reopen already approved decisions
- ask questions whose answer is already established
- create unnecessary architecture decisions
- slow the project with theoretical detours

### DO:
- group related decisions
- identify only decisions that genuinely affect schema, architecture, security, maintainability, or future compatibility
- recommend a sensible option when the answer is obvious
- explain why briefly
- ask for approval only where actual approval is required
- move immediately after approval

The user wants the assistant to act as a strict technical/project mentor, not merely as a code generator.

---

# 4. TECHNOLOGY STACK

## Frontend

- React
- Vite

## Backend

- Node.js
- Express

## Database

- MongoDB Atlas
- Mongoose

## Validation

- Zod for API/request validation
- Mongoose for model/database schema validation
- Business/service logic for cross-document/workflow rules
- MongoDB indexes/constraints for database-level rules

## Architecture

The approved validation flow is:

```text
HTTP Request
    ↓
Zod
    ↓
Authorization
    ↓
Business / Service Logic
    ↓
Mongoose
    ↓
MongoDB
```

Do NOT introduce another validation library without explicit approval.

---

# 5. DEVELOPMENT CONSTITUTION

The project has a development constitution named:

`Cardora_Antigravity_Development_Constitution.md`

It governs AI-assisted development.

## Core principle

Antigravity (AG) is an implementation/review assistant.

AG is NOT the sole architect or product decision-maker.

The user and assistant control:
- requirements
- architecture
- schema decisions
- security decisions
- business rules
- scope

AG implements approved decisions.

## Source-of-truth priority

When sources conflict, use this priority:

1. Latest explicit user decision
2. Master Context
3. Current phase specification
4. Verified codebase
5. AG recommendation

If there is a conflict that cannot safely be resolved, stop and ask.

Never silently choose a different architecture.

## AG must not invent requirements

AG must not silently introduce:
- new entities
- new collections
- new dependencies
- new external services
- new APIs
- new infrastructure
- new business rules
- new permissions
- new authentication architecture
- speculative features

If something is genuinely needed but not approved, explain:
1. the problem
2. proposed solution
3. alternatives
4. trade-offs
5. security/maintenance implications
6. whether it is necessary now

Then ask for approval.

## No unnecessary code

AG must:
- inspect existing code before changing it
- avoid duplicate logic
- avoid dead code
- avoid placeholder/future code
- avoid unnecessary abstraction
- keep structure readable and predictable
- keep architecture shallow unless complexity is justified

## Major task workflow

Use:

```text
PLAN
  ↓
BUILD
  ↓
TEST
  ↓
SECURITY REVIEW
  ↓
VERIFY
  ↓
DOCUMENT
  ↓
USER APPROVAL
  ↓
PHASE CLOSED
```

After every major task, AG should stop and report what was done.

It should not continue into another major phase without approval.

---

# 6. SECURITY PRINCIPLES

Security is a first-class requirement.

Priority:

```text
Correctness
>
Security
>
Maintainability
>
Simplicity
>
Speed
```

## Mandatory security principles

- Backend authorization is the real security boundary.
- Frontend checks are not security.
- Users cannot gain access by changing IDs in requests.
- Backend must verify business/school ownership.
- User `schoolId` must not be freely changeable.
- Validate all incoming data.
- Never trust frontend validation.
- Secrets belong in environment variables.
- Do not expose MongoDB directly to frontend.
- Photos/files must be securely handled.
- Uploads must validate actual type/MIME and size.
- Do not trust original filenames or frontend-provided types.
- Prevent malicious file uploads.
- Prevent path traversal.
- Storage must be private/authorized.
- No automatic cascade deletion.

---

# 7. PROJECT STRUCTURE

Current physical structure:

```text
Cardora/
├── .ai/
│   ├── PROJECT_CONTEXT.md
│   ├── ARCHITECTURE.md
│   ├── DEVELOPMENT_RULES.md
│   ├── DECISION_LOG.md
│   └── CURRENT_STATE.md
│
├── frontend/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── public/
│
├── Backend/
│   ├── src/
│   │   ├── models/
│   │   ├── controllers/
│   │   ├── routes/
│   │   ├── middleware/
│   │   ├── services/
│   │   └── utils/
│   ├── db/
│   │   └── db.js
│   ├── server.js
│   ├── .env
│   ├── .env.example
│   ├── .gitignore
│   └── package.json
│
├── .gitignore
└── README.md
```

Actual folder capitalization matters:

- `frontend/`
- `Backend/`

Backend `server.js` is outside `src`.

The `.ai/` folder is project-wide context and decision documentation.

The user expects AG to read `.ai/` before major tasks and update relevant `.ai/` files after approved major work.

The user should not have to manually maintain the `.ai/` documentation unless necessary.

---

# 8. PROJECT PHASE STATUS

## Phase 0 — Project & Environment Foundation

**COMPLETE**

Completed:
- Git/GitHub
- React/Vite frontend
- Node/Express backend
- environment configuration
- MongoDB Atlas cluster
- database user
- network access
- MongoDB connection
- frontend/backend running

A health-check API was considered and rejected as unnecessary overhead.

MongoDB Atlas is the selected actual application database environment.

Important distinction:

The MongoDB Atlas infrastructure already exists.

The actual Cardora collections/schema structure will be created/used through Mongoose models as application data is written.

---

# 9. PHASE ROADMAP

```text
Phase 0 — Project & Environment Foundation
        COMPLETE

Phase 1 — Database Foundation
        APPROVED / CLOSED

Phase 2 — Mongoose Schema Implementation
        CURRENT / READY TO IMPLEMENT

Phase 3 — Authentication & Authorization

Phase 4 — Core School & Student Management

Phase 5 — Academic Sessions & Historical Records

Phase 6 — Custom Fields

Phase 7 — Card Requirements & Templates

Phase 8 — Card Generation / Production Workflow

Phase 9 — Frontend Dashboards & UX

Phase 10 — Testing, Security Hardening & Production Readiness
```

The immediate next task is Phase 2 model implementation.

Do not jump to Phase 3+ while Phase 2 implementation is being completed.

---

# 10. PHASE 1 — DATABASE FOUNDATION

Phase 1 is explicitly:

**APPROVED AND CLOSED.**

The following business/data decisions are locked.

Do not reopen them unless the user explicitly changes them.

---

# 11. BUSINESS → SCHOOL HIERARCHY

Locked model:

```text
Business
├── School A
├── School B
└── School C
```

Rules:

- One Business manages multiple Schools.
- A School belongs to exactly one Business.
- `School.businessId` directly references Business.
- No billing/subscriptions/SaaS expansion at this stage.

---

# 12. USER ROLES AND AUTHORIZATION

Approved roles:

1. Business Admin
2. School Admin
3. School Staff

Hierarchy:

```text
Business
├── Business Admin
├── School A
│   ├── School Admin
│   └── School Staff
├── School B
└── ...
```

## Business Admin

The Business Admin is the business-level administrator.

Responsibilities include:
- create/manage schools
- create initial School Admin
- enable/disable schools
- manage School Admin accounts
- cross-school access when necessary
- emergency/production student corrections across schools
- correct student photos
- control card requirements/configuration
- manage card templates
- generate final cards
- access/download generated cards for printing
- business settings
- manage custom fields for any school
- manage users across the business
- reactivate appropriate School/User/Student records

## School Admin

Responsibilities:
- own-school student CRUD except permanent delete
- update student photos/data
- manage School Staff
- create/manage custom fields for own school
- correct historical academic records for own school

Not allowed:
- cross-school access
- final card generation/download
- card template configuration
- card requirement configuration
- business operations
- business-level configuration

## School Staff

Responsibilities:
- view/add/edit/correct student information
- upload/update photos
- search/filter students
- deactivate/mark inactive
- enter/edit custom field values

Not allowed:
- permanent delete
- card generation/download
- template configuration
- card requirement configuration
- user/staff management
- school configuration
- business operations
- historical academic record modification

## User lifecycle

- School Admin/Staff belongs to exactly one School.
- Business Admin is the business-level exception.
- Business Admin creates School + initial School Admin.
- School Admin creates/manages Staff.
- Staff cannot create users.
- Users are normally deactivated/inactivated rather than deleted.
- Associations/history remain.
- Inactive users cannot log in.
- Business Admin can reactivate.
- School Admin can activate/deactivate own Staff.
- Backend enforces authorization.
- Frontend is not the security boundary.
- Changing `schoolId` manually must never grant access.
- User `schoolId` is immutable through normal user management.

---

# 13. STUDENT IDENTITY

A Student has three identifiers associated with it:

```text
MongoDB _id
cardoraStudentId
schoolStudentId
```

## MongoDB `_id`

Database identity.

Default MongoDB/Mongoose ObjectId.

## cardoraStudentId

Cardora's permanent business-facing Student identifier.

Rules:
- Cardora-generated
- permanent
- never changes
- never reused
- globally unique
- never derived from class
- never derived from roll
- never derived from section
- never derived from academic session

## schoolStudentId

The school's own student identifier.

Rules:
- required
- unique within a School
- same value may exist in different Schools

Database uniqueness:

```text
schoolId + schoolStudentId
```

---

# 14. STUDENT MODEL — LOCKED

Conceptual structure:

```text
Student
├── _id
├── schoolId
├── cardoraStudentId
├── schoolStudentId
├── firstName
├── middleName
├── lastName
├── dateOfBirth
├── fatherName
├── motherName
├── guardianName
├── primaryContactName
├── primaryContactPhone
├── email
├── address
├── photo
├── status
├── createdAt
└── updatedAt
```

## Required core fields

Required:

- `schoolId`
- `cardoraStudentId`
- `schoolStudentId`
- `firstName`
- `dateOfBirth`
- `primaryContactName`
- `primaryContactPhone`
- `address`

Optional:
- middleName
- lastName
- fatherName
- motherName
- guardianName
- email
- photo

## Student status

Approved:

```text
active
inactive
archived
```

Do not use contradictory booleans such as both `isActive` and `status`.

## IMPORTANT: class/section/roll

Do NOT put these directly in Student.

They belong to StudentAcademicRecord.

Reason:

A student's class/section/roll can change between academic sessions.

Example:

```text
Student: Aditya Shukla

2025-26 → Class 11 → Section A → Roll 24
2026-27 → Class 12 → Section B → Roll 17
```

The Student remains the same person.

---

# 15. STUDENT PHOTO

Student has one current active photo.

The binary photo file is NOT stored inside MongoDB.

External/private file/object storage is used.

MongoDB stores only a photo reference and minimal metadata.

Conceptual reference:

```text
photo:
  storageKey
  mimeType
  size
  uploadedAt
```

Rules:
- one current photo
- student may exist without photo
- replacement creates new object/reference first, then updates Student
- previous photos are not retained by default
- no separate photo collection initially
- no public URL as the primary reference
- backend controls photo replacement/access
- validate actual image type/MIME
- enforce size limits
- reject non-image files
- do not trust filename/frontend type
- private authorized access only
- deactivating/archiving a student does NOT automatically delete photo
- no uploader ID unless a later audit requirement is approved
- photo cleanup is backend-controlled

If a required photo is missing during card production:
- flag the card
- warn
- ask explicitly whether to print anyway
- allow other valid cards to continue

Missing-photo status is derived, not stored.

---

# 16. ACADEMIC SESSION

AcademicSession is a separate entity.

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

Example:

```text
"2026-27"
```

Rules:
- each School has its own academic sessions
- `schoolId + session` is unique
- only one active AcademicSession per School
- historical sessions are retained
- status is:
  - active
  - archived
- no generated business-facing AcademicSession ID
- session value/name itself is used

---

# 17. STUDENT ACADEMIC RECORD

StudentAcademicRecord is separate from Student.

Conceptual structure:

```text
StudentAcademicRecord
├── _id
├── schoolId
├── studentId
├── academicSessionId
├── classGrade
├── section
├── rollNumber
├── status
├── createdAt
└── updatedAt
```

Rules:
- `schoolId` required
- `studentId` required/ref Student
- `academicSessionId` required/ref AcademicSession
- one StudentAcademicRecord per Student per AcademicSession

Unique:

```text
studentId + academicSessionId
```

Academic fields:
- `classGrade` required
- `section` optional
- `rollNumber` optional

Class/section/roll changes within the same session update the existing record.

Record status:

```text
active
inactive
completed
```

Historical records are retained.

A Student can exist without a current active-session record.

When a record exists, minimum validation applies.

## Roll number uniqueness

When roll number is provided, uniqueness is enforced within:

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

Section is optional, so the database/business validation must account for records where no section exists.

## Historical permissions

Business Admin:
- can view/edit historical records for any school

School Admin:
- can view/edit historical records for own school

School Staff:
- cannot modify historical records

Missing records for archived sessions may be created by authorized admins.

Staff cannot perform historical modification.

---

# 18. CUSTOM FIELDS

Custom fields are NOT added directly to Student schema.

Do NOT do this:

```js
Student {
  customFields: {
    house: "Blue",
    bloodGroup: "B+"
  }
}
```

Instead use two entities:

```text
CustomFieldDefinition
        ↓
StudentCustomFieldValue
```

This allows each School to define its own fields without modifying the core Student schema.

---

# 19. CUSTOM FIELD DEFINITION

Conceptual structure:

```text
CustomFieldDefinition
├── _id
├── schoolId
├── name
├── type
├── required
├── options
├── status
├── createdAt
└── updatedAt
```

Approved field types:

```text
text
number
date
select
boolean
```

Rules:
- school-specific
- `schoolId` required/ref School
- name required and trimmed
- type required
- required flag
- options used for select/dropdown
- status:
  - active
  - archived
- used definitions are archived, not hard-deleted
- renaming a field preserves its identity and values

Permissions:
- Business Admin can manage any school
- School Admin can manage own school
- Staff can enter/edit values but cannot manage definitions

---

# 20. STUDENT CUSTOM FIELD VALUE

Conceptual structure:

```text
StudentCustomFieldValue
├── _id
├── schoolId
├── studentId
├── customFieldDefinitionId
├── value
├── createdAt
└── updatedAt
```

Rules:
- schoolId required
- studentId required/ref Student
- customFieldDefinitionId required/ref CustomFieldDefinition
- one value per Student per CustomFieldDefinition

Unique:

```text
studentId + customFieldDefinitionId
```

`value` is dynamic because its actual type depends on the CustomFieldDefinition.

Conceptually it may hold:
- string
- number
- date
- boolean
- selected option

Mongoose cannot fully validate the dynamic relationship by itself.

Therefore:
- Zod validates request shape
- business/service logic checks the field definition and its type/options
- Mongoose persists the value
- database indexes enforce identity/uniqueness

---

# 21. CARD REQUIREMENTS

Card Requirements answer:

> **WHAT data is required/allowed for a card?**

They are configuration, not hard-coded Student schema fields.

Rules:
- configurable per School
- controlled by Business Admin
- School Admin/Staff do not control production requirements
- requirement configuration determines what data is required/allowed for card production
- requirements do not duplicate template layout rules

Important separation:

```text
Card Requirements = WHAT
Card Template     = HOW
```

This separation is fundamental.

---

# 22. CARD TEMPLATE

CardTemplate answers:

> **HOW is approved data displayed on the physical card?**

Conceptual structure:

```text
CardTemplate
├── _id
├── schoolId
├── name
├── version
├── status
├── front
├── back
├── cardRequirementId
├── createdAt
└── updatedAt
```

Lifecycle:

```text
draft
  ↓
active
  ↓
archived
```

Rules:
- Business Admin only
- per School
- multiple stored templates allowed
- exactly one active template per School
- front and back supported
- active template must not be edited in place
- changes require a new template/version
- new template starts Draft
- activate new template
- previous active template is deactivated/archived
- archived templates remain stored
- no global/business-wide template initially
- do not support multiple active templates by card type/context

---

# 23. CARD TEMPLATE LAYOUT

Template stores structured layout configuration rather than a rendered image.

Conceptually:

```text
front
├── width
├── height
└── elements[]

back
├── width
├── height
└── elements[]
```

Elements can represent approved card content such as:

- student name
- student photo
- class
- section
- roll number
- student ID
- academic year
- school logo
- custom field
- static text

An element conceptually contains things such as:

```text
type
fieldReference
x
y
width
height
font
alignment
...
```

The exact visual configuration can evolve during the card-generation/template phase, but it must remain structured and must not silently become a generic design editor.

The template references approved fields rather than duplicating business rules.

The template can only use fields that are approved/available through the school's Card Requirements.

---

# 24. WHAT APPEARS ON THE REAL PHYSICAL CARD

Important distinction:

Database metadata does NOT automatically appear on the physical card.

For example:

```text
createdAt
updatedAt
```

are database/application metadata.

They are not automatically printed.

A physical card may contain:

```text
School Logo
School Name
Student Photo
Student Name
Class
Section
Roll Number
Student ID
Date of Birth
Academic Year
Custom Fields
etc.
```

The actual visible fields are determined by:

```text
Student Data
+
StudentAcademicRecord
+
Custom Field Values
+
School/Configuration Data
+
Card Requirements
+
Active Card Template
```

Then the generation workflow produces the printable card.

---

# 25. CARD GENERATION CONCEPT

The intended conceptual flow is:

```text
Student
   +
Academic Record
   +
Custom Values
   +
Required Assets
   +
Card Requirements
   +
Active Card Template
        ↓
Validation
        ↓
Card Generation
        ↓
Final Printable Card
        ↓
Printing
```

Generated cards are NOT part of the current database schema foundation unless later explicitly approved.

There is no approved permanent generated-card history collection at this stage.

---

# 26. ASSETS / FILE REFERENCES

There is no need for a separate Asset collection initially.

> **Superseded in part (2026-11-10, DEC-098, DEC-099):** file bytes are stored in Cloudflare R2 and file metadata in a dedicated MongoDB `StoredFile` collection; Student and template records hold only a reference to it. The principles below still apply: private storage, minimal metadata, backend-controlled access, no public URL, one current photo, no photo history by default.

The approved approach is:

- Student stores current photo reference
- binary file stored externally/private
- MongoDB stores minimal metadata/reference
- secure backend access
- no public primary URL
- no photo history by default

Future assets such as school logos may use the same general private storage concept, but do not invent a full asset-management subsystem without an actual requirement.

---

# 27. DATABASE / MONGOOSE CONVENTIONS

These decisions are already approved.

Do NOT ask again unless the user explicitly changes them.

## Timestamps

Use:

```js
timestamps: true
```

This automatically manages:
- createdAt
- updatedAt

These are database/application metadata.

## One model per file

Each Mongoose model should be in its own file.

## strict

Mongoose strict mode is enabled.

## strictQuery

Mongoose strictQuery is enabled.

## ObjectId

Default MongoDB/Mongoose ObjectId is used for document `_id`.

Business-facing IDs are added only where actually needed.

Approved business-facing IDs:
- cardoraStudentId
- schoolStudentId

Do not create unnecessary custom IDs for every entity.

## __v

Keep Mongoose's `__v` version key.

## Optimistic concurrency

Optimistic concurrency is approved where appropriate, especially:
- Student
- StudentAcademicRecord

Important:

`__v` alone does NOT automatically provide the required stale-update protection.

Use an explicit approved concurrency mechanism where needed.

## Defaults

Schema defaults should only be added where explicitly justified by business rules.

Do not add arbitrary convenience defaults.

## Enums

Use Mongoose enum enforcement for genuinely finite approved values.

Examples:
- Student status
- StudentAcademicRecord status
- AcademicSession status
- CardTemplate status
- User role
- User status

Zod can also validate at the API boundary, but Mongoose must still independently enforce database/model rules.

## Refs

Use explicit Mongoose `ref` for known relationships.

## Required relationship references

Use:

```js
required: true
```

where Phase 1 says the relationship is mandatory.

## ObjectId input validation

Zod validates incoming ObjectId strings at the API boundary.

Mongoose uses ObjectId types and refs internally.

## Cascade delete

Do NOT implement automatic cascade deletion.

Important records are normally:
- deactivated
- archived

Do not automatically delete child records when a parent is deleted.

---

# 28. AUTHORIZATION MODEL

Backend authorization must enforce scope.

Conceptual rules:

```text
Business Admin
    → Business-wide access

School Admin
    → Own School only

School Staff
    → Own School only
```

A malicious request such as:

```text
schoolId = anotherSchool
```

must not grant access.

The backend must derive/check authorization from authenticated user context and stored relationships.

Do not trust:
- frontend route
- frontend hidden fields
- request-provided schoolId
- UI role
- client-side validation

---

# 29. APPROVED USER MODEL

Conceptual structure:

```text
User
├── _id
├── businessId
├── schoolId
├── role
├── name
├── email
├── passwordHash
├── status
├── createdAt
└── updatedAt
```

Rules:
- businessId required for every User
- Business Admin has schoolId = null
- School Admin/Staff have required schoolId
- roles:
  - business_admin
  - school_admin
  - school_staff
- status:
  - active
  - inactive
- name required and trimmed
- email required and normalized/lowercase
- passwordHash stores hash only
- never store plaintext passwords
- email uniqueness is scoped to Business
- compound unique index:
  `businessId + normalized email`
- no username unless later approved
- no arbitrary permissions array
- no OAuth/social login unless later approved
- no extra token architecture unless separately approved

---

# 30. APPROVED BUSINESS MODEL

Lean structure:

```text
Business
├── _id
├── name
├── createdAt
└── updatedAt
```

Rules:
- name required
- name trimmed
- reasonable maximum length
- name is not globally unique
- no unnecessary business profile fields yet
- no status unless separately approved
- no ownerId unless later required
- no billing/subscription fields

---

# 31. APPROVED SCHOOL MODEL

Conceptual structure:

```text
School
├── _id
├── businessId
├── name
├── status
├── createdAt
└── updatedAt
```

Rules:
- businessId required
- businessId ref Business
- name required
- name trimmed
- status:
  - active
  - inactive
- index businessId
- school name is not globally unique
- no unnecessary schoolCode/address/contact fields unless later required

School lifecycle:
- inactive School blocks school users from login/operation
- associated students become inactive
- reactivating School does NOT automatically reactivate students

---

# 32. LIFECYCLE RULES

## School

```text
active ↔ inactive
```

Deactivation:
- blocks School users
- blocks school operation
- makes students inactive

Reactivation:
- reactivates School
- does not automatically reactivate students

## User

```text
active ↔ inactive
```

Inactive users:
- cannot log in

User history/associations remain.

## Student

```text
active
inactive
archived
```

Deactivation/archiving does not automatically delete:
- academic history
- photo
- custom values

## AcademicSession

```text
active
archived
```

Only one active per School.

## StudentAcademicRecord

```text
active
inactive
completed
```

Historical records remain.

## CustomFieldDefinition

```text
active
archived
```

Used definitions are archived rather than hard deleted.

## CardTemplate

```text
draft
active
archived
```

Exactly one active per School.

---

# 33. APPROVED RELATIONSHIP MAP

Core relationships:

```text
Business
  │
  └── School
        │
        ├── Users
        ├── Students
        ├── AcademicSessions
        ├── CustomFieldDefinitions
        ├── CardRequirements
        └── CardTemplates

Student
  │
  ├── StudentAcademicRecords
  │        │
  │        └── AcademicSession
  │
  └── StudentCustomFieldValues
           │
           └── CustomFieldDefinition
```

Direct references:

```text
School.businessId → Business._id

User.businessId → Business._id
User.schoolId → School._id where applicable

Student.schoolId → School._id

AcademicSession.schoolId → School._id

StudentAcademicRecord.schoolId → School._id
StudentAcademicRecord.studentId → Student._id
StudentAcademicRecord.academicSessionId → AcademicSession._id

CustomFieldDefinition.schoolId → School._id

StudentCustomFieldValue.schoolId → School._id
StudentCustomFieldValue.studentId → Student._id
StudentCustomFieldValue.customFieldDefinitionId → CustomFieldDefinition._id

CardRequirement.schoolId → School._id

CardTemplate.schoolId → School._id
CardTemplate.cardRequirementId → approved Card Requirement
```

Direct `schoolId` on relevant child records is intentional for:
- authorization
- tenant scoping
- query efficiency
- index design

Do not remove it simply because another relationship could technically derive the school.

---

# 34. IMPORTANT INDEX / CONSTRAINT MAP

Approved uniqueness/index concepts:

## Business
No special name uniqueness.

## School
Index:

```text
businessId
```

No unique school name.

## User

Unique:

```text
businessId + normalized email
```

## Student

Unique:

```text
cardoraStudentId
```

Unique:

```text
schoolId + schoolStudentId
```

Index:

```text
schoolId
```

## AcademicSession

Unique:

```text
schoolId + session
```

Additional mechanism required to enforce:

```text
only one active AcademicSession per School
```

## StudentAcademicRecord

Unique:

```text
studentId + academicSessionId
```

Roll-number uniqueness must account for:

```text
schoolId
academicSessionId
classGrade
section (optional)
rollNumber (optional)
```

## CustomFieldDefinition

School-scoped field lookup should be indexed.

Do not create arbitrary global uniqueness unless explicitly required.

## StudentCustomFieldValue

Unique:

```text
studentId + customFieldDefinitionId
```

## CardTemplate

Need to enforce:

```text
only one active template per school
```

The implementation must reflect this approved rule.

---

# 35. PHASE 2 — CURRENT IMPLEMENTATION TASK

Phase 2 is:

**Mongoose Schema Implementation**

The goal is to turn the approved conceptual models into actual Mongoose schemas.

Expected work includes:
- create model files
- implement fields
- implement types
- implement required rules
- implement enums
- implement refs
- implement timestamps
- implement indexes
- implement uniqueness constraints
- implement appropriate schema validation
- implement approved optimistic concurrency
- verify model compilation
- test schema behavior

Do NOT yet implement:
- full authentication
- frontend dashboards
- card generation engine
- production printing integration
- ERP infrastructure
- billing
- subscriptions
- unrelated APIs

Those belong to later phases.

---

# 36. EXPECTED MONGOOSE MODEL FILES

Likely model files under:

```text
Backend/src/models/
```

Expected conceptual models:

```text
Business
School
User
Student
AcademicSession
StudentAcademicRecord
CustomFieldDefinition
StudentCustomFieldValue
CardRequirement
CardTemplate
```

Do not create extra models simply because they seem architecturally elegant.

One model per file.

No central model/index registry is currently approved.

---

# 37. MODEL EXPORT CONVENTION

Use a standard model export pattern.

Do not create a central model registry/index unless later approved.

Keep imports explicit.

---

# 38. VALIDATION RESPONSIBILITY

There are three distinct validation layers.

## Zod

Handles:
- incoming request structure
- required request properties
- string/number/date/etc. API input shape
- ObjectId string format
- request-level input constraints

## Mongoose

Handles:
- schema structure
- types
- required fields
- enums
- refs
- timestamps
- indexes
- database/model-level constraints

## Business/service logic

Handles:
- cross-document rules
- ownership
- school/business scope
- dynamic custom field type checking
- CardRequirement ↔ CardTemplate compatibility
- one active AcademicSession per School
- one active CardTemplate per School
- workflow conditions
- historical record permissions
- other rules requiring multiple documents/context

Authorization is separate and must run before business operations.

---

# 39. CARD REQUIREMENT VS TEMPLATE

This distinction must never be lost.

## CardRequirement

Answers:

> What information is needed for this card?

Example:

```text
Student Name      required
Photo             required
Class             required
Roll Number       required
Blood Group       optional
```

## CardTemplate

Answers:

> Where and how should that information appear?

Example:

```text
Student Photo → x/y/width/height
Student Name → x/y/font/alignment
Class         → x/y/font
```

The Template must not duplicate the requirement rules.

---

# 40. DATABASE METADATA VS PRINTED CARD DATA

`createdAt` and `updatedAt` exist for database/application lifecycle management.

They are NOT physical card fields by default.

Example:

```text
Database:
Student.createdAt = ...
Student.updatedAt = ...
```

does not mean:

```text
Printed card:
Created At: ...
Updated At: ...
```

The physical card only shows data referenced by the active CardTemplate.

---

# 41. WHAT IS NOT YET DECIDED

Do not pretend these are already finalized if they have not been.

Potential later decisions include:
- exact card rendering library/engine
- exact image/object storage provider
- exact authentication mechanism
- exact password hashing implementation
- exact session/JWT strategy
- exact API route structure
- exact frontend UX
- exact card dimensions/formats for every school
- exact template element schema beyond the approved conceptual structure
- exact CardRequirement document field structure beyond its approved purpose
- exact production/printing integration
- deployment infrastructure
- logging/monitoring strategy
- backup/recovery strategy
- audit requirements if they become necessary

If one of these becomes necessary for current implementation, explain the decision rather than inventing it.

---

# 42. EXPLICITLY REJECTED / NOT APPROVED

Do not introduce any of the following without explicit approval:

- billing
- subscriptions
- SaaS pricing
- microservices
- event bus
- message queues
- extra databases
- global templates
- multiple active templates per school
  - *Superseded (DEC-074, DEC-101): one active template per school and card type; the first release has the single card type `student`.*
- permanent generated-card history by default
- AuditLog collection
- automatic cascade deletion
- multiple current student photos
- arbitrary permissions arrays
- unnecessary custom IDs
- direct frontend-to-MongoDB access
- public photo URLs as the primary reference
- class/section/roll directly on Student
- arbitrary custom fields embedded directly into Student
- speculative ERP architecture
- unnecessary dependencies
- unnecessary services
- unnecessary abstractions

---

# 43. DOCUMENTATION STATE

The project uses `.ai/` as persistent AI-readable project context.

The five important files are:

```text
.ai/PROJECT_CONTEXT.md
.ai/ARCHITECTURE.md
.ai/DEVELOPMENT_RULES.md
.ai/DECISION_LOG.md
.ai/CURRENT_STATE.md
```

The Phase 2 update specification was created separately as:

```text
Cardora_AI_Phase_2_Update_Specification.docx
Cardora_AI_Phase_2_Update_Specification.pdf
```

Those documents explain what should be updated in `.ai/`.

The actual `.ai/` files should remain the project source-of-truth after the updates are applied.

---

# 44. CURRENT PROJECT POSITION

At the point represented by this document:

```text
Phase 0
COMPLETE

Phase 1
APPROVED + CLOSED

Phase 2
SCHEMA DESIGN APPROVED
READY FOR ACTUAL MONGOOSE IMPLEMENTATION
```

All major Phase 2 model decisions have been approved:

```text
Business                         APPROVED
School                           APPROVED
User                             APPROVED
Student                          APPROVED
AcademicSession                  APPROVED
StudentAcademicRecord            APPROVED
CustomFieldDefinition            APPROVED
StudentCustomFieldValue          APPROVED
CardRequirement                  APPROVED
CardTemplate                     APPROVED
Photo/Asset strategy             APPROVED
Validation architecture         APPROVED
Mongoose conventions             APPROVED
Relationship consistency          APPROVED
```

The project is therefore ready to move from **design** to **actual Mongoose implementation**.

---

# 45. NEXT ACTION

The next task is NOT another architecture discussion.

The next task is:

```text
Read .ai/
    ↓
Implement approved Mongoose models
    ↓
Implement approved indexes/constraints
    ↓
Implement approved refs/enums/timestamps
    ↓
Implement approved concurrency handling
    ↓
Run model/schema tests
    ↓
Security/relationship review
    ↓
Report exact result
    ↓
STOP FOR USER APPROVAL
```

AG should not continue automatically into authentication or other phases.

---

# 46. HOW TO USE THIS DOCUMENT IN A NEW CHAT

If context is lost, the user can provide this document and say:

> "This is the current Cardora master context. Read it fully and treat it as the project source-of-truth. Do not restart decisions that are already marked approved. First tell me your understanding of the current state and the next action, then wait for my instruction."

The assistant should then:
1. read the document
2. understand the business/domain
3. understand the locked architecture
4. respect all approved decisions
5. identify the current phase
6. avoid re-asking settled questions
7. continue from the stated next action

If the user gives a newer explicit decision, that newer decision supersedes this document.

---

# 47. CONTEXT RECOVERY RULE

When this document is provided after context loss:

### Do NOT say:
- "I don't remember anything."
- "Let's start from scratch."
- "Please explain the project again."

### Instead:
- use this document as the baseline
- acknowledge the current phase
- identify the next approved task
- ask only for information genuinely missing from this document

If the user says that something has changed, update the relevant decision rather than reverting to the old decision.

---

# 48. FINAL PROJECT PRINCIPLE

Cardora should remain:

```text
Simple
Secure
Predictable
Maintainable
Production-oriented
Business-driven
```

The goal is not to create the most sophisticated architecture.

The goal is to create the **simplest correct architecture that reliably supports the real card-production business**, while leaving clean boundaries for future ERP integration.

---

## END OF MASTER CONTEXT
