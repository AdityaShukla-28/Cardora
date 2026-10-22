# CARDORA - ARCHITECTURE

## Technology Stack
- **Frontend:** React + Vite
- **Backend:** Node.js + Express.js
- **Database:** MongoDB Atlas + Mongoose

## Current Physical Project Structure
```
Cardora/
├── frontend/                     ← React frontend
├── Backend/                      ← Node/Express backend
│   ├── db/
│   │   └── db.js
│   ├── src/
│   │   └── app.js
│   ├── .env
│   ├── package.json
│   └── server.js
├── doc/                          ← Legacy docs
├── .ai/                          ← Persistent project context (Source of Truth)
├── .gitignore
└── README.md
```
*Note: The frontend/Backend folders currently map to the abstract 'client/' and 'server/' terminology.*

## Key Architectural Principles
- **Separation of Concerns:** Frontend and backend are separate applications. The frontend must not connect directly to MongoDB.
- **Minimum Necessary Complexity:** Build only what correctly solves the requirement. No speculative features (no event buses, microservices, complex analytics, etc.).
- **Data Boundaries & Architecture:** 
  - `Business → School → Users / Students / AcademicSessions / CustomFieldDefinitions / CardRequirements / CardTemplates.`
  - `Student → StudentAcademicRecord` and `StudentCustomFieldValue`.
  - Student stores permanent/core identity and personal information.
  - Class/grade, section and roll number belong to StudentAcademicRecord, not Student.
  - AcademicSession is separate; only one active session exists per School.
  - Custom fields use CustomFieldDefinition + StudentCustomFieldValue; they are not arbitrary Student fields.
  - CardRequirement defines WHAT data is required for card production.
  - CardTemplate defines HOW approved data is displayed.
    - Exactly one CardTemplate is active per School.
    - Active templates are not edited in place; create a new template/version.
    - CardTemplate stores structured front/back layout configuration, not a rendered card.
  - `createdAt`/`updatedAt` are database metadata and are not automatically printed on cards.
  - Student photo binary data is not stored in MongoDB.
  - No permanent storage for generated cards/PDFs.
  - No AuditLog unless explicitly required.
- **Security:**
  - Authorization is enforced server-side.
  - File uploads treated as untrusted input.
  - Secrets strictly managed via `.env`.
