# CARDORA — PROJECT MASTER CONTEXT & DEVELOPMENT RECORD

**Document status:** Working Source of Truth v1.0  
**Purpose:** Preserve Cardora's project decisions, implementation status, and development workflow so future conversations/AI tools can resume without reconstructing the project from memory.

---

# 1. PROJECT IDENTITY

## Project name
**Cardora**

## Purpose

Cardora is a project being built for the user's father's business.

The business manages student information and produces student ID cards. Cardora is intended to make that workflow faster, more organized, and scalable.

Core workflow:

Business → Schools → Student Data → Card Requirements / Card Design → Card Generation → Download

The primary business value is reducing repetitive/manual work and allowing the business to handle student-card work more efficiently.

### Important product boundary

The finalized generated card/PDF does **not** need to be permanently stored after the father downloads it. The system should primarily retain the data and configuration required to generate the card.

Student photographs and other required assets are different from generated final PDFs and require separate file-storage consideration.

---

# 2. DEVELOPMENT PRINCIPLES

These principles have been repeatedly established during planning:

1. **Efficiency over unnecessary complexity.**
2. Do not add APIs, collections, services, or infrastructure merely because they are common in tutorials or "production" templates.
3. Architectural decisions should be discussed before implementation.
4. The user is learning while building, so major implementation decisions should be explained rather than blindly generated.
5. AI is being used to increase development speed, but AI should not silently become the project architect.
6. Existing decisions should be reviewed before changing them.
7. When there is uncertainty, identify it explicitly rather than inventing a requirement.
8. Future possibilities should not automatically become current features.
9. The project should be built phase-by-phase.
10. A phase should be considered complete only after its planned work is verified.

---

# 3. TECHNOLOGY STACK

## Confirmed

### Frontend
- React
- Vite

### Backend
- Node.js
- Express.js

### Database
- MongoDB
- MongoDB Atlas
- Mongoose

### Architecture

Frontend and backend are separate applications.

Conceptually:

Browser → React/Vite frontend → Node/Express backend → MongoDB Atlas

The frontend must not connect directly to MongoDB.

---

# 4. REPOSITORY / PROJECT STRUCTURE

The user decided to keep the server entry point outside `src`.

Current conceptual structure:

Cardora/
├── frontend/
│   ├── public/
│   ├── src/
│   ├── package.json
│   └── ...
│
└── Backend/
    ├── db/
    │   └── db.js
    ├── src/
    │   └── app.js
    ├── .env
    ├── .env.example
    ├── .gitignore
    ├── package.json
    └── server.js

This structure is intentional and should not be changed without a reason.

---

# 5. PHASE 0 — PROJECT FOUNDATION

## Phase goal

Establish the development environment and make both sides of the application run.

## Original Phase 0 plan

Project
├── Git / GitHub
├── client/
├── server/
├── Environment configuration
├── .gitignore
├── package management
├── React setup
└── Node/Express setup

The actual folder names evolved to `frontend/` and `Backend/`; the user explicitly decided to keep the backend/server outside `src`.

## Work completed

### Git / GitHub
Status: **Completed**

### Frontend
Status: **Completed**

React/Vite was installed and the frontend was successfully run with the development server.

### Backend
Status: **Completed**

Node.js/Express backend was set up and successfully started.

### Environment configuration
Status: **Completed**

A `.env` file is used for environment configuration/secrets.

The backend uses environment variables for values such as:

`PORT=3000`

and the MongoDB connection URI.

### `.gitignore`
Status: **Completed / required protection**

The backend `.env` must remain excluded from GitHub.

`node_modules/` must also be ignored.

### Package management
Status: **Completed**

Separate frontend/backend package management was established.

### React setup
Status: **Completed**

React/Vite runs successfully.

### Node/Express setup
Status: **Completed**

Express runs successfully on port 3000.

### MongoDB connection
Although not explicitly listed in the original Phase 0 checklist, the MongoDB infrastructure setup was completed during the foundation work:

- MongoDB Atlas cluster created
- Database user created
- IP access configured
- Connection URI configured
- Mongoose connection established successfully

## Deliberately NOT added

### Health-check API
**Not implemented by design.**

The user explicitly rejected adding a health-check API because it was not necessary for the current project and would add work without immediate business value.

## Phase 0 status

**COMPLETE**

---

# 6. MONGODB FOUNDATION — COMPLETED

The following concepts were established:

## MongoDB Atlas cluster

A MongoDB Atlas cluster is the hosted database environment where Cardora's MongoDB data will live.

## Database user

