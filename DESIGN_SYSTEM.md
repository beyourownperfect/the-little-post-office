# Design System

One idea holds the app together: everything happens on a wooden desk, with old paper on it.

## Look

- **Desk:** the walnut texture (`public/desk/wood.webp`) sits behind every screen, set in `src/styles/index.css`.
- **Paper:** `.paper-surface` and `.paper-card` for anything to read or fill in. `.walnut-tray` with a `.baize-mat` for a tray that holds letters.
- **Colours:** tokens are in `src/styles/tokens.css`. Wax red `#961e26` marks the one main action on a screen. Brass `#c89a3f` is for edges and small marks.
- **Type:** EB Garamond for headings. Sentence case, no spaced-out capitals. A handwriting font appears only on the made-up sample letter.
- **Mood:** letters, literature, friendship, love and respect. Not tied to a season or holiday.
- **Stamps:** colourful, in traditional Indian styles, drawn in `src/scenes/stamps.js`.

## The letter comes first

- The sender's handwriting must stay readable. Decorations never cover or crowd it, including when the view zooms in.
- Paper parts never pass through each other.
- The untouched photograph is always one tap away.

## Puzzles

Two only: the letter box and the music box. The goal is visible at a glance, there is no code to learn, and there are hints and an answer.

## Sound

Recorded, physical sounds for each step. Background sound (fire, river, ocean, rain) has its own switch and volume. Credits stay in `SoundCredits.tsx`.

## Always

- Design at 360 px first. Targets are at least 44 by 44 px.
- Every drag has a tap or keyboard way to do the same thing.
- Honour `prefers-reduced-motion`.
- Browsers without 3D get the letter as plain pages and the packing form.
- Draw rarely when nothing moves, and load sounds and later scenes after the first view.
