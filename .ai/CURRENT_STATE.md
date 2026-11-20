**Phase 6:** Phase 6.1 (Complete) / Phase 6.2 (Complete) / Phase 6.3 (APPROVED / CLOSED)  
**Phase 7:** Phase 7.1 Architecture Decisions Locked & PDF Import PoC Test Plan Formulated (PLANNED — NOT IMPLEMENTED)

**R2 (Database & Test Isolation):** IMPLEMENTED & VERIFIED — awaiting owner approval to close  
**Database Security & Integrity Remediation:** IMPLEMENTED & VERIFIED (2026-11-10). Uncommitted, together with R2.  
**R1 (Session Token Security):** IMPLEMENTED IN CODE (2026-11-10). Stopped at the database index approval gates. NOT CLOSED. Uncommitted.  
**R1 update (2026-11-10):** both database index gates completed and verified; all ten suites passed; V8 browser smoke test passed (with the evidence distinction in DEC-087). Documentation complete. **Awaiting owner sign-off. R1 NOT CLOSED.** Uncommitted.  
**R1 (Session Token Security): CLOSED (2026-11-10)** by explicit owner sign-off (DEC-088). Supersedes the two R1 status lines above. Changes remain uncommitted.  
**R-series programme (2026-11-10):** security remediation H1/L1/H3 and R3, R4, R5, R6 IMPLEMENTED; all 16 suites pass via `npm test` (533 assertions); sentinels 14/14; Gate A (cardora_test indexes) done. **Gate B (application-database indexes) NOT executed.** Awaiting owner review; none of R3–R6 is closed. Uncommitted.  
**Formal closure (2026-11-10, DEC-095):** R2, security fixes H1/L1/H3, and R3, R4, R5, R6 are **CLOSED** by explicit owner approval. R1 remains CLOSED (DEC-088). Supersedes the "awaiting owner approval" status above. Gate B (application-database indexes) is still NOT executed (review only). Changes remain uncommitted.  
**M3 business-scoped login (2026-11-10, DEC-097):** IMPLEMENTED & VERIFIED — login requires the Business ID; `npm test` 17/17 suites, 558 assertions; sentinels 14/14. Awaiting owner approval (not closed). Uncommitted.  
**Unified Development Programme (2026-11-10, DEC-102):** plan saved as `doc/Cardora_Unified_Implementation_Plan.md`; DEC-098 to DEC-101 recorded. **Batch 0 (security foundation): IMPLEMENTED & VERIFIED (DEC-103)** — `npm test` 18/18 suites, 628 assertions; sentinels 14/14. Awaiting owner review; not closed. Password change/reset not started (OD-11 open). Uncommitted.  

## Current Objective
Phase 7: Architecture Decision Records finalized (DEC-072 through DEC-077). Phase 7.1 PDF Import Proof of Concept (PoC) planned.
**PDF Pipeline Status:** NOT YET SELECTED.  
**PoC Status:** PLANNED — NOT IMPLEMENTED.  
**Strict Boundaries:** Do not implement PoC, do not install dependencies, do not modify source code, do not change database schemas or indexes until representative test assets are provided and the user gives explicit approval.

## Completed Work
- **Phase 0:** Project & Environment Foundation: COMPLETE.
- **Phase 1:** Database Foundation: APPROVED / CLOSED.
- **Phase 2:** Mongoose Schema Implementation: COMPLETE.
- **Phase 3:** Authentication & Authorization: COMPLETE.
  - **Authentication:**
    - Server-side MongoDB session authentication.
    - Argon2id password hashing (hashes never exposed to frontend).
    - Secure + HttpOnly + SameSite=Lax session cookie.
    - 2-hour idle timeout, 7-day absolute session lifetime.
    - Login / me / logout APIs implemented.
    - Separation of authentication and authorization.
    - Backend-enforced business/school scope boundaries.
    - Login rate limiting configured.
    - Generic invalid-login errors.
  - **Validation & Security:**
    - Existing Zod ObjectId validation applied where required.
    - Invalid sessionId/targetSchoolId requests are cleanly rejected before Mongoose casting.
    - No new validation dependency added.
  - **Session Invalidation:**
    - Removed brittle Mongoose lifecycle hooks from `User.js` and `School.js`.
    - Removed model → session-service circular dependency.
    - Added explicit `deactivation.service.js` with `deactivateUser(userId)` and `deactivateSchool(schoolId)`.
    - Deactivation now uses explicit service-layer orchestration.
    - User deactivation strictly invalidates that user's active sessions.
    - School deactivation strictly invalidates sessions of affected School Admin/Staff users.
    - Business Admin sessions are not invalidated by school deactivation.
    - *Note:* No current API deactivation endpoints exist at this phase; future endpoints MUST use the service instead of modifying status directly.
  - **Testing:**
    - `node test-auth.js` and `node test-invalidation.js` run and pass against the real MongoDB test database.
    - Integration tests perform real MongoDB/Mongoose operations (no mocked Session/User operations).
    - Tests use targeted data cleanup instead of `dropDatabase()`.
- **Phase 4.1:** School Management: COMPLETE.
  - **Completed Functionality:**
    - Business Admin can create schools, list schools belonging to their business, retrieve school details, update permitted school information, and activate/deactivate schools.
    - School Admin and School Staff cannot perform Business-level school management operations.
    - Cross-business school access is blocked.
    - Backend derives business scope from authenticated user/session rather than trusting frontend-supplied `businessId`.
    - Invalid school ObjectIds are rejected through the existing Zod validation approach.
    - School deactivation uses the explicit `deactivateSchool()` service.
    - School deactivation invalidates affected School Admin/School Staff sessions.
    - Business Admin sessions are not invalidated by school deactivation.
    - School deactivation makes associated students inactive according to the already-approved lifecycle rule.
    - School reactivation does not automatically reactivate students.
    - Phase 3 authentication/session behavior remains intact.
  - **Testing:**
    - `node test-auth.js`, `node test-invalidation.js`, and `node test-school.js` passed.
    - Tests used the real MongoDB Atlas `cardora_test` database.
    - No mocked database behavior was used.
    - No `dropDatabase()` was used.
    - Targeted test-data cleanup was used.
