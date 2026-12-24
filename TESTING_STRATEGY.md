# Testing Strategy

Quality is verified continuously as each phase is built — no feature is claimed done until its tests and real behavior checks pass.

## 1. Test Pyramid

| Layer | Tooling | Focus |
| --- | --- | --- |
| **Unit Tests** | Vitest | Domain invariants, homography math, crop-quad bounds clamping, vintage preset config & undo/redo stack, Zod schemas, file type/size guards, token CSPRNG + SHA-256 hashing, share URL builders |
| **Component Tests** | Vitest + Testing Library | Page uploader validation/reordering, crop handle keyboard accessibility, envelope preview updates, reader zoom/pagination/conditional download, unavailable state |
| **Database & Security Tests** | SQL / pgTAP or Supabase integration script | RLS isolation (Sender A ≠ Sender B), zero `anon` read/write across all tables & private buckets, `reorder_letter_pages` atomicity, `issue_delivery_link` revoking old active link |
| **Edge Function Tests** | Deno test / HTTP integration | Valid token returns signed URLs for *processed* only; invalid/expired/revoked/draft/malformed tokens return uniform `404`; `opened` deduplication; `read` transition |
| **End-to-End (E2E)** | Playwright | Complete Sender → Recipient journeys across viewports, village controls, direct-open bypass, reduced-motion, game-failure fallback |
| **Manual Real-Device Checks** | Android, iPhone, Tablet, Desktop | Camera capture, EXIF rotation, pinch-to-zoom, WhatsApp/Telegram in-app browser behavior, PWA install prompt, offline draft recovery |

## 2. Critical Scenario Matrix

### Sender Scenarios
- [ ] Can sign in and persist session across reload.
- [ ] Can create a letter and upload 1 and multiple pages (JPEG, PNG, WebP).
- [ ] Rejects invalid MIME types (e.g., SVG, PDF, disguised `.txt`), oversized files, and >20 pages with clear messages.
- [ ] Shows helpful guidance on unsupported HEIC files.
- [ ] Correctly normalizes rotated phone photos (EXIF orientation 3/6/8).
- [ ] Can reorder, replace, and delete pages without order conflicts.
- [ ] Original image bytes remain untouched after crop, rotation, aging edits, undo, and restore original.
- [ ] Processed image removes EXIF GPS metadata.
- [ ] Unsent draft survives tab reload / temporary offline drop via IndexedDB.
- [ ] Can customize envelope/stamp/seal/note or skip customization completely.
- [ ] Can generate a share link, revoke access, or issue a new link (invalidating the old one).
- [ ] Deleting a letter deletes DB records and removes both original & processed storage objects.

### Recipient Scenarios
- [ ] Valid link opens without login or app installation.
- [ ] Arrival screen immediately offers **Open letter directly** alongside **Visit the Post Office**.
- [ ] Invalid, expired, revoked, and draft-letter links show the same safe unavailable screen.
- [ ] Cannot discover or access another letter by tweaking URL characters.
- [ ] Village supports WASD/Arrow + Space/Enter on desktop and touch controls on mobile.
- [ ] Village path completes naturally in ~15–30 seconds without getting stuck.
- [ ] Simulated Phaser load failure/timeout automatically falls back to envelope opening and reading view.
- [ ] `prefers-reduced-motion` bypasses heavy motion while keeping a warm, clear transition.
- [ ] Multi-page Reader supports scrolling, page indicators, zoom, full-screen, and honors `allow_download`.

### Security & Privacy Checks
- [ ] Anonymous calls to `letters`, `letter_pages`, `envelopes`, `delivery_links`, `letter_events` return zero rows / denied.
- [ ] Anonymous storage fetches without a valid signed URL fail.
- [ ] Recipient payload never exposes `original_image_path` or internal storage paths.
- [ ] Token is sent in POST body (never query string) when resolving delivery.
- [ ] Service worker never caches Supabase API or signed letter URLs.
- [ ] `/l/*` emits `noindex, nofollow` and `Referrer-Policy: no-referrer`.

### Responsive Viewport Matrix (Playwright)
- Small Android phone: `360×740`
- iPhone: `390×844`
- Tablet portrait: `768×1024`
- Laptop/desktop: `1280×800`
- Wide desktop: `1440×900`

Assert zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`) on every screen.

## 3. Continuous Integration (Starting Phase 1)

`.github/workflows/ci.yml` will run on every push / PR:
1. `npm ci`
2. `npm run typecheck` (`tsc --noEmit`)
3. `npm run lint`
4. `npm run test` (Vitest)
5. `npm run build` (verifying bundle splits & Phaser isolation)
6. Playwright smoke suite (added once Phase 2/3 flows exist)

## 4. Test Data Policy

Never commit real personal handwritten letters into `tests/fixtures/`. Use synthetic generated sample images (e.g., programmatic canvas drawings with dummy cursive/lines and fake EXIF tags for orientation/stripping tests).