A dedicated database user was created for the application to authenticate with MongoDB.

This is separate from the user's Atlas account and is used by the application connection.

## IP access

The development environment's IP access was configured so the application can reach the Atlas cluster.

## Mongoose

Mongoose is being used by the Node/Express backend to connect to MongoDB and later define/validate application data models.

---

# 7. PHASE 1 — DATABASE FOUNDATION

## Current status

**NOT IMPLEMENTED YET.**

We are currently at the **database architecture/design stage** of P1.

The database connection already works. P1 is therefore not simply "connect MongoDB"; it is about deciding exactly what Cardora stores and how the data relates.

## P1 objective

Design the database correctly before creating Mongoose models.

Planned sequence:

Requirements
→ Entities
→ Relationships
→ Fields
→ Constraints
→ Data lifecycle
→ Database design review
→ Mongoose models
→ Validation / indexes where justified
→ Database-layer testing

## Important rule

**Do not create Mongoose models yet until the architecture has been reviewed and approved.**

---

# 8. DATABASE DESIGN DECISIONS ALREADY DISCUSSED

## Business → School

A major P1.1 discussion compared:

### Option A
Business → School

### Option B
Cardora → School

The current recommendation is:

**Business → School**

Reasoning:

Cardora is being built for a business that works with multiple schools. A school conceptually belongs to the business using Cardora.

This provides a clear ownership boundary without requiring Cardora to become a full SaaS platform.

### Important constraint

If Business is used, keep it **minimal**.

Do NOT automatically add:
- billing
- subscriptions
- licensing
- SaaS abstractions
- speculative business infrastructure

unless a real requirement appears.

**Important status note:** This was recommended and is the direction to use unless the consolidated architecture review changes it. It should be treated as a proposed/near-final architectural decision, not as a silently implemented database schema.

---

# 9. SCHOOL-SPECIFIC FIELDS / CUSTOM FIELDS

This is an important confirmed product requirement.

Different schools may require different information on their student cards.

Example:

School A:
- Name
- Photo
- Date of birth
- Roll number

School B:
- Name
- Photo
- Admission number
- Parent phone
- Blood group

Therefore, Cardora should support:

**standard/fixed fields + school-specific custom fields**

The exact MongoDB representation of these fields has **not yet been finalized**.

Important distinction to preserve:

> Student information stored by Cardora and information displayed on a particular card are related concepts, but they should not automatically be treated as identical.

This needs deliberate database design.

---

# 10. CARD / PDF STORAGE DECISION

A key decision was made:

**Do not permanently store finalized generated card PDFs merely for history.**

Intended conceptual flow:

Student data + card configuration
→ generate card
→ father downloads card
→ finalized generated file does not need permanent retention

This is separate from:
- student photos
- logos
- other reusable assets
- card templates/configuration

Those reusable assets may need persistent file storage.

---

# 11. GENERATED CARD HISTORY

The user explicitly questioned whether generated-card history is necessary.

Current direction:

**Do not maintain permanent generated-card history unless a real business requirement is identified.**

This means an automatically proposed `GeneratedCard` collection should **not** be created merely because it is common architecture.

Temporary generation/job records may be considered later only if technically required.

---

# 12. AUDIT HISTORY

An `AuditLog` collection was proposed by AI during a database discussion.

It has **not been approved**.

The project has a general principle of avoiding unnecessary history/storage.

Therefore:

**Audit logging is deferred unless the business requirements demonstrate a real need for it.**

---

# 13. FILE STORAGE

A distinction was established between:

### Database
Stores structured application information such as:
- schools
- students
- configuration
- relationships
- card-related metadata

### File storage
Stores actual files/assets such as:
- student photographs
- logos
- reusable card assets/templates where applicable
- other uploaded media

The finalized downloaded card/PDF is not intended to become a permanent archive by default.

The exact file-storage provider has not been finalized in the information currently available.

---

# 14. AI DEVELOPMENT WORKFLOW

The user plans to use **Antigravity** to maximize development efficiency while learning MERN.

The agreed approach should be:

User + ChatGPT:
- understand requirements
- make/validate architecture decisions
- explain technical concepts
- review AI proposals
- decide what is accepted/rejected

Antigravity:
- assist with implementation
- provide engineering review
- identify technical risks
- execute approved implementation tasks

## Critical rule

Antigravity should **not silently redesign Cardora**.

Correct workflow:

Existing architecture / requirements
→ Antigravity review
→ identify issues and recommendations
→ user + ChatGPT decide
→ architecture locked
→ Antigravity implements

Not:

Antigravity invents architecture
→ Antigravity implements it automatically

