# Implementation Plan

A phased roadmap delivering working, tested, deployable increments. **No phase starts until the previous phase's exit criteria are met.**

## Phase 0: Product & Architecture Preparation ✅ (Current)
- Inspect empty repository and local tooling environment.
- Draft core documentation foundation (`README`, `PROJECT_SCOPE`, `PRODUCT_REQUIREMENTS`, `ARCHITECTURE`, `DATABASE_SCHEMA`, `DESIGN_SYSTEM`, `IMPLEMENTATION_PLAN`, `TESTING_STRATEGY`, `SECURITY`, `CHANGELOG`, `AGENTS`).
- Present architecture review and resolve key clarifying decisions with the user.
- **Exit Criteria:** User confirms architecture & open decisions below; Git repo initialized (`git init`) with initial Phase 0 docs commit.

## Phase 1: Functional Core Application (Sender Studio)
**Goal:** Sender can sign in, photograph/upload multiple handwritten pages, crop/perspective-correct/age them non-destructively, and save a draft letter.
1. Scaffold Vite + React 19 + TypeScript (strict) + Tailwind v4 + React Router + Zod + Vitest + Playwright + ESLint/Prettier + GitHub Actions CI.
2. Design tokens (`tokens.css`), typography, responsive shell, shared UI primitives, PWA manifest foundation.
3. Supabase migrations (`profiles`, `letters`, `letter_pages`, `envelopes`, `delivery_links`, `letter_events`, private storage buckets, RLS policies, `reorder_letter_pages` RPC) + typed repository adapters (plus local-only/mock mode option for offline dev & unit tests).
4. Sender Auth (email OTP/magic link), Basic Settings (`display_name`), Home screen (**Write a letter**), and basic My Letters list.
5. Multi-page uploader (camera + gallery + drag-and-drop), format/size validation, EXIF orientation normalization, reordering, replace/delete, IndexedDB offline draft persistence.
6. Non-destructive Image Processor:
   - Pure-TS projective homography + manual 4-corner crop UI with touch-friendly handles.
   - 90° rotation.
   - Readability/paper illumination normalization preserving dark ink.
   - 5 curated vintage paper treatments + aging intensity slider.
   - Undo/redo, Original vs. Processed comparison, Restore Original.
   - Canvas re-encode stripping EXIF GPS metadata.
   - *Benchmark checkpoint:* Prototype lightweight pure-TS auto paper-edge detection in a Web Worker on diverse phone photos (desk, bedsheet, wood table); decide whether lazy-loaded OpenCV.js is actually needed.
- **Exit Criteria:** Unit tests pass for processing math/presets/validation; Playwright confirms upload → crop → vintage edit → save → reload persists intact original + processed images; mobile & desktop viewport checks pass.

## Phase 2: Envelope Packaging & Private Delivery
**Goal:** Sender can package a letter in an envelope, generate a secure shareable link, share it via WhatsApp/Telegram/Email/native share, view basic status, revoke, or delete.
1. Envelope catalog (6 themes, 6 stamps, 6 wax seals) + live responsive `<Envelope />` component.
2. Envelope Packaging screen (all metadata optional, `allow_download` toggle, one-tap default skip).
3. `issue_delivery_link` RPC + CSPRNG token generation + SHA-256 hashing.
4. Send Confirmation screen: copy link (with fallback UI), native `navigator.share`, WhatsApp, Telegram, `mailto:` share actions.
5. Letter Details screen: delivery status (`Draft`, `Sent`, `Opened`, `Read`, `Revoked`), event timeline, edit draft, issue new link, revoke access, delete letter + storage objects.
6. Supabase Edge Functions: `resolve-delivery` & `record-letter-event` (with Zod validation, signed URL minting for `processed_image_path` only, generic 404 on invalid/revoked/expired).
- **Exit Criteria:** SQL/RLS tests verify zero anonymous table/bucket access and sender isolation; Edge Function tests cover valid/expired/revoked/draft/malformed tokens; end-to-end link creation → revocation works against real Supabase.

