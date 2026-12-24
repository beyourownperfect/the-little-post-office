# Application Audit Report (Phases 0–2)

**Date:** 2026-12-24  
**Scope:** Full codebase built through Phase 2 (`984c99c` → `5cca1b9` + audit fixes)  
**Environment:** Windows, Node `v22.23.1` (`win32-ia32`), npm `10.9.8`

## 1. Executive Summary

The application is cleanly structured, strictly typed, free of secret leaks or XSS sinks, and passes all static checks, unit tests, production PWA builds, and live desktop/mobile browser journeys. **3 real improvements** were caught and fixed during this audit; **4 non-blocking hardening items** are documented for Phase 3/4 and production deployment.

## 2. Verification Matrix (Post-Fix)

| Check | Result |
| --- | --- |
| `npm run typecheck` (`tsc --noEmit`) | **PASS** — 0 errors (`strict: true`, `noUncheckedIndexedAccess: true`) |
| `npm run lint` (`eslint .`) | **PASS** — 0 errors, 0 warnings |
| `npm run test` (`vitest run`) | **PASS** — 9/9 test files, **27/27 tests** |
| `npm run build` (`tsc -b && vite build`) | **PASS** — 0 Vite chunk warnings, PWA `dist/sw.js` + manifest generated |
| Secret/hygiene scan (`src/`, `supabase/`, `git ls-files`) | **PASS** — zero `.env` files, personal photos, `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `console.log`, `TODO`, or `any` |
| Desktop (`1280×800`) & Mobile (`375×812`) live checks | **PASS** — zero console errors, zero horizontal overflow across Home, Letters, Pages, Editor, Envelope, Send, Details, Recipient |

## 3. Security & Privacy Audit

| Area | Status | Notes |
| --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` exposure | **PASS** | Exists strictly in server-side Deno Edge Functions (`supabase/functions/`), never in `src/` |
| Storage bucket visibility | **PASS** | `letter-originals` & `letter-pages` created `public = false`, owner-only prefix RLS |
| Anonymous database access | **PASS** | Zero `anon` RLS policies on all 6 tables |
| Plaintext delivery tokens | **PASS** | Never stored in DB or IndexedDB — SHA-256 hash for lookup + AES-256-GCM ciphertext (IV per token) |
| Recipient access to uncropped originals | **PASS** | `resolve-delivery` & local resolver return `processed_image_path` / `processedUrl` only |
| Token enumeration protection | **PASS** | Uniform HTTP `404 { "error": "letter_unavailable" }` for missing, malformed, revoked, expired, or draft links |
| EXIF GPS leakage | **PASS** | Canvas re-encoding in `imagePipeline.ts` strips all EXIF/IPTC/XMP metadata from processed images |
| Malicious uploads (SVG, spoofed MIME) | **PASS** | Strict JPEG/PNG/WebP allowlist + magic-byte signature verification + 15 MB & 10,000 px guards |
| Service worker caching | **PASS** | Workbox `runtimeCaching` enforces `NetworkOnly` for `*.supabase.co` and `/l/*` |
| Search engine indexing | **PASS** | `robots.txt` disallows `/l/`, `/letters`, `/settings`; `_headers` sets `X-Robots-Tag: noindex`; `RecipientLetterPage` injects `<meta name="robots" content="noindex, nofollow">` |
| Production dependency audit (`npm audit --omit=dev`) | **OPEN (Medium)** | `zod <4.6.6` high advisory (`GHSA-mrhx-c7xc-m3w5` — memory exhaustion on huge collections). Requires major upgrade to Zod v4; tracked for Phase 4. |
| Edge Function CORS & rate limiting | **OPEN (Hardening)** | Edge Functions currently send `Access-Control-Allow-Origin: *`. Lock to production origin via `ALLOWED_ORIGIN` env var and add platform rate limiting before public production launch (see [PHASE_2_DEPLOYMENT.md](./PHASE_2_DEPLOYMENT.md)). |

## 4. Fixes Applied During Audit

1. **Bundle code-splitting (`vite.config.ts`):** Split `react-vendor` (`18.19 kB` gz) and `supabase-vendor` (`60.88 kB` gz) out of the app bundle (`117.77 kB` gz), eliminating Vite's >500 kB chunk warning.
   - *Before:* single `700.38 kB` (`195.98 kB` gz) JS bundle.
   - *After:* `415.41 kB` (`117.77 kB` gz) app + `51.79 kB` React + `232.82 kB` Supabase.
2. **Cross-origin image downloads (`RecipientLetterPage.tsx`):** Replaced raw `<a download>` (which browsers ignore for cross-origin Supabase signed URLs) with a Blob fetch-and-download helper that derives the true file extension and falls back to opening safely in a new tab (`noopener,noreferrer`).
3. **Dead ternary cleanup (`EnvelopePackagingPage.tsx`):** Simplified `handleSave(skipToSend)` since both actions seal and proceed to `/letters/:id/send`.

## 5. Known Limitations & Tracked Backlog (Phase 3 / Phase 4)

- **Local workspace mode:** Without `.env.local`, letters and share links stay inside browser IndexedDB (cross-device links require connecting Supabase via [PHASE_2_DEPLOYMENT.md](./PHASE_2_DEPLOYMENT.md)).
- **Native confirm dialogs:** `MyLettersPage`, `LetterPagesPage`, and `LetterDetailsPage` currently use `window.confirm` for destructive actions — replace with accessible custom parchment modals in Phase 4.
- **Auto paper-edge detector:** Works cleanly on high-contrast rectangular sheets; slightly insets margins on strongly skewed trapezoids (manual 4-corner handles handle it accurately).
- **Zod v4 migration:** Schedule in Phase 4 to resolve `GHSA-mrhx-c7xc-m3w5` cleanly without rushing a breaking major upgrade.
- **Route-level lazy loading:** Lazy-load `ProcessPageEditor`, `EnvelopePackagingPage`, and the upcoming Phaser 3 `village/` module in Phase 3 to keep initial mobile download even lighter.
- **Phase 2 Cloud E2E Tests:** Live Supabase RLS isolation tests (`pgTAP` or SQL script) and Edge Function HTTP tests should run immediately after attaching the Supabase project.
