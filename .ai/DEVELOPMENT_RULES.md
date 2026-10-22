# CARDORA - DEVELOPMENT RULES

**Core Role:** Antigravity is the implementation and engineering assistant. Do not silently invent requirements or architectural decisions. Build the simplest architecture that correctly solves the actual business requirement.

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

## 4. Phase Discipline
- PLAN → BUILD → VERIFY → RECORD → CLOSE
- Do not implement future-phase features just because they are known.

## 5. Security
- Never hide or suppress errors.
- Never weaken security (e.g. disabling auth) to fix a bug.
- Perform security review before feature completion.

**🚨 WHEN UNCERTAIN, STOP AND ASK.**
