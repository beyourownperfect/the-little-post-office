# Technical Architecture

## 1. Architectural Style

**Modular Monolith (Single Responsive PWA + Thin Serverless Backend)**

- One TypeScript/React frontend deployed as static assets + service worker.
- One Supabase project providing PostgreSQL (with RLS), Auth, private Storage, and two small Deno Edge Functions for unauthenticated recipient delivery.
- Zero separate Python/Node server to host, scale, or patch in MVP.

## 2. System Context Diagram

```mermaid
flowchart LR
    Sender["Sender Device (PWA: Mobile / Desktop)"]
    Recipient["Recipient Browser (No Account)"]
    CDN["Static Host (Cloudflare Pages / Vercel)"]
    Auth["Supabase Auth (Email OTP / Magic Link)"]
    DB["Supabase PostgreSQL (Strict RLS)"]
    Storage["Supabase Private Storage (letter-originals, letter-pages)"]
    Edge["Supabase Edge Functions (resolve-delivery, record-letter-event)"]

    Sender -- "Loads app shell" --> CDN
    Sender -- "Sign in / JWT" --> Auth
    Sender -- "CRUD own letters & envelopes (RLS)" --> DB
    Sender -- "Upload original + processed (private)" --> Storage
    Sender -- "Local draft backup" --> IDB[("IndexedDB")]

    Recipient -- "Loads /l/:token shell" --> CDN
    Recipient -- "POST token (JSON body)" --> Edge
    Edge -- "SHA-256 hash lookup (service_role)" --> DB
    Edge -- "Mint short-lived signed URLs (processed only)" --> Storage
    Edge -- "Envelope metadata + signed URLs" --> Recipient
    Recipient -- "Fetch processed images" --> Storage
```

## 3. Recommended Technology Stack & Rationale

| Layer | Choice | Rationale | Alternatives Considered |
| --- | --- | --- | --- |
| Build & Bundler | **Vite 6** | Fast HMR, clean code-splitting, mature `vite-plugin-pwa`, minimal config | Next.js (unnecessary SSR complexity for a private SPA/PWA) |
| UI Framework | **React 19 + TypeScript (strict)** | Mature ecosystem, strong typing, excellent mobile/PWA support | SvelteKit / Vue |
| Routing | **React Router v7** | Clean route-based code splitting | TanStack Router |
| Letter desk | **three.js** (lazy import) and SVG | Bending paper, light and shadow, dragging by hand. Loaded only with the desk or the music box | Phaser, retired; a 2D canvas |
| Styling | **Tailwind CSS v3** + CSS custom properties | Fast responsive design, easy semantic design tokens for vintage palette, zero runtime CSS overhead | CSS Modules only (more boilerplate for responsive utilities) |
| Icons | **Lucide React** | Clean, lightweight, tree-shakable line icons that pair well with serif stationery aesthetic | Custom SVGs everywhere (reserve custom SVGs for stamps, wax seals, envelopes) |
| UI Motion | **Motion (`framer-motion`)** | Smooth physics-based envelope open, flap lift, unfold, and reduced-motion hooks (`useReducedMotion`) | Pure CSS keyframes (harder to orchestrate sequenced multi-step reveals & gestures) |
| Validation | **Zod** | Single source of truth for runtime validation & TS types across forms, `processing_config`, and Edge Function payloads | Manual guards (error-prone) |
| Draft Persistence | **`idb-keyval`** (~600 B) | Reliable async IndexedDB storage for unsent photo blobs & letter drafts when offline | `localStorage` (5 MB limit, synchronous, cannot store blobs cleanly) |
| Image Processing | **Pure TS + Canvas 2D + Projective Homography** (progressive edge detection in Web Worker) | Zero external AI, zero upload leakage, tiny bundle (<20 KB), fast on mobile, automatic EXIF stripping. Benchmark before adding OpenCV.js WASM (~8 MB). | Upfront OpenCV.js (heavy mobile download; keep as Phase 1 opt-in fallback if pure-TS edge detection falls short) |
| Backend | **Supabase** (Postgres + Auth + Storage + Edge Functions) | Integrated RLS, private buckets, signed URLs, Deno Edge Functions, generous free tier, zero server ops | Firebase (weaker relational model for letters/pages/envelopes/events); custom Express API (extra hosting/ops burden) |
| PWA | **`vite-plugin-pwa`** (Workbox) | Easy manifest + service worker generation with granular runtime caching rules | Hand-rolled SW (easy to introduce caching security bugs) |
| Tests | **Vitest + Testing Library + Playwright** | Fast unit tests + real cross-viewport browser E2E testing | Cypress (heavier, weaker multi-browser mobile emulation) |
| Hosting | **Cloudflare Pages** (recommended) or **Vercel** | Global CDN (fast in India), free tier, custom security headers (`_headers` / `vercel.json`), preview deploys | Self-hosted VPS (unnecessary maintenance) |

