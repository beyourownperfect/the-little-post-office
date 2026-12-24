# Product Requirements Document (PRD)

## 1. Personas

- **The Sender:** Someone who writes a personal letter on physical paper and wants to photograph, preserve, package, and share it with a loved one in a few minutes from their phone or laptop.
- **The Recipient:** A friend, partner, or family member who taps a link received via WhatsApp, Telegram, or email. May be on an older Android phone, iPhone, tablet, or desktop. Wants warmth and delight — zero friction, zero sign-up.

## 2. Core User Journeys

### 2.1 Sender Journey
1. Open the app → sign in (if needed) → land on Home with prominent **Write a letter** CTA.
2. Add 1 or more handwritten page photos (camera capture or library/drag-and-drop). Reorder, rotate, replace, or delete pages.
3. For each page, review the isolated paper sheet, optionally adjust 4-corner crop, pick a subtle vintage paper treatment, tune aging intensity, compare Original vs. Processed, undo or restore original.
4. Package the letter: choose an envelope theme, stamp, and wax seal; optionally add sender name, recipient name, date, title, short delivery note, and download permission.
5. Generate the private shareable link and send via native share sheet, WhatsApp, Telegram, email, or copy-to-clipboard.
6. Return later to **My Letters** to see status (`Draft`, `Sent`, `Opened`, `Revoked`), re-issue a share link, revoke access, or permanently delete the letter.

### 2.2 Recipient Journey
1. Open the shared link `/l/:token` in any browser (no login, no install).
2. If invalid, expired, or revoked → see a gentle, dignified sealed-post-office message explaining the letter is unavailable (never revealing whether a token existed vs. was revoked).
3. If valid → see the arrival screen showing who the letter is for (from the envelope metadata) and two clear actions:
   - **Visit the Post Office** (primary nostalgic experience)
   - **Open letter directly** (immediately visible bypass)
4. *Village path:* Walk a small character down a quiet countryside lane to the post office / mailbox (15–30 seconds). Interact → envelope appears.
5. *Envelope opening:* Short, smooth animation — wax seal cracks, flap lifts, paper unfolds. (Skipped/simplified under `prefers-reduced-motion`.)
6. *Reading view:* Minimal, warm full-focus viewer displaying the actual handwritten pages with vertical scroll / page indicator, zoom, full-screen toggle, and optional download.

## 3. Functional Requirements

### FR-1 Authentication & Account
- **FR-1.1** Senders can sign in via Supabase Auth (default: passwordless email OTP/magic link) and sign out.
- **FR-1.2** Senders can update their default `display_name` in Basic Settings.
- **FR-1.3** Recipients never authenticate to view a shared letter.

### FR-2 Letter Management
- **FR-2.1** Senders can create, save as draft, edit, send, revoke, and permanently delete letters.
- **FR-2.2** Deleting a letter removes database records **and** associated original + processed files from private storage.
- **FR-2.3** Basic event timeline records `created`, `sent`, `opened`, and `revoked` (and optionally `read` when recipient scrolls past page 1 / views last page for > threshold, deduplicated). No IP logging, keystroke tracking, or dwell-time surveillance.

### FR-3 Page Upload & Ordering
- **FR-3.1** Accept `image/jpeg`, `image/png`, and `image/webp` up to configurable max file size (default 15 MB per original image, max 20 pages per letter).
- **FR-3.2** Support mobile camera capture (`<input type="file" accept="image/*" capture="environment">`) and multi-file drag-and-drop on desktop.
- **FR-3.3** Detect unsupported formats (e.g., HEIC/HEIF on non-Safari browsers, PDF, SVG) and display an actionable message instead of failing silently.
- **FR-3.4** Normalize EXIF orientation when decoding uploaded images so rotated phone photos always display upright.
- **FR-3.5** Support reordering pages (buttons for accessibility + drag handle), replacing a page, and removing a page.
- **FR-3.6** Persist unsent local draft state/images in IndexedDB so accidental refreshes or brief offline periods don't lose work.

### FR-4 Non-Destructive Image Processing
- **FR-4.1** Never overwrite or discard the original uploaded image.
- **FR-4.2** Provide interactive 4-corner manual perspective crop with zoomed loupe/clear handles suitable for touch screens.
- **FR-4.3** Provide best-effort automatic paper-boundary detection; when uncertain, leave manual handles ready without applying a destructive auto-crop.
- **FR-4.4** Provide 90° clockwise/counter-clockwise rotation.
- **FR-4.5** Provide gentle tonal readability adjustment (paper background illumination flattening / mild contrast boost) strictly designed to **preserve dark/colored ink stroke fidelity**.
- **FR-4.6** Provide curated vintage paper treatments:
  - *Original Clean* (crop + gentle normalize only)
  - *Warm Ivory* (subtle cream warmth + fine grain)
  - *Aged Parchment* (soft yellowing + gentle vignette + delicate grain)
  - *Old Heirloom* (warmer sepia-tinted paper + subtle fold crease + worn edges)
  - *Soft Dusk Linen* (muted matte tone + faint corner aging)