- **Phase 4.2:** Student Management: VERIFIED.
  - **Completed Functionality:**
    - Student CRUD implemented.
    - Student listing/search/filter implemented.
    - Student detail retrieval implemented.
    - Student lifecycle activation/deactivation implemented.
    - Permanent student deletion is not exposed.
    - Business Admin has business-wide student access according to approved Phase 1 rules.
    - School Admin and School Staff are restricted to their own school.
    - Cross-school access is blocked.
    - Cross-business access is blocked.
    - Frontend-supplied `schoolId`/`businessId` cannot bypass backend authorization.
    - `cardoraStudentId` is server-generated, permanent, globally unique, and client-protected.
    - `cardoraStudentId` has a database-level unique constraint.
    - Duplicate Cardora Student ID collisions are safely retried.
    - `schoolStudentId` remains unique within a school.
    - Academic/session data was intentionally NOT implemented.
    - StudentAcademicRecord was intentionally NOT modified.
    - External photo/object storage was intentionally deferred under approved Option A.
    - No ImageKit, Cloudinary, S3, or other external storage provider was introduced.
  - **Testing:**
    - `node test-auth.js`, `node test-invalidation.js`, `node test-school.js`, and `node test-student.js` passed against the real MongoDB Atlas `cardora_test` database.
    - No database mocks used.
    - No `dropDatabase()` used.
    - Targeted test-data cleanup used.
- **Phase 4.3:** Operational User Management: VERIFIED.
  - **Completed Functionality:**
    - **Business Admin**: Can view users within their business scope, create School Admin accounts for schools within their business, manage appropriate School Admin accounts, and create/manage School Staff within their business boundaries. Cannot manage users belonging to another Business.
    - **School Admin**: Can view Staff belonging to their own school, create School Staff for their own school, update appropriate Staff accounts, and activate/deactivate Staff. Cannot create Business Admins or School Admins, manage users belonging to another school, or change user school ownership.
    - **School Staff**: Cannot create users, manage users, or change roles or school ownership.
  - **Security Rules**:
    - Backend authorization is enforced.
    - Frontend-supplied `schoolId` and `businessId` are not trusted.
    - User role, `schoolId`, and `businessId` cannot be arbitrarily changed through normal update.
    - Passwords are hashed using the existing Argon2id implementation.
    - `passwordHash` is never exposed through API responses.
    - User deactivation uses the explicit `deactivateUser(userId)` service.
    - Deactivation invalidates the user's active sessions.
    - Reactivation does not restore previous sessions.
    - No Mongoose lifecycle hooks were introduced.
  - **Implemented API Surface**:
    - `POST /api/users/school-admin`
    - `POST /api/users/staff`
    - `GET /api/users`
    - `GET /api/users/:userId`
    - `PATCH /api/users/:userId`
    - `PATCH /api/users/:userId/activate`
    - `PATCH /api/users/:userId/deactivate`
  - **Testing**:
    - `test-auth.js`, `test-invalidation.js`, `test-school.js`, `test-student.js`, and `test-user.js` passed.
    - Tests used the real MongoDB Atlas `cardora_test` database.
    - No database mocks used.
    - No `dropDatabase()` used.
    - Targeted test-data cleanup used.
- **Phase 4.4:** Basic Operational UI: VERIFIED.
  - **Completed Functionality:**
    - Minimal production-oriented React frontend implemented without unnecessary dependencies.
    - Added `react-router-dom` for robust role-aware URL routing.
    - **Business Admin UI**: Implemented dashboard, schools list/create/edit/status-toggle, users list/create(School Admin & Staff)/edit/status-toggle.
    - **School Admin UI**: Implemented dashboard, staff list/create/edit/status-toggle, students list(with search)/create/edit/status-toggle.
    - **School Staff UI**: Implemented dashboard, students list(with search)/create/edit/status-toggle.
    - Unified Layout component with role-based Sidebar navigation.
    - Protected routes automatically redirect unauthenticated users to `/login` and block users from accessing unauthorized role boundaries.
  - **Authentication Integration:**
    - Connected to existing backend session architecture using `apiFetch` with `credentials: 'include'`.
    - Context-driven `useAuth` hook handles initialization via `/api/auth/me`.
    - No JWTs or localStorage tokens introduced.
  - **Design Strategy:**
    - Raw CSS implemented for operational simplicity.
    - Action confirmation modals used for destructive/lifecycle operations.
    - Server-side error validation exposed to the UI gracefully.

- **Phase 5.1:** Academic Session Management: COMPLETE.
  - **Completed Functionality:**
    - `AcademicSession` resource CRUD operations implemented.
    - Explicit MongoDB `11000` duplicate key handling to gracefully surface `409 Conflict` errors for both duplicate session names and active-session constraint violations.
    - Active session transitions enforce the one-active-session-per-school boundary without automatic, silent DB updates (to avoid dual-active states). Users are required to archive an existing active session before activating a new one.
    - Scoped appropriately: Business Admin manages globally for their business, School Admin manages locally. School Staff has read-only access.
    - No `StudentAcademicRecord` code introduced.
  - **Testing:**
    - Dedicated `test-academic-session.js` regression suite implemented with targeted negative tests for authorization boundaries.
- **Phase 5.2:** Student Academic Records: COMPLETE.
  - **Completed Functionality:**
    - `StudentAcademicRecord` CRUD endpoints explicitly scoped and restricted.
    - Historical edits completely blocked for `school_staff` via strict backend session-status inspection.
    - Explicit MongoDB `11000` duplicate key handling to gracefully surface `409 Conflict` errors for duplicate roll numbers (scoped to school+session+class+section). Empty string fields properly drop to allow MongoDB partial-index compatibility for missing sections/roll numbers.
    - Protected endpoints ensure identity and structural metadata (`_id`, `studentId`, `schoolId`, `academicSessionId`) cannot be tampered with via standard PATCH operations.
  - **Testing:**
    - Heavy integration testing (`test-student-academic-record.js`) handles 24+ permutations of roll-number collisions, historical updates, and cross-boundary rejections without mocks.

- **Phase 5.3:** Academic UI: COMPLETE.
  - **Completed Functionality:**
    - `AcademicSessionsList`, `AcademicSessionForm`, `AcademicRecordsList`, `AcademicRecordForm` UI views implemented natively in React without extra dependencies.
    - Role-based navigation extended to support these modules (Business Admin vs School Admin vs School Staff).
    - Business Admin cross-school constraints enforced safely on the UI by pulling all authorized records instead of trusting insecure context bypasses.
  - **Testing:**
    - UI routes successfully mapped and protected by `ProtectedRoute`.
    - All backend regression suites (8 files, covering all bounded contexts and collision checks) remain fully passing.

