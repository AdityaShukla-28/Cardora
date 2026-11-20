# Cardora — Unified Implementation Plan

> **Status:** Approved by the owner as the single plan for all remaining development (2026-11-10).
> **Authorized so far:** Batch 0 only (without password change/reset — OD-11 is open). Every later stage needs explicit owner authorization.
> **Sources of truth:** `.ai/DECISION_LOG.md` (decisions), `.ai/CURRENT_STATE.md` (status). This document is the plan; it does not replace either file.
> In this document "R2" always means **Cloudflare R2**. The closed test-isolation workstream is called "test isolation".

## 1. Baseline (must stay untouched)

| Item | Status |
|---|---|
| Phases 0–6 | Implemented and closed |
| R1 | Closed (DEC-088) |
| Test isolation (R2), fixes H1/L1/H3, R3–R6 | Formally closed (DEC-095) |
| M3 business-scoped login | Implemented and verified (DEC-097); awaiting owner closure |
| Database Security & Integrity Remediation | Implemented and verified; not formally closed |
| Gate B (application-database indexes for R5/R6) | Not executed; release blocker |

## 2. First-release scope decisions

- Student cards only (`cardType: 'student'`) — DEC-101, refines DEC-074.
- QR and barcode elements excluded — DEC-101, refines DEC-077.
- Only a missing student **photo** may be overridden by an authorized user at production time; any other missing required field always blocks production (R5).
- Printer details are unknown: sheet and PVC output use configurable printer profiles and a physical calibration print.
- Audit logging remains under review (not approved).
- Generated card PDFs are never stored; they are streamed to the browser.

## 3. Remaining feature inventory

| # | Feature | State in code |
|---|---|---|
| F1 | Student photo upload, replace, secure viewing | Missing (Phase 4 scope never built) |
| F2 | Business Admin student management screens | Backend exists; no UI |
| F3 | Private file storage (Cloudflare R2 + `StoredFile`) | Missing |
| F4 | PDF import proof of concept (DEC-072) | Planned; needs sample artwork |
| F5 | Card-template model and lifecycle | Base model only; no routes, services or UI |
| F6 | Artwork upload (PDF/PNG/JPG) | Missing |
| F7 | Visual template designer | Missing |
| F8 | Shared card renderer (CR80, print-ready PDF) | Missing |
| F9 | Production workflow (select, readiness, photo override, generate, download) | Missing; R5 readiness check reusable |
| F10 | Sheet imposition, cut marks, duplex transforms, calibration | Missing |
| F11 | Individual PVC-card output | Missing |
| F13 | Role dashboards | Placeholder |
| F14 | Password change and reset | Missing; blocked on OD-11 |
| F15 | Business login link for Business Admins | Missing |
| F16 | Production readiness (deployment, backups, monitoring, Gate B) | Missing |

## 4. Storage architecture (DEC-098, DEC-099, DEC-100)

```
Browser ──HTTPS (cookie session)──▶ Express API
                                       │ authorization, tenant scope, Origin check, validation
                                       ▼
            Feature services (photo, artwork, renderer, production)
                                       │ only call ▼
            FileService ── StoredFile records (MongoDB Atlas, authoritative metadata)
                                       │ calls ▼
            StorageAdapter interface
               ├─ R2Adapter (S3-compatible API; private bucket per environment)
               └─ LocalTestAdapter (automated tests only; refuses to load in production)
```

- MongoDB Atlas: application data and all file metadata. Cloudflare R2: file bytes only.
- All uploads go through Express. No direct browser-to-R2 uploads in the first release.
- Storage credentials exist only in backend environment variables.

### 4.1 `StoredFile` model

| Field | Rules | Purpose |
|---|---|---|
| `businessId`, `schoolId` | ObjectId, required | Tenant ownership |
| `category` | `student_photo` \| `template_artwork` | Validation, access and retention rules |
| `purpose` | `current_photo`; `front_background` \| `back_background` \| `element_image` | Role within the owner |
| `owner` | `{ kind: 'Student' \| 'CardTemplate', id }`, required | Owning record |
| `version` | int ≥ 1, only increases per `(owner, purpose)` | Version |
| `objectKey` | unique, server-generated: `{env}/b/{businessId}/s/{schoolId}/{category}/{fileId}-v{version}-{random}` | Location in R2 |
| `originalFilename` | ≤ 255, cleaned, display only | |
| `contentType` | verified type only | Served type |
| `sizeBytes`, `sha256` | required once uploaded | Integrity |
| `status` | `pending` → `uploaded` → `verified` → `attached` → `superseded` → `deleting` → `deleted`; or `failed` | Lifecycle |
| `statusChangedAt` | Date | Cleanup |
| `processing` | `{ width, height, pageCount, reencoded, pipelineVersion, failureCode }` | Processing results |
| `createdBy`, `createdAt`, `updatedAt` | | |

