# Phase 2 Cloud Deployment & Hardening Guide

Phase 2 UI, local-first encryption, Supabase SQL schema, and Edge Functions are **already implemented**. Use this guide whenever you are ready to move from **local browser mode** to **live cross-device sharing** with Supabase + GitHub.

## 1. Create & Configure Supabase Project

1. Create a new project in [Supabase](https://supabase.com) (recommended region: **Mumbai `ap-south-1`** for low India latency).
2. In **Authentication → Providers → Email**:
   - Enable **Email** (OTP / Magic Link).
   - **Disable** *"Allow new users to sign up"* (keeps the app strictly **invite-only**).
3. In **Authentication → URL Configuration**:
   - Set **Site URL** to your deployed domain (e.g., `https://your-domain.com` or GitHub Pages URL).
   - Add `http://localhost:5173/**` and `https://your-domain.com/**` to **Redirect URLs**.
4. Invite yourself (and any approved friends) via **Authentication → Users → Invite user**.

## 2. Apply Database Schema & Storage Migration

Using the Supabase CLI (no global install needed):

```powershell
npx supabase login
npx supabase link --project-ref <YOUR_PROJECT_REF>
npx supabase db push
```

Verify in Supabase Dashboard:
- Tables created with **RLS enabled**: `profiles`, `letters`, `letter_pages`, `envelopes`, `delivery_links`, `letter_events`.
- Private buckets created (`public = false`): `letter-originals` (15 MB max), `letter-pages` (5 MB max).

## 3. Generate Secret & Deploy Edge Functions

Generate a strong 32-byte base64 AES-256-GCM encryption key (keep this secret — **never commit it**):

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Set it as a Supabase Edge Function secret:

```powershell
npx supabase secrets set DELIVERY_LINK_ENCRYPTION_KEY=<PASTE_BASE64_KEY>
```

Deploy all three Phase 2 Edge Functions:

```powershell
npx supabase functions deploy manage-delivery-link
npx supabase functions deploy resolve-delivery --no-verify-jwt
npx supabase functions deploy record-letter-event --no-verify-jwt
```

> **Security note:** `resolve-delivery` and `record-letter-event` use `--no-verify-jwt` because recipients have **no account** — instead, each function enforces strict `SHA-256(token)` validation against `delivery_links` server-side and returns a uniform `404` on any invalid/revoked/draft link. `manage-delivery-link` **always** verifies the sender's JWT.

## 4. Connect Frontend Environment Variables

Copy `.env.example` to `.env.local` (never commit `.env.local`):

```dotenv
VITE_SUPABASE_URL=https://<YOUR_PROJECT_REF>.supabase.co
VITE_SUPABASE_ANON_KEY=<YOUR_PUBLISHABLE_ANON_KEY>
VITE_STORAGE_MODE=supabase
```

Rebuild (`npm run build`) and verify the top *"Local workspace mode"* banner disappears.

## 5. Production Hardening Checklist (Before Sharing Publicly)

- [ ] Replace `'Access-Control-Allow-Origin': '*'` in `supabase/functions/_shared/crypto.ts` with an `ALLOWED_ORIGIN` secret matching your frontend origin.
- [ ] Enable platform rate limiting (Cloudflare WAF or Supabase edge limits) on `resolve-delivery` and `record-letter-event`.
- [ ] Confirm **public/_headers** (or equivalent `vercel.json`) emits `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex`, `Content-Security-Policy`, and `X-Frame-Options: DENY`.
- [ ] If hosting the SPA on **GitHub Pages**, add a `404.html` SPA redirect shim so deep links like `/l/<token>` load `index.html` instead of GitHub's 404 page. (Cloudflare Pages / Vercel handle SPA rewrites natively.)
- [ ] Test **RLS isolation** with two real accounts: Sender B must not be able to read Sender A's rows or signed storage URLs; anonymous clients must receive zero rows on direct table queries.
- [ ] Test **real-device sharing** through WhatsApp and Telegram in-app browsers on both Android and iPhone.
- [ ] Back up `DELIVERY_LINK_ENCRYPTION_KEY` in a password manager (losing it prevents decrypting old links for re-copy, though existing shared URLs continue working and you can always click **New link**).

## 6. Publishing the Sealed Letters and Letter Desk Updates (2026-12-27)

Order matters. Publish the site last, because it relies on the other two:

1. `npx supabase db push` applies `20261225000003_enclosed_photos.sql` (if it is not there yet), `20261227000001_sealed_letters.sql` and `20261228000001_letter_desk.sql`.
2. Deploy the two changed Edge Functions:

```powershell
npx supabase functions deploy manage-delivery-link
npx supabase functions deploy resolve-delivery --no-verify-jwt
```

3. Build and publish the site.

Between steps 1 and 3 the old site still opens letters, but "New link" and edits to sent letters show an error.

The older `unlock-delivery` function has no code here any more. Once the new site is live it can be deleted from the project with `npx supabase functions delete unlock-delivery`.

The recordings in `public/desk/` are public domain, CC0 or CC BY. Sources and the credits that must stay visible are in `src/features/desk/SoundCredits.tsx`.