## 4. Folder Structure

```text
post-office-me/
├── .github/
│   └── workflows/
│       └── ci.yml                  # Typecheck, lint, unit tests, production build (Phase 1)
├── public/
│   ├── icons/                      # PWA icons (192, 512, maskable, apple-touch-icon)
│   ├── robots.txt                  # Disallow /l/
│   └── _headers                    # Security headers (Referrer-Policy, X-Robots-Tag, CSP)
├── supabase/
│   ├── config.toml
│   ├── migrations/                 # Timestamped SQL migrations (schema, RLS, indexes)
│   ├── functions/
│   │   ├── _shared/                # Token hashing, CORS, Zod schemas, response helpers
│   │   ├── resolve-delivery/       # Validates token hash, logs open, returns signed URLs
│   │   └── record-letter-event/    # Validates token hash, records minimal read event
│   └── tests/                      # RLS & database verification scripts
├── src/
│   ├── app/
│   │   ├── App.tsx                 # Providers, error boundary, router host
│   │   └── config.ts               # Typed env parsing (Zod)
│   ├── domain/                     # Pure TS business logic & types (no React imports)
│   │   ├── letter.ts               # Letter types, status transitions, invariants
│   │   ├── page.ts                 # Page ordering helpers, file validation, upload limits
│   │   ├── envelope.ts             # Stamps, papers, keepsakes, puzzles
│   │   ├── processing.ts           # ProcessingConfig schema, presets, undo/redo reducer
│   │   ├── token.ts                # CSPRNG token generation & SHA-256 hashing helpers
│   │   └── delivery.ts             # Share link builder (native, WhatsApp, Telegram, mailto)
│   ├── services/                   # Infrastructure adapters (swappable for tests)
│   │   ├── supabase.ts             # Typed Supabase client
│   │   ├── authService.ts
│   │   ├── letterRepository.ts     # Letters, pages, envelopes, events CRUD
│   │   ├── storageService.ts       # Private bucket upload/download/delete
│   │   ├── deliveryService.ts      # Invokes Edge Functions for recipients
│   │   └── draftStore.ts           # IndexedDB offline draft persistence
│   ├── features/
│   │   ├── auth/                   # Sign-in page, auth guard, session hook
│   │   ├── home/                   # Landing / Home screen ("Write a letter")
│   │   ├── letters/                # My Letters library, Letter Details, revoke/delete
│   │   ├── composer/               # Create letter wizard, page uploader, ordering
│   │   ├── image-processor/        # Canvas pipeline, homography, worker edge detect, crop UI
│   │   ├── desk/                   # React shells for the letter desk, puzzles and close view
│   │   ├── envelope/               # Packing page, details form, envelope picture
│   │   ├── recipient/              # Opening a delivered letter, plain page reader
│   │   └── settings/               # Sender display name, privacy summary
│   ├── scenes/                     # The 3D desk, music box, letter box, stamps and sounds
│   ├── components/                 # Shared presentational UI primitives (Button, Card, Dialog, Toast)
│   ├── styles/
│   │   ├── tokens.css              # Palette, spacing, typography, elevation tokens
│   │   └── index.css               # Tailwind import + base stationery styles
│   └── main.tsx
├── tests/
│   └── fixtures/                   # Synthetic test letter photos (never personal letters)
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── *.md                            # Phase 0 project docs
```

## 5. Key Architectural Decision Records (ADRs)

### ADR-001: Client-side Non-Destructive Image Processing
- **Decision:** Run perspective correction, illumination flattening, vintage paper textures, and EXIF stripping entirely in the browser using Canvas 2D + pure-TS projective homography, keeping the original untouched in `letter-originals` and storing parameters in `processing_config`.
- **Consequence:** Zero external AI leakage, instant live preview, zero GPU server cost, full reversibility. Auto-edge detection will be benchmarked using a lightweight Web Worker algorithm before deciding whether an optional lazy OpenCV.js WASM chunk is justified.

