# CARDORA — R1 SPECIFICATION: SESSION TOKEN SECURITY

> **STATUS: CLOSED (2026-11-10) — R1 closed by explicit owner sign-off (DEC-088). Implementation and verification history preserved below (§18–§19).**
>
> *(Previous status: IMPLEMENTED AND VERIFIED (2026-11-10) — DOCUMENTATION COMPLETE — AWAITING OWNER SIGN-OFF. R1 NOT CLOSED.)*
>
> *(Previous status: APPROVED FOR IMPLEMENTATION BY OWNER (2026-11-10) — IMPLEMENTATION IN PROGRESS — STOPPED AT DATABASE INDEX APPROVAL GATES (§16). R1 NOT CLOSED.)*
>
> *(Previous status: DRAFT — DECISIONS D1–D14 AND U1–U5 RESOLVED BY OWNER (2026-11-10) — NOT APPROVED FOR IMPLEMENTATION.)*
>
> This document records the owner's decisions on all R1 open questions. Recording them does **not** authorize implementation. No code, schema, index, database, test, or Git change may be made under R1 until the owner explicitly approves implementation. Where this draft and an approved document conflict, the approved document wins (Constitution source-of-truth order).

**Workstream:** R1 — Session Token Security
**Draft history:**
- v1, 2026-11-10: initial draft with open decisions D1–D14.
- v2, 2026-11-10: owner decisions D1–D14 recorded; follow-up items U1–U5 listed as unresolved.
- v3, 2026-11-10: owner decisions U1–U5 recorded (§15.2). No unresolved items remain.
- v4, 2026-11-10: owner approved implementation. Code and tests implemented. Index creation in `test` and `cardora_test` awaits separate owner approval. Specification content unchanged.
- v5, 2026-11-10: both index gates executed with owner approval and verified; ten suites passed; V8 smoke test recorded (§18). Requirements unchanged. Awaiting owner sign-off.
- v6, 2026-11-10: R1 CLOSED by explicit owner sign-off (§19, DEC-088). Requirements and records unchanged.

**Prepared from:**
- `doc/Cardora_Phase_3_Authentication_Authorization_(Final).pdf` (cited as "P3 §n")
- `.ai/DECISION_LOG.md` (DEC-013, DEC-023 to DEC-030, DEC-034, DEC-045, DEC-046, DEC-078 to DEC-084)
- `.ai/DEVELOPMENT_RULES.md` (§3.1–§3.3)
- `.ai/CURRENT_STATE.md`
- the current authentication code
- the R1 readiness investigation and decision sheet of 2026-11-10

**Origin of R1:** no earlier R1 specification exists in the repository. The only prior definition is the owner's R2 authorization §10: "Implement session-token security (R1)". The core scope comes from the owner's R1 drafting instruction.

### Labels used throughout

| Label | Meaning |
|---|---|
| **[APPROVED]** | Existing behavior already approved in P3 or the decision log. R1 must preserve it unchanged. |
| **[PROPOSED]** | New behavior in the owner's R1 core scope. Binding only once implementation is approved. |
| **[DECIDED — Dx]** / **[DECIDED — Ux]** | Resolved by the owner on 2026-11-10 (see §15.1 and §15.2). Binding only once implementation is approved. |

---

## 1. Purpose and Security Objectives

**Purpose:** make the session cookie a secret that cannot be predicted, and make a copy of the `sessions` collection useless for impersonating users. The approved session architecture otherwise stays unchanged.

| # | Objective | Label |
|---|---|---|
| O1 | An attacker who holds one valid session cookie (their own) cannot derive or guess another user's session cookie. | [PROPOSED] |
| O2 | Read access to the `sessions` collection (backup, leaked dump, over-privileged credential) does not yield usable session cookies. | [PROPOSED] |
| O3 | Every existing approved session property (server-side storage, timeouts, cookie flags, logout and deactivation invalidation) behaves exactly as it does today. | [APPROVED] (P3 §2, §4–§8, §10; DEC-023, DEC-025, DEC-026, DEC-029, DEC-030, DEC-046) |
| O4 | No new dependency, service, secret, or token architecture is introduced. | [APPROVED] (P3 §11–§12; DEC-023; Constitution); [DECIDED — D2] (no server secret) |

---

## 2. Existing Implementation and Identified Weaknesses

### 2.1 Current behavior (verified in code on 2026-11-10)

