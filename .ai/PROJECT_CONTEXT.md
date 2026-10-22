# CARDORA - PROJECT CONTEXT

## Project Identity
**Project Name:** Cardora
**Purpose:** Built for the user's father's business to manage student information and produce student ID cards. Designed to make workflows faster, more organized, and scalable.

## Core Workflow
Business → Schools → Student Data → Card Requirements / Card Design → Card Generation → Download

The primary business value is reducing repetitive/manual work and allowing the business to handle student-card work more efficiently.

## Important Product Boundaries
- **Generated Cards:** The finalized generated card/PDF does **not** need to be permanently stored after the user downloads it. The system primarily retains the data and configuration required to generate the card.
- **File Assets:** Student photos use private external/object storage. MongoDB stores only the storage reference and minimal metadata. No separate Asset collection is required initially.
- **Customization:** Cardora must support standard/fixed fields + school-specific custom fields. Different schools require different information on their student cards.

## Project Phases & Scope
- **Phase 1 — Database Foundation:** APPROVED/CLOSED.
- **Phase 2 — Mongoose Schema Implementation:** APPROVED/CLOSED.
- **Phase 3 — Authentication & Authorization:** APPROVED/CLOSED.
- **Phase 4 — Operational Foundation (School, Student, User, Basic UI):** APPROVED/CLOSED.
- **Phase 5 — Academic Structure (Session, StudentAcademicRecord, UI):** APPROVED/CLOSED.
- **Phase 6 — Card Requirements (Backend, UI, Integrity):** APPROVED/CLOSED.
- **Approved Model Scope:** Business; School; User; Student; AcademicSession; StudentAcademicRecord; CustomFieldDefinition; StudentCustomFieldValue; CardRequirement; CardTemplate.
