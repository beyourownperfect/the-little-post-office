# Coding Agent Instructions (`AGENTS.md`)

Guidance for any AI coding agent or contributor working on **The Little Post Office**.

## Non-Negotiable Product Rules

1. **Never alter handwriting:** Never add AI rewriting, grammar checking, OCR re-typesetting, or synthetic handwriting replacement. Keep original photographs untouched and make all paper processing non-destructive and reversible.
2. **No social features or bloat:** No feeds, likes, followers, public profiles, ads, or analytics on letter contents.
3. **Recipient friction = respectful & tactile:** Recipients open letters with no account and no install. Everything on the letter desk that is done by hand, puzzles included, also works with a tap or a key. There are two puzzles only: the letter box and the music box. Neither holds a secret.
4. **No fake functionality:** Never ship placeholder buttons, simulated postal pickups, or claim features work without testing them.
5. **Security first:** Never expose `SUPABASE_SERVICE_ROLE_KEY` to client code, never make storage buckets public, never add `anon` table `SELECT` policies, never store raw delivery tokens in the DB, never cache signed letter URLs in the service worker, and never allow SVG uploads.

## Engineering Standards

- **TypeScript:** Strict mode (`strict: true`, `noUncheckedIndexedAccess: true`). Avoid `any`; validate external boundaries (env, JSONB, Edge Function payloads, local drafts) with **Zod**.
- **Separation of concerns:**
  - Pure business logic & schemas → `src/domain/` (no React/DOM imports where avoidable).
  - External I/O (Supabase, IndexedDB, Storage) → `src/services/`.
  - UI features → `src/features/<feature>/`.
  - Shared presentational primitives → `src/components/`.
  - The 3D desk and the puzzles are plain modules in `src/scenes/`. Their React shells live in `src/features/desk/`.
- **Minimal dependencies:** Justify every new package by bundle size, maintenance, and mobile impact before installing. Prefer native browser APIs (Canvas, Web Crypto, `navigator.share`, `createImageBitmap`) when sufficient.
- **Mobile-first & accessible:** Design at `360px` width first, use `dvh` for viewport heights, keep touch targets `>= 44×44px`, honor `prefers-reduced-motion`, test keyboard navigation and focus states.
- **Design restraint:** Follow [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md). Keep interfaces warm, calm, nostalgic, and uncluttered. Never substitute decorative handwriting fonts for actual handwritten images.
- **Error handling:** Handle camera denials, unsupported formats (HEIC), offline drops, edge-detection failures, and browsers without 3D gracefully with actionable messages and safe fallbacks.

## Workflow Discipline

- For each meaningful change:
  1. Keep changes small, focused, and cohesive.
  2. Write or update Vitest unit/component tests (and Playwright E2E tests for user journeys).
  3. Run typecheck, lint, tests, and build before claiming completion.
  4. Verify actual behavior — including mobile/tablet/desktop viewports for UI changes.
  5. Update relevant docs (especially `CHANGELOG.md` and any changed schema/architecture decisions).
  6. Make clean, atomic Git commits using Conventional Commits (`docs:`, `feat:`, `fix:`, `test:`, `refactor:`, `chore:`).
- On Windows PowerShell 5.1 environments, avoid bash-only chaining (`&&`/`||`) and check `$LASTEXITCODE`.
- Never commit `.env` files, personal photographs, or secrets.

## Communication Preferences

- **Proactively flag limitations & edge cases:** Whenever proposing or building a feature, explicitly call out practical trade-offs, technical limitations, mobile/touch ergonomic edge cases (e.g., hit target sizes, zoom/resolution loss, performance, asset weight), and security/privacy gotchas before or as we build so the user stays informed.

## Verification Commands

- `npm run typecheck`
- `npm run lint`
- `npm run test`
- `npm run build`
- `npm run test:e2e`
