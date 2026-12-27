# Database Schema & Storage Design

Backend: **Supabase (PostgreSQL 15+)** with **Row Level Security (RLS)** enabled on **every** table and **private-only** Storage buckets.

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    PROFILES ||--o{ LETTERS : sends
    LETTERS ||--o{ LETTER_PAGES : contains
    LETTERS ||--o| ENVELOPES : packaged_in
    LETTERS ||--o{ DELIVERY_LINKS : shared_via
    LETTERS ||--o{ LETTER_EVENTS : logs

    PROFILES {
        uuid id PK "auth.users.id"
        text display_name
        timestamptz created_at
        timestamptz updated_at
    }

    LETTERS {
        uuid id PK
        uuid sender_id FK "profiles.id"
        text recipient_name
        text recipient_email "nullable, optional"
        text title "nullable, optional"
        text message_note "nullable, optional"
        text status "draft | sent | opened | read | revoked"
        boolean allow_download "default true"
        timestamptz created_at
        timestamptz updated_at
        timestamptz sent_at "nullable"
        timestamptz opened_at "nullable"
        timestamptz revoked_at "nullable"
        timestamptz scheduled_delivery_at "nullable (Phase 5)"
    }

    LETTER_PAGES {
        uuid id PK
        uuid letter_id FK "letters.id ON DELETE CASCADE"
        text original_image_path "private letter-originals bucket"
        text processed_image_path "private letter-pages bucket"
        integer page_order "unique per letter"
        jsonb processing_config "non-destructive edits"
        jsonb image_metadata "width, height, mime, bytes (no EXIF GPS)"
        timestamptz created_at
        timestamptz updated_at
    }

    ENVELOPES {
        uuid id PK
        uuid letter_id FK "unique, letters.id ON DELETE CASCADE"
        text envelope_theme
        text stamp_theme
        text seal_theme
        text sender_display_name
        text recipient_display_name
        date display_date "nullable"
        timestamptz created_at
        timestamptz updated_at
    }

    DELIVERY_LINKS {
        uuid id PK
        uuid letter_id FK "letters.id ON DELETE CASCADE"
        text secure_token_hash UK "SHA-256 hex of raw 256-bit token"
        text encrypted_token "AES-256-GCM ciphertext (base64, never plaintext)"
        text encrypted_token_iv "AES-256-GCM 96-bit IV (base64)"
        timestamptz expires_at "nullable (default null = keepsake, never expires)"
        timestamptz revoked_at "nullable"
        timestamptz last_accessed_at "nullable"
        timestamptz created_at
    }

    LETTER_EVENTS {
        uuid id PK
        uuid letter_id FK "letters.id ON DELETE CASCADE"
        text event_type "created | sent | link_issued | opened | read | revoked"
        timestamptz created_at
    }
```

## 2. Design Notes & Constraints

### `profiles`
- Extends `auth.users(id)` via `ON DELETE CASCADE` trigger on signup so we never query `auth.users` from client code.
- Stores only `display_name` (optional) and timestamps.

### `letters`
- `status` constrained via `CHECK (status IN ('draft', 'sent', 'opened', 'read', 'revoked'))`.
- `sender_id` defaults to `auth.uid()` and is immutable after insert.
- `recipient_email` is strictly optional (kept only if sender enters it; never required to send).
- `scheduled_delivery_at` is reserved as `NULL` for Phase 5.
- Text length checks enforced at DB level (`title <= 120`, `recipient_name <= 80`, `message_note <= 500`).

### `letter_pages`
- `UNIQUE (letter_id, page_order)` (deferrable or reordered via RPC transaction to prevent transient collisions during drag-reorder!).
- `original_image_path`: path format `{sender_id}/{letter_id}/{page_id}/original.{ext}` in private bucket `letter-originals`.
- `processed_image_path`: path format `{sender_id}/{letter_id}/{page_id}/processed.webp` (or `.jpg`) in private bucket `letter-pages`.
- `processing_config` (JSONB validated by Zod):
  ```json
  {
    "version": 1,
    "rotation": 0,
    "cropQuad": [
      { "x": 0.02, "y": 0.03 },
      { "x": 0.98, "y": 0.02 },
      { "x": 0.97, "y": 0.98 },
      { "x": 0.03, "y": 0.97 }
    ],
    "preset": "warm_ivory",
    "agingIntensity": 45,
    "readabilityBoost": 25,
    "brightness": 0,
    "contrast": 10
  }
  ```
- `image_metadata` stores *only* safe technical dimensions (`originalWidth`, `originalHeight`, `processedWidth`, `processedHeight`, `mimeType`, `originalBytes`, `processedBytes`). **Never stores EXIF GPS or camera serials.**

### `envelopes`
- 1-to-1 with `letters` (`letter_id` unique).
- `stamp_theme` is one of the five stamps in `src/domain/envelope.ts`; anything older is shown as the first of them. `envelope_theme`, `seal_theme`, `atmosphere`, `keepsake` and `keepsake_note` belong to the design before the letter desk. The app no longer reads or writes them, and they keep their defaults.
- `desk` (`jsonb`, nullable, at most 4 KB): how the letter was packed by hand: paper, keepsakes and their places, where the stamp was put, puzzle level. Validated by `DeskLayoutSchema`. `NULL` means the letter was packed before the letter desk, and opens as a plain layout. Sent to a recipient only once the letter is ready to open.

### `delivery_links`
- Stores **only** `secure_token_hash` (lowercase SHA-256 hex digest of the raw 256-bit base64url token) for lookup, **plus** an optional `encrypted_token` + `encrypted_token_iv` encrypted with AES-256-GCM using a server-side Edge Function secret (`DELIVERY_LINK_ENCRYPTION_KEY`) so the sender can re-copy the exact same share URL later. **Never** stores plaintext tokens in the DB.
- Partial unique index: at most one active link per letter (optional convenience: `CREATE UNIQUE INDEX ... ON delivery_links (letter_id) WHERE revoked_at IS NULL;` — issuing a new link atomically revokes the previous active link inside an RPC/Edge Function).
- `expires_at` defaults to `NULL` (keepsake link — works forever until the sender explicitly revokes or deletes the letter).
- `lock_type` is `none`, `letter_box` or `music_box` for new letters. The two puzzles hold no secret, so `resolve-delivery` returns the letter with them. `dial_code`, `word_cipher` and `seal_jigsaw` are retired. A link with one of the first two gets `{ "state": "locked" }` and nothing from inside the letter; its sender has to pack the letter again. `seal_jigsaw` opens without a puzzle. The lock columns that hold hints, secrets and attempts stay in the table, unused by new links.

### `letter_events`
- Minimal, non-intrusive audit trail (`created`, `sent`, `link_issued`, `opened`, `read`, `revoked`).
- Deliberately **no** `ip_address`, **no** `user_agent`, **no** `geolocation`, **no** scroll heatmaps.
- Edge Function deduplicates rapid `opened` events (e.g., ignores repeat opens within 5 minutes of previous `opened` event) so page refreshes don't spam events.

## 3. Storage Buckets (Private Only)

| Bucket | Public | Allowed MIME Types | Max Size | Who Reads |
| --- | --- | --- | --- | --- |
| `letter-originals` | `false` | `image/jpeg`, `image/png`, `image/webp` | 15 MB | **Sender owner only** (never signed for recipients!) |
| `letter-pages` | `false` | `image/webp`, `image/jpeg`, `image/png` | 5 MB | Sender owner + short-lived signed URL minted by `resolve-delivery` Edge Function |

### Storage RLS Rule
Object path must start with `{auth.uid()}/`:
- `(storage.foldername(name))[1] = auth.uid()::text` for `SELECT`, `INSERT`, `UPDATE`, `DELETE` by authenticated users.
- Zero `anon` policies on `storage.objects`.

## 4. Table Row Level Security (RLS) Policies

| Table | `anon` | `authenticated` (owner `sender_id = auth.uid()`) | `service_role` (Edge Functions only) |
| --- | --- | --- | --- |
| `profiles` | None | `SELECT`, `UPDATE` own row (`id = auth.uid()`) | Bypass |
| `letters` | None | `SELECT`, `INSERT`, `UPDATE`, `DELETE` where `sender_id = auth.uid()` | Bypass |
| `letter_pages` | None | `SELECT`, `INSERT`, `UPDATE`, `DELETE` where parent `letter.sender_id = auth.uid()` | Bypass |
| `envelopes` | None | `SELECT`, `INSERT`, `UPDATE`, `DELETE` where parent `letter.sender_id = auth.uid()` | Bypass |
| `delivery_links` | None | `SELECT`, `INSERT`, `UPDATE` (revoke) where parent `letter.sender_id = auth.uid()` | Bypass |
| `letter_events` | None | `SELECT` where parent `letter.sender_id = auth.uid()`; `INSERT` only allowed sender events (`created`, `sent`, `link_issued`, `revoked`) | Bypass |

**Sealed letters (2026-12-27):** while a letter is `sent`, `opened` or `read`, its sender cannot update the letter row, or insert, update or delete its pages, envelope or stored images. Revoking the link lifts this. The sender can always delete the whole letter. Page image paths must start with `<sender id>/<letter id>/`.

## 5. Edge Function Contracts (Unauthenticated Recipient API)

### `POST /functions/v1/resolve-delivery`
- **Request Body:** `{ "token": "<base64url-token>" }` (validated with Zod: min 32, max 128 chars, URL-safe regex).
- **Server Steps:**
  1. Hash `token` with Web Crypto `SHA-256` (lowercase hex).
  2. Look up `delivery_links` JOIN `letters` JOIN `envelopes` where `secure_token_hash = $1`.
  3. Reject with generic `404 { "error": "letter_unavailable" }` if: missing, link revoked, link expired, letter revoked, or letter status is `draft`. (Identical status/body prevents enumeration.)
  4. Fetch `letter_pages` ordered by `page_order ASC`.
  5. Mint signed Storage URLs (`expiresIn: 1800` = 30 min) for `processed_image_path` **only** (never `original_image_path`, never expose bucket path strings directly in metadata).
  6. Update `delivery_links.last_accessed_at` and transition `letters.status` `'sent' -> 'opened'` + set `opened_at` on first open. Insert deduplicated `opened` event.
- **Response (`200 OK`):**
  ```json
  {
    "envelope": {
      "stampTheme": "peacock_mitrata",
      "senderDisplayName": "Sandeep",
      "recipientDisplayName": "Ananya",
      "displayDate": "2026-12-24",
      "messageNote": "Read this with a cup of tea."
    },
    "letter": {
      "title": "December notes",
      "allowDownload": true,
      "pageCount": 2,
      "pages": [
        {
          "order": 0,
          "url": "https://<project>.supabase.co/storage/v1/object/sign/letter-pages/...",
          "width": 1600,
          "height": 2200
        }
      ]
    },
    "expiresAt": "2026-12-24T10:15:00.000Z"
  }
  ```

### `POST /functions/v1/record-letter-event`
- **Request Body:** `{ "token": "<base64url-token>", "eventType": "read" }`
- **Server Steps:** Re-verifies active link hash; transitions `'opened' -> 'read'` once and inserts a single `read` event if none exists yet. Returns `204 No Content`.

## 6. Key Indexes
- `letters (sender_id, updated_at DESC)` — fast "My Letters" listing.
- `letter_pages (letter_id, page_order)` — fast page fetch.
- `delivery_links (secure_token_hash)` — unique index for O(log n) token resolution.
- `delivery_links (letter_id) WHERE revoked_at IS NULL` — unique active link invariant.
- `letter_events (letter_id, created_at DESC)` — fast letter timeline.

## 7. Helper RPC (Phase 1/2)
- `reorder_letter_pages(p_letter_id uuid, p_ordered_page_ids uuid[])`: updates `page_order` atomically inside a single transaction after verifying `sender_id = auth.uid()` so `UNIQUE (letter_id, page_order)` never throws mid-swap.
- `issue_delivery_link(p_letter_id uuid, p_token_hash text, p_expires_at timestamptz DEFAULT NULL)`: revokes any prior active link, inserts the new hashed link, transitions `'draft' -> 'sent'`, sets `sent_at` if null, and inserts `sent`/`link_issued` events atomically.