- **FR-4.7** Provide an **Aging Intensity** slider (`0–100`), **Original vs. Processed** press/toggle comparison, **Undo/Redo** per edit session, and **Restore Original** button.
- **FR-4.8** Store processing parameters as structured JSON (`processing_config`) so the sender can re-open and tweak any page non-destructively at any time.
- **FR-4.9** Re-encode processed delivery images via Canvas so embedded EXIF metadata (including GPS coordinates) is stripped automatically.
- **FR-4.10** Generate a display-optimized processed image (e.g., max long edge 2200 px, WebP ~0.88 quality with JPEG fallback) while keeping original resolution in `letter-originals`.

### FR-5 Envelope Packaging
- **FR-5.1** Provide 6 distinct CSS/SVG envelope themes: Traditional Cream, Aged Brown Kraft, Antique European Airmail, Soft Sage Pastel, Old Registered Mail, Minimal Vintage Stationery.
- **FR-5.2** Provide 6 illustrated postage stamp themes and 6 wax seal colors/emblems.
- **FR-5.3** Allow optional `sender_display_name`, `recipient_display_name`, `title`, `display_date`, `message_note`, and `allow_download`.
- **FR-5.4** Live interactive preview of the packaged envelope updating immediately as options change.
- **FR-5.5** Sender can skip customization and send with tasteful defaults in one tap.

### FR-6 Delivery Links & Sharing
- **FR-6.1** Generate a 256-bit CSPRNG token; store only its SHA-256 hash (`secure_token_hash`).
- **FR-6.2** Support native `navigator.share` on mobile/compatible browsers plus Copy Link, WhatsApp (`https://wa.me/?text=...`), Telegram, and `mailto:` shortcuts.
- **FR-6.3** Allow sender to revoke the current link (instant access cutoff) or issue a new link (which revokes the previous active link).
- **FR-6.4** Link resolution works without authentication via server-side Edge Function returning short-lived signed URLs for **processed** images only.

### FR-7 Recipient Village & Envelope Opening
- **FR-7.1** Render an original, cozy 16-bit pixel-art village (single countryside post office scene for MVP) in a lazy-loaded Phaser 3 module.
- **FR-7.2** Controls:
  - Desktop: Arrow keys / WASD to move, Space / Enter / click to interact.
  - Mobile/tablet: Comfortable on-screen D-pad or virtual thumbstick + prominent contextual Interact button.
- **FR-7.3** Expected journey length: **15–30 seconds** with clear gentle visual cues (glowing mailbox / letter icon, cozy signpost). No obstacles that trap the player.
- **FR-7.4** Always show an unobtrusive, immediately accessible **Open letter directly** button.
- **FR-7.5** On interaction (or direct open → envelope), play: Envelope Appears → Wax Seal Breaks → Flap Opens → Paper Unfolds.
- **FR-7.6** If Phaser fails to load, WebGL/Canvas errors occur, or a 6-second load timeout fires, automatically degrade to the static illustrated envelope opening — **never block the letter**.
- **FR-7.7** Respect `prefers-reduced-motion`: replace movement/particle/unfold flourishes with calm instant fades or direct reveal.

### FR-8 Letter Reading Interface
- **FR-8.1** Distraction-free reading canvas on warm parchment-desk backdrop. No nav chrome, no ads, no social buttons.
- **FR-8.2** Multi-page navigation via smooth vertical scroll plus compact page indicator / prev-next controls.
- **FR-8.3** Smooth zoom (pinch-to-zoom on touch, zoom buttons / double-tap / scroll wheel on desktop) and Full-screen reading mode.
- **FR-8.4** Optional Download button (single page or all pages), shown only when sender enabled `allow_download`.
- **FR-8.5** Display optional envelope metadata subtly above or below the letter (sender name, date, short delivery note) without competing with the handwriting.

## 4. Non-Functional Requirements

- **Performance:** Sender shell initial JS gzipped < 180 KB (excluding lazy Phaser & optional heavy image chunks). Village chunk lazy-loaded strictly on `/l/:token/village`. Processed page images sized for crisp handwriting legibility without bloating mobile data (< 600–900 KB per page target).
- **Accessibility:** WCAG 2.1 AA contrast for UI text; keyboard navigable sender workflow and reader; focus management on dialogs/envelope reveal; semantic buttons with clear labels; `prefers-reduced-motion` honored globally.
- **Privacy & Security:** Zero search-engine indexing of `/l/*`, zero third-party access to letter contents, private storage buckets, strict RLS, EXIF stripping, no sensitive tokens in query strings or server logs.
- **Compatibility:** Latest 2 versions of Chrome (Android/Desktop), Safari (iOS/macOS), Firefox, and Edge.
- **Installability:** Valid Web App Manifest, adaptive icons, standalone display mode, offline shell and offline draft safety.
- **Reliability:** Graceful degradation across camera denial, offline upload failure, edge-detection failure, game asset failure, and expired/revoked links.

## 5. Non-Negotiable Acceptance Invariant

At no point in any pipeline may the app modify, overwrite, regenerate, spell-check, or synthesize the sender's handwritten text. Any pixel change outside perspective warp, illumination/readability normalization, and subtle paper-surface compositing violates the core product contract.
