# CARDORA - DEVELOPMENT RULES

**Core Role:** Antigravity is the implementation and engineering assistant. Do not silently invent requirements or architectural decisions. Build the simplest architecture that correctly solves the actual business requirement.

> **Note (2026-11-10):** These rules apply to whichever implementation agent is working on Cardora (currently Claude Code). "Antigravity" in this file means the implementation agent.

## 1. Source of Truth
1. Latest explicitly approved user decision
2. Cardora `.ai/` Directory (This context engine)
3. Current phase specification
4. Existing verified codebase
5. Antigravity's engineering recommendation

## 2. Strict Technical Boundaries
- **No unapproved dependencies, collections, services, infrastructure, or architecture.** Ask permission before installing npm packages, APIs, SDKs.
- **No silent architectural changes:** Do not change DB architecture, relationships, authentication, or major modules without user approval.
- **Reuse code:** Do not create duplicate code or artificial abstractions.
- **What Must NOT Be Added:**
  - Billing/subscriptions
  - Microservices
  - Event bus/queues
  - Extra databases
  - AuditLog collection
  - Generated-card history collection
  - Global card templates
  - Multiple active templates per school
    - *Superseded (DEC-074, DEC-101):* a school may have one active template **per card type**. The first release has the single card type `student`, so in practice one active student-card template per school. More than one active template for the same school and card type is still not allowed.
  - Multiple current student photos
  - Arbitrary permissions arrays
  - OAuth/social login
  - Unapproved token architecture
  - ERP-wide infrastructure
  - Unapproved fields or collections

## 3. Workflow & Permissions
- **Design before major implementation.**
- **MANDATORY permission after every major task:** STOP and ask for permission before proceeding (DB models, Auth, major APIs, etc).
- **Small, reversible implementation:** Implement → Test → Verify → Ask permission.
- **Never claim success without verification:** Clearly distinguish tested vs untested code.

## 3.1. Database & Mongoose Rules
- One Mongoose model per file.
- `timestamps: true`.
- Mongoose strict and strictQuery enabled.
- Mongoose enums for genuinely finite approved status/lifecycle values.
- Explicit Mongoose refs for known relationships.
- `required: true` for mandatory relationship references.
- Default MongoDB/Mongoose ObjectId for document identity.
- Zod for API/request validation.
- Mongoose for model/database validation.
- Business/service logic for cross-document and workflow validation.
- MongoDB indexes/constraints for database-level uniqueness/query rules.
- No automatic cascade deletes.
- Keep `__v`.
- Use approved optimistic concurrency mechanisms, especially for Student and StudentAcademicRecord.

## 3.2. Test Database Isolation Rules (R2)
- **Single connection path:** Every test suite connects through `Backend/test-utils/testDb.js` (`runSuite` / `connectTestDb`). Never call `mongoose.connect` in a test, never read `MONGO_URI` for tests, never build a test URI by string replacement.
- **Dedicated target:** `TEST_MONGO_URI` must point at `cardora_test` using a dedicated Atlas user with `readWrite` on `cardora_test` only. Never use the application (`cardora_app`) credentials for tests. Never weaken the guard to make tests pass.
- **Destructive operations:** Only through the cleanup registry (or the sentinel tool), deleting by exact `_id`, with `assertTestDb()` immediately before each delete. `deleteMany({})`, `dropDatabase()`, collection drops, and unanchored/broad regex cleanup are forbidden.
- **Ownership:** Track every document a test creates (`registry.track`). Records created through the API must hang off a run-created Business/School/User/Student so the ownership graph can attribute them. Use `tag()`/`email()`/`runId` for names, emails, and globally unique identifiers.
- **Scoped assertions:** Counts and lists in assertions must be filtered to the run's own documents (e.g. sessions of the run's users), never whole collections.
- **Ports:** Start test servers with `ctx.startServer(app)` (`listen(0)`); never hardcode ports.
- **Indexes:** `autoIndex` is disabled everywhere. Do not call `syncIndexes()`, `ensureIndexes()`, or drop indexes. Test indexes come only from `node test-utils/setupTestIndexes.js --apply` after review.
- **Verdicts:** A suite passes only when it prints `[test] <suite>: PASS` and exits 0.
- **Secrets:** Never print, commit, or paste connection strings or passwords. `.env.example` uses placeholders only.

## 3.3. Application Database Security & Index Changes
- **Least privilege:** `cardora_app` holds only `readWrite` on the application database (currently `test`). Never grant it any-database or cluster-level roles. If the application database is ever renamed (DEC-082), grant `readWrite` on the new database before switching `MONGO_URI`, then remove the old grant.
- **Application-database index changes** are never made by application startup or tests. They use a reviewed one-off migration with:
  - a read-only preflight that captures the original index definition, checks for duplicates or conflicting data, and confirms the backend is stopped
  - explicit owner approval immediately before any irreversible step
  - automatic restore of the original index if creation fails
  - read-only verification of the index spec and of unchanged data afterwards
- **Verify the application database directly:** the test suites only exercise `cardora_test` (§3.2), so any decision that depends on an application-database index or permission must be verified against the application database itself before it is recorded as done.

## 3.4. Session Token Rules (R1)
- **Raw session tokens** exist only in the `sessionId` cookie. Never store, log, return in a response body, or print them, including in tests and error messages. Only `SHA-256(token)` (hex) is stored, in `Session.tokenHash`.
- **Token handling goes through `Backend/src/services/session.service.js`:**
  - `generateSessionToken`, `hashSessionToken` and `findSessionByToken` for tokens
  - `setSessionCookie`, `clearSessionCookie` and `sessionCookieOptions` for the cookie
  - Never query `tokenHash` directly with an unvalidated value. Never run a `tokenHash` lookup with null, undefined or empty values (S10).
- **Sessions are addressed by `_id` after lookup.** The cookie value is never used as a database identifier.
- **Test sessions created directly** use `hashSessionToken(generateSessionToken())` and discard the raw token. Fixed or reused test tokens are not allowed.
- **The single pre-R1 hashless session sentinel** in `cardora_test` (DEC-086) is the only sanctioned hashless session. Never modify, delete or recreate it, and never create another hashless session.

## 4. Phase Discipline
- PLAN → BUILD → VERIFY → RECORD → CLOSE
- Do not implement future-phase features just because they are known.

## 5. Security
- Never hide or suppress errors.
- Never weaken security (e.g. disabling auth) to fix a bug.
- Perform security review before feature completion.

**🚨 WHEN UNCERTAIN, STOP AND ASK.**
