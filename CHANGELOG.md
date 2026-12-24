# Changelog

All notable changes to **The Little Post Office** will be documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Semantic Versioning.

## [Unreleased]

### Phase 1 — Functional Core Application (2026-12-24)
#### Added
- Scaffolded React 19 + TypeScript (strict, `noUncheckedIndexedAccess`) + Vite 6 + Tailwind CSS v3 (chosen for pure-JS cross-architecture compatibility including 32-bit Windows Node `win32-ia32`) + React Router v7 + Zod + Vitest + Testing Library + `vite-plugin-pwa` (Workbox configured with `NetworkOnly` for Supabase API and `/l/*` routes).
- Added GitHub Actions CI workflow (`.github/workflows/ci.yml`), security headers (`public/_headers`), `public/robots.txt`, and PNG PWA icons (`192×192`, `512×512`).
- Created production-ready Supabase configuration (`supabase/config.toml` with invite-only `enable_signup = false`) and initial migration (`supabase/migrations/20261224000001_initial_schema.sql`) covering `profiles`, `letters`, `letter_pages`, `envelopes`, `delivery_links` (SHA-256 hash + AES-GCM ciphertext fields, default non-expiring), minimal `letter_events`, private-only storage buckets (`letter-originals`, `letter-pages`), strict owner-only RLS with zero `anon` policies, and atomic `reorder_letter_pages` RPC.
- Added pure domain modules in `src/domain/`: letter schemas/status labels, strict image validation (JPEG/PNG/WebP + magic-byte signature verification, SVG rejection, HEIC guidance, page limits), non-destructive `ProcessingConfig` & 5 vintage presets + undo/redo history, pure-TS projective homography solver, and progressive paper-boundary detector.
- Added repository abstraction (`src/services/letterRepository.ts`) supporting both immediate **local-first IndexedDB mode** (with zero backend credentials) and **Supabase mode** when `.env.local` is configured.
- Built warm parchment UI screens: AppShell, Home, passwordless invite-only Sign In, My Letters library, Create Letter, Multi-page Upload & Ordering (camera capture + gallery + drag-and-drop + move/replace/remove), non-destructive Image Processor (Crop & Align with 4-corner touch/keyboard handles + auto-detect + 90° rotation, Paper Finish with 5 presets + sliders + Compare Original + Undo/Redo + Restore Original + automatic EXIF stripping on Canvas export), and Basic Settings.
- Added 18 unit & component tests across domain logic and UI primitives.

#### Fixed
- Replaced Tailwind v3 incompatible CSS-variable opacity utilities (`bg-[var(--color-...)]/80`) with explicit hex opacity classes so the `Page 1` badge, sticky header, `Original` overlay pill, and swatch borders render with proper contrast.

#### Changed
- Updated Phase 0 docs (`IMPLEMENTATION_PLAN.md`, `DATABASE_SCHEMA.md`, `SECURITY.md`, `DESIGN_SYSTEM.md`) with confirmed product decisions: passwordless invite-only auth, AES-GCM encrypted re-copy token support alongside SHA-256 hash, `allow_download` default `true`, non-expiring keepsake share links, and vibrant saturated pixel-art village with optional playful interactivity.

### Phase 0 — Architecture & Planning (2026-12-24)
#### Added
- Inspected empty workspace and verified local toolchain (`Node v22.23.1`, `npm 10.9.8`, `Git 2.54.0`, `Python 3.14.6`).
- Created full Phase 0 foundation documentation:
  - `README.md`
  - `PROJECT_SCOPE.md`
  - `PRODUCT_REQUIREMENTS.md`
  - `ARCHITECTURE.md`
  - `DATABASE_SCHEMA.md`
  - `DESIGN_SYSTEM.md`
  - `IMPLEMENTATION_PLAN.md`
  - `TESTING_STRATEGY.md`
  - `SECURITY.md`
  - `CHANGELOG.md`
  - `AGENTS.md`
