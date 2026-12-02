# B2B Outreach Intelligence

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen)](##)  
[![License](https://img.shields.io/badge/license-MIT-blue)](##)

## Overview

**B2B Outreach Intelligence** is an AI‑augmented prospect‑research platform that helps sales and partnership teams discover, analyze, and outreach to target companies and individuals.  It pipelines a 7‑stage research flow, presents live results in a sleek editorial UI, and generates personalized outreach email drafts ready for human approval.

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite 6, Tailwind CSS v4, React‑Router‑Dom v7, Axios, Zod, Lucide‑React
- **Backend**: Node.js (Express) with TypeScript, MongoDB for persistence, Zod for schema validation
- **Design System**: Tailwind v4 design‑tokens, custom "Night Desk" dark mode, serif & grotesk typography, minimal animation
- **Testing**: Vitest + React Testing Library
- **Build / Dev**: Vite, ESLint, Prettier

## Repository Layout

```
.
├─ backend/                 # Express server, API routes, DB models
├─ frontend/                # React app source
│  ├─ src/
│  │  ├─ components/        # Re‑usable UI primitives (Button, Tag, Meter, …)
│  │  ├─ components/layout/ # AppShell (spine navigation, theme toggle)
│  │  ├─ pages/              # Page‑level views
│  │  │   ├─ DashboardPage.tsx          # "Morning Briefing"
│  │  │   ├─ NewResearchPage.tsx        # "Case Intake"
│  │  │   ├─ LiveExecutionPage.tsx      # "The Wire"
│  │  │   ├─ ResearchResultsPage.tsx    # "The Dossier"
│  │  │   ├─ EmailEditorPage.tsx        # "The Desk"
│  │  │   └─ HistoryPage.tsx            # "The Archive"
│  │  ├─ hooks/            # Custom hooks (e.g. useResearchStream)
│  │  ├─ api/              # Axios wrappers for backend endpoints
│  │  └─ index.css         # Tailwind config + design tokens
│  └─ vite.config.ts
├─ .env.example            # Example environment variables
├─ package.json            # Scripts, dependencies, devDependencies
└─ README.md               # **THIS FILE**
```

## Setup & Development

1. **Clone the repository** (if you haven't already) and navigate to the project root.
2. Copy the example environment file and fill in the required values:
   ```bash
   cp .env.example .env
   # Edit .env with your MongoDB URI, API keys, etc.
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Run the development server (frontend + backend) – the default scripts start both:
   ```bash
   npm run dev
   ```
   The Vite dev server will be available at `http://localhost:5173` and the API at the port defined in `.env`.
5. Open the app in a browser and explore the UI.  The navigation spine on the left (or bottom on mobile) provides quick access to each functional page.

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Starts the Vite dev server **and** the backend (if configured) in watch mode |
| `npm run build` | Produces an optimized production build in `dist/` |
| `npm run typecheck` | Runs `tsc` with `noEmit` to verify TypeScript types |
| `npm run lint` | Runs ESLint (and Prettier) to enforce code style |
| `npm test` | Executes Vitest unit‑ and integration‑tests |

## UI Pages & Highlights

- **Dashboard (Morning Briefing)** – Asymmetric layout showing the latest run, KPI ticker, and recent activity timeline.
- **New Research (Case Intake)** – Form‑styled intake sheet with numbered fields and smart duplicate handling.
- **Live Execution (The Wire)** – Wire‑style progress visualization with SSE‑driven live log tape.
- **Results (The Dossier)** – Two‑column editorial view, source‑annotated clippings, radar‑style opportunity ranking.
- **Email Editor (The Desk)** – Split view with printable‑like letter sheet, version stack, and stamp‑style approval workflow.
- **History (The Archive)** – Ledger‑style table with sticky header, URL‑query filters, and quick‑peek previews.

## Design Tokens & Theming

All visual values are defined as CSS variables in `frontend/src/index.css` under the `:root` (light) and `[data-theme="dark"]` (Night Desk) scopes.  The theme toggle persists the user’s choice in `localStorage`.

- **Palette**: warm off‑white background, ink‑black text, a single accent (e.g., vermilion) for actions and live states, plus two muted supporting tones.
- **Typography**: `Fraunces` (serif) for headings, `Instrument Sans` (grotesk) for body, and `JetBrains Mono` for monospaced metadata.
- **Shape**: 1 px hairline borders, small radii (2‑6 px), subtle paper‑grain texture.

## Testing

The project includes a Vitest suite covering core components and hooks.  Run tests with:
```bash
npm test
```
All tests currently pass (`4 test files, 17 tests`).

## Contributing

1. Fork the repository and create a feature branch.
2. Follow the existing linting and formatting rules (`npm run lint`).
3. Write tests for new functionality.
4. Submit a Pull Request describing the change and linking any relevant issue.

## License

MIT © 2024‑2026 **B2B Outreach Intelligence**