- **Phase 5.4:** Academic Integrity & Verification: COMPLETE.
  - **Completed Functionality:**
    - Audited frontend and backend security rules for the Academic module.
    - Verified strict immutability of structural relationships.
    - Verified Business Admin, School Admin, and Staff constraints.
    - Identified and patched a High Severity data-integrity bug during partial updates where omission of optional fields caused unintended `$unset` operations.
  - **Testing:**
    - Full regression suites executed and passed natively on MongoDB Atlas `cardora_test`.

- **Phase 6.1:** Card Requirement Architecture: COMPLETE.
  - **Completed Functionality:**
    - Defined `requiredFields` structure in `CardRequirement` to support polymorphic field mapping (core, academic, custom).
    - Established strict Business-layer duplicate-field collision detection (`validateRequiredFields`).
    - Enforced Business Admin exclusive authorization (`isSchoolInBusiness` gating) over requirement creation/modification.
  - **Testing:**
    - Successfully introduced and passed `test-card-requirement.js` asserting over 13 edge cases including boundary separation, authorization, valid/invalid custom fields.

- **Phase 6.2:** Card Requirement UI: COMPLETE.
  - **Completed Functionality:**
    - Built Business Admin `CardRequirementsList` to navigate Active and Archived requirement configurations.
    - Built `CardRequirementForm` allowing field-level selection (Included & Required boolean toggles) dynamically populated by Core, Academic, and School-specific Custom fields.
    - Implemented a backend dummy controller strictly for resolving Custom fields (`GET /api/custom-fields`) properly linking the UI.
    - Maintained exact state preservation regarding archived custom fields (read-only inclusion tracking without deletion).
    - **[LIFECYCLE CORRECTION]** Activation correctly uses dedicated `PATCH /api/card-requirements/:id/activate` endpoint, decoupling creation (which defaults to `archived`) from activation.
  - **Testing:**
    - Tested using automated full test suites native to MongoDB confirming Business-level requirement constraints.
    - Verified new multi-step lifecycle transitions preventing 0-active or 2-active race conditions using native MongoDB Transactions (`mongoose.startSession()`).

- **Phase 6.3:** Card Requirement Integrity & Verification: APPROVED / CLOSED.
  - **Completed Functionality & Hardening:**
    - Corrected `CardRequirement` Mongoose schema default status from `active` to `archived` to ensure schema-level adherence to lifecycle defaults.
    - Diagnosed and resolved an index key specification collision on MongoDB Atlas (`schoolId_1` legacy non-unique index vs partial unique index). Dropped the stale index and synchronized `{ schoolId: 1 }, { unique: true, partialFilterExpression: { status: 'active' } }`. Verified database-level `E11000` duplicate key enforcement when attempting multiple active requirements directly in the database.
    - Hardened `validateRequiredFields`: strictly rejected cross-source contaminated fields (`customFieldDefinitionId` on `core`/`academic` fields, and `fieldKey` on `custom` fields); verified `required` boolean type integrity; verified duplicate detection across all field sources.
    - Hardened `activateRequirement`: added field eligibility verification before activation to ensure no requirement referencing an archived custom field definition can be activated; added automated retry logic for MongoDB transaction write conflicts (`TransientTransactionError` / code 112) ensuring concurrent activations serialize cleanly without unhandled 500 errors.
    - Replaced deprecated Mongoose `{ new: true }` options with `{ returnDocument: 'after' }` across `cardRequirement.service.js`.
    - **[LIFECYCLE INTEGRITY & GENERIC PATCH PROTECTION]**:
      - Defended generic `PATCH /api/card-requirements/:requirementId` at both request-validation layer (Zod refinement rejecting any `status` field) and service layer (`cardRequirement.service.js` rejecting `updates.status !== undefined` with HTTP 400). Neither `active` nor `archived` status can be altered via generic PATCH; permitted fields (`name`, `requiredFields`) continue to update normally.
      - Rejections leave database state completely unchanged.
      - Removed the standalone "Archive" action on active requirements from frontend UI (`CardRequirementsList.jsx`), preserving explicit "Activate" action for archived requirements.
      - Active requirements can only be superseded by transactional activation of a replacement requirement (`PATCH /api/card-requirements/:id/activate`), preserving the core business invariant: **Exactly one active CardRequirement per configured school**.
    - Standardized controller activation error handling to return HTTP 404 for missing/unauthorized requirements, HTTP 400 for validation errors, and HTTP 409 for concurrency/duplicate conflicts.
  - **Testing & Verification:**
    - Expanded `test-card-requirement.js` to 24+ assertions covering generic PATCH rejection for `status: "archived"` and `status: "active"`, database state invariance, permitted field updates, creation defaults, transactional replacement, transaction conflict retry, invalid/unsupported keys, cross-field contaminations, duplicates, cross-school custom fields, archived custom fields on creation and activation, included vs required distinction, RBAC authorization, cross-business boundaries, and MongoDB partial unique index enforcement.
    - Executed full backend regression suite (all 9 test suites) against MongoDB Atlas `cardora_test`: 100% passing (exit code 0).
    - Verified frontend production build (`npm run build` exits 0).