| Area | Current behavior | Evidence |
|---|---|---|
| Session creation | `Session.create({ userId, createdAt, expiresAt, lastActivityAt })` on successful login | `Backend/src/controllers/auth.controller.js:57-62` |
| Cookie value | `res.cookie('sessionId', session._id.toString(), { httpOnly: true, secure: NODE_ENV==='production', sameSite: 'lax', expires: expiresAt })` | `auth.controller.js:65-70` |
| Cookie validation | Cookie must match a 24-hex ObjectId (Zod); otherwise `400 Bad Request: Invalid session ID format` | `Backend/src/middlewares/auth.middleware.js:6, 16-20` |
| Lookup | `Session.findById(cookieValue)` | `auth.middleware.js:22` |
| Expiry | Absolute (`expiresAt`) and 2-hour idle (`lastActivityAt`) checks; expired sessions deleted; TTL index on `expiresAt` | `auth.middleware.js:31-43`; `Backend/src/models/Session.js:15-19` |
| Activity | `lastActivityAt` updated asynchronously per authenticated request | `auth.middleware.js:67-70` |
| Logout | `Session.findByIdAndDelete(req.sessionId)` + `res.clearCookie('sessionId')` | `auth.controller.js:103-108` |
| Deactivation | `Session.deleteMany({ userId })` / `{ userId: { $in: schoolUserIds } }` | `Backend/src/services/session.service.js:10, 34` |
| Session model | `userId` (indexed), `createdAt`, `expiresAt` (TTL), `lastActivityAt` | `Session.js`; matches P3 §4 "Session Model — FINAL" |
| Frontend | Never reads the cookie (no `document.cookie` / `localStorage` use) | `frontend/src` search |

### 2.2 Identified weaknesses and their disposition

| # | Weakness | Evidence | Disposition |
|---|---|---|---|
| W1 | **Predictable session identifier.** The cookie is the session's ObjectId: a 4-byte timestamp, a 5-byte value random once per process (shared by every ObjectId that process creates), and a 3-byte incrementing counter. ObjectIds generated locally on 2026-11-10 showed an identical middle segment and consecutive counters (`6af22f98 \| 51c8ab58bc \| 8a41c5/c6/c7`). | `auth.controller.js:65` | In R1 (core scope; D1, D2) |
| W2 | **Raw token stored in the database.** The value that authenticates a request (`_id`) is stored as-is. | `Session.js`; `auth.middleware.js:22` | In R1 (core scope; D2) |
| W3 | **Format check gives no security.** The ObjectId regex only validates shape. | `auth.middleware.js:16` | In R1 (replaced; D1, D10) |
| W4 | **Missing-school-association path leaves the session.** 401 without deleting the session or clearing the cookie. | `auth.middleware.js:55-57` | In R1 ([DECIDED — D7]) |
| W5 | **`clearCookie` options do not match `cookie` options** (7 call sites). | `auth.controller.js:108`; `auth.middleware.js:18, 24, 33, 41, 49, 61` | In R1 ([DECIDED — D8]) |
| W6 | **Rate limiter counts all login requests**, not only failed ones as DEC-027 states (10 per 15 min per IP). | `Backend/src/routes/auth.routes.js:10-16` | **Out of R1**: separate login-hardening workstream ([DECIDED — D5]) |
| W7 | **Possible email-enumeration timing signal.** An unknown email returns before Argon2 verification (P3 §8). Not measured. | `auth.controller.js:26-35` | **Out of R1**: separate login-hardening workstream; measure before deciding a fix ([DECIDED — D6]) |

---

## 3. Functional Requirements

| ID | Requirement | Label |
|---|---|---|
| F1 | Authentication remains server-side session based, stored in MongoDB. | [APPROVED] DEC-023, P3 §2 |
| F2 | On every successful login the backend generates a **new** token: 32 random bytes from Node.js built-in `crypto`, encoded as **base64url** (43 characters, alphabet `A–Z a–z 0–9 - _`, no padding). | [PROPOSED] + [DECIDED — D1] |
| F3 | The cookie carries the raw token. The `Session` document stores only `SHA-256(raw token)` (see F4, M1). | [PROPOSED] + [DECIDED — D2] |
| F4 | Each request with a session cookie is authenticated by: (1) validating the cookie value against the D1 format; (2) computing the SHA-256 hex digest of the presented value; (3) looking up the one session whose hash field equals that digest. | [PROPOSED] + [DECIDED — D1, D2] |
| F5 | After a successful lookup, the existing checks apply unchanged and in the same order: absolute expiry, idle timeout, user active, school active (school users), activity update. | [APPROVED] P3 §5, §10; DEC-026 |
| F6 | Logout deletes the session resolved by the middleware for the presented token and clears the cookie. | [APPROVED] behavior (P3 §5, §7); [PROPOSED] resolution via hash lookup |
| F7 | User and school deactivation keep invalidating sessions by `userId`, unchanged. | [APPROVED] DEC-029, DEC-030, DEC-046 |
| F8 | Reactivation never restores old sessions; a new login creates a new session and a new token. | [APPROVED] P3 §5, §10 |
| F9 | `req.sessionId` (used by logout) identifies the current session by its internal `_id` as resolved by the middleware, never by the raw token. The raw token is never logged. | [PROPOSED] |
| F10 | `GET /api/auth/me` and every protected route keep their current responses and status codes for valid, missing, expired and inactive sessions. | [APPROVED] P3 §7, §9 |
| F11 | No token rotation during a session. The only new token is the one issued at each login. | [DECIDED — D3] |
| F12 | No limit on concurrent sessions per user (current behavior). | [DECIDED — D4] |
| F13 | When a school user's `schoolId` is missing, the middleware deletes the session and clears the cookie before returning the existing 401 `Unauthorized: School association missing`. | [DECIDED — D7] |
| F14 | One shared cookie-options helper supplies the options for both setting and clearing the `sessionId` cookie, so every clear uses the same `httpOnly`, `secure`, `sameSite` and path attributes as the set. The approved flag values are unchanged. | [DECIDED — D8]; flag values [APPROVED] DEC-025 |