### ADR-002: Edge Function Gate for Unauthenticated Recipients
- **Decision:** Do not expose any anonymous `SELECT` policies on database tables or public storage buckets. Recipients interact strictly through `resolve-delivery` and `record-letter-event` Edge Functions that verify `SHA-256(token)` server-side and return short-lived signed URLs for `processed_image_path` only.
- **Consequence:** Database contents, `original_image_path`, storage paths, and token enumerations are completely sealed from anonymous callers.


### ADR-003: The Desk Is Never the Only Way
- **Decision:** Scenes are plain modules in `src/scenes/`, imported when needed. If a browser cannot draw 3D, senders get the packing form and recipients get plain pages.
- **Consequence:** A graphics failure never prevents sending or reading a letter.

### ADR-004: URL Path Token + POST Body Resolution
- **Decision:** Share URLs use `/l/:token` (clean, reliable on WhatsApp/Telegram) with `Referrer-Policy: no-referrer` and `noindex, nofollow`. When calling Supabase Edge Functions, the client sends the token inside the JSON `POST` body — never as a query parameter.
- **Consequence:** Minimizes token exposure in API logs, referrer headers, and crawlers while maintaining pleasant shareable links.

### ADR-005: No Private Letter Caching in Service Worker
- **Decision:** Workbox caches only the app shell, fonts, icons, and the desk's textures and sounds. Supabase REST, Edge Functions, and signed Storage URLs use `NetworkOnly`.
- **Consequence:** Prevents stale revoked letters or private correspondence from persisting silently in browser Cache Storage on shared devices.

### ADR-006: Clean Local Repository Pattern for Testability
- **Decision:** Keep all Supabase calls inside `src/services/` behind typed interfaces.
- **Consequence:** Domain logic and UI flows can be unit-tested cleanly without hitting live infrastructure.

## 6. Technical Risks & Mitigations

| Risk | Severity | Mitigation |
| --- | --- | --- |
| **Auto paper-edge detection fails on cluttered/low-contrast surfaces (bedsheets, wood grain)** | High | Never rely blindly on auto-detection. Ship a rock-solid, touch-friendly 4-corner manual cropper with loupe first; treat auto-detect as a helpful starting guess the user can tweak. |
| **Vintage filter harms handwriting legibility (faint pencil / blue gel pen)** | High | Apply paper tinting/vignette using blend strategies that preserve dark ink luminance; show side-by-side Original comparison; keep *Original Clean* preset default-adjacent; enforce non-destructive rollback. |
| **iPhone HEIC uploads fail to decode in Chrome/Windows/Android** | Medium | Detect unsupported MIME/extension early with friendly guidance ("Please export as JPEG or change Camera format"). Evaluate lazy `heic2any` only if user testing shows real friction. |
| **Large phone photos (8–15 MB) cause mobile memory crashes or slow uploads** | Medium | Decode using `createImageBitmap` with size guards, downscale processing working canvas cleanly (e.g., max 2200 px long edge for processed output), release object URLs promptly (`revokeObjectURL`), and process one page at a time. |
| **WhatsApp/Telegram in-app browser quirks (viewport height `100vh`, download, clipboard, WebGL)** | Medium | Use `dvh` units instead of `vh`, provide fallback copy-text box when Clipboard API is blocked, test inside mobile WebViews, ensure graceful canvas/static fallback. |
| **Link leaks or unwanted indexing** | High | 256-bit CSPRNG tokens, SHA-256 hash-only DB storage, `robots.txt` + `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`, instant revocation, short-lived signed URLs. |
| **Orphaned storage files on failed upload or deleted letter** | Low–Medium | Clean up storage objects on delete via server-side/Edge Function or verified client sequence + periodic orphan check query documented in ops runbook. |
| **Free-tier Supabase pausing after inactivity** | Low | Note Supabase free-tier inactivity policy for a personal occasional-use project; document backup/export strategy and keep periodic health check reminder in ops notes. |
| **Share link cannot be re-copied after tab closes (hash-only storage)** | Product UX | Surface clear UX on Send Confirmation + one-click "Issue new link" (revoking old one) on Letter Details. Confirm preference with user before Phase 2. |

## 7. Hosting & Deployment Plan

- **Frontend:** Cloudflare Pages (recommended for global edge latency + generous bandwidth) or Vercel. Include security headers (`_headers` or `vercel.json`) and SPA fallback rewrite to `index.html`.
- **Backend:** Supabase project (Mumbai `ap-south-1` region ideal for India latency), SQL migrations checked into `supabase/migrations/`, Edge Functions deployed via `npx supabase functions deploy`.
- **Environments:** Local (`.env.local`, never committed) → Production. Optional Staging Supabase branch/project when needed.
