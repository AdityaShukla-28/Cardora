# Cardora — Frontend

React 19 + Vite single-page app for Cardora. See the [main README](../README.md) for the
project overview, setup and rules.

```bash
npm install
npm run dev      # http://localhost:5173, proxies /api to the backend on http://localhost:3000
npm run build    # production build into dist/
npm run lint
```

- `src/pages/` — screens per feature (students, users, academic records, card requirements, custom fields)
- `src/services/` — API calls (`utils/api.js` sends the session cookie)
- `src/components/` — layout, route protection, shared UI
- `src/hooks/useAuth.jsx` — login state

The frontend never talks to the database and is not a security boundary: every permission
is enforced by the backend.