---

## 4. Security Requirements

| ID | Requirement | Label |
|---|---|---|
| S1 | Tokens come from a CSPRNG (`crypto.randomBytes(32)`), giving 256 bits of entropy, base64url-encoded. | [DECIDED — D1] |
| S2 | No raw token is ever written to MongoDB, logs, error messages, API responses, or test output. | [PROPOSED] |
| S3 | Only `SHA-256(raw token)` is persisted, as a 64-character lowercase hex string. No salt, pepper, or server secret is used. | [DECIDED — D2] |
| S4 | A token that has never been issued, or that belongs to a deleted or expired session, must not authenticate. | [PROPOSED] (restates P3 §13 for tokens) |
| S5 | A legacy ObjectId-format cookie must not authenticate after R1. A 24-hex value fails the D1 format check and is rejected as malformed (§8). | [PROPOSED]; follows from D1 + D10 |
| S6 | Malformed cookie values are rejected before any database query (the DEC-028 principle). | [APPROVED] principle (DEC-028); [DECIDED — D10] response |
| S7 | Cookie flags are unchanged: `HttpOnly=true`, `SameSite=Lax`, `Secure=true` in production, expiry aligned with `expiresAt`. | [APPROVED] DEC-025, P3 §6 |
| S8 | No JWT, no `localStorage` tokens, no refresh tokens, no new authentication infrastructure. | [APPROVED] DEC-023, P3 §11 |
| S9 | No new npm dependency; only Node.js built-in `crypto`. | [APPROVED] DEC-028, P3 §12, DEVELOPMENT_RULES §2 |
| S10 | `tokenHash` lookups must **only** run with a 64-character hex digest computed from a format-valid token. They must never run with `null`, `undefined`, an empty value, or a raw cookie value. Reason: hashless documents (e.g. the existing R2 sentinel, §10 T4) must never be matchable by any request. | [DECIDED — U2] |

---

## 5. Session Lifecycle and Invalidation

| Event | Behavior | Label |
|---|---|---|
| Login success | New `Session` with a new token hash; cookie set with the raw token | [APPROVED] session creation; [DECIDED — D1, D2] token/hash |
| Authenticated request | Format check → SHA-256 → hash lookup → expiry checks → user/school checks → update `lastActivityAt` | [APPROVED] checks (DEC-026); [DECIDED — D1, D2, D10] lookup |
| Idle > 2 h | Session deleted, cookie cleared (shared options), 401 | [APPROVED] DEC-026; [DECIDED — D8] clearing |
| Age > 7 days | Session deleted, cookie cleared, 401; TTL index removes leftovers | [APPROVED] DEC-026 |
| Missing school association | Session deleted, cookie cleared, 401 (message unchanged) | [DECIDED — D7] |
| Logout | Session deleted, cookie cleared, 200 | [APPROVED] P3 §5 |
| User deactivated | All that user's sessions deleted (`deleteMany({ userId })`) | [APPROVED] DEC-046 |
| School deactivated | Sessions of that school's admins/staff deleted; Business Admin sessions kept | [APPROVED] DEC-030, DEC-034 |
| Reactivation | Old sessions not restored | [APPROVED] P3 §10 |
| Token rotation during a session | None | [DECIDED — D3] |
| Concurrent sessions per user | Unlimited (unchanged) | [DECIDED — D4] |

---

## 6. Data-Model Changes

### M1 — Session model amendment (amends P3 §4 "Session Model — FINAL")

| ID | Change | Label |
|---|---|---|
| M1 | Add **one** field to `Session` holding the token hash: type String, **required**, value = 64-character lowercase hex SHA-256 digest. Name: **`tokenHash`**. | [PROPOSED] + [DECIDED — D2, U1]. **Amends P3 §4.** Requires a new decision-log entry on implementation approval |
| M2 | Existing fields `_id`, `userId`, `createdAt`, `expiresAt`, `lastActivityAt` stay unchanged. `_id` remains the internal record identifier but is no longer sent to the client. | [APPROVED] fields (P3 §4); [PROPOSED] `_id` no longer the cookie |
| M3 | No user data (password, role, email, schoolId, permissions) is copied into the session. | [APPROVED] P3 §4 |
| M4 | Model conventions: strict, strictQuery, one model per file; `Session` keeps its explicit timestamp fields. | [APPROVED] DEVELOPMENT_RULES §3.1 |
| M5 | `required` is enforced by Mongoose on create/save only. Existing hashless documents are not rewritten. The single known hashless document (R2 sentinel in `cardora_test`) stays untouched (D12). | [DECIDED — D9, D12] |

---

## 7. Index Requirements