## Phase 3: Recipient Experience (Village, Opening & Reader)
**Goal:** Recipient opens a private link with zero account/install, enjoys an optional 15–30s cozy pixel-art village, opens the envelope, and reads the real handwritten letter cleanly.
1. Recipient Arrival screen (`/l/:token`): envelope greeting, **Visit the Post Office** + **Open letter directly**, dignity-preserving unavailable state.
2. Original pixel-art assets (tileset, post office cottage, mailbox, flowers, lantern glow, walking character sprite) + ambient countryside polish.
3. Isolated lazy-loaded Phaser 3 village module (`/l/:token/village`):
   - Smooth WASD/Arrow + Space/Enter desktop controls.
   - Comfortable touch D-pad/thumbstick + Interact button on mobile.
   - ErrorBoundary, 6-second load timeout, static fallback, `prefers-reduced-motion` support.
4. Sequenced Envelope Opening animation (appear → wax seal crack → flap open → paper unfold).
5. Distraction-free Handwritten Letter Reader (`/l/:token/read`): vertical scroll + page indicator, smooth pinch/button zoom, full-screen toggle, conditional download, minimal `read` event trigger.
- **Exit Criteria:** Full E2E test passes sender → share link → village walk → mailbox → open → read all pages, plus direct-open bypass, reduced-motion, and simulated Phaser load failure fallback. Verified at phone (`375×812`), tablet (`768×1024`), and desktop (`1280×800`).

## Phase 4: Polish, Security Audit & Production Deployment
- Comprehensive loading, empty, offline, and error states across every screen.
- Security audit against [SECURITY.md](./SECURITY.md) (headers, `robots.txt`, CSP, SW caching exclusions, signed URL TTLs, upload fuzz checks, token leak review).
- Accessibility audit (keyboard navigation, focus traps, contrast checks, reduced motion).
- Performance audit (bundle analysis verifying Phaser stays isolated; Lighthouse mobile PWA/performance check; image payload sizing).
- Deploy frontend (Cloudflare Pages / Vercel) + Supabase production migrations & Edge Functions.
- Real-device smoke test on Android phone, iPhone, tablet, and desktop (including opening from WhatsApp/Telegram in-app browsers).
- **Exit Criteria:** Deployed, installable PWA passing full test suite and real-device checklist.

## Phase 5: Future Possibilities (Not Started)
- Scheduled delivery (`scheduled_delivery_at`).
- Physical letter request flow & **India Post** / courier API research (no mocked integrations).
- Seasonal/weather village themes (rainy dusk, snowy lane, spring morning).
- Collectible stamps & keepsake archives.

## Confirmed Decisions (2026-12-24)

1. **Sender Auth & Signups:** Passwordless email OTP / magic link; **invite-only / personal** (public open signup disabled in Supabase Auth config).
2. **Share Link Re-copy UX:** Store `SHA-256(token)` for lookup **plus** an AES-GCM encrypted copy (`encrypted_token` + IV, encrypted with a server-side Edge Function secret — **never** plaintext in the DB) so the sender can re-copy the exact same share link later, plus one-click rotate/revoke.
3. **Recipient Download Default:** `allow_download` defaults to `true` (toggleable per letter). Recipients always receive **processed pages only**; raw uncropped originals stay private to the sender.
4. **Default Link Expiry:** **Never expires automatically** (`expires_at = NULL`). A link keeps working forever like a real keepsake letter until you choose to **Revoke** or **Delete** it.
5. **Village Atmosphere (Phase 3):** Vibrant, **saturated storybook colors** (rich sunlit emerald grass, bright cobalt sky, bold terracotta roofs, vivid marigold/tulip beds, warm amber lanterns) with **optional playful village interactivity** (e.g., rustling flowers, ringing the post-office bell, petting a sleepy village cat, toggling lanterns, reading a wooden signpost) — never blocking the fast 15–30s path to the letter or the **Open letter directly** button.
6. **Repository, CI & Hosting:** GitHub for source control + GitHub Actions CI + static frontend hosting option (GitHub Pages with SPA fallback or Cloudflare Pages / Vercel) paired with Supabase for Auth/DB/Storage/Edge Functions. In Phase 1, the app ships with a **working local-first IndexedDB storage adapter** alongside production-ready **Supabase SQL migrations** so you can use and test every Phase 1 workflow immediately before connecting a Supabase project.
