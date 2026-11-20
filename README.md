# Cardora

Cardora is a student data and ID-card production system built for a card-printing business
(the project owner's father's business). The business works with many schools. Each school's
admins and staff keep their student data up to date in Cardora, and the business uses that data
to design, generate and print student ID cards.

```
Business → Schools → Student data (+ academic records, custom fields, photo)
         → Card requirements (WHAT a card needs) → Card templates (HOW it looks)
         → Card generation → Print / download
```

> **Where we are now (2026-11-20):** Phases 0–6 are built and closed. A security and quality
> programme (R1–R6, M3, Batch 0) on top of them is done. We are at the start of the
> **Unified Development Programme** that delivers Phases 7–10 (photos, card templates,
> card generation, printing, dashboards, production readiness). **Next step: Batch A1 — storage
> core**, waiting for owner approval of its prerequisites. **No card generation code exists in
> the application yet.** See [Current stage](#current-stage-in-detail).

---

## Contents

1. [Development phases and status](#development-phases-and-status)
2. [Current stage in detail](#current-stage-in-detail)
3. [Remaining work (Unified Development Programme)](#remaining-work-unified-development-programme)
4. [Tech stack](#tech-stack)
5. [Repository layout](#repository-layout)
6. [Getting started](#getting-started)
7. [Environment variables](#environment-variables)
8. [Running the tests](#running-the-tests)
9. [Roles and permissions](#roles-and-permissions)
10. [Data model and business rules](#data-model-and-business-rules)
11. [Authentication and security model](#authentication-and-security-model)
12. [Card templates, generation and printing decisions](#card-templates-generation-and-printing-decisions)
13. [API overview](#api-overview)
14. [What we deliberately do NOT build](#what-we-deliberately-do-not-build)
15. [How we work (development rules)](#how-we-work-development-rules)
16. [Open decisions and known issues](#open-decisions-and-known-issues)
17. [Documents to read](#documents-to-read)

---

## Development phases and status

Every phase follows the same gate:
**PLAN → BUILD → TEST → SECURITY REVIEW → VERIFY → DOCUMENT → OWNER APPROVAL → PHASE CLOSED.**
A phase is not complete just because the code runs.

### Original roadmap (Phases 0–10)

| Phase | Name | What it covers | Status |
|---|---|---|---|
| 0 | Project & environment foundation | Git/GitHub, React + Vite, Node + Express, MongoDB Atlas connection, `.env`, `.gitignore` | ✅ Complete |
| 1 | Database foundation (design) | Business/school hierarchy, roles, student model, custom fields, card requirements, card templates, photos, relationships, lifecycle, indexing | ✅ Approved and closed |
| 2 | Mongoose schema implementation | Models for Business, School, User, Student, AcademicSession, StudentAcademicRecord, CustomFieldDefinition, StudentCustomFieldValue, CardRequirement, CardTemplate, with indexes and constraints | ✅ Complete |
| 3 | Authentication & authorization | Server-side sessions, Argon2id passwords, login/me/logout, roles, business/school scope, lifecycle effects on sessions, login rate limiting | ✅ Complete |
| 4 | Core school & student management | School/user administration, student CRUD, search, status | ✅ Complete — **except student photo upload, which was never built** (now Batch B) |
| 5 | Academic sessions & historical records | Sessions (one active per school), student academic records, historical rules | ✅ Complete |
| 6 | Custom fields (+ card requirements, built early) | Phase 6.1–6.3 delivered card requirements with transactional activation and a read-only custom-field list; full custom-field management was completed later in R5 | ✅ Closed |
| 7 | Card templates | Template model and lifecycle, artwork upload, PDF import, visual designer (card requirements from the original Phase 7 were already done in Phase 6) | 🟡 Decisions locked (DEC-072–077); exploratory PDF test run; **not built** |
| 8 | Card generation / production workflow | Validate students against requirements, resolve the active template, missing-photo override, generate cards, print output | ⬜ Not started |
| 9 | Frontend dashboards & UX | Role-specific dashboards and workflows | ⬜ Placeholder dashboard only |
| 10 | Testing, security hardening & production readiness | Upload security, index checks, deployment, backups, monitoring | 🟡 Partly started (Batch 0) |

### Security and quality programme (done after Phase 6)

| Item | What it did | Status |
|---|---|---|
| R1 | Session token security: random token in an HttpOnly cookie, only its SHA-256 hash stored | ✅ Closed |
| R2 | Test isolation: separate `cardora_test` database, guarded test connection, tests delete only their own data, sentinels | ✅ Closed |
| H1 / L1 / H3 | Fixed a cross-business custom-field leak; central JSON error handling; demo seed cannot run in production | ✅ Closed |
| R3 | Business Admin creation and safe deactivation (a business can never lose its last active admin) | ✅ Closed |
| R4 | Optimistic concurrency: edits send `__v`; stale edits get 409 `STALE_VERSION` | ✅ Closed |
| R5 | Custom fields: definitions, values, required fields with 30-day backfill, card readiness check | ✅ Closed |
| R6 | Student search and server-side pagination | ✅ Closed |
| M3 | Login is business-scoped: users enter their Business ID | ✅ Done, awaiting formal closure |
| Batch 0 | Security headers, validated proxy setting, Origin protection, input-length limits, safe startup | ✅ Done, awaiting review |
| Database remediation | Least-privilege app DB user; card-requirement index fixed | ✅ Done, not formally closed |

**Last full test run:** 18/18 suites, 628 assertions, 0 failed; all 14 sentinels intact.

---

## Current stage in detail

**Phase:** start of Phases 7–10, delivered through the
[Unified Development Programme](doc/Cardora_Unified_Implementation_Plan.md).

| Stage of the programme | Status |
|---|---|
| Batch 0 — security foundation | ✅ Implemented and verified (awaiting owner review) |
| **Batch A1 — storage core** | ⏸ **Next.** Waiting for owner approval of the `sharp` dependency, upload limits, retention periods, and the test-database index step (T1) |
| Batches A2 → J | ⬜ Not started |

### What happened with the ID-card generation test

On **2026-10-14**, during Phase 7 planning, an exploratory **PDF proof-of-concept** was run in a
separate scratch folder (outside this repository; no application code was changed). It used the
sample file [`test material/Cardora_PDF_Import_Test_Artwork.pdf`](test%20material/) and the
`pdf-lib` library:

| Check | Result |
|---|---|
| Import the PDF artwork without converting it to an image | ✅ Passed |
| Keep exact CR80 card size (85.60 × 53.98 mm) | ✅ Passed (no measurable difference) |
| Visual match with the original | ✅ 99.66% identical pixels (only anti-aliasing on diagonal edges) |
| 8 cards on an A4 sheet with cut lines | ✅ Passed |
| **Card with student data printed on top** | ❌ **Failed visually**: the test name "RAHUL VERMA" printed **over** the sample name "AARAV SHARMA" that was already part of the artwork |
| Real CorelDRAW-exported artwork | ⚠️ **Not tested**: the sample was generated with ReportLab, not CorelDRAW |

**Lessons carried into the plan:**
1. Artwork uploaded by schools must have the student-data areas **left blank**; Cardora places
   names, photos and IDs into empty zones.
2. The PDF pipeline is not final until a **real CorelDRAW export** is tested (Batch C).
3. `pdf-lib` has no automatic text wrapping or shrink-to-fit; the card renderer must handle long
   names.
4. `pdf-lib` is the leading candidate, but no PDF library is approved yet (DEC-072).

The project's `.ai/CURRENT_STATE.md` still describes this test as "planned"; this section is the
summary of what was actually run.

---

## Remaining work (Unified Development Programme)

Full details, acceptance criteria and dependencies are in
[`doc/Cardora_Unified_Implementation_Plan.md`](doc/Cardora_Unified_Implementation_Plan.md).

| Batch | Delivers | Roadmap phase |
|---|---|---|
| 0 | Security foundation | 10 (done) |
| A1 | Storage core: `StoredFile` metadata, `FileService`, file lifecycle, validation, cleanup | 4 / 7 |
| A2 | Cloudflare R2 connection (private bucket) | 4 / 7 |
| B | Student photo upload/replace/view; Business Admin student screens | 4 |
| C | PDF import test with real CorelDRAW artwork; choose the PDF library | 7 |
| D | Card template model and lifecycle (draft → active → archived, versions, clone) | 7 |
| E | Artwork upload for templates (PDF/PNG/JPG) | 7 |
| G | One shared card renderer (CR80 print-ready PDF) | 8 |
| F | Visual template designer (preview through the renderer) | 7 |
| H | Production: readiness check, photo override, PVC output, sheet layout, printer profiles, calibration | 8 |
| I | Role dashboards | 9 |
| J | Production readiness: database migrations, backups, monitoring, deployment | 10 |

Order: **0 → A1 → A2 → B**, with **C** and **D** in parallel → **E → G → F / H → I → J**.

---

## Tech stack

| Part | Technology |
|---|---|
| Frontend | React 19 + Vite, React Router |
| Backend | Node.js (v24 used in development) + Express 5 |
| Database | MongoDB Atlas (replica set; transactions used) via Mongoose 9 |
| Validation | Zod (requests) + Mongoose (models) + MongoDB indexes |
| Passwords | Argon2id |
| Sessions | Server-side sessions; random token in an HttpOnly cookie, only its hash stored |
| File storage (planned) | Cloudflare R2 for files, MongoDB `StoredFile` collection for metadata |

Flow: **Browser → React → Express API → Mongoose → MongoDB.** The frontend never talks to MongoDB.

## Repository layout

```
Cardora/
├── README.md                  This file
├── .ai/                       Project memory — read before changing anything
│   ├── CURRENT_STATE.md       What is built, verified and closed (detailed history)
│   ├── DECISION_LOG.md        Every locked decision (DEC-001 … DEC-103)
│   ├── DEVELOPMENT_RULES.md   Rules for code, database and tests
│   ├── ARCHITECTURE.md
│   └── PROJECT_CONTEXT.md
├── doc/                       Specifications and plans (see "Documents to read")
├── test material/             Sample artwork for the PDF import test
├── Backend/
│   ├── server.js              Starts the API (config → database → listen)
│   ├── seed.js                Development-only demo data (needs --demo)
│   ├── db/db.js               Database connection
│   ├── scripts/               Operator commands (provision a new business)
│   ├── src/
│   │   ├── app.js             Express app: headers, Origin check, routes, error handling
│   │   ├── config/            Validated security configuration
│   │   ├── models/            Mongoose models
│   │   ├── routes/            URLs and role checks
│   │   ├── controllers/       Request validation and responses
│   │   ├── services/          Business logic and database work
│   │   ├── middlewares/       Auth, security, error handling
│   │   └── utils/             Validation, versioning, transactions, search helpers
│   ├── test-*.js              Integration test suites
│   └── test-utils/            Test-database guard, runner, index setup, sentinels
└── frontend/
    └── src/
        ├── pages/             Screens per feature
        ├── services/          API calls
        ├── components/        Layout, route protection, shared UI
        └── hooks/useAuth.jsx  Login state
```

## Getting started

### 1. Prerequisites

- Node.js 24 (20.9+ works) and npm.
- Access to the project's MongoDB Atlas cluster. Ask the project owner for:
  - your own Atlas database user(s) — shared privately, never through GitHub;
  - your IP address to be added under **Atlas → Network Access**.

### 2. Install

```bash
cd Backend
npm install
cd ../frontend
npm install
```

### 3. Configure the backend

```bash
cd Backend
cp .env.example .env
```

Fill in `Backend/.env` with the values the owner gives you. `.env` is git-ignored — **never commit it**.

### 4. Run

```bash
cd Backend
npm run dev        # API on http://localhost:3000
```

```bash
cd frontend
npm run dev        # App on http://localhost:5173 (proxies /api to the backend)
```

If the database can't be reached or a security setting is invalid, the backend stops with
`Startup failed: …` and does not listen. That is intentional.

### 5. Log in

The login screen asks for **Business ID**, email and password, because the same email may exist
in two different businesses (email is unique only within a business).

- **Business ID** is the business's MongoDB `_id` (24 hex characters). A business-specific link
  pre-fills it: `http://localhost:5173/login?business=<businessId>`.
- **Development demo data:** `node seed.js --demo` creates a "Demo Business" with a demo Business
  Admin (login defined in `seed.js`). It refuses to run in production or without `--demo`. Its
  password is public, so never create or keep the demo account in a shared or production database.
- **A real business** is created by an operator with database access:

  ```bash
  cd Backend
  CARDORA_PROVISION_PASSWORD='<initial password>' node scripts/provision-business.js \
    --business-name "<name>" --admin-name "<name>" --admin-email <email>
  ```

  It prints the new Business ID. The password comes from the environment so it never appears in
  shell history.

## Environment variables

All in `Backend/.env`; `Backend/.env.example` shows the format with placeholders only.

| Variable | Required | Meaning |
|---|---|---|
| `MONGO_URI` | Yes | Application database connection string |
| `TEST_MONGO_URI` | For tests | Test database. Must name exactly `cardora_test` and use a user with `readWrite` on `cardora_test` only — never the application user |
| `PORT` | No | API port (default 3000) |
| `NODE_ENV` | No | `production` enables production rules (HSTS, strict origins) and blocks demo seeding |
| `ALLOWED_ORIGINS` | In production | Comma-separated https origin(s) of the frontend. Defaults to the Vite dev server locally |
| `TRUST_PROXY` | Behind a proxy | Proxy hop count (e.g. `1`) or proxy addresses. Unset when clients connect directly. `true` is refused |
| `MONGO_SERVER_SELECTION_TIMEOUT_MS` | No | Startup wait for the database (1000–60000, default 10000) |

## Running the tests

Integration suites run against a **separate test database** (`cardora_test`), never the
application database.

```bash
cd Backend
npm test                                  # every suite
npm test -- test-auth test-user           # only the named suites
```

A suite passes only if it prints `[test] <name>: PASS` and exits 0. Last full run:
**18/18 suites, 628 assertions, 0 failed.**

- **Test isolation guard** (`test-utils/testDb.js`): refuses to run unless `TEST_MONGO_URI` targets
  `cardora_test` with a test-only user, and never in production. Tests delete only documents they
  created. Do not weaken this guard.
- **Indexes are never created automatically** (`autoIndex: false`). If a suite reports missing
  indexes, review with `node test-utils/setupTestIndexes.js` (dry run) and only run `--apply`
  after agreeing it with the owner.
- **Sentinels** (`test-utils/sentinels.js`) are marker documents proving tests never delete data
  they don't own. Don't delete them.
- The login rate limit is 10 attempts per 15 minutes per IP and process; suites that need many
  sessions create them directly.

## Roles and permissions

Exactly three roles. The backend enforces every permission; the frontend only hides what a role
can't use. Another business's or school's data returns 404.

| Role | Scope | Can | Cannot |
|---|---|---|---|
| **Business Admin** | Whole business | Manage schools; create School Admins and other Business Admins; manage users across the business; card requirements; card templates; custom fields for any school; student corrections across schools (incl. photos); generate and download final cards | — |
| **School Admin** | One school | Manage own students and photos; manage own staff; custom fields for own school; correct historical academic records of own school | Access other schools; manage templates or card requirements; generate/download final cards; business-level work |
| **School Staff** | One school | View, add and edit students; upload photos; search; mark students inactive; enter custom-field values | Delete students; manage users, templates or requirements; generate cards; change historical academic records |

A business must always keep at least one active Business Admin.

## Data model and business rules

**Hierarchy:** `Business → School → (Users, Students, AcademicSessions, CustomFieldDefinitions, CardRequirements, CardTemplates)`.
All relationships use MongoDB ObjectId references, never names.

| Entity | Key rules |
|---|---|
| Business | Lean: name + timestamps only. No billing/SaaS fields |
| School | Belongs to one business; `active`/`inactive`. Deactivating it blocks its users and makes its students inactive; reactivating does not reactivate students |
| User | Roles `business_admin` / `school_admin` / `school_staff`; email unique **within a business**; only an Argon2id `passwordHash` stored; `active`/`inactive` (never normally deleted) |
| Student | Permanent, globally unique `cardoraStudentId` (never changes); `schoolStudentId` unique within a school; `active` → `inactive` → `archived`, never hard-deleted. Required: first name, date of birth, primary contact name and phone, address |
| AcademicSession | `schoolId + session` unique; only one active session per school |
| StudentAcademicRecord | One per student per session; holds class, section, roll number (not stored on the student). Roll number unique within school + session + class + section. History is kept |
| CustomFieldDefinition / StudentCustomFieldValue | School-specific fields: text (≤ 500 chars), number, date, select, boolean. Type can't change; names unique per school; archived, never deleted. Newly required fields give existing students 30 days to fill them; new students must fill them immediately |
| CardRequirement | **What** a card needs (core, academic and custom fields). Business Admin only; exactly one active per school |
| CardTemplate | **How** the card looks. Model exists; full lifecycle is Phase 7 work |
| Photo | One current photo per student, private, stored outside MongoDB (Cloudflare R2 planned); old photos not kept |

Other rules:

- Three separate minimums: student minimum data ≠ academic-record minimum ≠ card production requirements.
- A student may exist without a photo or a current academic record; card production flags it.
- **Card readiness** (`GET /api/students/:id/card-readiness`) checks a student against the active card requirement.
- **Optimistic concurrency**: student and academic-record edits must send the current `__v`.
- `createdAt` / `updatedAt` are database metadata and are never printed on cards.
- Generated card PDFs are **not stored** — generated, downloaded, done.

## Authentication and security model

- Server-side sessions (no JWT, nothing in localStorage). Idle timeout **2 hours**, absolute
  lifetime **7 days**; logout ends the session immediately.
- Cookie: HttpOnly, SameSite=Lax, Secure in production. It carries a random token; the database
  stores only its SHA-256 hash.
- Login: one generic error for any wrong business ID, email or password; rate-limited; no
  permanent lockout.
- Deactivating a user or school ends their sessions; reactivation needs a new login.
- No session → 401; not allowed → 403 (or 404 for other tenants' records).
- Every response has security headers; browser state-changing requests must come from an allowed
  origin; inputs have length limits; errors never expose internals.
- Not built yet: password change/reset (needs an owner decision), forgot password, 2FA,
  social login (deferred by design).

## Card templates, generation and printing decisions

These are **decided** but mostly **not built** (Phases 7–8):

- **Card size:** CR80, 85.6 × 53.98 mm, portrait or landscape.
- **Scope of first release:** student cards only; QR codes and barcodes excluded.
- **Templates:** Business Admin only; per school; front required, back optional; lifecycle
  draft → active → archived; active templates are never edited (clone into a new draft); version
  numbers only go up; one active template per school and card type.
- **Artwork:** PDF, PNG, JPG uploaded as a fixed background; CorelDRAW `.cdr` not accepted
  (export to PDF first); **areas for student data must be left blank** in the artwork.
- **Elements:** dynamic text (only fields from the active card requirement), static text, student
  photo, static image, basic shapes. Positions stored as fractions of the card so they map exactly
  to millimetres.
- **One renderer** produces every card PDF; the designer preview, individual PVC cards and print
  sheets all use it.
- **Printing:** sheet printing (fronts on side A, matching backs on side B, cut marks, manual
  guillotine) and individual PVC-card printing. Printer details are unknown, so printers are set
  up as configurable profiles and checked with a physical calibration print. Single-sided cards
  leave the back blank.
- **Missing data at production:** only a missing **photo** can be overridden ("print anyway?")
  by an authorized user; any other missing required field blocks that card. Other valid cards in
  the batch continue.
- **Storage:** files in a private Cloudflare R2 bucket; metadata in MongoDB; uploads only through
  the backend; generated PDFs never stored.

## API overview

All routes are under `/api` and need a session except login.

| Area | Base path | Notes |
|---|---|---|
| Auth | `/api/auth` | `POST /login` `{ businessId, email, password }`, `GET /me`, `POST /logout` |
| Schools | `/api/schools` | Business Admin |
| Users | `/api/users` | Create school admins, staff, business admins; activate/deactivate |
| Students | `/api/students` | Search & pagination (`name`, `page`, `pageSize` ≤ 100, `status`), edits with `__v`, custom-field values, card readiness |
| Academic sessions | `/api/academic-sessions` | One active per school |
| Academic records | `/api/student-academic-records` | Edits need `__v` |
| Card requirements | `/api/card-requirements` | Business Admin; transactional activation |
| Custom fields | `/api/custom-fields` | Definitions, archive, backfill status and actions |

Errors are JSON `{ "error": "...", "code": "..." }`, e.g. `STALE_VERSION`, `ORIGIN_NOT_ALLOWED`,
`LAST_ACTIVE_BUSINESS_ADMIN`, `CUSTOM_FIELD_VALIDATION`.

## What we deliberately do NOT build

Unless the owner explicitly approves it later:

- Billing, subscriptions, SaaS infrastructure, ERP-wide features
- Microservices, event buses, message queues, background workers, extra databases
- Audit log collection (under review), permanent generated-card history
- Health-check endpoint (rejected in Phase 0)
- Global/business-wide templates; image binaries in MongoDB; multiple current photos
- JWT/localStorage auth, OAuth/social login, dynamic permission (RBAC) engine
- Photo/file custom-field types, speculative features "because production apps have them"

## How we work (development rules)

From the project constitution (`doc/Cardora_Antigravity_Development_Constitution.md`) and
`.ai/DEVELOPMENT_RULES.md`:

- **Correctness > Security > Maintainability > Simplicity > Speed.** Build the simplest thing
  that correctly solves the real requirement.
- **No new dependencies without the owner's permission** (explain the problem, why existing tools
  can't solve it, security and maintenance impact).
- **No silent architecture changes.** Decisions marked *Locked* in `DECISION_LOG.md` change only
  with owner approval; superseded decisions are kept as history, not deleted.
- **Stop after every major task** and report: what changed, files, tests, security checks, known
  issues, next proposed task.
- **Never claim success without verification**; distinguish implemented / tested / verified / blocked.
- **Never weaken security to fix an error.** Never commit secrets; never log connection strings,
  passwords or session tokens.
- Database indexes are never created or dropped by the app or tests; index changes and anything
  touching the application database need the owner's approval.
- After a change: run the relevant suite, then `npm test`; record results in
  `.ai/CURRENT_STATE.md` and `.ai/DECISION_LOG.md`.
- Before starting a task, know: current phase, objective, locked decisions, constraints, what's
  already built, exactly what to do. **When uncertain, stop and ask.**

## Open decisions and known issues

| Item | Status |
|---|---|
| A1 prerequisites: `sharp` dependency, upload limits, retention periods, test-DB index step T1 | Waiting for owner approval |
| Lockfile security updates (`proxy-addr`, `body-parser`, `zod`, …) | Recommended, waiting for approval |
| Application-database index migration ("Gate B") | Reviewed, not run |
| Password change / reset policy | Owner decision needed |
| Real CorelDRAW artwork for the PDF test | Needed from the business |
| Printer and PVC printer details | Unknown |
| Hosting target, backup targets, Cloudflare buckets | Owner decisions |
| Demo account in the development database | Should be removed/changed before any shared use |

## Documents to read

1. `.ai/CURRENT_STATE.md` — detailed status and verification evidence
2. `.ai/DECISION_LOG.md` — every decision and why
3. `.ai/DEVELOPMENT_RULES.md` — rules for code, database and tests
4. `doc/Cardora_Unified_Implementation_Plan.md` — remaining work, order, acceptance criteria
5. `doc/Cardora_Antigravity_Development_Constitution.md` — how AI assistants must work on Cardora
6. `doc/Cardora_Phase_1_Master_Context_and_Decision_Record.md` — the original data design
7. `doc/Cardora_Phase_3_Authentication_Authorization_(Final).pdf` — authentication specification
8. `doc/Cardora_New_Decisions_Card_Templates_and_Printing.pdf` — template and printing requirements
9. `doc/Cardora_Project_Master_Overview_and_Roadmap.docx` — product overview and phase roadmap
10. `doc/context/Cardora_Master_Context_Recovery_Document.md` — full recovered project context