| ID | Requirement | Label |
|---|---|---|
| I1 | Unique, **non-partial** index `{ tokenHash: 1 }, { unique: true }`, named **`tokenHash_1`**. | [DECIDED — U1]; non-partial per [DECIDED — D9] |
| I2 | Existing `sessions` indexes stay as they are: `_id_`, `userId_1`, `expiresAt_1` (TTL, `expireAfterSeconds: 0`). | [APPROVED] (verified in both databases on 2026-11-10) |
| I3 | Automatic index creation stays disabled. No `syncIndexes()`, no index drops. | [APPROVED] DEC-080, DEVELOPMENT_RULES §3.2–§3.3 |
| I4 | **Application database (`test`):** create the index only through the §3.3 procedure: read-only preflight, explicit owner approval right before creation, automatic restore on failure, read-only verification. **Preflight must find zero sessions without the hash field; otherwise stop and report. No existing record is deleted or modified.** | [APPROVED] procedure (§3.3, DEC-084 precedent); [DECIDED — D9] |
| I5 | **Test database (`cardora_test`):** create the index only via `node test-utils/setupTestIndexes.js` (dry run), then `--apply` after explicit owner approval. Until then the R2 guard (`findMissingTestIndexes`, which already covers `Session`) refuses to run the database suites. This is expected. | [APPROVED] DEC-080, DEVELOPMENT_RULES §3.2 |
| I6 | **Precondition for a unique non-partial index:** a unique index treats a missing field as `null`, so building it fails if more than one document lacks the field. App `test.sessions` must have 0 (D9). `cardora_test.sessions` must have **exactly one** hashless document, and its `_id` must equal the recorded R2 sentinel session ID `6af222057136435868804d8d`. Otherwise the preflight aborts (U3). | [DECIDED — D9, D12, U3] |
| I7 | `cardora_app` already holds `readWrite@test` (DEC-083), which includes `createIndex`. No Atlas permission change is needed. | [APPROVED] DEC-083 |

---

## 8. API and Cookie Behavior

| Endpoint / case | Status and body | Label |
|---|---|---|
| `POST /api/auth/login` success | 200 `{ user }` (safe fields only); `Set-Cookie: sessionId=<43-char base64url token>` | [APPROVED] response (P3 §7); [DECIDED — D1, D11] cookie |
| `POST /api/auth/login` failure | Unchanged: 401 generic / 403 inactive user / 403 inactive school / 429 rate limit | [APPROVED] DEC-027, P3 §8. Limiter changes out of scope ([DECIDED — D5]) |
| Any protected route, no cookie | 401 `Unauthorized: No session` | [APPROVED] |
| Malformed cookie (fails the D1 format check, including legacy 24-hex ObjectIds) | **400 `Bad Request: Invalid session ID format`**, cookie cleared (shared options), no DB query | [APPROVED] DEC-028 behavior; [DECIDED — D10, D8] |
| Well-formed but unknown token | 401 `Unauthorized: Invalid session`, cookie cleared | [APPROVED] status/message; [PROPOSED] applies to tokens |
| Expired / idle / inactive user / inactive school | Unchanged 401 messages, session deleted, cookie cleared | [APPROVED] |
| Missing school association | 401 `Unauthorized: School association missing`, **session deleted, cookie cleared** | [APPROVED] status/message; [DECIDED — D7] cleanup |
| `POST /api/auth/logout` | 200, session deleted, cookie cleared | [APPROVED] |
| Cookie name | `sessionId` (unchanged) | [DECIDED — D11] |
| Cookie flags | `HttpOnly`, `SameSite=Lax`, `Secure` in production, `expires = expiresAt` | [APPROVED] DEC-025 |
| Clearing the cookie | Same options as setting, via one shared helper | [DECIDED — D8] |

---

## 9. Migration and Existing-Session Handling

| ID | Requirement | Label |
|---|---|---|
| G1 | After deployment every pre-R1 cookie (24-hex ObjectId) fails the format check and is rejected (§8). Affected users log in again. No conversion of old sessions to tokens. | [PROPOSED]; [DECIDED — D10] response |
| G2 | **Application database:** the R1 preflight requires **zero** session documents without the hash field. If any exist, stop and report to the owner. Existing records are **not** deleted or modified. | [DECIDED — D9] |
| G3 | **Test database:** the preflight requires exactly one hashless session, `_id` `6af222057136435868804d8d` (the recorded R2 sentinel); otherwise abort. The sentinel is never modified, deleted or recreated. Its fingerprint must still verify after R1. | [DECIDED — D12, U3] |
| G4 | Order: implementation approval → backend stopped → app-DB preflight (G2, capture indexes) → app-DB index creation (§3.3, approval before the irreversible step) → `cardora_test` index via `setupTestIndexes.js --apply` (approval) → R1 code active → verification. | [PROPOSED] |
| G5 | No other collection or record is modified. No Atlas permission or credential changes. | [APPROVED] constraint (DEC-083; owner instruction) |

---

## 10. Testing Requirements

All database tests follow R2: `runSuite`, `cardora_test` only, cleanup by tracked ID, `listen(0)`, enforced verdicts (DEC-078 to DEC-081, DEVELOPMENT_RULES §3.2).

