# Changelog

All notable changes to **The Little Post Office** will be documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Semantic Versioning.

## [Unreleased]

### Real Paper Textures — Parchment, Tri-Fold & Crumpled Overlays (2026-12-25)
#### Added
- Added 3 lightweight blank WebP paper textures in `public/textures/` (`parchment.webp` `43 kB`, `trifold.webp` `9 kB`, `crumpled.webp` `25 kB` — `78 kB` total), precached by Workbox (`globPatterns` includes `webp`) for instant first-load offline use alongside `CacheFirst`.
- Added ink-preserving multiply-blend paper texture overlay in `src/services/imagePipeline.ts` (auto-rotates `90°` on landscape pages, protects dark/colored handwriting via luminance masking, defaults to `none` for legacy configs).
- Added texture selector thumbnails and intensity slider in `src/features/image-processor/ProcessPageEditor.tsx` with graceful offline fallback notice and automatic retry (no negative-caching on transient load failures).
- Applied subtle parchment backdrop via subpath-safe CSS variable (`--paper-texture-parchment` in `src/main.tsx` and `.paper-surface` in `src/styles/index.css`) and embedded inline `parchment.webp` data URI inside offline archival `.html` exports (`src/domain/keepsakeExport.ts`).
- Split `lucide-react` and `zod` into `ui-vendor` chunk in `vite.config.ts` to eliminate the >500 kB raw bundle notice.
- Added unit tests in `src/services/__tests__/imagePipeline.test.ts` and texture config tests in `src/domain/__tests__/processing.test.ts`.

### The Quiet Desk — Hold-to-Seal, Custom Occasion Tags, Twine Bundles & One-Shot Echo (2026-12-25)
#### Added
- **Hold-to-seal wax stamp** (`src/features/envelope/HoldToSealButton.tsx`): physical `1.2s` press-and-hold brass ring fill on Step 4 of the sealing ritual with accessible keyboard/reduced-motion/tap fallback.
- **Custom occasion tags & optional blank keepsake note:** senders can tag letters with any custom event (e.g., *Durga Puja*, *Christmas*, *Annual Fest*) and optionally add a short plain note about a tucked keepsake (`keepsakeNote` / `eventTag` on `EnvelopeConfig`, zero preset taglines).
- **Seasonal volumes, occasion grouping & twine-tied bundles** (`src/domain/volumes.ts`, `KeepsakeBoxPage.tsx`, `MyLettersPage.tsx`): organize letters by calendar season (*Winter 2026*, *Autumn 2026*), custom occasion tags, or person (stacked twine-tied bundles that expand on tap).
- **Private pencil notes & custom occasion tags inside Keepsake Box:** recipients can annotate kept letters privately (`personalNote` / `eventTag` synced via `saved_keepsakes` with explicit `UPDATE` RLS policy).
- **Quiet keepsake dish** (`src/components/KeepsakeDish.tsx`) displaying botanicals and wax colors from real letters/keepsakes with zero counters or clutter.
- **Writer-controlled one-shot recipient echo:** `allowEcho` toggle during packaging (default `true`), `send-letter-echo` Edge Function (atomic `WHERE recipient_echo IS NULL` one-shot guard, `verify_jwt: false`, max 160 chars, uniform `404` on invalid tokens), quiet `Leave a line back` input in `LetterReader`, and read-only display in `LetterDetailsPage`.
- Plain archival library-stamp colophon in offline `.html` keepsake exports (`src/domain/keepsakeExport.ts`).
- Supabase migration `supabase/migrations/20261225000002_quiet_desk_story.sql` plus unit tests in `src/domain/__tests__/volumes.test.ts`.

### Assemble with Care Redesign — Tactile Workbench, Puzzle Locks & Keepsake Box (2026-12-25)
#### Changed
- Retired Phaser 3 and the legacy pixel-art village (`src/features/village/`, `EnvelopeOpeningSequence.tsx`), removing ~1.5 MB from optional chunks and keeping the PWA precache fast (`814.68 KiB` with zero chunk warnings).
- Refreshed the visual system to a warm walnut & sewn evergreen pine baize workbench (`src/styles/tokens.css`, `src/styles/index.css`) with subtle winter-hearth atmosphere (`AtmosphereMat.tsx` Canvas2D snow/rain/dust respecting `prefers-reduced-motion`).
- Opened sender sign-ups (`shouldCreateUser: true` in `authService.ts`, updated `SignInPage.tsx` copy) so anyone can create an account to write and keep private letters — still zero social features, feeds, or ads.
- Upgraded `MyLettersPage.tsx` into a 3-compartment walnut drawer (*On the Desk*, *In Transit*, *Keepsakes*) and replaced browser `window.confirm` dialogs in `MyLettersPage.tsx`, `LetterDetailsPage.tsx`, and `LetterPagesPage.tsx` with a warm vellum `<ConfirmDialog />`.
- Upgraded `EnvelopePackagingPage.tsx` and `SendLetterPage.tsx` with atmosphere mood, tucked botanical keepsake, optional P.S. note, optional puzzle lock setup, Evening Post scheduling (`scheduledDeliveryAt`), mindful sealing ritual, and separate WhatsApp whisper clue/code sharing.
- Updated `HomePage.tsx` with a live zero-sign-in `SampleParcelDemo` (break wax seal, pull letter, fluttering dried orange keepsake).
- Renamed seal display labels (`Emerald Leaf` → `Pine Leaf`, `Oxblood Quill` → `Cranberry Quill`).

