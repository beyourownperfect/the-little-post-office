# Project Scope

## 1. Product Vision

Recreate the thoughtfulness, anticipation, and emotional warmth of receiving a physical handwritten letter through modern web technology — without sacrificing convenience or authenticity.

> *"We are not trying to make digital communication look like physical communication. We are trying to bring back the thoughtfulness, anticipation, and emotional experience of physical correspondence through digital technology."*

## 2. In-Scope (MVP — Phases 1 to 4)

A realistic MVP delivers the complete, polished, secure sender-to-recipient journey:

1. **Sender Auth & Library**
   - Passwordless email sign-in (magic link / OTP; final auth mode pending confirmation).
   - "My Letters" library showing drafts, sent, opened, and revoked letters with basic delivery status (`created`, `sent`, `opened`, `revoked`) and delete/revoke actions.
2. **Letter Creation & Upload**
   - Multi-page upload from file picker, drag-and-drop (desktop), or mobile camera capture (`capture="environment"`).
   - JPEG, PNG, and WebP support with clear validation and graceful handling of unsupported formats (e.g., HEIC warning on non-Safari browsers).
   - Drag/button page reordering, page removal, and replacement.
   - Local unsent draft persistence (IndexedDB) for network resilience.
3. **Non-Destructive Paper Processing**
   - Original photograph always preserved unmodified.
   - Interactive manual 4-corner perspective crop (with best-effort auto edge detection as a progressive enhancement), rotation (90° steps), and readability normalization that keeps dark ink authentic.
   - Curated vintage paper treatments (e.g., Original Clean, Warm Ivory, Aged Parchment, Antique Linen) with adjustable aging intensity slider, undo/redo, before/after comparison, and one-tap reset to original.
   - Client-side EXIF stripping on generated delivery images.
4. **Envelope Packaging**
   - Curated collection of 4–6 vintage envelope themes, 4–6 postage stamps, and 4–6 wax seal styles.
   - Optional sender display name, recipient display name, date, title, and short delivery note.
   - Optional toggle controlling whether the recipient may download letter images.
5. **Private Link Delivery & Access Control**
   - Cryptographically random shareable URL (`/l/:token`) backed by SHA-256 token hash only.
   - One-tap native share sheet (`navigator.share`) + copy link + direct WhatsApp/Telegram/Email share links.
   - Sender can revoke access at any time or permanently delete the letter and its storage objects.
6. **Recipient Experience (No Account Required)**
   - Welcoming arrival screen with two choices: **Visit the Post Office** or **Open letter directly**.
   - Cozy, original 16-bit pixel-art village (single refined countryside environment for MVP) with character movement (WASD/Arrows on desktop, virtual pad/joystick + action button on mobile) and mailbox/post office interaction (15–30 seconds).
   - Smooth envelope arrival → wax seal break → flap open → paper unfold animation.
   - Calm, minimal, high-readability handwritten letter viewer supporting multi-page scroll/pagination, pinch/button zoom, full-screen mode, and optional download.
   - Reduced-motion mode and automatic static fallback if the game engine fails to load.
7. **PWA & Cross-Device Quality**
   - Installable Web App Manifest and service worker (app shell caching only; never caching private recipient tokens/letter images by default).
   - Responsive mobile-first layouts tested across Android/iPhone, tablet/iPad, and laptop/desktop viewports.

## 3. Explicitly Out-of-Scope (Non-Goals)

- Public profiles, followers, likes, comments, timelines, or public letter discovery.
- AI rewriting, grammar/spelling correction, OCR-based re-typesetting, or AI-generated handwriting.
- Real-time chat or messaging threads.
- Advertising, third-party behavioral analytics, or selling/training on letter content.
- Separate native Android/iOS codebases.
- Dedicated Python/ML backend services.
- Long RPG puzzles, inventories, NPC dialog trees, or mandatory tutorials in the village.
- Fake/mocked physical postal pickup buttons or unverified India Post integrations.

## 4. Future Considerations (Phase 5 — Documented Only)

These are **not** built in the MVP and must not block Phases 1–4:

- **Physical Letter Requests ("Bring the letter into the physical world"):**
  - Optional footer prompt on a received letter: *"Some letters deserve to be held."* → **Request the physical letter**.
  - Workflow: recipient requests → sender notified → sender explicitly approves/declines → sender provides pickup details (never exposing sender address to recipient without authorization) → verified postal/courier booking.
  - Requires independent investigation of **India Post** (https://www.indiapost.gov.in/) API/pickup availability, partner courier APIs, pricing, operational SLA, and address privacy compliance before any implementation.
- Scheduled delivery (deliver on a birthday/anniversary date).
- Additional village seasons/weather (rainy dusk, snowy morning, autumn lane).
- Collectible postage stamps & seasonal envelope editions.
- Optional recipient "keepsake reply" prompt (sending a new separate letter back, not chat).
- Optional small cozy interactions inside the post office.

## 5. Architectural Hooks Reserved for Phase 5

To avoid painful refactors later without building speculative code:
- `letters.scheduled_delivery_at` nullable column reserved in schema.
- `src/features/postal/` noted in module boundaries as a future domain (not implemented in MVP).
- `letter_events.event_type` enum extensible for future `physical_requested` / `physical_approved` events.
- Delivery resolver checks `status` cleanly so scheduled gating can later live inside the same Edge Function.