| ID | Requirement | Label |
|---|---|---|
| T0 | **New R1 suite** built on `runSuite`, separate from the nine existing suites. File: **`Backend/test-session-token.js`**. The suite count becomes **ten**. | [DECIDED — D13, U4] |
| T1 | `test-objectId.js` is updated only as far as the token change requires. Its session-cookie cases (lines 38–82) move from ObjectId format and `findById` stubbing to the D1 format and hash lookup. Its school-ID ObjectId cases stay. Expected malformed-cookie response stays 400 `Bad Request: Invalid session ID format` (D10). | [PROPOSED]; [DECIDED — D10, D13] |
| T2 | `test-auth.js` is changed only if the token change breaks an existing assertion. Current assertions (cookie `sessionId=` present, line 109; session counts per test user, lines 112 and 145) are expected to remain valid. New R1 assertions go in T0. | [DECIDED — D11, D13] |
| T3 | `test-invalidation.js` creates sessions directly with `Session.create(...)` (lines 63–66). With the required unique hash field, each must supply a distinct valid hash: a random token generated per run, SHA-256-hashed, raw token discarded and never persisted. Assertions stay unchanged. | [PROPOSED] (required by M1); [DECIDED — U5] |
| T4 | `test-utils/sentinels.js` (R2 helper): future `create` runs give the `Session` sentinel a valid hash derived from a random token that is then discarded and never persisted (U5). `verify` and `remove` behavior unchanged. The existing hashless sentinel is not modified, deleted or recreated; its fingerprint must still verify. R1 verification explicitly accounts for it as the one allowed hashless `cardora_test` session (`_id` `6af222057136435868804d8d`, recorded fingerprint `6adb54d439c4158d…`). | [DECIDED — D12, U3, U5] |
| T5 | All nine existing suites, the new R1 suite and `test-guard.js` pass sequentially. Sentinels survive (14/14 fingerprints). No test-owned documents left behind (R2 snapshot-diff procedure). | [APPROVED] R2 practice; [DECIDED — D13] count |
| T6 | The R1 suite covers: token length 43, base64url charset, 256-bit source; stored hash ≠ cookie value; stored hash = SHA-256 hex of the cookie value; legacy 24-hex cookie → 400; malformed token → 400 with no DB query; unknown well-formed token → 401; logout deletes exactly the presented session; a second concurrent session of the same user survives that logout (D4); deactivation still deletes all user sessions; idle and absolute expiry unchanged; consecutive logins give unrelated tokens (D3); missing-school-association path deletes the session and clears the cookie (D7); clear-cookie attributes match set-cookie attributes (D8); a hashless session document can never be matched by any request (S10). All test tokens are random per run; raw tokens are never persisted (U5). | [PROPOSED]; [DECIDED — D3, D4, D7, D8, D10, U2, U5] |
| T7 | R1 changes to `test-objectId.js`, `test-invalidation.js`, possibly `test-auth.js`, and `test-utils/sentinels.js` are layered on uncommitted R2 work in the same working tree. No commit, stage, branch or worktree. | [DECIDED — D14] |

---

## 11. Security Verification Requirements

| ID | Verification | Label |
|---|---|---|
| V1 | Inspect `cardora_test.sessions` after a test login: no field equals the raw cookie value; the hash field equals SHA-256 hex of the cookie. | [PROPOSED] |
| V2 | Sample several tokens: 43 characters, base64url charset, no shared prefix or segment structure. | [DECIDED — D1] |
| V3 | Log review: backend logs and test output contain no raw token during login, authenticated requests, logout and failures. | [PROPOSED] |
| V4 | `Set-Cookie` attributes on login and on clearing: identical `HttpOnly`, `SameSite=Lax`, path, and `Secure` when `NODE_ENV=production`. | [APPROVED] DEC-025; [DECIDED — D8] |
| V5 | Legacy ObjectId cookie rejected with 400 against a running backend. | [DECIDED — D10] |
| V6 | App-DB `sessions` indexes after migration: exactly `_id_`, `userId_1`, `expiresAt_1` (TTL 0), plus the unique hash index. Matches the schema and `cardora_test`. Drift report clean for `sessions`. | [PROPOSED]; procedure [APPROVED] §3.3 |
| V7 | `cardora_test`: exactly one hashless session document exists, its `_id` is `6af222057136435868804d8d`, and its fingerprint still verifies. | [DECIDED — D12, U3] |
| V8 | Manual UI login/logout smoke test on localhost, as in the DEC-083 verification. | [APPROVED] precedent |
| V9 | Security review step before closure. | [APPROVED] P3 §14, DEVELOPMENT_RULES §5 |

---

## 12. Dependencies and Risks