#### Added
- Procedural Web Audio foley engine (`src/domain/foley.ts`) **on by default** after first user gesture, with a persistent mute toggle (`lpo:foley_muted`) in `AppShell`.
- Tactile *Assemble with Care*–inspired puzzle locks (`src/features/puzzle-lock/`): `BrassDialLock` (4-digit tumbler dial), `TypewriterWordLock` (secret word cipher), and `MendedSealPuzzle` (6-piece wax medallion), backed by salted PBKDF2-SHA256 (`100_000` iterations) hashing, constant-time checks, and escalating cooldowns (`5` wrong → `60s`, `10` → `300s`).
- Tabletop opening workbench (`src/features/desk-opening/LetterOpeningWorkbench.tsx`) with brass letter opener slit, keepsake tweezers lift, drag-to-pull letter, and `InTransitCubby.tsx` for scheduled Evening Post arrivals.
- 6 inline SVG botanical keepsake emblems (`src/components/KeepsakeEmblem.tsx`).
- Upgraded `LetterReader.tsx` with a draggable optical `2×` brass magnifying loupe, `scroll`/`stack` view toggle, P.S. slip, Keepsake Box save button, and offline self-contained archival `.html` backup export (`src/domain/keepsakeExport.ts`).
- Zero-account Keepsake Box (`/box`, `src/features/keepsakes/KeepsakeBoxPage.tsx` & `src/services/keepsakeService.ts`) backed by IndexedDB with optional Supabase `saved_keepsakes` sync when signed in.
- Supabase migration `supabase/migrations/20261225000001_locks_keepsakes_mood.sql` and Edge Functions update (`unlock-delivery` v1, `resolve-delivery` v3, `manage-delivery-link` v3), keeping zero leaked image URLs/titles/notes when locked or in transit.
- Added `src/domain/__tests__/lock.test.ts` and updated `RecipientExperience.test.tsx` and `EnvelopePreview.test.tsx` (11/11 test files, 37/37 tests).

### Phase 3 — Vibrant Interactive Pixel-Art Village & Letter Reader (2026-12-24)
#### Added
- Installed `phaser` strictly isolated inside `src/features/village/` and lazy-loaded via `React.lazy()` so sender studio and direct-open recipients never download it (`VillageExperience-*.js` excluded from initial PWA precache; precache stays at `741.13 KiB`).
- Built original saturated 16-bit countryside village (`src/features/village/PostOfficeScene.ts`, `VillageExperience.tsx`): cobalt sky, drifting pixel clouds, glowing sun, emerald meadows, cobblestone lane, terracotta-roofed `POST` cottage with colorful bunting, glowing windows, wooden fences, trees, vivid flower beds, crimson mailbox with bobbing wax-sealed envelope, and animated pixel traveler.
- Added 6 optional playful village interactions: sleepy orange tabby cat (hearts + purr chirp), brass post-office bell (swing + chime + notes), marigold/poppy/lavender flower beds (petal bursts), 2 toggleable golden lanterns, wooden welcome signpost, and `X/6 village moments` discovery pill, plus Web Audio SFX (`villageSound.ts`) with mute toggle.
- Added accessible desktop (`WASD` / `Arrow` + `Space` / `Enter`) and mobile touch D-pad + contextual action button controls, `VillageErrorBoundary`, 6-second load timeout fallback, and `prefers-reduced-motion` awareness.
- Added `EnvelopeOpeningSequence.tsx` (tap wax seal → crack → 3D flap lift → letter paper rise/unfold, with `Skip animation`).
- Upgraded `LetterReader.tsx` with Heritage Postal Desk framing, Canva-inspired brass filigree corner-dot border, smooth multi-page scroll with page indicator & jump buttons, zoom (`75%–250%`, double-click zoom, reset), fullscreen toggle, and cross-origin Blob download.
- Added 3 unit/component tests for opening sequence skip, reader zoom controls, and conditional download toggle (30/30 total tests passing).

