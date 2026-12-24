# Design System & Visual Identity

## 1. Aesthetic Direction

**Nostalgic. Cozy. Warm. Intimate. Playful. Timeless.**

Think: sunlight through a linen curtain, a wooden writing desk, thick cream cotton paper, a muted wax seal, and the gentle charm of a quiet village post office at golden hour.

### Anti-Patterns (Avoid)
- Generic SaaS cards, cold white/slate dashboards, or blue corporate CTAs.
- Heavy drop shadows, neon glows, loud gradients, or excessive glassmorphism.
- Cluttered toolbars, badges everywhere, or busy social chrome.
- Decorative handwriting fonts used to *replace* or imitate the sender's actual handwritten pages.

## 2. Color Palette — Heritage Postal Desk (Inspired by Canva Vintage Stationery Board)

Moved away from washed-out pale beige to a rich, saturated, unmistakably postal aesthetic inspired by an **emerald leather writing desk, aged cotton vellum, oxblood sealing wax, Par Avion cobalt airmail stripes, and antique burnished brass**.

| Token | Hex | Role |
| --- | --- | --- |
| `--color-desk-deep` | `#0C251D` | Deep banker's-green header, footer & chrome |
| `--color-desk-bg` | `#123328` | Primary emerald leather writing-desk backdrop |
| `--color-ivory` | `#FBF4E4` | Elevated sunlit parchment cards & inputs |
| `--color-parchment` | `#F5E9D0` | Main antique cotton vellum letter sheets |
| `--color-vellum-edge` | `#D8C299` | Warm aged paper edge borders |
| `--color-ink` | `#1C1B18` | Primary fountain-pen ink on paper surfaces |
| `--color-ink-muted` | `#5C4E3C` | Secondary captions & timestamps on paper |
| `--color-ink-on-desk` | `#F5E9D0` | High-contrast cream headings directly on the emerald desk |
| `--color-terracotta` | `#8E1B22` | Primary action buttons & oxblood crimson wax seal |
| `--color-terracotta-dark` | `#6F1218` | Pressed/hover state for wax seal buttons |
| `--color-cobalt` | `#1B4F9A` | Par Avion airmail blue & postal accents |
| `--color-gold` | `#C49A48` | Antique brass hairline rules, stamps & focus rings |
| `--color-sage` | `#2D5D48` | Heritage green status (`Opened` / `Read`) |
| `--color-danger` | `#9A1B21` | Destructive actions (delete, revoke) |

### Signature Vintage Postal Accents
- **`.airmail-stripe`:** Crisp diagonal Par Avion crimson (`#9A1B21`), cream (`#F5E9D0`), and cobalt (`#1B4F9A`) ribbon crowning the app shell, sign-in card, new-letter sheet, and featured envelope preview.
- **`.stamp-frame`:** Dashed perforated postage-stamp border with double antique-brass inner hairline.
- **`.brass-rule`:** Hairline burnished-gold dividers anchoring the emerald desk chrome.

## 3. Typography

- **Headings / Editorial serif:** `Fraunces` or `Lora` (variable, warm humanist serif — fallback `Georgia, serif`).
- **Interface & Body sans:** `Source Sans 3` or `Inter` (exceptionally legible on small Android/iOS screens — fallback `system-ui, sans-serif`).
- **Postmark / Date / Stamp Mono (sparingly):** `IBM Plex Mono` for tiny postmark dates, page counters (`1 / 3`), or postal markings.
- **Handwritten-accent font (optional, ultra-sparing):** Only for tiny envelope "To / From" decoration when empty — **never** used for letter content.

## 4. Texture, Elevation & Motion

- **Paper feel:** Subtle inline SVG noise grain overlay at 2–4% opacity on stationery surfaces (zero external texture downloads).
- **Elevation:** Soft, warm low-contrast shadows (`0 8px 24px rgba(43, 35, 29, 0.08)`), never harsh black shadows.
- **Borders:** Hairline `1px` warm borders (`--color-linen`) with crisp slightly rounded corners (`6px–12px`; sharp `2px–4px` for paper sheets & stamps).
- **Motion:** Deliberate, tactile, unhurried.
  - Standard UI transition: `180–260ms`, smooth ease-out.
  - Envelope open sequence: ~2.0–2.6s total (appear → wax crack → flap lift → letter unfold), skippable/accelerated under `prefers-reduced-motion`.
  - No gratuitous bouncing or looping animations.

