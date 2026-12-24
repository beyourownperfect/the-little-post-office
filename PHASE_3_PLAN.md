# Phase 3 Implementation Plan — Interactive Pixel-Art Village & Reader

**Goal:** Turn opening a received letter into an unforgettable, cozy 15–30 second nostalgic moment — while keeping **zero account friction**, an always-visible **Open letter directly** button, full reduced-motion support, and a rock-solid static fallback.

> *Remember:* **The handwriting remains the centerpiece.** The village is a joyful invitation, never a barrier or obstacle.

## 1. Visual Direction (User Confirmed)

- **Vibrant, saturated storybook countryside** (inspired by cozy 16-bit/32-bit indie games — **100% original art only**):
  - Lush sunlit emerald & lime grass meadows
  - Vivid cobalt/cerulean sky & warm golden sunlight beams
  - Bold terracotta-red roofed post office cottage with cream stucco walls & glowing amber lantern windows
  - Saturated marigold, poppy, tulip, and lavender flower beds
  - Chestnut wooden fences, cobblestone winding path, fluttering bunting flags
  - Bright crimson/royal-blue post office mailbox with a bobbing golden envelope indicator
- **Canvas resolution:** Crisp low native resolution (`384×216` or `320×180`) integer-scaled with `pixelArt: true` and `roundPixels: true`.

## 2. Optional Playful Village Interactivity

Besides the short 15–30s walk to the waiting letter, sprinkle charming **optional** touches the recipient can discover:

1. **Sleepy Village Cat:** Curled up near the post-office doorstep — interact to pet it (soft purr/heart pixel burst + sleepy stretch animation).
2. **Brass Post-Office Bell:** Mounted beside the door — interact to ring it (gentle swing + warm chime SFX + tiny musical notes).
3. **Saturated Flower Beds:** Walk through or tap nearby — bursts of colorful petals drift gently across the lane.
4. **Village Lanterns:** Toggle warm amber lantern glow along the footpath.
5. **Wooden Signpost:** Short, cozy village message (e.g., *"Welcome to Little Post Office — there is a letter waiting for you."*) showing who sent it if available.
6. **Fluttering Mailbox:** Clear warm sparkle beacon guiding straight to the waiting envelope so nobody ever gets lost.

## 3. Strict Isolation Architecture

```text
/l/:token (Recipient Arrival)
   ├── "Visit the Post Office"  --> lazy import('/src/features/village/VillageExperience.tsx')
   │                                  ├── ErrorBoundary + 6s load timeout
   │                                  ├── Phaser 3 scene (strictly inside src/features/village/)
   │                                  ├── Calls onOpenEnvelope() when recipient interacts with mailbox
   │                                  └── Always shows floating "Open letter directly" escape hatch
   │
   └── "Open letter directly"   --> bypasses Phaser completely!
                                      └── Wax Seal Opening Sequence -> Full-Focus Letter Reader
```

**Non-negotiable rule:** Zero Phaser imports anywhere outside `src/features/village/`. Direct-open recipients and senders never download Phaser.

## 4. Controls & Accessibility

- **Desktop:** `Arrow Keys` or `WASD` to walk; `Space` / `Enter` / click to interact; `M` to mute/unmute optional gentle SFX.
- **Mobile & Tablet:** Comfortable semi-transparent on-screen D-pad (bottom-left, `>= 48×48px` targets) + bold contextual Interact button (bottom-right) that lights up when near an interactive object or mailbox.
- **Reduced Motion (`prefers-reduced-motion: reduce`):** Default smoothly to the calm arrival/envelope fade — skip camera panning, bouncing particles, and long unfolding flourishes.
- **Graceful Fallback:** If WebGL/Canvas fails, assets fail, or loading exceeds 6 seconds, degrade seamlessly to the static illustrated envelope arrival with zero error screens blocking the letter.

## 5. Sequenced Envelope Opening Animation (~2.2s)

1. Sealed envelope gently glides into focus on the emerald desk.
2. Recipient taps/clicks the wax seal (or presses `Enter`).
3. **Wax seal breaks** cleanly with a tiny embossed crack/shimmer.
4. **Triangular flap lifts** open in 3D perspective.
5. **Letter paper rises and unfolds** smoothly to reveal the actual untouched handwritten photograph!

## 6. Upgraded Full-Focus Letter Reader

- Warm Heritage Postal Desk background (`#123328` / `#0C251D`) framing the aged cotton-rag vellum letter sheet with our Canva-inspired **brass filigree corner-dot frame**.
- Multi-page vertical scroll + compact floating page indicator (`1 / 3`) + previous/next jump buttons.
- Smooth **pinch-to-zoom** (mobile), double-tap / `+` `−` zoom controls (desktop), and **Full-screen reading** toggle.
- Conditional **Download** button (using the Phase 2 cross-origin Blob downloader fixed in our audit).
- Optional subtle sender name, postmark date, and short delivery note tucked neatly above or below the pages.

## 7. Exit Criteria & Test Plan for Phase 3

- [ ] Phaser bundle is verified as a separate lazy chunk via `vite build` output.
- [ ] E2E: valid link → arrival → village walk (desktop keys + mobile touch) → mailbox → wax seal opening → read all pages.
- [ ] E2E: **Open letter directly** completely skips Phaser (assert zero village chunk loaded).
- [ ] E2E: simulated Phaser import failure triggers automatic fallback and still opens the letter.
- [ ] E2E: `prefers-reduced-motion` skips heavy motion cleanly.
- [ ] Manual checks at `360×740`, `390×844`, `768×1024`, `1280×800`, and `1440×900`.