| # | Item | Notes |
|---|---|---|
| R-1 | M1 amends P3 §4 "Session Model — FINAL"; the token-format check partly supersedes DEC-028's ObjectId validation of the session cookie (the principle and the 400 response are kept, D10). | Needs new decision-log entries on implementation approval. Existing entries are not edited (append-only). |
| R-2 | **D14 (layering on uncommitted R2):** R1 edits to `test-objectId.js`, `test-invalidation.js`, possibly `test-auth.js`, and `test-utils/sentinels.js` become inseparable in Git from the uncommitted R2 changes in the same files. Reviewing or reverting R1 alone will not be possible with Git. | Accepted by the owner (D14-B). Mitigation: R1 changes listed file by file in the R1 report. |
| R-3 | `cardora_test` suites are blocked by the R2 index guard until the hash index is applied there (I5). | Expected; requires owner-approved `--apply`. |
| R-4 | Unique index build fails if more than one session lacks the hash (I6). | App DB: preflight must find 0 (D9). `cardora_test`: exactly the sentinel `6af222057136435868804d8d` (U3). Otherwise abort. |
| R-5 | All users are logged out at deployment (G1). | App sessions were 0 on 2026-11-10. |
| R-6 | Hashless documents must never be matchable (S10). | Covered by S10 (U2) and T6. |
| R-7 | The sentinel manifest lives in a temporary scratch location (from R2). If it is lost, `sentinels.js verify` cannot check the existing sentinel. | Pre-existing R2 risk; not changed by R1. |
| R-8 | `Secure` depends on `NODE_ENV=production`; no deployment configuration is tracked in the repository. | Unchanged by R1. |
| R-9 | Global email lookup at login (`User.findOne({ email })`) while uniqueness is per business (DEC-013). | Out of scope (§14). |
| R-10 | R1 application files (`auth.controller.js`, `auth.middleware.js`, `Session.js`, possibly `session.service.js`) are not modified by R2 or the database remediation. | Verified via `git status -- Backend/src` (clean) on 2026-11-10. |

---

## 13. Acceptance Criteria (proposed)

R1 is complete only when every item holds and the owner has approved:

1. Session tokens are 32 random bytes from `crypto.randomBytes`, base64url-encoded (D1).
2. Only the SHA-256 hex digest is stored, in `tokenHash`, with the unique non-partial index `tokenHash_1` in both `test` (via §3.3) and `cardora_test` (via `setupTestIndexes.js --apply`) (D2, D9, U1).
3. No raw token exists in MongoDB (V1), logs or test output (V3).
4. Requests authenticate solely by hash lookup of a format-valid token. Legacy and malformed cookies get 400 (D10); unknown tokens get 401. Hashless documents can never be matched; no lookup ever runs with null, undefined or an empty value (S10, U2).
5. All [APPROVED] behavior in §3, §5 and §8 is unchanged and covered by passing tests.
6. D3 (no rotation), D4 (no session limit), D7 (missing-school cleanup), D8 (shared cookie options), D11 (`sessionId` name) are implemented exactly as decided, and nothing beyond them. D5 and D6 items are **not** implemented in R1.
7. The app-DB preflight found zero hashless sessions. No application record was deleted or modified, other than sessions created and removed by normal login/logout during verification (D9).
8. The `cardora_test` preflight found exactly one hashless session, `6af222057136435868804d8d`. That sentinel is unmodified and its fingerprint verifies. Future sentinel creation includes a valid hash (D12, U3).
9. `Backend/test-session-token.js` plus all nine existing suites and `test-guard.js` pass sequentially. Test tokens are random per run and never persisted; no test documents are left behind (D13, U4, U5).
10. No new dependency, secret, Atlas change, credential change, commit, stage, branch or worktree (D2, D14).
11. Decision log, CURRENT_STATE and DEVELOPMENT_RULES are updated append-only, including the M1 amendment and the suite-count change from nine to ten.

---

## 14. Explicitly Out of Scope

- **Login hardening (separate workstream):** the rate-limiter correction (W6, D5) and email-enumeration timing (W7, D6, with measurement before any fix).
- Token rotation during a session (D3) and any concurrent-session limit (D4).
- JWT, `localStorage` tokens, refresh tokens, 2FA, OTP, password reset, email verification, social login (P3 §11).
- Server-side secrets / HMAC pepper (D2-B rejected).
- CSRF tokens or any change to the SameSite=Lax model.
- Password hashing changes (DEC-024 unchanged).
- The cross-business email lookup at login (R-9) and any User model change.
- Cookie rename (D11).
- Deleting, modifying or recreating existing session records or the R2 sentinel (D9, D12).
- R3, R4, R5, R6, Phase 7.1; database rename (DEC-082); Atlas or credential changes (DEC-083); CardRequirement / CardTemplate logic or indexes.
- Frontend changes (the frontend never reads the cookie).
- Git operations of any kind (D14).

---

## 15. Decisions

### 15.1 Owner decisions (2026-11-10)

