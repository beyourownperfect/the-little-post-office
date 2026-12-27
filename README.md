# The Little Post Office

> *A digital home for handwritten letters.*

**The Little Post Office** turns photographs of real handwritten letters into letters you pack, seal and open by hand on a 3D desk. It is a mobile-first web app. Senders can put a small puzzle in front of a letter, and recipients can keep it in their Keepsake Box or save it as an offline `.html` file.

> Live at [beyourownperfect.github.io/the-little-post-office](https://beyourownperfect.github.io/the-little-post-office/) (Supabase + Edge Functions + GitHub Pages).

## Core Philosophy

- **Preserve the original handwriting:** Words are written on real paper by the sender. The app never rewrites, corrects, regenerates, or alters handwritten content with AI.
- **Non-destructive processing:** Originals stay intact and untouched; vintage paper treatments and perspective corrections are configurable and reversible.
- **Convenience over complexity:** Senders can create and share a letter in minutes. Recipients need **no account** and **no app install**.
- **Made by hand:** Tucking in keepsakes, folding, sealing, clamping and stamping happen on one desk, and opening is the same in reverse. Everything also works with a tap or a key.
- **Keep forever, privately:** Zero-account **Keepsake Box** (`/box`) plus self-contained offline archival `.html` backup export.
- **Personal, not social:** Anyone can sign up with passwordless email OTP to write privately; zero profiles, followers, likes, public feeds, or analytics on letter content.

## Documentation Index

| Document | Purpose |
| --- | --- |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System architecture, tech stack rationale, folder layout, ADRs, risks |
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | PostgreSQL schema, storage buckets, RLS policies, Edge Function contracts |
| [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) | Palette, typography, motion principles, responsive layout, screen map |
| [TESTING_STRATEGY.md](./TESTING_STRATEGY.md) | Unit, component, SQL/RLS, E2E, responsive, and accessibility testing |
| [SECURITY.md](./SECURITY.md) | Threat model, token design, EXIF stripping, privacy & upload protections |
| [PHASE_2_DEPLOYMENT.md](./PHASE_2_DEPLOYMENT.md) | Cloud deployment & hardening runbook for Supabase + Edge Functions |
| [CHANGELOG.md](./CHANGELOG.md) | Versioned project history |
| [AGENTS.md](./AGENTS.md) | Engineering standards and rules for coding agents |

## Tech Stack

- **Frontend:** React 19, TypeScript (strict), Vite, Tailwind CSS, React Router, Motion, Lucide Icons, Zod
- **Image Processing:** Local client-side Canvas 2D + pure-TS projective homography + progressive edge detection (no external AI APIs; original preserved)
- **The desk and puzzles:** three.js scenes and SVG in `src/scenes/`, with recorded sounds, loaded only when they are needed
- **PWA:** `vite-plugin-pwa` (Workbox) + IndexedDB (`idb-keyval`) for offline unsent drafts
- **Backend:** Supabase (PostgreSQL + RLS, Auth, private Storage, Edge Functions)
- **Testing:** Vitest, Testing Library, Playwright
- **Hosting:** GitHub Pages (`.github/workflows/deploy-pages.yml`) + Supabase Cloud (PostgreSQL, Auth, private Storage, Edge Functions)

## Local Environment (Observed)

- OS: Windows
- Node.js: `v22.23.1`
- npm: `10.9.8`
- Git: `2.54.0.windows.1`
- Note: `pnpm`, `supabase`, and `vercel` CLIs are not globally installed (use `npm` and `npx` where needed).

## Getting Started

```powershell
npm install
npm run dev
```

By default (without `.env.local`), the app runs in **local workspace mode** using browser IndexedDB so you can test letter creation, multi-page uploads, non-destructive cropping, and vintage paper treatments immediately with zero cloud setup.

To connect Supabase later, copy `.env.example` to `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, and apply everything in `supabase/migrations/`.

### Verification Commands

- `npm run typecheck` — strict TypeScript check
- `npm run lint` — ESLint
- `npm run test` — Vitest unit, component & server tests (real migrations and Edge Functions, in memory)
- `npm run test:e2e` — Playwright send-to-open journeys (first time: `npx playwright install chromium`)
- `npm run build` — production build + PWA manifest & service worker