`StoredFile` is the only place storage metadata lives. `Student.photoFileId` and template `background.fileId` hold only the `StoredFile` `_id`. The existing `Student.photo` subdocument is removed only after a read-only check confirms no data exists in either database.

**Indexes (each through an index gate):**

| # | Index | Guarantee |
|---|---|---|
| I1 | `{ objectKey: 1 }` unique | One record per object |
| I2 | `{ 'owner.kind': 1, 'owner.id': 1, purpose: 1, version: 1 }` unique | Unique versions per owner and purpose |
| I3 | `{ 'owner.kind': 1, 'owner.id': 1, purpose: 1 }` unique, partial `{ status: 'attached' }` | At most one current file per owner and purpose |
| I4 | `{ businessId: 1, schoolId: 1, category: 1, status: 1 }` | Tenant-scoped lookups |
| I5 | `{ status: 1, statusChangedAt: 1 }` | Cleanup |

### 4.2 Upload sequence

1. Authorize: load the owner with a tenant-scoped query (404 if out of scope); pre-check its version (R4).
2. Receive with a hard size cap; validate and process; compute `sha256`.
3. Allocate: insert `StoredFile` as `pending` with the next version; I2 makes concurrent allocations collide and retry.
4. Store: `putObject` with checksum (no overwrite where supported) → `uploaded`.
5. Verify: `headObject` size and checksum → `verified`.
6. Attach in one MongoDB transaction: versioned owner update (stale → 409 `STALE_VERSION`), new file `verified → attached`, previous file `attached → superseded`. I3 backs this at the database level.
7. A losing upload stays `verified` and unattached; the request deletes it, cleanup is the fallback.

### 4.3 MongoDB / R2 partial failures

MongoDB transactions cannot undo R2 writes. Every step is repeatable and every gap is detected.

| Failure point | State | Recovery |
|---|---|---|
| After allocation, before the R2 write | `pending`, no object | Cleanup after 24 h → `failed` |
| After the R2 write, before `uploaded` | `pending` with object | Cleanup deletes the object → `failed` |
| Verification mismatch | `failed` with object | Request deletes; cleanup retries |
| Attach fails or loses | `verified`, unattached | Request deletes; cleanup after 24 h |
| Delete interrupted | `deleting` | Cleanup retries; missing object counts as success |
| Database restored to an older point | Objects without records, or records without objects | Reconciliation |

### 4.4 Cleanup and reconciliation

One operator script (`scripts/storage-maintenance.js`), run by the host's scheduler (no queues):

- `sweep`: the 24-hour cases above, superseded files past retention, stuck `deleting`.
- `reconcile`: compares bucket listings with `StoredFile`; report-only by default; deletion needs `--delete-orphans` and only touches objects older than 24 hours.
- Both refuse to run if the bucket or environment prefix does not match configuration.

### 4.5 Upload and download security

| Control | Design |
|---|---|
| Cross-site requests | `Origin` check on every state-changing request (Batch 0), required before the first multipart route |
| Authorization | `FileService.authorize(user, owner/file, action)`. Photos: Business Admin, School Admin, School Staff of that school. Artwork: Business Admin only |
| Tenant isolation | Tenant-scoped loads; out of scope → 404; storage keys and bucket names never accepted or returned |
| Limits | One file, one field, size cap per category, per-user upload rate limit |
| Content | Real type from file bytes; full decode with pixel limit; extension and declared type ignored |
| Re-encoding | Photos → JPEG, rotation applied, EXIF/GPS removed, longest side ≈ 1200 px. Artwork images re-encoded (PNG keeps transparency). Original image bytes never stored |
| Temporary files | PDFs only: per-request private directory, removed in `finally`, startup sweep. Images in memory |
| Bucket | Private, per environment, public access off; token scoped to one bucket, object read/write only |
| Downloads | Photos streamed through the backend (`Cache-Control: private, no-store`, `nosniff`, fixed type). Artwork originals: stream or signed GET ≤ 5 minutes issued after authorization |

**PDF safeguards:** separate worker process; Node permission model (read input dir, write output dir, no child processes, no native add-ons); no network (enforced at OS/container level, verified in Batch J); timeout 20 s, memory limit, ≤ 20 MB, ≤ 2 pages; reject encrypted files, `/JavaScript`, `/JS`, `/Launch`, `/EmbeddedFile`, XFA, scripted `/OpenAction`; no scripting, `eval`, or remote resources; pinned versions, `npm audit` at every checkpoint.

### 4.6 Proposed limits (OD-2)

| File | Limits | Processing |
|---|---|---|
| Student photo (JPEG, PNG) | ≤ 5 MB, ≤ 40 megapixels | Re-encode to JPEG, ≈ 1200 px |
| Artwork image (PNG, JPG) | ≤ 15 MB, ≤ 60 megapixels | Re-encode; warn below 300 DPI at CR80 |
| Artwork PDF | ≤ 20 MB, 1–2 pages | Isolated processing; tool chosen by the import test |