- **Phase 7.0 / 7.1 (Planning):** Phase 7 Architecture Finalization & PoC Planning: COMPLETE (Planning Only).
  - **Decisions Recorded & Locked:**
    - DEC-072: Decoupled PDF import and PDF generation. Practical PoC required before selecting libraries. No dependencies approved yet.
    - DEC-073: GridFS on MongoDB Atlas preferred for artwork storage, conditional on persistence, backup, capacity, and cost. All file access backend-authorized. Storage implementation deferred to Phase 7.2.
    - DEC-074: Superseded DEC-019 single-active-template constraint. A school may have multiple active templates simultaneously by card type/purpose (e.g. student cards, staff cards). Card generation selects matching template. Noted conflict with existing `{ schoolId: 1 }` partial unique index on `CardTemplate` (to be reviewed/replaced in Phase 7 implementation).
    - DEC-075: Template versioning is strictly monotonic, non-reusable, with provenance (`clonedFromId` / lineage). Active and archived templates are immutable; drafts are editable.
    - DEC-076: Dual print output support (sheet imposition + individual PVC cards). Configurable transformation matrix (`mirror_x`, `mirror_y`, `tumble_180`, `identity`) with physical calibration test; no hard-coded universal flip assumptions. Imposition decoupled from template editor.
    - DEC-077: QR code element remains optional with payload undecided; no sensitive data embedded by default; no scanner/verification system.
  - **PoC Test Plan Formulated:**
    - Documented objective test matrix for Phase 7.1 CorelDRAW-exported PDF import (visual fidelity, physical CR80 dimensions, vector/transparency/fonts, quality loss).
    - Detailed candidate pipeline comparison (`pdf-lib`, `pdfkit` + Poppler, `puppeteer`).
  - **Identified Conflicts:**
    - Conflict logged between new DEC-074 (multiple active templates per school by card type) and legacy `CardTemplate.js` index `{ schoolId: 1 }` with `{ unique: true, partialFilterExpression: { status: 'active' } }`. Index review/migration planned for Phase 7 schema update.

- **R2 — Database and Test Isolation:** IMPLEMENTED / VERIFIED 2026-11-10 — awaiting owner approval (R2 only; R1, R3–R6 and Phase 7 not started).
  - **Implemented:**
    - New shared helper `Backend/test-utils/testDb.js`: URI parser + guard (`validateTestDbConfig`), `connectTestDb()` with post-connect database verification, `assertTestDb()`, cleanup registry with ownership graph, run ids, `listen(0)` servers, assertion-failure tracking, and `runSuite()`.
    - All nine suites (`test-auth`, `test-invalidation`, `test-school`, `test-student`, `test-user`, `test-academic-session`, `test-student-academic-record`, `test-card-requirement`, `test-objectId`) use `runSuite`. `test-objectId` runs with `{ db: false }` and fails if any connection opens.
    - Removed: eight independent `MONGO_URI.replace()` connections, every `deleteMany({})`, all regex cleanup, hardcoded ports 3001–3007 (3002 was shared), unscoped session counts. `test-card-requirement.js` no longer shares `@acad.com` / `Acad School` identifiers with `test-academic-session.js`.
    - New `Backend/test-guard.js` (non-destructive guard tests), `Backend/test-utils/setupTestIndexes.js` (explicit test index setup), `Backend/test-utils/sentinels.js` (sentinel create/verify/remove).
    - `Backend/db/db.js`: `autoIndex: false` only; connection target and database name unchanged.
    - `Backend/.env.example`: documents `MONGO_URI` and `TEST_MONGO_URI` with placeholders.
  - **Verified:**
    - Static review: no `deleteMany({})`, no regex cleanup, no test URI construction, no `MONGO_URI` fallback, no hardcoded ports, no real credentials in tracked files.
    - `node test-guard.js`: 49/49 passed without any database contact (incl. database-user privilege check).
    - Real suite processes refuse to start with missing `TEST_MONGO_URI`, a `test` database, or `NODE_ENV=production`.
    - `node test-objectId.js` (no database) passes.
  - **Live verification (2026-11-10, approved sequence):**
    - Credential: `TEST_MONGO_URI` is present in `Backend/.env`; the guard accepted it before connecting; after connecting the database is `cardora_test`; the dedicated user's only role is `readWrite@cardora_test`; reads on `test`, `cardora` and `admin` are denied by Atlas.
    - Indexes: `setupTestIndexes.js` dry run found every schema index already present in `cardora_test`. No index changes were applied.
    - Sentinels: 14 sentinel documents covering all 9 test-touched collections (several reuse the names the pre-R2 cleanup deleted) were created before the run. All 14 were intact and unmodified afterwards (fingerprint check).
    - Full run: all nine suites ran one after another and passed. 187 assertions, 0 failures, no port conflicts (each suite used an OS-assigned port).
    - Cleanup: a snapshot diff of every `_id` in `cardora_test` before and after found 0 pre-existing documents missing (incl. ~18 leftover pre-R2 students) and 0 test documents left behind.
    - Application database `test`: document counts unchanged; the test credential cannot read it.
    - The sentinels remain in `cardora_test` as a standing check; their manifest was written to a temporary scratch location.
  - **Operational requirements:** see DEVELOPMENT_RULES §3.2 and DEC-078 to DEC-082.
  - **Note on earlier records:** Earlier "all suites passing" entries relied on unconditional `console.assert` banners (DEC-081), so they do not prove that every assertion held.
  - **Database rename assessment (`test` → `cardora`):** Not authorized (DEC-082). Read-only inspection on 2026-11-10 (raw driver, no writes):
    - The application URI has no database path, so the driver default `test` is used. The `cardora` database does not exist.
    - `test` has 9 collections with small data: businesses ~1, schools ~3, users ~3, students ~2, academicsessions ~4, sessions 0, studentacademicrecords 0, cardrequirements 0, customfielddefinitions 0. `cardtemplates` and `studentcustomfieldvalues` do not exist yet.
    - The application user `cardora_app` holds `readWriteAnyDatabase@admin`, so it can write to every database, including `cardora_test`. Recommended (separate approval): restrict it to `readWrite` on the application database only.
    - **Index drift (not fixed, out of R2 scope):** in `test`, `cardrequirements` still has the legacy NON-unique `schoolId_1` index. The partial-unique single-active index from DEC-068 exists only in `cardora_test`, so the application database does not enforce "one active CardRequirement per school" at the database level. Fixing it needs a reviewed drop-and-recreate of that index; with only ~0 documents now, the risk is low.
    - `cardora_test` already has every schema index the suites need. It also holds ~18 leftover students from pre-R2 runs, which the new cleanup will never touch.
    - Rename procedure (if approved later): freeze writes, copy the 9 collections, create every index explicitly (autoIndex is off), grant the app user access to `cardora`, switch `MONGO_URI` to `/cardora`, verify, and keep `test` untouched for rollback. With this data volume it is a few minutes of downtime.

