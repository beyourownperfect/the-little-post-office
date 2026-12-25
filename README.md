# The Little Post Office

> *A digital home for handwritten letters.*

**The Little Post Office** is a personal, mobile-first Progressive Web App (PWA) for turning photographs of real handwritten letters into warm, tactile digital correspondence — packaged in a digital envelope on a walnut-and-baize workbench, optionally protected by a brass/paper puzzle lock, and saved forever in a Keepsake Box or offline `.html` archive.

> **Status:** *Assemble with Care* Tactile Workbench Redesign Complete — live at [beyourownperfect.github.io/the-little-post-office](https://beyourownperfect.github.io/the-little-post-office/) (Supabase Cloud + Edge Functions + GitHub Pages). See [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md).

## Core Philosophy

- **Preserve the original handwriting:** Words are written on real paper by the sender. The app never rewrites, corrects, regenerates, or alters handwritten content with AI.
- **Non-destructive processing:** Originals stay intact and untouched; vintage paper treatments and perspective corrections are configurable and reversible.
- **Convenience over complexity:** Senders can create and share a letter in minutes. Recipients need **no account** and **no app install**.
- **Magic over steps:** Tactile *Assemble with Care*–inspired puzzle locks (brass dial, typewriter word cipher, mended seal), letter-opener seam slit, tweezers keepsake lift, Web Audio foley (on by default with mute toggle), and a `2×` brass magnifying loupe — always with accessible tap/keyboard fallbacks.
- **Keep forever, privately:** Zero-account **Keepsake Box** (`/box`) plus self-contained offline archival `.html` backup export.
- **Personal, not social:** Anyone can sign up with passwordless email OTP to write privately; zero profiles, followers, likes, public feeds, or analytics on letter content.

## Documentation Index

| Document | Purpose |
| --- | --- |
| [PROJECT_SCOPE.md](./PROJECT_SCOPE.md) | Vision, MVP boundary, explicit non-goals, and long-term roadmap |
| [PRODUCT_REQUIREMENTS.md](./PRODUCT_REQUIREMENTS.md) | User journeys, functional & non-functional requirements, acceptance criteria |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System architecture, tech stack rationale, folder layout, ADRs, risks |
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | PostgreSQL schema, storage buckets, RLS policies, Edge Function contracts |
| [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) | Palette, typography, motion principles, responsive layout, screen map |
| [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) | Phased delivery plan, exit criteria, and open product decisions |
| [TESTING_STRATEGY.md](./TESTING_STRATEGY.md) | Unit, component, SQL/RLS, E2E, responsive, and accessibility testing |
| [SECURITY.md](./SECURITY.md) | Threat model, token design, EXIF stripping, privacy & upload protections |
| [AUDIT_REPORT.md](./AUDIT_REPORT.md) | Full engineering & security audit report for Phases 0–2 |
| [PHASE_2_DEPLOYMENT.md](./PHASE_2_DEPLOYMENT.md) | Cloud deployment & hardening runbook for Supabase + Edge Functions |
| [PHASE_3_PLAN.md](./PHASE_3_PLAN.md) | Blueprint for the vibrant interactive pixel-art village & Letter Reader |
| [CHANGELOG.md](./CHANGELOG.md) | Versioned project history |
| [AGENTS.md](./AGENTS.md) | Engineering standards and rules for coding agents |

## Planned Tech Stack (Summary)

- **Frontend:** React 19, TypeScript (strict), Vite, Tailwind CSS, React Router, Framer Motion, Lucide Icons, Zod
- **Image Processing:** Local client-side Canvas 2D + pure-TS projective homography + progressive edge detection (no external AI APIs; original preserved)
- **Interactive Experience:** Tactile React/SVG/Canvas2D workbench (`src/features/puzzle-lock/`, `src/features/desk-opening/`), procedural Web Audio foley (`src/domain/foley.ts`), and ambient `AtmosphereMat`. (Phaser 3 and the legacy pixel-art village are permanently retired.)
- **PWA:** `vite-plugin-pwa` (Workbox) + IndexedDB (`idb-keyval`) for offline unsent drafts
- **Backend:** Supabase (PostgreSQL + RLS, Auth, private Storage, Edge Functions)
- **Testing:** Vitest, Testing Library, Playwright
- **Hosting:** GitHub Pages (`.github/workflows/deploy-pages.yml`) + Supabase Cloud (PostgreSQL, Auth, private Storage, Edge Functions)

## Local Environment (Observed)

- OS: Windows
- Node.js: `v22.23.1`
- npm: `10.9.8`
- Git: `2.54.0.windows.1` (repository not yet initialized)
- Note: `pnpm`, `supabase`, and `vercel` CLIs are not globally installed (use `npm` and `npx` where needed).

## Getting Started (Phase 1)

```powershell
npm install
npm run dev
```

By default (without `.env.local`), the app runs in **local workspace mode** using browser IndexedDB so you can test letter creation, multi-page uploads, non-destructive cropping, and vintage paper treatments immediately with zero cloud setup.

To connect Supabase later, copy `.env.example` to `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, and apply `supabase/migrations/20261224000001_initial_schema.sql`.

### Verification Commands

- `npm run typecheck` — strict TypeScript check
- `npm run lint` — ESLint
- `npm run test` — Vitest unit & component tests
- `npm run build` — production build + PWA manifest & service worker
