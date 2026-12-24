# Security & Privacy Model

Personal letters can contain deeply intimate thoughts, names, addresses, and memories. Security and privacy are first-class architectural invariants.

## 1. Threat Model

| Threat | Impact | Mitigation |
| --- | --- | --- |
| **Guessable or brute-forced share links** | Unauthorized person reads private letter | 256-bit CSPRNG tokens (`crypto.getRandomValues`, 32 bytes → base64url). Practically unguessable ($2^{256}$ space). Rate-limit Edge Function at platform level. |
| **Database leak exposing active links** | Mass unauthorized access to sent letters | Store `SHA-256(token)` (`secure_token_hash`) for lookup. For sender link re-copy convenience, store only an **AES-256-GCM encrypted copy** (`encrypted_token` + random 96-bit IV) keyed by a server-side `DELIVERY_LINK_ENCRYPTION_KEY` secret inside Edge Functions — **never** plaintext tokens in the DB. |
| **Link enumeration via error differences** | Attacker probes valid/revoked links | `resolve-delivery` returns identical HTTP `404` and body (`letter_unavailable`) for missing, malformed, revoked, expired, and draft links. |
| **Cross-user access (Sender A → Sender B)** | Sender reads/deletes another user's letters | Strict RLS policies on every table (`sender_id = auth.uid()`) and storage prefix (`(storage.foldername(name))[1] = auth.uid()::text`). Verified by automated tests. |
| **Anonymous DB / Storage scraping** | Public exposure of letters | Zero `anon` RLS policies on tables and private-only buckets (`letter-originals`, `letter-pages`). |
| **Leakage of original uncropped photo** | Background details (desk documents, room) exposed | Recipients only receive signed URLs for `processed_image_path`. `letter-originals` is strictly sender-only. |
| **EXIF GPS & device metadata leakage** | Recipient learns home coordinates / device serial | Client-side Canvas re-encode automatically strips all EXIF/XMP/IPTC metadata when producing `processed_image_path`. |
| **Token leakage via logs, Referer, or search engines** | Shared links indexed or leaked externally | `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow`, `<meta name="robots" content="noindex, nofollow">`, `robots.txt` disallowing `/l/`, token sent via `POST` JSON body (not query string). |
| **Malicious file uploads (SVG XSS, polyglots, bombs)** | Script execution or browser/storage DoS | Strict allowlist (`image/jpeg`, `image/png`, `image/webp` — **never SVG**), magic-byte signature verification client-side before upload, file size cap (15 MB), pixel-dimension guard (reject decompression bombs), bucket MIME restrictions. |
| **Shared-device cache persistence** | Next user on device sees cached letter | Service worker uses `NetworkOnly` for all Supabase API/Edge Function/signed Storage URLs. No `localStorage` caching of recipient letter payloads. |
| **XSS via optional text fields (`title`, `message_note`, names)** | Script injection into recipient view | React automatic escaping, strict length limits, zero `dangerouslySetInnerHTML`, Content-Security-Policy header. |
| **Revoked link still viewable via old signed URL** | Delayed revocation window | Short signed URL TTL (default 30 minutes). *Note:* Revocation immediately blocks new calls to `resolve-delivery`; already-issued signed URLs expire within TTL (documented explicitly as a standard object-storage trade-off). |

## 2. Cryptographic & Auth Details

- **Sender Auth:** Supabase Auth (JWT in secure client session; passwordless email OTP/magic link recommended to avoid password-reuse risks).
- **Token Generation:** Browser/Edge `crypto.getRandomValues(new Uint8Array(32))` → URL-safe base64 without padding (43 chars, 256 bits entropy).
- **Token Hashing:** Web Crypto `crypto.subtle.digest('SHA-256', utf8Bytes)` → lowercase 64-char hex string.
- **Timing / Comparison:** Server queries PostgreSQL by exact unique index on `secure_token_hash` (hash equality avoids comparing raw secrets directly).
- **Secrets Management:**
  - Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable key) exist in frontend bundles.
  - `SUPABASE_SERVICE_ROLE_KEY` lives **exclusively** inside Supabase Edge Function runtime secrets — never in `src/`, `.env` committed files, or client logs.

## 3. Recommended HTTP Security Headers

Configured via `_headers` (Cloudflare Pages) or `vercel.json` (Vercel):

```text
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Permissions-Policy: camera=(self), geolocation=(), microphone=(), payment=()
  Referrer-Policy: no-referrer
  Content-Security-Policy: default-src 'self'; img-src 'self' data: blob: https://*.supabase.co; connect-src 'self' https://*.supabase.co; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'

/l/*
  X-Robots-Tag: noindex, nofollow, noarchive
  Cache-Control: no-store
```

*(Note: refine CSP directives during Phase 1/3 if Vite PWA worker, self-hosted fonts, or Phaser require specific adjustments — e.g., `worker-src 'self' blob:` — while keeping `script-src` strict without `unsafe-eval`.)*

## 4. Privacy Commitments

- **Zero advertising.**
- **Zero third-party behavioral analytics** or session replay tools.
- **Zero AI APIs** receiving letter photos or text.
- **Minimal metadata:** Only timestamps for basic letter states (`created`, `sent`, `opened`, `read`, `revoked`). No IP addresses, user agents, or device fingerprints stored in `letter_events`.
- **Right to delete:** Sender deleting a letter permanently removes database rows and deletes both original and processed objects from private storage.

## 5. Future Physical Delivery Privacy Rule (Phase 5)

If physical postal delivery is ever implemented:
- Sender address must **never** be disclosed to the recipient without explicit per-request sender approval.
- Recipient shipping address must be encrypted/restricted strictly to fulfilling the approved shipment and purged after delivery retention window.