- **Database Security & Integrity Remediation (separately authorized workstream):** IMPLEMENTED / VERIFIED 2026-11-10. Phase B was executed first, then Phase A. R1, R3–R6 and Phase 7.1 not started.
  - **Phase B — CardRequirement unique index (DEC-084):** resolves the R2 "Index drift" finding recorded above.
    - Original definition captured: `_id_`, plus `{"v":2,"key":{"schoolId":1},"name":"schoolId_1"}` (non-unique).
    - Preconditions P1–P7 passed with the backend stopped: target `test.cardrequirements`, 0 duplicate active requirements, 0 documents.
    - Migration: `dropIndex("schoolId_1")` then `createIndex({schoolId:1},{name:"schoolId_1",unique:true,partialFilterExpression:{status:"active"}})`. Both succeeded.
    - Verification V1–V6 passed: index set exactly `[_id_, schoolId_1]`; unique; partial filter `{status:"active"}`; 0 duplicates; document count and fingerprint unchanged (0 → 0).
    - Schema-vs-database drift report for `test`: `cardrequirements` has nothing missing or extra. Other existing collections match their schemas. `studentcustomfieldvalues` and `cardtemplates` do not exist yet; their indexes will need explicit creation when they are introduced (autoIndex is off, DEC-080).
    - `node test-card-requirement.js` against `cardora_test`: PASS, 46 assertions, 0 failed. 14/14 sentinels intact.
  - **Phase A — `cardora_app` least privilege (DEC-083):** resolves the R2 finding that `cardora_app` held `readWriteAnyDatabase`.
    - The owner changed the role in Atlas to `readWrite` on `test` only. Credentials and database name are unchanged.
    - Verification A1–A9 passed: the user is `cardora_app@admin` with roles exactly `[readWrite@test]`; there are no cluster or all-database grants; the runtime actions (find, insert, update, remove, createCollection, listCollections, killCursors) are present on `test`; reads on `cardora_test`, `cardora` and `admin.system.users` are denied; `listDatabases` shows only `test`.
    - Backend (R2 code, `autoIndex: false`) logged `MongoDB connected` with no errors. Non-destructive API checks returned the expected 401/400/401/401, including a successful database session lookup.
    - UI login smoke test (seed demo Business Admin): the dashboard loaded, the Schools list returned 3 schools from `test`, the session count was 1 while logged in, and logout returned it to 0.
  - **Application data after both phases:** unchanged. academicsessions 4, businesses 1, schools 3, students 2, users 3; cardrequirements, customfielddefinitions, sessions and studentacademicrecords 0.
  - **Runtime state:** the backend (port 3000) and the frontend dev server (port 5173) are stopped.
  - **Repository state:** the R2 changes and these remediation documentation changes remain uncommitted (nothing staged, committed or pushed). The one-off migration and verification scripts were kept outside the repository; the original index definition is recorded in DEC-084.

- **R1 — Session Token Security:** IMPLEMENTED IN CODE 2026-11-10. Stopped at the database index approval gates; not closed (DEC-085, DEC-086; specification `doc/Cardora_R1_Session_Token_Security_Specification_(Draft).md`).
  - **R1 application changes:**
    - `Backend/src/models/Session.js`: adds `tokenHash` (required, unique, 64-hex) = M1.
    - `Backend/src/services/session.service.js`: token generation, hashing, S10-safe lookup, shared cookie options; invalidation functions unchanged.
    - `Backend/src/controllers/auth.controller.js`: login issues the token and stores only its hash; logout uses the shared cookie helper.
    - `Backend/src/middlewares/auth.middleware.js`: format check, then hash lookup; the session is addressed by `_id` only; D7 cleanup; shared cookie clearing.
  - **R1 test changes:**
    - new `Backend/test-session-token.js` (tenth suite)
    - `Backend/test-objectId.js`: session-cookie cases use random tokens and stubbed hash lookup
    - `Backend/test-invalidation.js`: direct sessions carry hashes of random tokens
    - `Backend/test-utils/sentinels.js`: future session sentinels carry a hash
    - These three existing files also contain uncommitted R2 changes (D14).
  - **Tests run without the pending index:**
    - `test-guard.js`: 49/49 passed.
    - `test-objectId.js`: PASS, 6/6 assertions.
    - Offline helper/schema checks: 14/14 passed (2,000 tokens: format, uniqueness, 32-byte source, SHA-256; S10 makes no query for null/undefined/empty/legacy/object values; schema requires a hex `tokenHash`; the index spec is unique and non-partial).
  - **Blocked tests:** all nine database suites, including `test-session-token.js`, are refused by the R2 index guard before running any test body: "missing 1 schema index: sessions {tokenHash:1}". 0 assertions ran, no writes. This is expected until `tokenHash_1` exists in `cardora_test`.
  - **Database preflights (read-only, passed):**
    - App `test.sessions`: credential `readWrite@test`; indexes exactly `_id_`, `userId_1`, `expiresAt_1` (TTL 0); 0 sessions, 0 without a hash (D9).
    - `cardora_test.sessions`: 1 session, the hashless sentinel `6af222057136435868804d8d` (U3).
    - 14/14 sentinel fingerprints intact.
    - `setupTestIndexes.js` dry run shows exactly one missing index, `sessions {"tokenHash":1} {"unique":true}`.
  - **Pending owner approvals:** (1) create `tokenHash_1` in the application database via the reviewed one-off migration (§3.3); (2) `node test-utils/setupTestIndexes.js --apply` for `cardora_test`. After both: the ten suites, sentinel verification, security verification (spec §11) and the UI smoke test.
  - **Runtime state:** backend and frontend stopped. R1, R2 and remediation changes are uncommitted (nothing staged).