| ID | Question | Decision | Changes an approved Phase 3 requirement? |
|---|---|---|---|
| D1 | Token length and encoding | **A** — 32 random bytes, base64url | No (P3 does not specify the token format; the token itself is the M1 amendment) |
| D2 | Hash algorithm and procedure | **A** — SHA-256 of the raw token, stored as hex | Requires M1 (amends P3 §4); no new secret |
| D3 | Token rotation | **A** — none beyond a fresh token at login | No |
| D4 | Concurrent-session limit | **A** — no limit | No |
| D5 | Rate-limiter correction | **B** — separate login-hardening workstream | No (the existing DEC-027 deviation remains until then) |
| D6 | Email-enumeration timing | **B + C** — separate workstream; measure before deciding a fix | No |
| D7 | Missing-school-association path | **A** — delete the session and clear the cookie | No (consistent with P3 §5, §13) |
| D8 | Cookie clearing | **A** — one shared cookie-options helper for set and clear | No (DEC-025 flags unchanged) |
| D9 | Legacy sessions | **A** — require zero legacy sessions in the app DB at preflight; do not delete records | No |
| D10 | Malformed-cookie response | **A** — keep 400 `Bad Request: Invalid session ID format` | No (preserves DEC-028 behavior; the validation pattern changes) |
| D11 | Cookie name | **A** — keep `sessionId` | No |
| D12 | Sentinel compatibility | **A + C** — future sentinel creation includes a valid hash; explicitly account for the existing hashless sentinel; do not modify, delete or recreate it | No (affects R2 helper `sentinels.js`) |
| D13 | Test organization | **B** — separate R1 suite using `runSuite` | No |
| D14 | R2 uncommitted | **B** — layer R1 on the existing uncommitted R2 and remediation work; no commit, stage, push, merge, reset, stash, branch or worktree | No |

### 15.2 Follow-up decisions (2026-11-10)

| ID | Item | Decision |
|---|---|---|
| U1 | Hash field and index name | Field **`tokenHash`**; unique, non-partial index **`tokenHash_1`** |
| U2 | Lookup safety (S10) | **Adopted.** Never perform `tokenHash` lookups with `null`, `undefined`, or empty values |
| U3 | `cardora_test` preflight rule | Require **exactly one** hashless session whose `_id` equals the recorded sentinel ID `6af222057136435868804d8d`. Abort otherwise. Never modify, delete, or recreate the sentinel |
| U4 | New R1 suite name | **`Backend/test-session-token.js`** |
| U5 | Test-only hashes | Random tokens generated per run, hashed, raw tokens discarded. Raw test tokens are never persisted |

### 15.3 Unresolved items

None. Implementation still requires the owner's explicit approval (§16).

---

## 16. Approval Gate

This document records decisions only. It is **not** permission to implement R1. The next steps are:
1. Owner review of this revision.
2. Owner gives explicit implementation approval (D1–D14 and U1–U5 are resolved).
3. Implementation follows **PLAN → BUILD → TEST → SECURITY REVIEW → VERIFY → DOCUMENT → USER APPROVAL** (P3 §14). Every irreversible database step (app-DB index creation, `cardora_test` `--apply`) needs its own approval at execution time.

---

## 17. Reconciliation with Phase 3 and R2

### 17.1 Approved Phase 3 requirements that remain unchanged

- **Architecture and session model:**
  - Server-side, MongoDB-backed sessions; no JWT/`localStorage`/refresh tokens (P3 §2, §11; DEC-023).
  - Session fields `userId`, `createdAt`, `expiresAt`, `lastActivityAt`; no duplicated user data (P3 §4).
- **Lifecycle:**
  - 2-hour idle timeout; 7-day absolute lifetime; activity updates `lastActivityAt` (P3 §5; DEC-026).
  - Logout invalidates immediately; deactivated users/schools lose sessions; reactivation does not restore them (P3 §5, §10; DEC-029, DEC-030, DEC-046).
- **Cookie:** `HttpOnly`, `Secure` in production, `SameSite=Lax` (P3 §6; DEC-025).
- **API and login:**
  - API surface `POST /login`, `GET /me`, `POST /logout` and their responses (P3 §7).
  - Generic login errors, no permanent lockout, rate limiting as currently implemented (P3 §8; DEC-027; the correction is deferred by D5).
- **Authorization:** role/scope authorization unchanged (P3 §9; DEC-030, DEC-045).
- **Password hashing:** Argon2id unchanged (P3 §3; DEC-024).
- **Validation:** malformed input rejected before database queries, with 400 for malformed session cookies (DEC-028 principle and response).
- **Infrastructure:** no new dependencies or infrastructure (P3 §12).

### 17.2 Amendments

- **M1 — amends P3 §4 "Session Model — FINAL":** adds one required field holding the SHA-256 hex digest of the session token, with a unique index. `_id` stops being the cookie value.
- **Partial supersession of DEC-028 (session cookie only):** the validation pattern changes from 24-hex ObjectId to the 43-character base64url token. The reject-early principle and the 400 response are kept (D10). ObjectId validation for all other IDs is unchanged.

### 17.3 Interactions and conflicts with R2

| # | Item | Status |
|---|---|---|
| C1 | R1 must edit R2-modified files (`test-objectId.js`, `test-invalidation.js`, possibly `test-auth.js`, `test-utils/sentinels.js`) without committing (D14-B). | **Accepted trade-off**, not a rule conflict: Git cannot separate R1 from R2 in those files. |
| C2 | R2 docs and decisions refer to "nine suites" (CURRENT_STATE; DEVELOPMENT_RULES §3.2 verdict rules apply per suite). D13 adds a tenth. | **Doc update needed** (append-only) at R1 completion; no rule conflict. |
| C3 | The R2 index guard blocks `cardora_test` suites until the hash index exists (I5). | **Consistent** with DEC-080; requires an approved `--apply`. |
| C4 | The existing R2 sentinel session (`6af222057136435868804d8d`) lacks the hash field. D12 keeps it untouched (fingerprint preserved); the unique non-partial index tolerates exactly one such document (U3 enforces that it is the only one); S10 prevents it from ever matching a request (U2). | **Consistent** (U2, U3 decided). |
| C5 | DEVELOPMENT_RULES §3.2 permits destructive operations only through the cleanup registry or sentinel tool. R1 tests create and delete sessions only through `runSuite` tracking / ownership by user. | **Consistent.** |
| C6 | §3.3 app-DB index procedure, DEC-083 permissions. | **Consistent.** `readWrite@test` suffices; no Atlas change. |