### Audit, Bundle Optimization & Phase 2/3 Docs (2026-12-24)
#### Added
- `AUDIT_REPORT.md` documenting security, privacy, dependency, bundle, and UX audit of Phases 0–2.
- `PHASE_2_DEPLOYMENT.md` runbook for connecting Supabase Cloud, invite-only auth, `DELIVERY_LINK_ENCRYPTION_KEY`, deploying Edge Functions, and production hardening.
- `PHASE_3_PLAN.md` blueprint for the vibrant saturated interactive pixel-art village (Phaser 3 isolated chunk), optional playful interactions, wax-seal opening animation, and zoomable Letter Reader.

#### Changed
- Split Vite production bundle into `react-vendor` (`18.19 kB` gz), `supabase-vendor` (`60.88 kB` gz), and app chunk (`117.77 kB` gz), removing the >500 kB chunk warning.
- Upgraded recipient page download in `RecipientLetterPage.tsx` to Blob-fetch download (fixes cross-origin Supabase signed URL downloads) with safe new-tab fallback.
- Cleaned up redundant ternary inside `EnvelopePackagingPage.tsx`.

### Phase 2 — Envelope Packaging & Private Delivery (2026-12-24)
#### Added
- Added vintage correspondence domain catalogs (`src/domain/envelope.ts`): 6 envelope themes (`Par Avion Airmail`, `Cotton Vellum`, `Aged Kraft Parcel`, `Heritage Emerald`, `Midnight Indigo`, `Registered Mail`), 6 illustrated postage stamps, and 6 glossy wax seal styles with Zod validation.
- Added cryptographic delivery token utilities (`src/domain/token.ts`) generating 256-bit CSPRNG URL-safe tokens + SHA-256 hex digests, and share link builders (`src/domain/delivery.ts`) for Copy, native `navigator.share`, WhatsApp, Telegram, and `mailto:`.
- Added live interactive `<EnvelopePreview />` component with triangular flap fold, diagonal airmail stripes / Registered `R` badge, brass filigree corner-dot frame, circular postmark cancellation, dashed postage stamp, and 3D-shaded embossed wax seal.
- Added sender packaging & delivery screens: `EnvelopePackagingPage` (`/letters/:id/envelope`), `SendLetterPage` (`/letters/:id/send`), `LetterDetailsPage` (`/letters/:id` with postmark history, re-copy active link, link rotation, revocation, and full deletion).
- Added Phase 2 recipient arrival & reading route (`/l/:token`, `RecipientLetterPage`) with zero account required, `noindex, nofollow` meta injection, uniform `letter_unavailable` state for invalid/revoked links, conditional download link, and `read` status event.
- Added unified `deliveryService.ts` supporting both **local-first encrypted mode** (non-extractable Web Crypto AES-256-GCM key in IndexedDB + SHA-256 hash — never plaintext!) and **Supabase Edge Function mode**.
- Added 3 Supabase Edge Functions: `_shared/crypto.ts`, `manage-delivery-link` (authenticated sender `issue`/`get`/`revoke` with AES-256-GCM encrypted re-copy), `resolve-delivery` (unauthenticated recipient resolver minting 30-min signed URLs for `processed_image_path` only + deduplicated `opened` event), and `record-letter-event` (single `read` transition).
- Added 9 new Phase 2 unit & component tests (27/27 total tests passing).

### Heritage Postal Desk Redesign — Canva-Inspired Theme (2026-12-24)
#### Changed
- Used connected Canva plugin to generate a 3-slide vintage correspondence design board ([The Little Post Office — Vintage Correspondence Board](https://www.canva.com/d/k4gAGLeBgDeK7tx)) and desk flat-lay mood image (`MAHeooqzybc`).
- Replaced the pale cream/terracotta theme across the entire app, `DESIGN_SYSTEM.md`, `index.html`, `vite.config.ts` manifest, and PWA icons with the **Heritage Postal Desk** palette: Bottle Green (`#0C251D` / `#162E25`), Emerald Velvet (`#123328`), Cotton Rag Vellum (`#F5E9D0` / `#FBF4E4`), Oxblood Crimson Sealing Wax (`#8E1B22`), Par Avion Cobalt (`#1B4B84`), and Burnished Brass (`#C49A48`).
- Switched postmark monospace font to `Courier Prime` for authentic typewriter/postmark character.
- Added tactile CSS vintage postal details: diagonal `.airmail-stripe` ribbons, dashed `.stamp-frame` postage stamps, hairline `.brass-rule` dividers, and the `.brass-filigree-frame` corner-dot stationery frame from Canva Slide 2 on the Home screen envelope preview.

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