- **R1 — Verification completion (2026-11-10, DEC-087).** This supersedes the "stopped at the database index approval gates" and "blocked tests" lines in the R1 entry above. R1 is still **not closed** and awaits owner sign-off.
  - **Gate 1, application database `test.sessions`** (owner-approved):
    - Preflight P1–P7 passed: database `test`; replica set; `cardora_app` = `readWrite@test`; indexes exactly `_id_`, `userId_1`, `expiresAt_1` (TTL 0); 0 sessions, 0 without a hash; data baseline; live state equal to the capture.
    - `createIndex({tokenHash:1}, {name:"tokenHash_1", unique:true})` succeeded.
    - Verification V1–V6 passed: exactly four indexes; `tokenHash_1` unique and non-partial; original three unchanged; documents unchanged (0 → 0).
  - **Gate 2, `cardora_test`** (owner-approved):
    - Preflight Q1–Q5 passed: `tokenHash_1` absent; exactly one hashless session, the sentinel `6af222057136435868804d8d`; 14/14 sentinel fingerprints. The dry run listed only `sessions {"tokenHash":1}`.
    - `setupTestIndexes.js --apply` created `sessions.tokenHash_1`; "Missing after apply: 0".
    - Verified: four session indexes; `tokenHash_1` unique and non-partial; the only hashless session is still the sentinel; the guarded connection with index verification succeeds.
  - **Full test run** (sequential, `cardora_test` only): all ten suites passed, **264 assertions, 0 failures**, no port conflicts. `test-guard.js` 49/49.
  - **Cleanup and integrity:**
    - A snapshot diff of every `cardora_test` `_id` found 0 pre-existing documents missing and 0 test documents left behind.
    - Sentinels 14/14 intact before and after the run (the hashless session sentinel unmodified).
  - **V8 browser smoke test** (localhost, seed demo Business Admin, backend running R1 code):
    - **Passed:**
      - Login: dashboard loaded; the `sessionId` cookie is not visible to JavaScript (HttpOnly confirmed in a real browser).
      - Exactly one new session for the demo account, with fields `_id, userId, tokenHash, createdAt, expiresAt, lastActivityAt, __v`; `tokenHash` is 64-hex; no field holds a raw-token-shaped value; `expiresAt` = `createdAt` + 7 days.
      - Logout returned 200; the session was deleted.
      - Cookie cleared: a follow-up `/api/auth/me` returned 401 "No session".
      - Application session count and `_id` set returned to baseline (0); indexes unchanged; backend log free of errors.
    - **Evidence distinction:** the exact browser cookie length/character set and the equality of the browser cookie with the stored hash could not be observed directly, because the cookie is HttpOnly. Both are covered by the passing automated suite `test-session-token.js` (cookie 43 base64url characters, decoding to 32 bytes; stored `tokenHash` = SHA-256 of the cookie value), according to its reported results.
  - **Runtime state:** backend, frontend and browser preview stopped.
  - **Repository state:** R1, R2 and remediation changes remain uncommitted (nothing staged, D14).
  - **Status:** documentation complete. **Awaiting owner sign-off for R1 closure.** D5/D6 (login hardening) remain a separate future workstream.

- **R1 — Session Token Security: CLOSED (2026-11-10).** Closed by explicit owner sign-off (DEC-088).
  - This entry supersedes the "awaiting owner sign-off" status in the R1 entries above. Those entries are kept unchanged as history.
  - Closure is based on the recorded implementation and verification (DEC-085, DEC-086, DEC-087; specification §18). No tests or verification were re-run for closure.
  - **Scope boundaries carried forward:** D5 (rate-limiter correction) and D6 (login timing, measure first) stay for a separate, not-yet-authorized login-hardening workstream.
  - **Unaffected:** R2 and the Database Security & Integrity Remediation keep their own statuses; they are not closed by this entry.
  - **Repository state:** R1, R2 and remediation changes remain uncommitted (nothing staged). Committing is a separate owner decision.