No conflict was found with any approved Phase 3 requirement beyond the M1 amendment and the session-cookie part of DEC-028, both listed above.

---

## 18. Implementation and Verification Record (2026-11-10)

> Record only. It does not change any requirement above. R1 closure requires the owner's explicit sign-off.

### 18.1 Implementation
- **Application code:**
  - `Backend/src/models/Session.js`: M1 (`tokenHash`).
  - `Backend/src/services/session.service.js`: token, hash, S10-safe lookup, shared cookie options.
  - `Backend/src/controllers/auth.controller.js` and `Backend/src/middlewares/auth.middleware.js`: login, lookup, D7, D8, D10 behavior.
- **Tests:**
  - new `Backend/test-session-token.js`
  - minimal R1 changes to `Backend/test-objectId.js`, `Backend/test-invalidation.js` and `Backend/test-utils/sentinels.js`, layered on uncommitted R2 work (D14)
- **Decision records:** DEC-085, DEC-086, DEC-087; DEVELOPMENT_RULES §3.4.

### 18.2 Database index gates (I4, I5)

| Gate | Target | Preflight | Operation | Verification |
|---|---|---|---|---|
| 1 | App `test.sessions` | P1–P7 passed (0 sessions; original indexes `_id_`, `userId_1`, `expiresAt_1` TTL 0) | `createIndex({tokenHash:1}, {name:"tokenHash_1", unique:true})` | V1–V6 passed: 4 indexes; unique, non-partial; originals unchanged; data unchanged |
| 2 | `cardora_test.sessions` | Q1–Q5 passed (single hashless session = sentinel `6af222057136435868804d8d`; 14/14 sentinels) | `setupTestIndexes.js --apply` | 4 indexes; unique, non-partial; missing after apply 0; sentinel unchanged |

### 18.3 Tests (T0–T7)
| Suite | Assertions | Result |
|---|---|---|
| test-auth | 16 | PASS |
| test-invalidation | 8 | PASS |
| test-school | 17 | PASS |
| test-student | 29 | PASS |
| test-user | 24 | PASS |
| test-academic-session | 18 | PASS |
| test-student-academic-record | 23 | PASS |
| test-card-requirement | 46 | PASS |
| test-objectId | 6 | PASS |
| test-session-token (new) | 77 | PASS |
| **Total (10 suites)** | **264** | **0 failed** |

- `test-guard.js`: 49/49.
- Cleanup: 0 pre-existing documents missing, 0 test documents left behind.
- Sentinels: 14/14 intact.

### 18.4 Security verification (§11)

| ID | Result | Evidence |
|---|---|---|
| V1 | Verified | `test-session-token.js` (stored hash = SHA-256 of the cookie; no raw token stored); V8 structure check in the app database |
| V2 | Verified | `test-session-token.js`; offline sample of 2,000 tokens |
| V3 | Verified | `test-session-token.js` log capture; V8 backend log free of errors |
| V4 | Verified | `test-session-token.js` (set/clear attributes match; Secure under production options); HttpOnly confirmed in a real browser (V8) |
| V5 | Verified | `test-session-token.js` (legacy ObjectId cookie gets 400 before any query) |
| V6 | Verified | Gate 1 verification |
| V7 | Verified | Gate 2 preflight and post-apply check |
| V8 | Passed, with evidence distinction | Browser: login, HttpOnly, hash-only storage structure, logout, session deletion, cookie cleared, baseline restored. Exact browser cookie length/character set and browser-cookie-to-stored-hash equality were not directly observable (HttpOnly); covered by `test-session-token.js` according to its reported results |
| V9 | Performed | Security review of the R1 diff (no raw-token logging or storage; legacy, malformed and object cookies rejected before any query; informational note that `tokenHash` schema-validation errors would echo a rejected value, which the code never passes) |

### 18.5 Status
Implemented and verified. Documentation complete. **Awaiting owner sign-off for R1 closure.** All changes are uncommitted (D14). D5/D6 remain for a separate login-hardening workstream.

---

## 19. Closure Record

| Item | Value |
|---|---|
| Status | **CLOSED** |
| Closure date | 2026-11-10 |
| Closed by | Explicit owner sign-off |
| Decision record | DEC-088 (builds on DEC-085, DEC-086, DEC-087) |
| Basis | §18 implementation and verification record; no tests or verification re-run for closure |
| Carried forward (not part of R1) | D5 and D6, a separate login-hardening workstream, not yet authorized |
| Repository state at closure | R1, R2 and remediation changes uncommitted; committing is a separate owner decision |

§18.5 ("Awaiting owner sign-off") is preserved as history and is superseded by this record.