## 5. Responsive Breakpoints & Ergonomics

Mobile-first design:
- **Compact Phone (`< 640px`):** Single-column flow, thumb-friendly bottom action bar (minimum `44×44px` touch targets), `min-h-dvh` to avoid mobile browser bar jumps, camera-first upload CTA, comfortable D-pad + large Interact button in the village.
- **Tablet (`640px – 1023px`):** Balanced centered canvas (`max-w-2xl`), 2-column thumbnail grid for uploaded pages, comfortable reading width.
- **Desktop (`>= 1024px`):** Split studio layout for Image Processing (large canvas left, calm preset controls right) and Envelope Packaging (live envelope preview left, options right); drag-and-drop upload zone; keyboard shortcuts in Village & Reader.

Zero horizontal overflow at any viewport from `320px` to `1920px`.

## 6. Screen Map

| # | Screen | Route | Auth | Purpose |
| --- | --- | --- | --- | --- |
| 1 | Landing / Home | `/` | Optional | Warm welcome, hero **Write a letter** CTA, quick link to My Letters |
| 2 | Sign In | `/sign-in` | Public | Calm passwordless email sign-in |
| 3 | My Letters | `/letters` | Sender | Drafts, Sent, Opened, Revoked list with quick actions |
| 4 | Create / Upload Pages | `/letters/new` & `/letters/:id/pages` | Sender | Add camera/library photos, reorder, remove, replace |
| 5 | Process Page | `/letters/:id/pages/:pageId/edit` | Sender | 4-corner crop, rotate, vintage presets, aging slider, compare, undo |
| 6 | Envelope Packaging | `/letters/:id/envelope` | Sender | Envelope, stamp, seal, optional names/note, download toggle |
| 7 | Send Confirmation | `/letters/:id/send` | Sender | Generate/copy private link, WhatsApp/Telegram/Email/native share |
| 8 | Letter Details | `/letters/:id` | Sender | Status timeline, preview, edit draft, issue new link, revoke, delete |
| 9 | Recipient Arrival | `/l/:token` | Public (Token) | Greet recipient; **Visit the Post Office** or **Open letter directly** |
| 10 | Recipient Village | `/l/:token/village` | Public (Token) | Cozy 15–30s pixel-art village walk to the mailbox/post office |
| 11 | Envelope Opening & Reader | `/l/:token/read` | Public (Token) | Wax-seal opening sequence → distraction-free handwritten letter viewer |
| 12 | Basic Settings | `/settings` | Sender | Default display name, privacy notes, sign out |

*Note:* Unknown routes show a quiet 404 postcard screen linking back Home.

## 7. Pixel-Art Village Visual Guidelines (Phase 3)

- **Original Art Only:** No Stardew Valley or third-party copyrighted sprites/palettes copied directly.
- **Resolution & Crispness:** Low native canvas resolution (e.g., `320×180` or `384×216`) scaled cleanly with `image-rendering: pixelated` and `pixelArt: true` / `roundPixels: true`.
- **Palette (Vibrant, Saturated Storybook Countryside):** Rich sunlit emerald/lime meadows, vivid cobalt/cerulean sky, bold terracotta-red post office roof with cream stucco walls, bright amber-gold glowing lanterns, saturated marigold/poppy/lavender flower beds, deep chestnut fences, and a bright crimson/royal-blue mailbox with a bobbing golden envelope indicator.
- **Optional Playful Interactivity:** Alongside the quick 15–30s walk to the mailbox/post office, sprinkle delightful optional touches — ringing the brass post-office bell, petting a sleepy village cat, rustling flower beds (petal bursts), toggling a glowing lantern, or reading a wooden village signpost. None of these ever block opening the letter.
- **Audio (Optional, Muted-Friendly):** Subtle toggleable SFX (soft footsteps, mailbox creak, bell chime, wax crack, paper rustle) — off or gentle after first user gesture, never auto-blasting.