## 5. Dependency assessment (nothing installed; each needs approval — OD-1)

| Library | Need | Licence | Recommendation |
|---|---|---|---|
| `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` | R2 S3-compatible API, request signing, signed URLs | Apache-2.0 | Approve (alternatives: hand-written SigV4, `aws4fetch`, `minio`) |
| `sharp` | Safe decode, pixel limit, re-encoding | Apache-2.0 + LGPL-3.0 libvips binaries | Approve; must be installed on the deployment platform; keep updated |
| `multer` 2.x (or `busboy`) | Multipart parsing | MIT | `multer` with memory storage, strict limits, upload concurrency cap |
| PDF stack | Import, generation, preview | varies (avoid MuPDF/AGPL) | Decide after the import test. Candidate pairs: `pdf-lib` (or `@cantoo/pdf-lib`) + `pdfjs-dist`; Poppler + `pdfkit` |

Housekeeping proposals: `cors` is installed but unused; `nodemon` is listed as a runtime dependency. Frontend needs no new libraries.

## 6. Backup, recovery and retention

- **Targets (proposed, OD-4):** RPO ≤ 24 hours, RTO ≤ 8 hours for MongoDB and R2.
- **MongoDB Atlas:** depends on cluster tier; shared tiers need a daily `mongodump` to protected storage.
- **R2:** daily copy to a backup bucket in a separate account with a write-only credential; copies kept 30 days.
- **Restore order:** MongoDB → R2 objects → `reconcile`.
- **Drill:** before release and quarterly.

| Content | Retention |
|---|---|
| Current photo | While the student exists (archiving a student does not delete it) |
| Superseded photo | 7 days, then deleted |
| Artwork used by any template version (incl. archived) | Indefinitely (DEC-075) |
| Superseded artwork not used by any version | 30 days |
| `pending`, `failed`, unattached `verified` | 24 hours |
| Generated PDFs | Never stored |

R2 lifecycle rules are a safety net only (abort incomplete multipart uploads after 1 day); the application decides deletions.

## 7. Template element schema and shared renderer

- **Card:** `cardType: 'student'`; `orientation: landscape | portrait`; CR80 85.6 × 53.98 mm; 1 mm = 72 ⁄ 25.4 pt.
- **Side:** `front` required, `back` optional; `background { fileId | null, fit }`; ordered `elements[]`.
- **Positions:** `x, y, w, h` as fractions 0–1 of the side, origin top-left; `rotation` 0/90/180/270; `z`; clipped to the card.
- **Elements:** `text` (static); `field` (dynamic `{ source, fieldKey | customFieldDefinitionId }`, must be in the active card requirement); `photo`; `image` (static artwork `fileId`); `shape` (`rect | line | ellipse`).
- **Text style:** bundled open-licence font set (OD-7); size in points; weight; colour; alignment; `overflow: shrink | clip | wrap`; `maxLines`.
- **Validation:** backend schema is authoritative; a contract test keeps frontend constants in step.
- **One renderer:** `renderCard(template, cardData, assets, { side })` produces a vector PDF page at physical size. Designer preview, PVC output and sheet imposition all use it.
- **Printer profiles:** page size, margins, gaps, grid, cut marks, back transform (`identity | mirror_x | mirror_y | tumble_180`), back offsets, scale correction. A profile is calibrated only after a measured physical print within tolerance (proposed ±0.5 mm).
- **Single-sided templates** leave sheet backs blank.

### 7.1 PDF import test (DEC-072)

- **Inputs from the owner:** ≥ 3 CorelDRAW-exported PDFs (embedded fonts, text as curves, transparency, CMYK if used), 1 PNG with transparency, 1 JPG.
- **Checks:** CR80 mapping; vector preservation; transparency; fonts; colour; preview accuracy; time and memory for 500 cards; malicious-file set (encrypted, JavaScript, launch action, embedded file, huge page count, compression bomb, corrupt cross-reference); opens in Acrobat; prints on the real printer.
- **Output:** comparison report, recommendation, owner decision.

## 8. Dependency map and execution sequence

```
Batch 0 Hardening
OD-1 (multer, sharp) ─▶ A1 Storage core + StoredFile ─▶ Test-DB gate T1
OD-1 (AWS SDK), OD-5 ─▶ A2 R2 adapter + test bucket ─┐
                                                    ├─▶ B Photos + Business Admin student UI
OD-10 samples ─▶ C PDF import test (parallel) ─▶ OD-1 (PDF stack)
D Template model + element schema (parallel) ─▶ Test-DB gate T2
                                                    └─▶ E Artwork (needs A2, C, D)
                                                              ▼
                                                       G Shared renderer
                                                     ┌────────┴────────┐
                                              F Designer          H Production + printer profiles
                                                              ▼
                                                       I Dashboards
                                                              ▼
J Production readiness: combined app-DB migration gate (OD-9), backups, drill, deployment
```

