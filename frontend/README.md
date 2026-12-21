# WATCHTOWER frontend (React + TypeScript + Vite + Tailwind)

Implements the Stitch "Historical UAP Workstation" design against the live API. Every number comes from the API.

    # terminal 1 (repo root): backend
    .venv/Scripts/python -m uvicorn app.main:app --port 8000
    # terminal 2: frontend  (set VITE_API_URL if the API is not on 127.0.0.1:8000)
    cd frontend && npm install && npm run dev      # http://localhost:5173

- `npm run gen:api`: regenerate `src/api/schema.d.ts` from `../docs/openapi.json` (re-export OpenAPI after backend changes).
- `npm test`, `npm run typecheck`, `npm run build`.
- Design tokens live in `tailwind.config.js` (copied from the Stitch design system). Fonts are self-hosted via @fontsource.