- **R-series programme — security remediation, R3, R4, R5, R6 (2026-11-10, DEC-089 to DEC-094).**
  - **Status:**

    | Item | Implemented | Tests passed | Security verified | Owner approval | Closed |
    |---|---|---|---|---|---|
    | R1 | Yes (unchanged) | Yes | Yes | Yes | **Closed** (DEC-088) |
    | R2 | Yes (unchanged except additions below) | Yes | Yes | Pending | No |
    | H1 / L1 / H3 | Yes | Yes (test-security 26/26) | Yes | Pending | No |
    | R3 | Yes | Yes (test-business-admin 41/41) | Yes | Pending | No |
    | R4 | Yes | Yes (test-concurrency 28/28) | Yes | Pending | No |
    | R5 | Yes | Yes in `cardora_test` (test-custom-fields 78/78) | Yes, but app-DB indexes pending (Gate B) | Pending | No |
    | R6 | Yes | Yes in `cardora_test` (test-student-search 47/47) | Yes, but app-DB index pending (Gate B) | Pending | No |

  - **Security remediation (DEC-089):**
    - **H1:** `GET /api/custom-fields` accepts exactly one valid `schoolId` (a repeated parameter returned other businesses' definitions through Mongoose `$in` casting) and queries the verified school `_id`. Shared helper `getSingleQueryParam` (`src/utils/validation.js`).
    - **L1:** centralized JSON 404 and error handler (`src/middlewares/error.middleware.js`): malformed JSON 400, oversized body 413, unexpected errors 500 with no message, stack or database detail; `X-Powered-By` disabled; `AppError` for expected errors with stable codes.
    - **H3:** `seed.js` refuses `NODE_ENV=production` and requires `--demo`; it only uses a business named "Demo Business" (it previously attached the demo admin to any first business). The existing demo account in the application database is unchanged.
    - `npm test` runs every suite (`test-utils/runAllTests.js`); a suite passes only with exit 0 and its own PASS verdict.
  - **R3 (DEC-090):** `POST /api/users/business-admin` (Business Admin, own business only). Initial admin: operator command `scripts/provision-business.js` (business + admin in one transaction; password from `CARDORA_PROVISION_PASSWORD`, never printed). Business Admin deactivation is one transaction that increments the Business document's `__v` (forces concurrent deactivations to conflict), deactivates, rejects when no active admin remains (409 `LAST_ACTIVE_BUSINESS_ADMIN`) and deletes sessions. Frontend: "Add Business Admin"; self-deactivation signs out.
  - **R4 (DEC-091):** Student and StudentAcademicRecord edits require `__v`; atomic filter `{_id, tenant scope, __v}` with `$inc: {__v: 1}`; 400 `VERSION_REQUIRED` / `INVALID_VERSION`, 409 `STALE_VERSION`, 404 for other tenants. Status changes and school-deactivation bulk updates increment `__v`. Forms keep the version and offer "Reload latest version".
  - **R5 (DEC-092):** definition management (BA any school of the business, SA own school, Staff read-only); immutable type; case-insensitive unique names; select options validated; archive only. Values are saved with the version-checked Student write in one transaction. Text max 500. Required fields: new students immediately; existing students warned during `backfillEndsAt` (30 days) and blocked after; clearing a required value rejected; BA/SA can enforce or extend. Backfill counts use active students only. Reusable `cardReadiness.service` (+ `GET /api/students/:id/card-readiness`) based only on the active CardRequirement; backfill never applies to production readiness. Frontend: Custom Fields page, dynamic student-form fields, warnings, readiness notice.
  - **R6 (DEC-093):** `GET /api/students` server-side search and pagination exactly per the approved rules (default 25, max 100, sort `{createdAt:-1,_id:-1}`, 1–100 characters, ≤ 5 tokens, literal matching, repeated parameters rejected, tenant scope always applied). Response adds `pagination`. Frontend pagination controls.
  - **Database (DEC-094):**
    - New schema indexes: `students {schoolId:1, createdAt:-1, _id:-1}`; `customfielddefinitions {schoolId:1, name:1}` unique, collation en/2; `studentcustomfieldvalues {studentId:1, customFieldDefinitionId:1}` unique (already declared in the model, never created).
    - New field `CustomFieldDefinition.backfillEndsAt` (default null; additive, no data migration).
    - **Gate A (owner-approved):** the three indexes were created in `cardora_test` via `setupTestIndexes.js --apply`. All 24 existing index specs unchanged; exactly 3 added; document counts unchanged.
    - **Gate B (NOT executed):** the application database `test` still lacks all three indexes (read-only preflight passed: 0 duplicates). Until Gate B, field-name and value uniqueness are enforced only by application checks there. Reviewed migration script prepared; it requires separate owner approval with the backend stopped.
  - **Verification:**
    - `npm test`: **16/16 suites, 533 assertions, 0 failed** — test-guard 49, test-auth 16, test-invalidation 8, test-school 17, test-user 24, test-student 29, test-academic-session 18, test-student-academic-record 23, test-card-requirement 46, test-objectId 6, test-session-token 77, test-security 26, test-business-admin 41, test-concurrency 28, test-custom-fields 78, test-student-search 47.
    - Sentinels 14/14 intact; no run-tagged documents left behind.
    - Concurrency: deterministic barrier test (R3) plus repeated simultaneous-request rounds (R3, R4, R5).
    - Frontend production build succeeds.
  - **Test changes required by the approved contract changes:**
    - `test-student.js` and `test-student-academic-record.js` send `__v`.
    - `test-auth.js` mounts its probe route on a test-only wrapper app (with `express.json` and `cookie-parser`) in front of the real app, because the L1 404 handler ends the real app's chain. A first full run failed 3 test-auth assertions for this reason; fixed test-side only.
    - `test-utils/testDb.js`: `StudentCustomFieldValue` added to the guarded models and ownership graph; the index check also compares collation (stricter, not weaker).
  - **Outstanding findings and technical debt:**
    - M3 (Medium): login looks up email across businesses while uniqueness is per business (DEC-013). Unchanged; needs an owner decision.
    - M4 (Medium): security headers and `trust proxy` (rate limiter behind a proxy). Phase 10 / login hardening (D5).
    - Low: unbounded student text lengths; long passwords hashed (L3); staff can list school users (L4); server starts without a database (L5); school deactivation is not transactional (L6) and also turns archived students inactive (pre-existing); staff historical-record check races session archival (L7); login timing (L8/D6).
    - No password-change feature (provisioned admins keep their initial password).
    - Academic-record screens load all students page by page (`studentService.listAll`) instead of a search picker.
    - Custom-field definitions have no unarchive; backfill counts run one aggregation per field.
    - Web-based business onboarding would need a platform-operator role (not approved).
  - **Repository state:** all changes uncommitted (nothing staged).

- **Formal closure — R2, H1/L1/H3, R3–R6 (2026-11-10, DEC-095).**
  - Closed by explicit owner approval. This entry supersedes the "Pending" owner-approval and "No" closed columns in the R-series programme entry above, which are kept unchanged as history.

    | Item | Implemented | Tests passed | Security verified | Owner approval | Closed |
    |---|---|---|---|---|---|
    | R1 | Yes | Yes | Yes | Yes | **Closed** (DEC-088) |
    | R2 | Yes | Yes | Yes | Yes | **Closed** |
    | H1 / L1 / H3 | Yes | Yes | Yes | Yes | **Closed** |
    | R3 | Yes | Yes | Yes | Yes | **Closed** |
    | R4 | Yes | Yes | Yes | Yes | **Closed** |
    | R5 | Yes | Yes (cardora_test) | Yes | Yes | **Closed** |
    | R6 | Yes | Yes (cardora_test) | Yes | Yes | **Closed** |

  - **Evidence (not re-run for closure):** `npm test` 16/16 suites, 533 assertions, 0 failed; sentinels 14/14; Gate A before/after index comparison (DEC-094).
  - **Carried forward, not part of this closure:**
    - **Gate B:** the application database `test` still lacks the three R5/R6 indexes. Closure does not authorize Gate B; until it runs, R5 field-name and value uniqueness in the application database rely on application checks only. This remains a release blocker.
    - **M3:** owner decision recorded (business-scoped email uniqueness per DEC-013 stays; users identify their business at login; no global email uniqueness). Implementation is pending a business-identifier decision.
    - M4, L3–L8, password change, and the technical debt listed in the R-series programme entry.
    - The Database Security & Integrity Remediation keeps its own status (not part of this closure).
  - **Repository state:** all changes uncommitted (nothing staged).

- **M3 — business-scoped login (2026-11-10, DEC-096 policy, DEC-097 implementation).** Implemented and verified; awaiting owner approval; **not closed**.
  - **Policy (owner, Option A):** email uniqueness stays per business (DEC-013, unchanged). Users identify their business at login with the existing Business `_id`. No business code/slug, schema field, index or migration was added.
  - **Backend (`Backend/src/controllers/auth.controller.js`):**
    - Login body is `{ businessId, email, password }`; `businessId` must be a 24-hex ObjectId string (Zod).
    - Account lookup is `User.findOne({ businessId, email })`, served by the existing unique `{ businessId: 1, email: 1 }` index.
    - Every failure (missing, malformed, object/array or unknown business ID; unknown account; wrong password; correct credentials with another business's ID) returns the same `401 { error: "Invalid business ID, email or password" }` with no cookie. The inactive-account/school 403 responses still occur only after a correct password (unchanged).
    - Password verification (Argon2id), session creation, R1 token/cookie handling and the login rate limiter are unchanged.
  - **Frontend:** the login page has a "Business ID" field (24-hex pattern), pre-filled from a business-specific link `/login?business=<businessId>` when the value is a valid ID; `authService.login` / `useAuth().login` take `(businessId, email, password)`. No business discovery endpoint was added.
  - **Tests:**
    - New suite `test-login-business` (25 assertions; exactly 10 login requests, within the unchanged rate limit): correct login; same email in two businesses with different passwords; wrong business ID; unknown, missing, malformed, object and array business IDs; wrong password; unknown account; all failures byte-identical with no cookie; cookie attributes and `/me` unchanged.
    - Existing suites updated to send `businessId` on login (37 calls); `test-auth` expects the new generic message.
    - `npm test`: **17/17 suites, 558 assertions, 0 failed**; sentinels 14/14; frontend production build succeeds.
  - **Operational impact:** every user now needs their Business ID (or the business login link). Business Admins can obtain it from their session (`/api/auth/me`); `scripts/provision-business.js` prints it at provisioning. A UI that shows Business Admins their login link is not built yet.
  - **Remaining:** login-timing differences (an unknown business/account skips Argon2 verification) remain under the deferred D6 item; M4 and L3–L8 unchanged; Gate B still not executed.
  - **Repository state:** uncommitted (nothing staged).

- **Unified Development Programme — baseline and Batch 0 (2026-11-10, DEC-098 to DEC-103).**
  - **Baseline:**
    - Plan saved as `doc/Cardora_Unified_Implementation_Plan.md` (the single plan; DEC-102).
    - Decisions recorded: DEC-098 Cloudflare R2 + MongoDB Atlas (supersedes DEC-073's GridFS preference); DEC-099 `StoredFile` collection (supersedes Recovery §26 "no separate Asset collection"); DEC-100 backend-only uploads; DEC-101 first-release scope (student cards only, no QR, photo-only override).
    - Documentation notes added, originals kept: DEVELOPMENT_RULES core-role wording ("Antigravity" = the implementation agent) and the "multiple active templates per school" line (superseded by DEC-074/DEC-101); Recovery §26 and §42.
  - **Batch 0 — security foundation (DEC-103).** Status: implemented, tests passed, security verified; awaiting owner approval; **not closed**.
    - **Security headers (M4):** every API response carries `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, a locked-down `Content-Security-Policy` (`default-src 'none'; frame-ancestors 'none'; …`), `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy: same-origin`, `Permissions-Policy`, `Cache-Control: no-store`; HSTS in production only. No new dependency.
    - **Trust proxy (M4):** `TRUST_PROXY` validated at startup — unset/false/0 = no proxy (default), hop count 1–10, or proxy IPs/CIDRs/`loopback`/`linklocal`/`uniquelocal`. `true` and malformed values stop the server.
    - **Origin protection:** POST/PUT/PATCH/DELETE with an `Origin` not in `ALLOWED_ORIGINS`, an opaque `null` origin, or `Sec-Fetch-Site: cross-site` get 403 `ORIGIN_NOT_ALLOWED` before the body is parsed. Requests without an Origin header (operator scripts, tests) still need authentication. `ALLOWED_ORIGINS` is mandatory (https) in production and defaults to the Vite dev origins elsewhere.
    - **Input-length limits (L3):** student text fields (names 100, address 500, school student ID 50, email 254); user/login/provisioning email 254 and password 256 (upper bound only — the password policy itself is OD-11); card-requirement fields ≤ 200 entries, `fieldKey` ≤ 100; JSON body explicitly capped at 100 kb. Validation-layer only; no schema or index changes.
    - **Startup failure handling (L5):** start-up order is configuration → database → listen. A missing `MONGO_URI`, unreachable database, invalid `TRUST_PROXY`/`ALLOWED_ORIGINS`, or invalid `MONGO_SERVER_SELECTION_TIMEOUT_MS` (1000–60000 ms, default 10000) exits with code 1 without listening. Messages never include connection strings. Disconnect/reconnect events are logged; SIGTERM/SIGINT shut down gracefully. `seed.js` and `provision-business.js` now also stop on a failed connection.
    - **Files:** new `Backend/src/config/security.js`, `Backend/src/middlewares/security.middleware.js`, `Backend/test-security-foundation.js`; changed `Backend/src/app.js`, `Backend/server.js`, `Backend/db/db.js`, `Backend/.env.example` (placeholders only), `Backend/test-utils/runAllTests.js`, and the validation schemas in `student.controller.js`, `user.controller.js`, `auth.controller.js`, `cardRequirement.controller.js`, `provisioning.service.js`.
    - **Verification:** `test-security-foundation` 70/70 (configuration parsing, real forwarded-IP behaviour, headers on 200/400/401/403/404, HSTS only in production, every Origin rejection case and the allowed path, boundary-length acceptance and rejection, five start-up failure cases run against an unreachable database). `npm test` **18/18 suites, 628 assertions, 0 failed**; sentinels 14/14. Two first-run failures were test/diagnostic issues fixed before the passing run: an undefined `Cookie` header in the new test helper, and a timeout-setting error that was reported as a connection failure (now reported as itself).
    - **Not in Batch 0:** password change/reset and per-account lockout (OD-11); M3 closure (OD-14). Frontend unchanged (same-origin through the Vite proxy).
    - **Deployment note:** production must set `ALLOWED_ORIGINS`, and `TRUST_PROXY` when behind a reverse proxy.
  - **Next stage prerequisites (A1 storage core):** OD-1 approval of `multer` (or `busboy`) and `sharp`; OD-2 limits; OD-3 retention; then the test-DB index gate T1 for `StoredFile`. A2 additionally needs the AWS SDK (OD-1) and the owner-created test bucket and scoped token (OD-5).
  - **Repository state:** uncommitted (nothing staged).

## Implementation Boundaries
- API routes (other than auth, schools, students, users, academic-sessions, student-academic-records, card-requirements, custom-fields), frontend workflows (outside basic CRUD), card templates (Phase 7), artwork storage, PDF import/generation engines, and ERP infrastructure have intentionally NOT been implemented yet, as per boundary rules.
- Phase 7.1 PoC execution, dependency installation, and schema updates require explicit user approval.