## 9. Stages and acceptance criteria

Every stage also requires all suites passing and sentinels 14/14.

| Stage | Scope | Done means |
|---|---|---|
| **0 Hardening** | Security headers; validated `trust proxy`; Origin check; input-length limits; database startup failure handling. Password change/reset and M3 closure only after owner approval (OD-11, OD-14) | Headers present; invalid proxy config refused; cross-origin state change → 403; limits enforced; server does not start without a database |
| **A1 Storage core** | `StorageAdapter`, `LocalTestAdapter`, `FileService`, `StoredFile`, validation, cleanup, storage test guard | Gate T1 verified; every failure in §4.3 reproduced and recovered; unique versions under concurrency; I3 rejects a second attached file; bad files rejected; EXIF removed; temp files gone; other tenant → 404 |
| **A2 Cloudflare R2** | `R2Adapter`, configuration, signed GET, bucket guard | Against the test bucket: write, verify, read, delete; signed URL expiry; token cannot reach production |
| **B Photos** | Upload/replace/view; versioned attach; Business Admin student UI; readiness uses `photoFileId` | Allowed roles only; one winner under concurrency; superseded removed after grace; private caching headers; no legacy `Student.photo` data before removal |
| **C PDF import test** | §7.1 | Every check measured and reported; library decision recorded |
| **D Template model** | `cardType`, versions, `clonedFromId`, element schema, transactional activate/clone | Gate T2; lifecycle; immutability; safe concurrency; one active per school and card type; Business Admin only |
| **E Artwork** | Upload/replace via FileService; drafts only | PDF safeguards enforced; artwork of archived versions never cleaned up |
| **G Renderer** | Single card to PDF | Physical size within 0.1 mm; schema positions honoured; no cross-student data; photo-only override |
| **F Designer** | Editing over artwork; preview via G | Positions round-trip; contract test passes |
| **H Production** | Selection, readiness, override, PVC, imposition, profiles, calibration, streamed download, job cap | Backs align with fronts under every transform; single-sided backs blank; other missing fields block; **owner signs off a physical calibration print** |
| **I Dashboards** | Role dashboards | Role-scoped data only |
| **J Production readiness** | Combined app-DB migration, backups, drill, monitoring, deployment | Migration verified; restore drill meets targets; PDF worker network isolation verified on the host; demo account removed |

## 10. Database gates

| Gate | Content | Status |
|---|---|---|
| A (test DB) | R5/R6 indexes | Done (DEC-094) |
| B (app DB) | R5/R6 indexes | Not executed |
| T1 (test DB) | `StoredFile` indexes I1–I5 | Not started |
| T2 (test DB) | `CardTemplate` index replacement | Not started |
| Combined app-DB migration (OD-9) | Gate B + `StoredFile` + `CardTemplate` replacement (includes an index drop) with the Gate B review fixes: account check, confirmed backend shutdown, repository-tracked script, partial-failure handling | Needs separate explicit approval |

## 11. Open owner decisions

| ID | Decision | Blocks |
|---|---|---|
| OD-1 | Approve each library (AWS SDK, `sharp`, `multer`/`busboy`; PDF stack after the import test) | A1, A2, E |
| OD-2 | Size and processing limits (§4.6) | A1 |
| OD-3 | Retention periods (§6) | A1 |
| OD-4 | RPO/RTO targets, Atlas tier, R2 backup account | J |
| OD-5 | Buckets per environment, Cloudflare account, scoped tokens (created by the owner) | A2 |
| OD-6 | Printer-profile storage; calibration tolerance | H |
| OD-7 | Bundled open-licence font set | G |
| OD-8 | Hosting target | J; PDF worker isolation |
| OD-9 | Combined app-DB migration | J |
| OD-10 | Sample artwork; printer and PVC details | C; H sign-off |
| OD-11 | Password policy and reset-verification design | Password change/reset |
| OD-12 | Maximum cards per print job | H |
| OD-13 | Audit logging; bulk student import; health-check endpoint | J |
| OD-14 | Closures: M3, database remediation; database rename timing | — |

## 12. Open security findings carried by the plan

| Finding | Stage |
|---|---|
| M4 security headers and proxy configuration | 0 |
| Origin protection before multipart routes | 0 |
| L3 unbounded input lengths; L5 start without database | 0 |
| Password change/reset; per-account lockout (D5) | After OD-11 |
| Untrusted file parsing; private file access | A1, C, E |
| Generation resource limits | H |
| L4, L6, L7, L8/D6; demo account; backups and monitoring | J |