---

# 15. RECOMMENDED AI PROMPTING WORKFLOW

For each major phase:

1. Give Antigravity the complete current project context.
2. Tell it the current phase.
3. Tell it what is already completed.
4. Tell it what decisions are locked.
5. Tell it what is explicitly rejected/deferred.
6. Ask it to review before implementation when architecture is involved.
7. Approve the final design.
8. Only then ask it to implement.
9. Review the implementation.
10. Record important new decisions in this master document.

This avoids repetitive rediscovery and reduces AI-generated architectural drift.

---

# 16. CONTEXT-PRESERVATION SYSTEM

## Problem identified

A major flaw in the previous workflow was **loss of detailed conversation context after gaps between conversations**.

The user should not have to reconstruct the entire project every time.

## Solution

This document should function as the **persistent Cardora Project Master Context / Source of Truth**.

After every major architectural or product decision, update this document.

Each phase should record:

- Objective
- Planned work
- Completed work
- Decisions
- Rejected decisions
- Deferred decisions
- Current status
- Next action
- Important technical explanations/constraints

## Additional recommended improvement

Maintain a short **Decision Log** in addition to the phase sections.

Recommended format:

| ID | Decision | Status | Reason |
|---|---|---|---|
| DEC-001 | MERN-style stack: React/Node/Express/MongoDB | Locked | User's existing skills and project requirements |
| DEC-002 | Server entry point outside `src` | Locked | User's chosen project structure |
| DEC-003 | No unnecessary health-check API | Locked | Not required for current business |
| DEC-004 | Final generated PDFs not permanently stored | Locked | Father downloads/manages final output |
| DEC-005 | Standard + school-specific custom fields | Locked requirement | Schools may require different card fields |
| DEC-006 | Business → School | Proposed/near-final | Clear ownership for a business serving multiple schools |
| DEC-007 | Permanent generated-card history | Deferred/rejected by default | No demonstrated business requirement |
| DEC-008 | AuditLog | Deferred | Avoid unnecessary infrastructure |

---

# 17. PHASE MANAGEMENT RULE

A phase should not be considered complete because the code "seems to work."

Use:

**PLAN → BUILD → VERIFY → RECORD → CLOSE**

At the end of each phase:

1. Verify all planned items.
2. Record what was actually completed.
3. Record deviations from the original plan.
4. Record new decisions.
5. Record explicitly rejected ideas.
6. Define the next phase.
7. Mark the phase COMPLETE only after verification.

---

# 18. PHASES BEYOND P1

The exact phase-by-phase plan beyond P1 is **not reliably available in the current retained context**.

Therefore this document intentionally does **not invent P2, P3, P4, etc.**

Future phases should be added only from:
- the user's existing project plan/notes, or
- decisions made explicitly during future planning.

This is deliberate. A false "complete" roadmap is worse than an incomplete but accurate one.

---

# 19. CURRENT PROJECT STATE

**Phase 0:** COMPLETE

**Phase 1:** Database Foundation — DESIGN STAGE

**Next immediate objective:**

Create/review the complete Cardora database architecture before writing Mongoose models.

The next design topics include:
- business/school ownership
- users and roles
- student data
- standard vs custom fields
- card requirements
- card templates/designs
- reusable file assets
- data lifecycle
- database relationships
- validation/indexing requirements

No database schema should be implemented until these decisions are reviewed.

---

# 20. SOURCE-OF-TRUTH RULE

When a future conversation conflicts with this document:

1. Do not silently choose one.
2. Identify the conflict.
3. Ask whether the newer decision supersedes the old one.
4. Update the master context after the decision.
5. Record the old decision as superseded rather than deleting history.

This prevents accidental architectural drift.

---

# 21. ACCURACY RULE

This document intentionally distinguishes:

- **LOCKED** — explicitly decided
- **COMPLETED** — actually implemented/verified
- **PROPOSED** — recommended but not yet formally locked
- **DEFERRED** — intentionally postponed
- **UNKNOWN / NOT RECOVERED** — insufficient reliable historical information

Unknown information must never be silently filled with assumptions.

---

# 22. CURRENT NEXT STEP

Before P1 implementation:

**Consolidate and review the database architecture.**

The architecture should then be given to Antigravity for a comprehensive engineering review.

Antigravity should be instructed to:
- review the architecture
- identify risks
- identify missing requirements
- identify unnecessary complexity
- identify MongoDB/Mongoose issues
- identify security/data-isolation concerns
- suggest improvements

It should **not implement or silently change the architecture** until the review is accepted.

